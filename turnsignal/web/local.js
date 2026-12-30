"use strict";

// Local counterpart of turnsignal.trace.validate/replay for standalone HTML.
// Keep this entry point pure; tests/test_local_replay.py checks every frame.
function readLocalTrace(raw) {
  const invalid = new Error("Invalid Turn Signal trace");
  // Every field, enum and JSON delimiter in a valid trace is ASCII.
  if (typeof raw !== "string" || raw.length > 65536) throw invalid;
  let trace;
  try {
    trace = JSON.parse(raw);
  } catch {
    // Browser syntax errors may quote sensitive fragments from a wrong file.
    throw invalid;
  }
  // JSON.parse collapses duplicate keys and converts e.g. 1.0 or 1e0 to an
  // integer. In this flat schema only the five root fields have colons. Strip
  // quoted strings before checking the separators and numeric spellings.
  const syntax = raw.replace(/"(?:[^"\\]|\\.)*"/g, "");
  const fields = ["format", "source", "clock", "until", "events"];
  if (!trace || typeof trace !== "object" || Array.isArray(trace) ||
      syntax.split(":").length !== fields.length + 1 || /[.eE]/.test(syntax) ||
      !fields.every(key => Object.prototype.hasOwnProperty.call(trace, key))) throw invalid;

  const {format, source, clock, until, events} = trace;
  const sources = ["example", "desktop", "history", "exec", "rollout", "app-server"];
  if (format !== "turn-signal/1" || !sources.includes(source) ||
      !["seconds", "steps"].includes(clock) ||
      !Number.isInteger(until) || until < 0 || until > 366 * 24 * 3600 ||
      !Array.isArray(events) || events.length > 512) throw invalid;

  const history = source === "history";
  if (history && (clock !== "seconds" || until !== 300 || !events.length)) throw invalid;
  const work = ["turn", "input", "activity", "assistant", "tool", "tool_end", "edit"];
  const terminal = ["end", "interrupted", "error", "quota"];
  const attention = ["approval", "question"];
  const links = ["disconnect", "reconnect", "connected"];
  const kinds = new Set([
    ...work, ...terminal, ...attention, ...links, "retrying", "mark", "queued", "cleared",
    "goal", "goal_end", "conflict", "conflict_end", "tail", "gap", "resumed", "idle"
  ]);
  let previous = 0, marks = 0;
  for (const [i, event] of events.entries()) {
    if (!Array.isArray(event) || event.length !== 2) throw invalid;
    const [t, kind] = event;
    if (!Number.isInteger(t) || t < previous || t > until || (!i && t)) throw invalid;
    if (history) {
      if (i === 0 ? kind !== "window" : !["turn", "input", "gap"].includes(kind)) throw invalid;
    } else if (!kinds.has(kind)) throw invalid;
    if (kind === "mark" && ++marks > 1) throw invalid;
    previous = t;
  }

  const current = {
    phase: "unknown", receipt: "none", network: null, waiting_after_reconnect: false,
    queued: false, goal: false
  };
  let progress = null, conflict = false, gap = false;

  function step(t, kind) {
    if (kind === "mark") {
      current.receipt = current.queued ? "pending" : "watching";
    } else if (kind === "queued") {
      current.queued = true;
      if (["watching", "unconfirmed"].includes(current.receipt)) current.receipt = "pending";
    } else if (kind === "cleared") {
      current.queued = false;
      if (current.receipt === "pending") current.receipt = "unconfirmed";
    } else if (kind === "conflict" || kind === "conflict_end") {
      conflict = kind === "conflict";
    } else if (kind === "gap") {
      gap = true;
    } else if (kind === "goal" || kind === "goal_end") {
      current.goal = kind === "goal";
    } else if (links.includes(kind)) {
      current.network = kind;
      current.waiting_after_reconnect = kind === "reconnect";
    } else if (kind === "idle" || kind === "resumed") {
      if (attention.includes(current.phase)) current.phase = kind === "idle" ? "unknown" : "running";
    } else if (terminal.includes(kind) || attention.includes(kind)) {
      current.phase = kind;
    } else if (work.includes(kind)) {
      if (current.receipt !== "none") {
        if (kind === "turn") current.receipt = "new_turn";
        if (kind === "input" && current.receipt !== "new_turn") current.receipt = "new_input";
      }
      progress = t;
      current.waiting_after_reconnect = false;
      if (!attention.includes(current.phase) || kind === "turn") current.phase = "running";
    }
  }

  function verdict(silence) {
    if (gap) return "incomplete";
    if (conflict) return "conflict";
    if (attention.includes(current.phase)) return current.phase;
    if (current.queued) return "queued";
    if (current.goal && ["unknown", "end"].includes(current.phase)) return "goal";
    if (current.phase === "running" && silence !== null && silence >= 120) return "quiet";
    return current.phase;
  }

  const frames = [];
  let turns = 0, inputs = 0;
  for (const [t, kind] of [...events, [until, "snapshot"]]) {
    if (history) {
      if (kind === "turn") turns++;
      if (kind === "input") inputs++;
      if (kind === "gap") gap = true;
      frames.push({...current, t, kind, turns, inputs, silence: null, state: gap ? "incomplete" : "history"});
    } else {
      step(t, kind);
      const silence = clock === "seconds" && progress !== null ? t - progress : null;
      frames.push({...current, t, kind, silence, state: verdict(silence)});
    }
  }
  return {trace, frames};
}

// Capture only the immutable app shell, stylesheet and scripts. Copying
// outerHTML would leak the open dialog, previous report and search fields.
function offlineWriter(script,style,shell) {
  const code = script.slice(script.indexOf("\n")+1);
  return async function makePage(trace,position) {
    const detail=readLocalTrace(JSON.stringify(trace));
    if (position.some(i=>!Number.isInteger(i) || i<0 || i>=detail.frames.length)) throw new Error();
    const report={mode:"replay",rows:[{key:"import",final:detail.frames.at(-1)}],
      details:{import:detail},position};
    const source="const bundled = "+JSON.stringify(report).replaceAll("<","\\u003c")+";\n"+code;
    const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(source));
    const hash=btoa(String.fromCharCode(...new Uint8Array(bytes)));
    const html=shell.replace("__TURN_STYLE__",()=>style).replace("__TURN_HASH__",hash)
      .replace("__TURN_CODE__",()=>source);
    return new Blob([html],{type:"text/html;charset=utf-8"});
  };
}
