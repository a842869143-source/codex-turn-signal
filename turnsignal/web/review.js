"use strict";

// A stays on one observation. B is the regular cursor, so arrow keys, scrubbing
// and choosing a mark in the chart have the same meaning in both modes.
let anchor = null, rangeFocused = false;
function resetInspection() {
  anchor = null;
  rangeFocused = false;
  $("filterBar").hidden = true;
  $("eventQuery").value = "";
  $("eventLane").value = "all";
  $("eventFilter").setAttribute("aria-expanded",false);
  $("rangeBar").hidden = true;
}
function setupFilters() {
  const selected = $("eventLane").value || "all";
  $("eventLane").replaceChildren();
  for (const lane of ["all","delivery","phase","connection","progress","boundary"]) {
    const option = el("option","",text(lane==="all"?"allLanes":lane));
    option.value = lane;
    $("eventLane").append(option);
  }
  $("eventLane").value = selected;
  $("eventQuery").placeholder = text("eventPlaceholder");
}
function toggleComparison() {
  stop();
  if (anchor === null) {
    const checkpoint = view.detail.frames.findIndex(f=>f.kind==="mark");
    anchor = cursor!==last() ? cursor : checkpoint>=0 ? checkpoint : 0;
  } else {
    anchor = null;
    rangeFocused = false;
  }
  renderFrame();
}
function studyRetry() {
  const frames = view.detail.frames;
  const start = frames.findIndex(f=>f.kind==="cleared");
  const end = frames.findIndex((f,i)=>i>start && f.kind==="turn");
  if (start>=0 && end>start) {
    anchor = start;
    cursor = end;
    rangeFocused = true;
  }
}
function frameLabel(f) {
  if (f.state==="history") return counts(f);
  return text(describe(f)[0]);
}
function selectionData() {
  const {trace,frames} = view.detail;
  const lo = Math.min(anchor,cursor), hi = Math.max(anchor,cursor);
  const delta = frames[hi].t - frames[lo].t;
  const distance = hi-lo;
  const span = !distance ? text("sameEvent") :
    trace.clock==="steps" ? (lang?"相隔 "+distance+" 帧":distance+(distance===1?" frame apart":" frames apart")) :
    delta ? (delta<60 ? delta+" "+text("seconds") : duration(delta)) : text("sameTime");
  // Count new evidence after the first observation through the last one.
  // Use the event order for ties, never assign the snapshot an extra event.
  const changes = frames.slice(lo+1,hi+1).filter(f=>f.kind!=="snapshot");
  const count = kind=>changes.filter(f=>f.kind===kind).length;
  const inputs = count("input"), turns = count("turn"), reconnects = count("reconnect");
  const activity = [
    inputs+(lang?" 条输入":inputs===1?" input":" inputs"),
    turns+(lang?" 个新回合":turns===1?" turn":" turns")
  ];
  if (reconnects) activity.push(reconnects+(lang?" 次重连":reconnects===1?" reconnect":" reconnects"));
  // A history gap describes the whole capture, including ambiguous ties.
  const limited = (trace.source==="history" ? frames : frames.slice(0,hi+1)).some(f=>f.kind==="gap" || f.kind==="tail") ||
    !!row()?.missing?.length;
  const stats = distance ? activity.join(" · ") : text("moveB");
  return {lo,hi,span,stats,limited};
}
function renderComparison() {
  const enabled = anchor !== null;
  $("compare").disabled = !last();
  $("compare").setAttribute("aria-pressed",enabled);
  hint($("compare"),enabled?"endComparison":"compareHint");
  $("rangeBar").hidden = !enabled;
  if (!enabled) return;
  const frames = view.detail.frames, a = frames[anchor], b = frames[cursor];
  const {span,stats,limited} = selectionData();
  for (const [key,f,i] of [["A",a,anchor],["B",b,cursor]]) {
    const point = $("point"+key);
    if (key==="B" && anchor===cursor) {
      const empty=view.detail.trace.clock==="steps" ? "#–" : "––:––";
      point.replaceChildren(el("b","","B"),el("time","",empty),
        el("strong","",text("chooseB")),el("small","",text("stepToB")));
      continue;
    }
    const stamp = format(f.t)+(a.t===b.t && anchor!==cursor ? " · "+(i+1) : "");
    point.replaceChildren(el("b","",key),el("time","",stamp),
      el("strong","",frameLabel(f)),el("small","",text("ev_"+f.kind)));
  }
  $("rangeDuration").textContent = span;
  $("rangeStats").textContent = anchor===cursor ? "" : stats;
  $("rangeStats").title = text("intervalLogic");
  $("swapEnds").disabled = $("setA").disabled = anchor===cursor;
  $("rangeOnly").disabled = anchor===cursor;
  $("rangeOnly").setAttribute("aria-pressed",rangeFocused && anchor!==cursor);
  const note = [limited && text("partialHistory"),isLive() && text("comparePause")].filter(Boolean);
  $("rangeHint").textContent = note.join(" ");
  $("rangeHint").hidden = !note.length;
}
function eventStamp(f, trace, captured) {
  if (!captured) return format(f.t);
  const when = new Date((captured - trace.until + f.t)*1000);
  return [when.getHours(),when.getMinutes(),when.getSeconds()].map(pad).join(":");
}
function eventKeywords(f) {
  return [f.kind, ...words["ev_"+f.kind], ...words[signalLane(f.kind)],
    text("st_"+f.state), format(f.t),eventStamp(f,view.detail.trace,row().captured)].join(" ").toLowerCase();
}
function updateLedger(nodes,frames) {
  const q = $("eventQuery").value.trim().toLowerCase();
  const lane = $("eventLane").value;
  const within = rangeFocused && anchor!==null && anchor!==cursor;
  const filtering = !!q || lane!=="all" || within;
  let visible = 0;
  for (let i=0;i<nodes.length;i++) {
    const f=frames[i], n=nodes[i];
    const excluded = within && (i<Math.min(cursor,anchor) || i>Math.max(cursor,anchor));
    const routine = onlyKey && i!==cursor && i!==anchor && !keyEvent(frames,i);
    const hide = excluded || routine || (lane!=="all" && signalLane(f.kind)!==lane) ||
      (!!q && !eventKeywords(f).includes(q));
    if (n.hidden!==hide) n.hidden=hide;
    if (!hide) visible++;
    n.classList.toggle("anchor-event",i===anchor);
  }
  $("noEvents").hidden = !!visible;
  $("frameCount").textContent = (filtering?visible:cursor+1)+" / "+frames.length;
  $("frameCount").title = text(filtering?"eventMatches":"viewPosition");
}
function toggleEventFilter() {
  stop();
  const open = $("filterBar").hidden;
  $("filterBar").hidden = !open;
  $("eventFilter").setAttribute("aria-expanded",open);
  if (open) $("eventQuery").focus();
  else {
    $("eventQuery").value = "";
    $("eventLane").value = "all";
    $("eventFilter").focus({preventScroll:true});
  }
  renderLog();
}

// Generate a bounded Markdown report from the normalized event vocabulary.
// Never copy UI text, local timestamps, session aliases, titles or filenames.
function issueSummary() {
  const {trace,frames} = view.detail;
  const lines = ["### "+text("traceInfo"),"",
    "- "+text("source")+" — "+trace.source+" · "+trace.clock,
    "- "+text("events")+" — "+trace.events.length,"",text("frameIndex"),""];
  function describePoint(label,i) {
    const f=frames[i];
    const facts = new Set([f.state]);
    if (trace.source!=="history") {
      facts.add(f.receipt);
      if (f.queued) facts.add("queued");
    }
    lines.push("- "+label+" · "+format(f.t)+" ["+i+"] — "+frameLabel(f)+" ("+[...facts].join(", ")+")");
  }
  let lo=0,hi=last();
  if (anchor!==null) {
    const info=selectionData();
    lo=info.lo;
    hi=info.hi;
    describePoint("A",anchor);
    describePoint("B",cursor);
    lines.push("- "+text("comparison")+" — "+info.span+" · "+info.stats,
      "",text("intervalLogic"));
  } else if (cursor!==last()) describePoint(text("selectedFrame"),cursor);
  lines.push("");
  describePoint(text("finalFrame"),last());
  lines.push("",text("why_"+describe(frames[cursor])[1]));
  if (trace.events.some(e=>e[1]==="gap") || row()?.missing?.length) lines.push(text("partialHistory"));
  if (trace.events.some(e=>e[1]==="tail")) lines.push(text("tail"));
  lines.push(text("summaryLimits"),"","#### "+text(anchor!==null?"rangeEvents":"evidence"),"");
  const indices=[];
  for (let i=lo;i<=hi;i++) if (i===lo || i===hi || i===cursor || keyEvent(frames,i)) indices.push(i);
  const shown = indices.length<=14 ? indices :
    [...new Set([...indices.slice(0,6),cursor,...indices.slice(-6)])].sort((a,b)=>a-b);
  if (shown.length<hi-lo+1) lines.push(text("abridged"),"");
  for (const i of shown) lines.push("- "+format(frames[i].t)+" ["+i+"]  "+frames[i].kind);
  return lines.join("\n");
}

function bindReview() {
  $("caseStudy").onclick = ()=>load({selected:"retry",screen:"detail",study:true});
  $("compare").onclick = toggleComparison;
  $("setA").onclick = ()=>{stop();anchor=cursor;rangeFocused=false;renderFrame();};
  $("swapEnds").onclick = ()=>{
    const target=anchor;
    anchor=cursor;
    jump(target);
  };
  $("rangeOnly").onclick = ()=>{stop();rangeFocused=!rangeFocused;renderComparison();renderLog();};
  $("eventFilter").onclick = toggleEventFilter;
  $("eventQuery").oninput = $("eventLane").onchange = ()=>{stop();renderLog();};
  $("eventQuery").onkeydown = event=>{
    if (event.isComposing) return;
    if (event.key==="Enter") {
      event.preventDefault();
      $("ledger").querySelector(".event:not([hidden])")?.click();
    } else if (event.key==="Escape" && !$("eventQuery").value) toggleEventFilter();
  };
  $("clearEvents").onclick = ()=>{
    $("eventQuery").value = "";
    $("eventLane").value = "all";
    renderLog();
    $("eventQuery").focus();
  };
}
