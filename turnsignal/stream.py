"""One-way conversion from newline-delimited Codex data to categorical events."""

import json
from collections import deque
from datetime import datetime

from .trace import MAX_EVENTS, trace


def _exec(obj):
    typ = obj.get("type")
    if typ in ("item.started", "item.completed", "item.updated"):
        item = obj["item"]["type"]
        if item == "agent_message":
            return "assistant"
        if item == "file_change":
            return "edit"
        if item in ("command_execution", "mcp_tool_call", "web_search"):
            return "tool_end" if typ == "item.completed" else "tool"
        return "activity"
    return {"turn.started": "turn", "turn.completed": "end",
            "turn.failed": "error", "error": "error"}.get(typ)


_EVENT = {
    "task_started": "turn", "turn_started": "turn", "user_message": "input",
    "agent_message": "assistant", "agent_reasoning": "activity",
    "exec_command_begin": "tool", "exec_command_end": "tool_end",
    "mcp_tool_call_begin": "tool", "mcp_tool_call_end": "tool_end",
    "patch_apply_end": "edit", "request_user_input": "question",
    "exec_approval_request": "approval", "apply_patch_approval_request": "approval",
    "task_complete": "end", "turn_complete": "end", "turn_aborted": "interrupted",
    "error": "error",
}


def _rollout(obj):
    payload = obj["payload"]
    if obj["type"] == "event_msg":
        return _EVENT.get(payload.get("type"))
    if obj["type"] == "response_item":
        return {"function_call": "tool", "function_call_output": "tool_end",
                "custom_tool_call": "tool", "custom_tool_call_output": "tool_end",
                "reasoning": "activity"}.get(payload.get("type"))


MAX_LINE = 4 * 1024 * 1024


class _Capture:
    """Bind one file to a single dialect, session, time base and environment."""

    def __init__(self):
        self.source = None
        self.clock = None
        self.thread = None
        self.environment = None
        self.turn = None
        self.disconnected = False
        self.waiting = False

    def bind(self, key, value):
        previous = getattr(self, key)
        if not isinstance(value, str) or not value or (previous is not None and value != previous):
            raise ValueError
        setattr(self, key, value)

    def parse(self, obj):
        if "method" in obj:
            self.bind("source", "app-server")
            self.bind("clock", "seconds" if "timestamp" in obj else "steps")
            return self._notification(obj["method"], obj["params"])
        typ = obj["type"]
        if not isinstance(typ, str):
            raise ValueError
        if typ in ("session_meta", "turn_context", "event_msg", "response_item",
                   "compacted", "event"):
            self.bind("source", "rollout")
            self.bind("clock", "seconds")
            if typ == "session_meta":
                self.bind("thread", obj["payload"]["id"])
            return _rollout(obj)
        if typ in ("turn.started", "turn.completed", "turn.failed", "thread.started",
                   "error", "item.started", "item.completed", "item.updated"):
            self.bind("source", "exec")
            self.bind("clock", "steps")
            if typ == "thread.started":
                self.bind("thread", obj["thread_id"])
            return _exec(obj)
        return "gap"

    def _notification(self, method, params):
        if not isinstance(method, str) or not isinstance(params, dict):
            raise ValueError
        if "threadId" in params:
            self.bind("thread", params["threadId"])
        elif method == "thread/started":
            self.bind("thread", params["thread"]["id"])
            return
        elif method in ("turn/started", "turn/completed", "item/started", "item/completed",
                        "thread/status/changed", "thread/environment/connected",
                        "thread/environment/disconnected", "error"):
            raise ValueError
        else:
            return
        if method in ("turn/started", "turn/completed", "item/started", "item/completed", "error"):
            incoming = (params["turn"].get("id") if method.startswith("turn/")
                        else params.get("turnId"))
            if incoming is not None:
                if method != "turn/started" and self.turn is not None and self.turn != incoming:
                    return "gap"
                if method == "turn/started":
                    self.turn = None
                self.bind("turn", incoming)
        if method in ("thread/environment/disconnected", "thread/environment/connected"):
            self.bind("environment", params["environmentId"])
            was_disconnected = self.disconnected
            self.disconnected = method.endswith("/disconnected")
            if self.disconnected:
                return "disconnect"
            return "reconnect" if was_disconnected else "connected"
        if method == "thread/status/changed":
            status = params["status"]
            typ = status["type"]
            if typ == "active":
                flags = status["activeFlags"]
                if not isinstance(flags, list):
                    raise ValueError
                if "waitingOnApproval" in flags or "waitingOnUserInput" in flags:
                    self.waiting = True
                    return "approval" if "waitingOnApproval" in flags else "question"
                if flags:
                    return "gap"
            elif typ == "systemError":
                return "error"
            elif typ not in ("idle", "notLoaded"):
                return "gap"
            if self.waiting:
                self.waiting = False
                return "resumed" if typ == "active" else "idle"
        if method == "turn/started":
            self.waiting = False
            return "turn"
        if method == "turn/completed":
            self.waiting = False
            turn = params["turn"]
            if turn["status"] == "failed":
                return _failure(turn.get("error"))
            return {"completed": "end", "interrupted": "interrupted"}.get(turn["status"], "gap")
        if method == "error":
            if type(params["willRetry"]) is not bool:
                raise ValueError
            return "retrying" if params["willRetry"] else _failure(params.get("error"))
        if method in ("item/started", "item/completed"):
            item = params["item"]["type"]
            started = method == "item/started"
            if item == "userMessage":
                return "input" if started else None
            if item in ("commandExecution", "mcpToolCall", "webSearch"):
                return "tool" if started else "tool_end"
            return {"agentMessage": "assistant", "fileChange": "edit"}.get(item, "activity")


def _failure(error):
    code = (error or {}).get("codexErrorInfo")
    return "quota" if code in ("usageLimitExceeded", "rateLimitReached") else "error"


def convert(stream):
    """Consume one binary file locally. Never echo untrusted data in diagnostics."""
    rows = deque(maxlen=MAX_EVENTS)
    capture = _Capture()
    now = count = lineno = 0
    truncated = False
    while raw := stream.readline(MAX_LINE + 1):
        lineno += 1
        try:
            if len(raw) > MAX_LINE:
                raise ValueError
            if not raw.strip():
                continue
            obj = json.loads(raw)
            kind = capture.parse(obj)
            if kind == "gap":
                truncated = True
                continue
            if capture.clock == "seconds":
                stamp = datetime.fromisoformat(obj["timestamp"].replace("Z", "+00:00"))
                if stamp.tzinfo is None:
                    raise ValueError
                t = int(stamp.timestamp())
                if t < now:
                    truncated = True
                now = max(t, now)
            elif kind:
                now = count
            if kind:
                rows.append((now, kind))
                count += 1
        except (ValueError, TypeError, KeyError, AttributeError, OverflowError, OSError, RecursionError):
            raise ValueError(f"Invalid or oversized Codex event at line {lineno}") from None
    if not rows:
        raise ValueError("No recognized events")
    if truncated or count > MAX_EVENTS:
        rows.append((now, "gap"))
    return trace(rows, now=now, source=capture.source, clock=capture.clock)
