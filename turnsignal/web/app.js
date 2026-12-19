"use strict";

const offline = typeof bundled !== "undefined";
const paths = {
  radio:"M3.5 5a11 11 0 0 0 0 14M7 8a6 6 0 0 0 0 8M17 8a6 6 0 0 1 0 8M20.5 5a11 11 0 0 1 0 14M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  menu:"M4 6h16M4 12h16M4 18h16", stack:"m2 8 10-5 10 5-10 5zM3 12l9 5 9-5M3 16l9 5 9-5",
  folder:"M3 8V5a2 2 0 0 1 2-2h5l3 3h7v3M2 10h20l-3 10H5z",
  world:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3M12 17h.01",
  x:"M6 6l12 12M6 18 18 6", eye:"M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hide:"M3 3l18 18M5 8l-3 4q6 9 13 6M9 5q7-2 13 7l-3 4M10 10a3 3 0 0 0 4 4",
  search:"M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6",
  pause:"M8 5v14M16 5v14", refresh:"M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6m-5 5a8 8 0 0 0 14 4l3-3m0 6v-6h-6",
  shield:"M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6",pin:"M6 21V5q0-2 2-2h8q2 0 2 2v16l-6-4z",
  export:"M12 15V3m-5 7 5 5 5-5M4 15v5h16v-5",play:"M7 4v16l12-8z",
  prev:"M5 5v14M19 5 9 12l10 7z",next:"M19 5v14M5 5l10 7-10 7z",
  last:"M6 6l6 6-6 6M12 6l6 6-6 6", ok:"M4 13l5 5L20 6",
  pulse:"M2 12h5l3-8 4 16 3-8h5", wait:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
  alert:"M12 3 2 20h20zM12 9v4m0 3h.01", receipt:"M4 5h16v14H4zM4 6l8 7 8-7",
  queue:"M3 6h18M3 12h12M3 18h8M19 15v6M16 18h6",
  link:"M9 7l3-3a5 5 0 0 1 7 7l-3 3m-1 3-3 3a5 5 0 0 1-7-7l3-3M8 16l8-8",
  terminal:"M4 6l6 6-6 6M13 18h7", copy:"M8 8h13v13H8ZM16 5V3H3v13h2",
  arrow:"M4 12h15m-5-5 5 5-5 5", file:"M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h5",
};

const $ = id => document.getElementById(id);
let lang = navigator.language.toLowerCase().startsWith("zh") ? 1 : 0;
const text = k => words[k]?.[lang] || k;
const el = (tag, cls, content) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (content !== undefined) n.textContent = content;
  return n;
};
function icon(name) {
  const n = document.createElementNS("http://www.w3.org/2000/svg","svg");
  n.setAttribute("viewBox", "0 0 24 24");
  n.setAttribute("aria-hidden", "true");
  n.setAttribute("class", "ico");
  const p = document.createElementNS(n.namespaceURI,"path");
  p.setAttribute("d", paths[name]);
  n.append(p);
  return n;
}
function label(n, key, glyph) {
  n.replaceChildren();
  if (glyph) n.append(icon(glyph));
  if (key) n.append(el("span","",text(key)));
}
function hint(n, key) {
  n.title = text(key);
  n.setAttribute("aria-label", text(key));
}
function button(cls, key, glyph, fn) {
  const n = el("button",cls);
  label(n, key, glyph);
  n.onclick = fn;
  return n;
}
function translate() {
  document.documentElement.lang = lang ? "zh-CN" : "en";
  document.querySelectorAll("[data-icon], [data-text]").forEach(n => label(n,n.dataset.text,n.dataset.icon));
  document.querySelectorAll("[data-hint]").forEach(n => hint(n,n.dataset.hint));
  hint($("scrub"),"scrub");
}
const pad = n => String(n).padStart(2, "0");
const duration = t => (t >= 3600 ? Math.floor(t/3600)+":" : "") + pad(Math.floor(t/60)%60) + ":" + pad(t%60);
const format = t => view.detail.trace.clock === "steps" ? "#"+t : duration(t);
const last = () => view.detail.frames.length - 1;
const row = () => view?.rows.find(r => r.key === view.selected);
const isLive = () => view?.mode === "live";
const isDemo = () => view?.mode === "examples";

let view, demoOnly = false, showNames = false, paused = false, busy = false;
let previousLive, pending;
let filter = "all", cursor = 0, playing = null, toastTimer = 0;
function toast(key) {
  clearTimeout(toastTimer);
  $("toast").textContent = text(key);
  $("toast").hidden = false;
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3800);
}
function severity(state) {
  if (["error","conflict","incomplete"].includes(state)) return "red";
  if (state === "running") return "green";
  if (["history","end"].includes(state)) return "gray";
  return "gold";
}
function stateIcon(state) {
  if (state === "history") return "wait";
  if (state === "running") return "pulse";
  if (state === "end") return "ok";
  if (state === "queued") return "queue";
  if (["quiet","quota"].includes(state)) return "wait";
  if (state === "approval") return "shield";
  if (["unknown","question"].includes(state)) return "help";
  return "alert";
}
function title(r) {
  if (isDemo()) return text("ex_"+r.key);
  if (!isLive()) return text(view.detail.trace.source === "history" ? "reviewTitle" : "importTitle");
  return r.title || text("thread")+" "+r.key;
}
function uncertain(f) {
  return f.receipt === "unconfirmed" && !["conflict","incomplete","approval","question"].includes(f.state);
}
function needsReview(r) {
  return ["gold","red"].includes(severity(r.final.state)) || r.final.receipt === "unconfirmed";
}
function counts(f) {
  if (f.turns + f.inputs === 0) return text("noActivity");
  if (lang) return f.inputs+" 条输入 · "+f.turns+" 个新回合";
  return f.inputs+(f.inputs === 1 ? " input" : " inputs")+" · "+
    f.turns+(f.turns === 1 ? " turn" : " turns");
}
function describe(f) {
  if (f.state === "history") return ["reviewTitle", "history"];
  if (["conflict","incomplete","approval","question"].includes(f.state)) {
    return ["title_"+f.state, f.state];
  }
  if (f.queued || f.receipt === "pending") return ["r_pending","queued"];
  if (f.receipt === "unconfirmed") return ["r_unconfirmed","unconfirmed"];
  if (["quota","error","interrupted","goal"].includes(f.state)) {
    return ["title_"+f.state, f.state];
  }
  if (f.receipt !== "none") return ["r_"+f.receipt, f.receipt];
  return ["title_"+f.state, f.state === "quiet" && f.waiting_after_reconnect ? "quietLink" : f.state];
}

function localTime(epoch) {
  if (!epoch) return "";
  const d = new Date(epoch*1000);
  return (d.toDateString() === new Date().toDateString() ? "" : (d.getMonth()+1)+"/"+d.getDate()+" ")
    +pad(d.getHours())+":"+pad(d.getMinutes());
}
function renderRail() {
  const live = isLive();
  $("live").setAttribute("aria-pressed", live);
  $("examples").setAttribute("aria-pressed", isDemo());
  $("open").setAttribute("aria-pressed", !live && !isDemo());
  $("open").hidden = offline;
  $("live").hidden = offline;
  $("examples").hidden = offline && !isDemo();
  document.querySelector(".modes").hidden = offline && !isDemo();
  $("library").replaceChildren(text(live ? "sessions" : isDemo() ? "scenarios" : "imports"),
                             el("small","count",view.rows.length));
  $("names").hidden = !live;
  label($("names"),null,showNames ? "hide" : "eye");
  hint($("names"),showNames ? "hide" : "names");
  $("search").placeholder = text(live ? "filter" : "searchDemo");
  $("search").setAttribute("aria-label",$("search").placeholder);
  $("search").parentElement.hidden = !live && !isDemo();
  $("filters").replaceChildren();
  if (live) {
    for (const key of ["all","attention","marked"]) {
      const n = button("flat",key,null,() => {filter=key;renderRail();});
      n.setAttribute("aria-pressed", key === filter);
      $("filters").append(n);
    }
  }
  const q = $("search").value.trim().toLowerCase();
  const list = $("threads");
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const oldScroll = list.scrollTop;
  const items = [];
  for (const r of view.rows) {
    const f = r.final;
    if (filter === "attention" && !needsReview(r)) continue;
    if (filter === "marked" && !r.marked) continue;
    if (!(title(r)+" "+text("st_"+f.state)).toLowerCase().includes(q)) continue;
    const n = button("thread",null,null,() => {
      closeRail();
      if (live || isDemo()) load({selected:r.key});
      else jump(last());
    });
    n.dataset.key = r.key;
    n.setAttribute("aria-current", r.key === view.selected);
    const glyph = el("i","glyph "+(uncertain(f) ? "gold" : severity(f.state)));
    glyph.append(icon(uncertain(f) ? "help" : stateIcon(f.state)));
    const copy = el("div","thread-copy");
    const name = el("strong","",title(r));
    name.title = title(r);
    const meta = el("div","thread-meta");
    const stamp = live ? localTime(r.updated) : (view.mode === "examples" ? duration(f.t) : "");
    const status = uncertain(f) ? "r_unconfirmed" : "st_"+f.state;
    meta.append(el("span","",text(status)),el("time","",stamp));
    copy.append(name,meta);
    n.append(glyph,copy);
    if (r.marked) n.append(icon("pin"));
    items.push(n);
  }
  list.replaceChildren(...items);
  if (!items.length) list.append(el("p","no-results",text("noMatch")));
  list.scrollTop = oldScroll;
  if (focused) items.find(n=>n.dataset.key===focused)?.focus({preventScroll:true});
  $("poll").hidden = !live;
  $("pollText").textContent = text(paused ? "paused" : "auto");
  label($("pause"),null,paused ? "play" : "pause");
  hint($("pause"),paused ? "resume" : "pause");
}

function render() {
  renderRail();
  $("empty").hidden = !!view.detail;
  $("detail").hidden = !view.detail;
  if (!view.detail) {
    $("emptyTitle").textContent = text(view.problem ? "unavailable" : "emptyTitle");
    $("emptyBody").textContent = text(view.problem ? "unavailableText" : "emptyBody");
    return;
  }
  const r = row();
  const localReview = !isLive() && r.key === "recent";
  const origin = isLive() ? "actual" : isDemo() ? "sim" : localReview ? "reviewMode" : "imported";
  $("recent").hidden = !isLive();
  $("returnLive").hidden = !localReview;
  label($("source"),origin,isLive() ? "radio" : isDemo() ? "stack" : "file");
  if (localReview) $("source").append(el("span","",localTime(r.captured)));
  $("heading").textContent = title(r);
  $("mark").hidden = !isLive();
  label($("mark"),r.marked ? "clear" : "mark", r.marked ? "x" : "pin");
  $("mark").classList.toggle("primary",!r.marked);
  $("mark").title = text(r.marked ? "clear" : "markHint");
  renderFrame();
}

function renderFrame() {
  const {trace, frames} = view.detail;
  const f = frames[cursor], r = row();
  const [headline, advice] = describe(f);
  const source = trace.source;
  const limited = r.missing?.length;
  const notice = cursor < last() ? "past" : isLive() && paused ? "pollHint" :
    view.problem === "moved" ? "moved" : limited ? "partial" :
    isLive() && r.marked && f.state === "incomplete" ? "remaining" : null;
  $("notice").hidden = !notice;
  const missing = {queue:text("queue"),goals:text("goal"),history:text("phase")};
  $("notice").textContent = notice ? text(notice)+(notice === "partial" ?
    " · "+r.missing.map(s=>missing[s]).join(" / ") : "") : "";
  const review = source === "history";
  $("verdict").replaceChildren(el("h2","",f.state === "history" ? counts(f) : text(headline)),
    el("p","",text(review ? "reviewHint" : f.receipt.startsWith("new_") ? "newTurnHint" :
      f.receipt === "none" ? "r_none" : "hold")));
  const badge = el("div","badge "+severity(f.state));
  badge.append(icon(stateIcon(f.state)),text("st_"+f.state));
  $("state").replaceChildren(badge);
  if (f.silence !== null && f.phase === "running") {
    $("state").append(el("span","ago",text("last")+"  "+duration(f.silence)));
  }
  drawGraph($("graph"),trace,frames,cursor,jump,text,format);
  $("position").textContent = format(f.t)+" / "+format(trace.until);
  $("scrub").max = last();
  $("scrub").value = cursor;
  $("scrub").setAttribute("aria-valuetext",format(f.t)+" "+text("ev_"+f.kind));
  $("prev").disabled = cursor === 0;
  $("next").disabled = cursor === last();
  $("latest").disabled = cursor === last();
  const disconnected = !$("connection").hidden;
  $("mark").disabled = disconnected || (!r.marked && (!!limited || paused || cursor !== last()));
  $("recent").disabled = disconnected;
  $("recommendation").textContent = text("why_"+advice);
  const bits = review ? [["inputCount",f.inputs],["turnCount",f.turns]] : [
    ["checkpoint", text("r_"+f.receipt)],
    ["phase",text(f.phase === "running" ? "phaseRunning" : "st_"+f.phase)],
    ["queue",f.queued ? text("yes") : text("noneSeen")],
  ];
  if (f.network) bits.push(["linkState",text("ev_"+f.network)]);
  if (f.goal) bits.push(["goal",text("yes")]);
  if (trace.clock === "steps") bits.push(["source",text("untimed")]);
  $("facts").replaceChildren();
  for (const [key,value] of bits) {
    $("facts").append(el("dt","",text(key)),el("dd","",value));
  }
  const note = review ? (r.captured ? "localReviewNote" : "reviewNote") : source === "example" ? "sampleHint" : isLive() && !r.marked ? "markHint" : "dataTerms";
  const tail = trace.events.some(e=>e[1]==="tail");
  const limits = isLive() && !r.marked ? " "+text("dataTerms") : "";
  $("context").textContent = (tail ? text("tail")+" " : "") + text(note) + limits;
  renderLog();
}
function renderLog() {
  const frames = view.detail.frames;
  $("frameCount").textContent = (cursor+1)+" / "+frames.length;
  const nodes = [];
  const ledger = $("ledger");
  const focus = ledger.contains(document.activeElement);
  const oldScroll = ledger.scrollTop;
  const captured = row().captured;
  const glyphs = {mark:"pin", disconnect:"link", reconnect:"link", queued:"queue",
    end:"ok", conflict:"alert", input:"receipt", snapshot:"wait", approval:"shield",
    tool:"terminal", tool_end:"terminal", edit:"file", question:"help", gap:"alert"};
  for (let i = frames.length-1; i >= 0; i--) {
    const f = frames[i];
    const n = button("event",null,null,() => jump(i));
    n.setAttribute("aria-current", i === cursor);
    n.classList.toggle("future",i>cursor);
    const when = captured ? new Date((captured - view.detail.trace.until + f.t)*1000) : null;
    const stamp = when ? [when.getHours(),when.getMinutes(),when.getSeconds()].map(pad).join(":") : format(f.t);
    n.append(el("time","",stamp),icon(glyphs[f.kind] || "pulse"),
      el("span","",text("ev_"+f.kind)),el("small","",text("st_"+f.state)));
    nodes.push(n);
  }
  ledger.replaceChildren(...nodes);
  const active = nodes[last()-cursor];
  if (focus) active.focus({preventScroll:true});
  ledger.scrollTop = oldScroll;
  const d = active.getBoundingClientRect().top - ledger.getBoundingClientRect().top;
  if (d < 0 || d + active.offsetHeight > ledger.clientHeight) {
    ledger.scrollTop += d - ledger.clientHeight/2;
  }
}

function stop() {
  clearInterval(playing);
  playing = null;
  label($("play"),null,"play");
  hint($("play"),"play");
}
function jump(index, keepPlaying=false) {
  if (!view?.detail) return;
  if (!keepPlaying) stop();
  cursor = Math.max(0,Math.min(last(),index));
  renderFrame();
}
function play() {
  if (playing) return stop();
  if (cursor === last()) jump(0);
  label($("play"),null,"pause");
  hint($("play"),"stop");
  playing = setInterval(() => {
    jump(cursor+1,true);
    if (cursor === last()) stop();
  },900);
}
function submit(url, request) {
  return fetch(url, {
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(request),signal:AbortSignal.timeout(8000)
  });
}
async function load(changes={}, auto=false) {
  if (busy) {
    if (!auto && changes.op !== "mark" && changes.op !== "clear") pending = changes;
    else if (!auto) toast("actionError");
    return;
  }
  if (view?.mode === "replay" && !changes.mode && !changes.trace) return;
  const request = {op:"load",names:showNames,...changes};
  if (!request.mode && view && request.op !== "replay") request.mode = view.mode;
  if (request.selected === undefined && request.mode === view?.mode) request.selected=view?.selected;
  if (request.mode !== "live" && request.mode !== undefined) request.names=false;
  if (request.op === "recent") request.names = false;
  busy = true;
  if (!auto) stop();
  try {
    let data;
    if (offline) {
      const selected = request.selected || bundled.rows[0].key;
      data = {mode:bundled.mode, rows:bundled.rows, selected, detail:bundled.details[selected]};
    } else {
      const response = await submit("/api", request);
      if (!response.ok) {
        toast(request.op === "replay" ? "import-error" : "actionError");
        return;
      }
      data = await response.json();
    }
    $("connection").hidden = true;
    if (auto && (playing || cursor !== (view?.detail ? last() : 0))) return;
    const modeChanged = data.mode !== view?.mode;
    if (modeChanged) {
      if (!view && data.mode === "examples") demoOnly = true;
      filter = "all";
      $("search").value = "";
      showNames = false;
      paused = false;
    }
    const changed = modeChanged || data.selected !== view?.selected;
    if (data.mode === "live") previousLive = data.selected;
    view = data;
    cursor = view.detail ? last() : 0;
    if (changed) {
      $("main").scrollTop = 0;
      $("ledger").scrollTop = 0;
    }
    render();
    if (request.op === "mark" || request.op === "clear") {
      const marked = request.op === "mark";
      const confirmed = row()?.key === request.selected && row()?.marked === marked;
      toast(confirmed ? (marked ? "markOK" : "cleared") : "actionError");
    }
  } catch (err) {
    $("connection").hidden = false;
    $("mark").disabled = true;
    $("recent").disabled = true;
    if (!(err instanceof TypeError || err.name === "TimeoutError")) throw err;
  } finally {
    busy = false;
    if (pending) {
      const next = pending;
      pending = null;
      load(next);
    }
  }
}

function modal(titleKey) {
  stop();
  $("modalTitle").textContent = text(titleKey);
  const body = $("modalBody");
  body.replaceChildren();
  $("dialog").showModal();
  return body;
}
function saveFile(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = el("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  $("dialog").close();
}
function exportTrace() {
  const {trace,frames} = view.detail;
  const f = frames.at(-1);
  const report = JSON.stringify(trace,null,2);
  const markdown = [
    "### "+text("traceInfo"),"",
    "- "+text("source")+" — "+trace.source,
    "- "+text("events")+" — "+trace.events.length,
    "- "+text("state")+" — "+text("st_"+f.state)+" ("+f.state+")",
    trace.source === "history" ? "- "+counts(f) :
      "- "+text("checkpoint")+" — "+text("r_"+f.receipt)+" ("+f.receipt+")",
    "",text("why_"+describe(f)[1]),"",
    ...trace.events.slice(-12).map(([t,k])=>"- "+format(t)+"  "+k)
  ].join("\n");
  const body = modal("export");
  body.append(el("p","",text("privacy")),el("p","fine",text("exportAll")));
  const preview = el("details");
  preview.append(el("summary","",text("preview")),el("pre","",report));
  const actions = el("div","actions");
  actions.append(button("", "summary", "copy", async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      $("dialog").close();
      toast("copied");
    } catch {
      const n = el("textarea");
      n.readOnly = true;
      n.value = markdown;
      body.append(el("p","",text("copyFailed")),n);
      n.select();
    }
  }));
  if (!offline) actions.append(button("", "downloadHtml", "file", async () => {
    try {
      const response = await submit("/viewer", trace);
      if (!response.ok) throw new Error();
      saveFile(await response.blob(), "observation.turnsignal.html");
    } catch { toast("saveError"); }
  }));
  actions.append(button("primary","download","export",() =>
    saveFile(new Blob([report+"\n"], {type:"application/json"}),"observation.turnsignal.json")
  ));
  body.append(preview,actions);
}
async function importFile(file) {
  if (!file) return;
  try {
    if (file.size > 65536) throw new Error();
    const trace = JSON.parse(await file.text());
    if (trace?.format !== "turn-signal/1" || !Array.isArray(trace.events)) throw new Error();
    await load({op:"replay",trace});
  } catch {
    toast("import-error");
  }
}
function closeRail() {
  $("rail").classList.remove("visible");
  $("cover").hidden = true;
}

$("live").onclick = $("returnLive").onclick = () =>
  demoOnly ? toast("noMobileLive") : load({mode:"live",selected:previousLive});
$("recent").onclick = () => load({op:"recent",selected:row().key});
$("examples").onclick = $("tryDemo").onclick = () => load({mode:"examples"});
$("browse").onclick = () => { $("rail").classList.add("visible"); $("cover").hidden=false; };
$("closeRail").onclick = $("cover").onclick = closeRail;
$("prev").onclick = () => jump(cursor-1);
$("next").onclick = () => jump(cursor+1);
$("latest").onclick = () => jump(last());
$("scrub").oninput = e => jump(Number(e.target.value));
$("play").onclick = play;
$("open").onclick = () => $("file").click();
$("file").onchange = e => { importFile(e.target.files[0]); e.target.value=""; };
$("save").onclick = exportTrace;
$("close").onclick = () => $("dialog").close();
$("help").onclick = () => {
  const body = modal("help");
  for (const k of offline ? ["offlineHelp","help2","help4"] : ["help1","help5","help2","help3","help4"]) body.append(el("p","",text(k)));
};
$("retry").onclick = () => load();
$("refresh").onclick = () => load();
$("pause").onclick = () => {
  paused = !paused;
  if (!paused) load();
  render();
};
$("names").onclick = () => {
  if (busy) return;
  showNames = !showNames;
  if (!showNames) {
    for (const r of view.rows) r.title = "";
    render();
  }
  load();
};
$("mark").onclick = () => load({op:row().marked?"clear":"mark"});
$("search").oninput = () => renderRail();
$("language").onclick = () => {
  lang=1-lang;
  translate();
  stop();
  if (view) render();
};
document.addEventListener("keydown",e => {
  if (e.key === "Escape") closeRail();
  if (!view?.detail || $("dialog").open || e.altKey || e.ctrlKey || e.metaKey ||
      e.target.matches("input,textarea,select")) return;
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();jump(cursor+(e.key==="ArrowLeft"?-1:1));
  }
  if (e.code === "Space" && !e.target.closest("button")) {
    e.preventDefault();play();
  }
});
document.addEventListener("dragover",e => {
  e.preventDefault();
  if (!offline && !$("dialog").open) $("drop").hidden=false;
});
document.addEventListener("dragleave",e => {if (!e.relatedTarget) $("drop").hidden=true;});
document.addEventListener("drop",e=>{
  e.preventDefault();$("drop").hidden=true;
  if (!offline && !$("dialog").open) importFile(e.dataTransfer.files[0]);
});
new ResizeObserver(()=>{
  if (view?.detail) drawGraph($("graph"),view.detail.trace,view.detail.frames,cursor,jump,text,format);
}).observe($("graph"));
translate();
load();
if (!offline) setInterval(()=>{
  if (isLive() && !paused && !playing && !$("dialog").open &&
      (!view.detail || cursor===last())) load({},true);
},4000);
