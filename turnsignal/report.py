"""Bounded issue summaries from a validated trace. No local session lookup."""

from collections import Counter
from functools import lru_cache
from pathlib import Path

from .trace import parse_json, replay


class _Words(dict):
    def __missing__(self, key):
        # A broken translation must not surface raw keys in a shared report.
        raise ValueError("Missing report text")


@lru_cache(maxsize=2)
def _words(lang):
    # Share UI copy without executing JavaScript or depending on a JS runtime.
    if lang not in ("en", "zh"):
        raise ValueError("Unsupported language")
    source = (Path(__file__).parent / "web" / "i18n.js").read_text("utf-8")
    body = source.partition("const words = {")[2].partition("\n};")[0]
    pairs = parse_json("{" + body.rstrip().removesuffix(",") + "}")
    if not pairs or not all(isinstance(pair, list) and len(pair) == 2
                            and all(isinstance(s, str) and s for s in pair)
                            for pair in pairs.values()):
        raise ValueError("Invalid translation table")
    return _Words((key, pair[1 if lang == "zh" else 0]) for key, pair in pairs.items())


def _describe(f):
    """Presentation priority matches describe() in the viewer, including overlaps."""
    state, receipt = f["state"], f["receipt"]
    if state == "history":
        return "reviewTitle", "history"
    if state in {"conflict", "incomplete", "approval", "question"}:
        return "title_" + state, state
    if f["queued"] and receipt in {"new_turn", "new_input"}:
        return "both_" + receipt, "both"
    if f["queued"] or receipt == "pending":
        return "r_pending", "queued"
    if receipt == "unconfirmed":
        return "r_unconfirmed", "unconfirmed"
    if state in {"quota", "error", "interrupted", "goal"}:
        return "title_" + state, state
    if receipt != "none":
        return "r_" + receipt, receipt
    if state == "quiet" and f["waiting_after_reconnect"]:
        return "title_quiet", "quietLink"
    return "title_" + state, state


def _counts(inputs, turns, lang, reconnects=0):
    if lang == "zh":
        result = f"{inputs} 条输入 · {turns} 个新回合"
        return result + (f" · {reconnects} 次重连" if reconnects else "")
    items = [(inputs, "input"), (turns, "turn")]
    if reconnects:
        items.append((reconnects, "reconnect"))
    return " · ".join(f"{n} {label}" + ("" if n == 1 else "s") for n, label in items)


def _key_event(frames, index):
    current = frames[index]
    if current["kind"] not in {"activity", "assistant", "tool", "tool_end", "edit"}:
        return True
    return any(current[k] != frames[index - 1][k]
               for k in ("state", "phase", "receipt", "waiting_after_reconnect"))


def _excerpt(frames, lo, hi, cursor):
    # Both endpoints and the chosen frame always survive, even amid 512 events.
    indices = [i for i in range(lo, hi + 1) if i in (lo, hi, cursor) or _key_event(frames, i)]
    if len(indices) > 14:
        indices = sorted({*indices[:6], cursor, *indices[-6:]})
    return [dict(index=i, t=frames[i]["t"], kind=frames[i]["kind"]) for i in indices]


def build_report(data, *, frame=None, compare=None, lang="en"):
    """Return a summary, not a replayable trace. Use zero-based CLI positions."""
    frames = replay(data)
    last = len(frames) - 1
    frame = last if frame is None else frame
    for i in (frame, compare):
        if i is not None and (type(i) is not int or not 0 <= i <= last):
            raise ValueError("Invalid frame")
    words = _words(lang)

    def point(i):
        f = frames[i]
        if f["state"] == "history":
            label = (_counts(f["inputs"], f["turns"], lang) if f["inputs"] + f["turns"]
                     else words["noActivity"])
        else:
            label = words[_describe(f)[0]]
        return dict(index=i, label=label, **f)

    lo, hi = 0, last
    interval = None
    if compare is not None:
        lo, hi = sorted((compare, frame))
        # Preserve ties. The earlier frame is excluded and a snapshot adds no event.
        changes = Counter(f["kind"] for f in frames[lo + 1:hi + 1])
        coverage = frames if data["source"] == "history" else frames[:hi + 1]
        interval = dict(start=lo, end=hi, frames=hi - lo,
                        seconds=frames[hi]["t"] - frames[lo]["t"] if data["clock"] == "seconds" else None,
                        inputs=changes["input"], turns=changes["turn"], reconnects=changes["reconnect"],
                        limited=any(f["kind"] in {"gap", "tail"} for f in coverage))
    evidence = _excerpt(frames, lo, hi, frame)
    kinds = {f["kind"] for f in frames}
    limits = [kind for kind in ("gap", "tail") if kind in kinds]
    return dict(format="turn-signal-report/1", source=data["source"], clock=data["clock"],
                lang=lang, event_count=last, selected=point(frame),
                anchor=None if compare is None else point(compare), final=point(last),
                interval=interval, limits=limits, advice=words["why_" + _describe(frames[frame])[1]],
                caution=words["summaryLimits"], abridged=len(evidence) < hi - lo + 1, evidence=evidence)


def _time(t):
    hours, rest = divmod(t, 3600)
    minutes, seconds = divmod(rest, 60)
    return (f"{hours}:" if hours else "") + f"{minutes:02}:{seconds:02}"


def _comparison(interval, words, lang):
    frames, seconds = interval["frames"], interval["seconds"]
    if not frames:
        return words["sameEvent"] + " · " + words["moveB"]
    if seconds is None:
        span = "1 frame apart" if frames == 1 else f"{frames} frames apart"
        if lang == "zh":
            span = f"相隔 {frames} 帧"
    elif seconds == 0:
        span = words["sameTime"]
    elif seconds < 60:
        span = f"{seconds} " + words["seconds"]
    else:
        span = _time(seconds)
    return span + " · " + _counts(interval["inputs"], interval["turns"], lang, interval["reconnects"])


def markdown(report):
    """Render an internally generated report in the viewer's issue format."""
    lang = report["lang"]
    words = _words(lang)

    def stamp(point):
        t = point["t"]
        return (f"#{t}" if report["clock"] == "steps" else _time(t)) + f' [{point["index"]}]'

    def line(name, point):
        facts = [point["state"]]
        if report["source"] != "history":
            facts.append(point["receipt"])
            if point["queued"] and "queued" not in facts:
                facts.append("queued")
        return f'- {name} · {stamp(point)} — {point["label"]} ({", ".join(facts)})'

    lines = ["### " + words["traceInfo"], "",
             f'- {words["source"]} — {report["source"]} · {report["clock"]}',
             f'- {words["events"]} — {report["event_count"]}', "", words["frameIndex"], ""]
    if report["interval"]:
        lines.extend([line("A", report["anchor"]), line("B", report["selected"]),
                      "- " + words["comparison"] + " — " + _comparison(report["interval"], words, lang),
                      "", words["intervalLogic"]])
    elif report["selected"]["index"] != report["event_count"]:
        lines.append(line(words["selectedFrame"], report["selected"]))
    lines.extend(["", line(words["finalFrame"], report["final"]), "", report["advice"]])
    if "gap" in report["limits"]:
        lines.append(words["partialHistory"])
    if "tail" in report["limits"]:
        lines.append(words["tail"])
    lines.extend([report["caution"], "",
                  "#### " + words["rangeEvents" if report["interval"] else "evidence"], ""])
    if report["abridged"]:
        lines.extend([words["abridged"], ""])
    lines.extend(f'- {stamp(e)}  {e["kind"]}' for e in report["evidence"])
    return "\n".join(lines)
