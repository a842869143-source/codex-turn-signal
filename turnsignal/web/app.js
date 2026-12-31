"use strict";

const offline = typeof bundled !== "undefined";
const writeOffline = offline && globalThis.crypto?.subtle ?
  offlineWriter(document.currentScript.textContent,document.querySelector("style").textContent,viewerShell) : null;
const paths = {
  checklist:"M3 6l1.6 1.6L8 4m-5 9 1.6 1.6L8 11m-5 9 1.6 1.6L8 18M12 6h9m-9 7h9m-9 7h9",
  compare:"M6 6v12m12-12v12M3 5h6v4H3zM15 15h6v4h-6zM10 12h4",
  swap:"M3 8h17l-4-4M21 16H4l4 4",
  focus:"M8 4H4v16h4M16 4h4v16h-4M9 12h6",
  overview:"M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  back:"M20 12H4m7-7-7 7 7 7",
  star:"m12 2 3.15 6.5 7.1 1-5.15 5 1.2 7-6.3-3.35-6.3 3.35 1.2-7-5.15-5 7.1-1Z",
  bell:"M6 9a6 6 0 0 1 12 0c0 3.8 1.2 6.1 2.5 7.5H3.5C5 15 6 12.8 6 9Zm4 11a2.45 2.45 0 0 0 4 0",
  sliders:"M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  fold:"M4 3.75h16q1.5 0 1.5 1.5v13.5q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V5.25q0-1.5 1.5-1.5ZM9 4v16m7-11-3 3 3 3",
  unfold:"M4 3.75h16q1.5 0 1.5 1.5v13.5q0 1.5-1.5 1.5H4q-1.5 0-1.5-1.5V5.25q0-1.5 1.5-1.5ZM9 4v16m5-11 3 3-3 3",
  right:"m9 6 6 6-6 6", plus:"M5 12h14M12 5v14", minus:"M5 12h14",
  info:"M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 11v5m0-9v.3",
  moon:"M21 14.6A9.4 9.4 0 0 1 9.4 3a9.5 9.5 0 1 0 11.6 11.6Z",
  sun:"M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1.8v2m0 16.4v2m10.2-10.2h-2M3.8 12h-2M4.8 4.8l1.5 1.5m11.4 11.4 1.5 1.5m0-14.4-1.5 1.5M6.3 17.7l-1.5 1.5",
  translate:"M2 5h12M8 2v3M5 9q2 4 6 6M12 5q-1 8-9 13m9 3 5-13 5 13m-8.5-4h7",
  up:"M4 6h9m-9 5h6m-6 5h3M17 19V5m-4 4 4-4 4 4",
  down:"M4 6h9m-9 5h6m-6 5h3M17 5v14m-4-4 4 4 4-4",
  offline:"M4 4l16 16M2 8a15 15 0 0 1 4-2m4-.9A16.5 16.5 0 0 1 22 8M5.5 12a10.5 10.5 0 0 1 4.4-1.8m5-.1a11 11 0 0 1 3.6 1.9M9 16a5.5 5.5 0 0 1 6 0M12 20h.01",
  turns:"M4 4v8q0 4 4 4h12m-5-5 5 5-5 5",
  send:"M3 4 22 12 3 20l3-8-3-8Zm3 8h16",
  chat:"M5 4h14q2.2 0 2.2 2.2v8.6Q21.2 17 19 17h-9L4 21v-4.25q-1.2-.6-1.2-2V6.2Q2.8 4 5 4Zm2.5 5h9m-9 4h6",
  gauge:"M3.7 18a9.5 9.5 0 1 1 16.6 0H3.7ZM12 14l4.4-5M5 12h1M9 7l.5.8",
  empty:"M6 7h12l3 7v4q0 2-2 2H5q-2 0-2-2v-4l3-7ZM3 14h5l1.5 2h5l1.5-2h5M9 3h6",
  rewind:"M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2",
  signal:"M2 13h4l3-9 5 16 3-9h5",
  clockback:"M12 7v5l3 2M3.2 9a9 9 0 1 1 .5 7M3 4v6h6",
  capture:"M12 1v5m0 12v5M1 12h5m12 0h5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0",
  radio:"M3.5 5a11 11 0 0 0 0 14M7 8a6 6 0 0 0 0 8M17 8a6 6 0 0 1 0 8M20.5 5a11 11 0 0 1 0 14M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  stack:"m2 8 10-5 10 5-10 5zM3 12l9 5 9-5M3 16l9 5 9-5",
  folder:"M3 8V5a2 2 0 0 1 2-2h5l3 3h7v3M2 10h20l-3 10H5z",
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
  file:"M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h5",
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
  setupFilters();
  hint($("scrub"),"scrub");
  hint($("latest"),"latest");
  hint($("order"),oldest?"oldest":"newest");
}
const pad = n => String(n).padStart(2, "0");
const duration = t => (t >= 3600 ? Math.floor(t/3600)+":" : "") + pad(Math.floor(t/60)%60) + ":" + pad(t%60);
const format = t => view.detail.trace.clock === "steps" ? "#"+t : duration(t);
const last = () => view.detail.frames.length - 1;
const row = () => view?.rows.find(r => r.key === view.selected);
const isLive = () => view?.mode === "live";
const isDemo = () => view?.mode === "examples";

let view, demoOnly = false, showNames = false, paused = false, busy = false;
let previousLive, pending, onlyKey = false;
let retryRead, needsSelection = false, restoreBoard = false;
function returnKey() {
  if (finder) return "backFind";
  if (isBatch()) return "batchClose";
  if (offline && bundled.mode==="replay") return "backReport";
  return demoOnly ? "backExamples" : "returnLive";
}
let filter = "all", cursor = 0, playing = null, toastTimer = 0;
function toast(key,n=0) {
  clearTimeout(toastTimer);
  $("toast").textContent = text(key).replace("{n}",n);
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
function title(r,context=view) {
  if (context.mode==="batch") return text("batchTrace")+" "+r.key+" · "+r.source;
  if (context.mode==="examples") return text("ex_"+r.key);
  if (context.mode!=="live") return text(context.detail.trace.source === "history" ? "olderWindow" : "importTitle");
  return (showNames && r.title) || text("thread")+" "+r.key;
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
  if (f.queued && ["new_turn","new_input"].includes(f.receipt)) return ["both_"+f.receipt,"both"];
  if (f.queued || f.receipt === "pending") return ["r_pending","queued"];
  if (f.receipt === "unconfirmed") return ["r_unconfirmed","unconfirmed"];
  if (["quota","error","interrupted","goal"].includes(f.state)) {
    return ["title_"+f.state, f.state];
  }
  if (f.receipt !== "none") return ["r_"+f.receipt, f.receipt];
  return ["title_"+f.state, f.state === "quiet" && f.waiting_after_reconnect ? "quietLink" : f.state];
}

const colorScheme = matchMedia("(prefers-color-scheme: dark)");
const drawer = matchMedia("(max-width: 880px)");
let zoom = 1, oldest = false, speed = 1;
function syncTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  label($("theme"),null,dark ? "sun" : "moon");
  hint($("theme"),dark ? "light" : "dark");
}
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  syncTheme();
}
function syncOrder() {
  hint($("order"),oldest?"oldest":"newest");
  label($("order"),oldest ? "oldest" : "newest",oldest ? "up" : "down");
}
function setZoom(n) {
  zoom = Math.max(1,Math.min(n,16));
  renderGraph();
}
function renderGraph() {
  if (!view?.detail || onBoard) return;
  const {trace, frames} = view.detail;
  const limit = trace.until > 0 ? Math.max(1, 2**Math.min(4,Math.floor(Math.log2(trace.until)))) : 1;
  zoom = Math.min(limit, zoom);
  $("tip").hidden = true;
  $("fit").textContent = zoom+"×";
  $("less").disabled = $("fit").disabled = zoom === 1;
  $("more").disabled = zoom === limit;
  drawGraph($("graph"),trace,frames,cursor,jump,text,format,zoom,$("tip"),anchor);
}
function refreshChrome() {
  syncTheme();
  syncOrder();
  label($("closeRail"),null,drawer.matches ? "x" : "fold");
  hint($("closeRail"),drawer.matches ? "close" : "collapse");
}
function tone(f) {
  return uncertain(f) ? "gold" : severity(f.state);
}
function caseIcon(r) {
  const examples = {retry:"rewind", silence:"pulse", blocked:"queue", approval:"shield",
    vanished:"help", limit:"gauge", "same-turn":"chat"};
  return isDemo() ? examples[r.key] : isLive() ? "chat" : "file";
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
  $("live").hidden = offline || demoOnly;
  $("examples").hidden = offline && !isDemo();
  document.querySelector(".modes").hidden = offline || demoOnly;
  document.querySelector(".modes").setAttribute("aria-label",text("source"));
  $("library").replaceChildren(text(live ? "sessions" : isDemo() ? "scenarios" : isBatch() ? "batchTitle" : "imports"),
                             el("small","count",view.rows.length));
  $("names").hidden = !live;
  label($("names"),null,showNames ? "hide" : "eye");
  hint($("names"),showNames ? "hide" : "names");
  $("search").placeholder = text(live ? "filter" : isBatch()?"batchSearch":"searchDemo");
  $("search").setAttribute("aria-label",$("search").placeholder);
  $("search").parentElement.hidden = !isLibrary();
  $("filters").replaceChildren();
  if (live) {
    for (const key of ["all","attention","unreadRows","marked"]) {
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
  const rows = view.rows.slice().sort((a,b)=>Number(followed(b))-Number(followed(a)));
  for (const r of rows) {
    const f = r.final;
    if (filter === "attention" && !isReview(r)) continue;
    if (filter === "unreadRows" && !unreadFor(r)) continue;
    if (filter === "marked" && !r.marked) continue;
    const status = statusKey(f);
    if (!(title(r)+" "+text(status)).toLowerCase().includes(q)) continue;
    const n = button("thread",null,null,() => {
      closeRail();
      if (isLibrary()) openSession(r.key);
      else jump(last());
    });
    n.dataset.key = r.key;
    n.setAttribute("aria-current", r.key === view.selected);
    const glyph = el("i","glyph");
    glyph.append(icon(caseIcon(r)));
    const copy = el("div","thread-copy");
    const name = el("strong","",title(r));
    name.title = title(r);
    const meta = el("div","thread-meta");
    const stamp = live ? localTime(r.updated) : isLibrary() ? rowTime(r,f.t) : "";
    meta.append(el("i","status-dot "+tone(f)),el("span","",text(status)),el("time","",stamp));
    copy.append(name,meta);
    n.append(glyph,copy);
    if (unreadFor(r)) n.append(unreadBadge(r));
    if (r.marked) n.append(icon("pin"));
    if (followed(r)) n.append(icon("star"));
    items.push(n);
  }
  list.replaceChildren(...items);
  if (!items.length && view.rows.length) {
    const empty = el("div","no-results",text(isDemo() ? "noCases" : "noMatch"));
    empty.append(button("flat","clearSearch",null,()=>{
      $("search").value="";
      filter="all";
      renderRail();
      $("search").focus();
    }));
    list.append(empty);
  }
  list.scrollTop = oldScroll;
  if (focused) items.find(n=>n.dataset.key===focused)?.focus({preventScroll:true});
  $("poll").hidden = !live;
  $("pollText").textContent = text(paused ? "paused" : "auto");
  $("poll").classList.toggle("paused",paused);
  label($("pause"),null,paused ? "play" : "pause");
  hint($("pause"),paused ? "resume" : "pause");
}

function render() {
  renderRail();
  if (!view.detail) onBoard = false;
  overviewChrome();
  renderDesk();
  $("empty").hidden = !!view.detail;
  $("detail").hidden = onBoard || !view.detail;
  $("save").hidden = onBoard || !view.detail;
  $("health").hidden = !isLive();
  $("maskTitles").hidden = !showNames || onBoard || !view.detail;
  $("movedNotice").hidden = !needsSelection || !isLive() || !onBoard || !!finder;
  if (onBoard || !view.detail) $("mark").disabled = true;
  if (onBoard) return;
  if (!view.detail) {
    label($("source"),"actual","radio");
    $("heading").textContent = $("heading").title = text("sessions");
    $("emptyTitle").textContent = text(view.problem ? "unavailable" : "emptyTitle");
    $("emptyBody").textContent = text(view.problem ? "unavailableText" : "emptyBody");
    return;
  }
  const r = row();
  const localReview = !isLive() && r.key === "recent";
  const origin = isLive() ? "actual" : isDemo() ? "sim" : localReview ? "reviewMode" : isBatch() ? "batchTitle" : "imported";
  $("recent").hidden = !isLive();
  $("returnLive").hidden = !finder && (isLibrary() || (offline && bundled.mode==="replay" && !view.imported));
  label($("returnLive"),returnKey(),finder || offline ? "back" : demoOnly ? "stack" : "radio");
  label($("source"),origin,isLive() ? "radio" : isDemo() ? "stack" : "file");
  if (localReview) $("source").append(el("span","",localTime(r.captured)));
  $("heading").textContent = $("heading").title = finder ? title(finder.parent.rows.find(x=>x.key===finder.key),finder.parent) : title(r);
  $("mark").hidden = !isLive();
  label($("mark"),r.marked ? "clear" : "mark", r.marked ? "x" : "pin");
  $("mark").classList.toggle("marked",!!r.marked);
  $("mark").title = text(r.marked ? "clear" : "markHint");
  renderFrame();
}

function reviewGap(trace) {
  return trace.source==="history" && trace.events.some(e=>e[1]==="gap");
}
function renderFrame() {
  const {trace, frames} = view.detail;
  const f = frames[cursor], r = row();
  const [headline, advice] = describe(f);
  const limited = r.missing?.length;
  const past = cursor < last();
  const warning = reviewGap(trace) ? "partialHistory" : view.problem === "moved" ? "moved" : limited ? "partial" :
    isLive() && r.marked && f.state === "incomplete" ? "remaining" :
    isLive() && paused ? "pollHint" : null;
  const missing = {queue:text("queue"),goals:text("goal"),history:text("phase")};
  const note = $("notice");
  note.hidden = !warning;
  note.textContent = warning ? text(warning)+(warning === "partial" ?
    " · "+r.missing.map(s=>missing[s]).join(" / ") : "") : "";
  $("timeNote").hidden = !past;
  $("timeNote").textContent = text("activeView");
  $("timeNote").title = text("past");
  const review = trace.source === "history";
  const verdict = frameLabel(f);
  const tip = text("why_"+advice);
  if ($("result").textContent !== verdict) $("result").textContent = verdict;
  if ($("recommendation").textContent !== tip) $("recommendation").textContent = tip;
  const sign = uncertain(f) ? "help" : f.state === "running" ? "signal" :
    f.state === "quiet" ? "wait" : f.state === "history" ? "clockback" : stateIcon(f.state);
  $("signature").className = tone(f);
  $("signature").replaceChildren(icon(sign));
  $("state").className = "badge "+severity(f.state);
  const quiet = f.state === "quiet" && f.silence !== null;
  const summary = quiet ? text("quietFor")+" "+duration(f.silence) : text("st_"+f.state);
  $("state").replaceChildren(el("i","status-dot"),summary);
  // The badge should add context, not repeat the headline.
  $("state").hidden = uncertain(f) || (!quiet && (headline === "title_"+f.state || f.state === "queued"));
  $("timelineTitle").textContent = text(trace.clock === "steps" ? "stepAxis" : "timeline");
  const comparing = anchor!==null;
  if (isLive()) {
    $("pollText").textContent = text(comparing ? "compareHeld" : paused ? "paused" : past ? "pastPoll" : "auto");
    $("poll").classList.toggle("paused",paused || past || comparing);
    $("pause").disabled = $("refresh").disabled = comparing;
  }
  renderGraph();
  renderComparison();
  $("position").replaceChildren(el("b","",format(f.t)), el("span","","/"), el("span","total",format(trace.until)));
  $("position").classList.toggle("long",format(trace.until).length > 6);
  $("scrub").max = last();
  $("scrub").value = cursor;
  $("scrub").disabled = !last();
  $("scrub").style.setProperty("--played",(last() ? 100*cursor/last() : 0)+"%");
  $("scrub").setAttribute("aria-valuetext",format(f.t)+" "+text("ev_"+f.kind));
  $("prev").disabled = cursor === 0;
  $("next").disabled = $("latest").disabled = !past;
  $("play").disabled = $("speed").disabled = !last();
  const disconnected = !$("connection").hidden;
  $("mark").disabled = disconnected || comparing || needsSelection || (!r.marked && (!!limited || paused || past));
  $("recent").disabled = disconnected;
  $("star").disabled = isLive() && (past || paused || disconnected || comparing);
  const bits = review ? [["inputCount",f.inputs],["turnCount",f.turns]] : [
    ["checkpoint", text("r_"+f.receipt)],
    ["phase",text(f.phase === "running" ? "phaseRunning" : "st_"+f.phase)],
    ["queue",f.queued ? text("yes") : text("noneSeen")],
  ];
  if (f.network) bits.push(["linkState",text("ev_"+f.network)]);
  if (f.silence !== null && f.phase === "running") bits.push(["elapsed",duration(f.silence)]);
  if (f.goal) bits.push(["goal",text("yes")]);
  if (trace.clock === "steps") bits.push(["source",text("untimed")]);
  $("stamp").textContent = format(f.t);
  $("facts").replaceChildren();
  for (const [key,value] of bits) {
    const term = el("dt","",text(key));
    const val = el("dd",key,String(value));
    if (key === "checkpoint" && f.receipt !== "none") val.classList.add(tone(f));
    $("facts").append(term,val);
  }
  const context = review ? (r.captured ? finder?.window.page ? "earlierNote" : "localReviewNote" : finder?"previewWindow":"reviewNote") : trace.source === "example" ?
    "sampleHint" : isLive() && !r.marked ? "markHint" : "dataTerms";
  const tail = trace.events.some(e=>e[1]==="tail");
  const limits = isLive() && !r.marked ? " "+text("dataTerms") : "";
  $("context").textContent = (tail ? text("tail")+" " : "") + text(context) + limits;
  renderLog();
}

const eventIcons = {
  mark:"pin", disconnect:"offline", reconnect:"link", queued:"queue", cleared:"queue",
  end:"ok", conflict:"alert", input:"receipt", snapshot:"capture", approval:"shield",
  tool:"terminal", tool_end:"terminal", edit:"file", question:"help", gap:"alert",
  turn:"turns", quota:"gauge", error:"alert", assistant:"chat", window:"clockback",
};
function eventRow(f, i, trace, captured) {
  const n = button("event",null,null,() => jump(i));
  const stamp = eventStamp(f,trace,captured);
  const mark = el("i","log-icon "+signalLane(f.kind));
  mark.append(icon(eventIcons[f.kind] || "pulse"));
  n.append(el("time","",stamp),mark,el("span","",text("ev_"+f.kind)));
  if (f.state !== "history") {
    const status = el("small",severity(f.state));
    status.append(el("i","status-dot"),text("st_"+f.state));
    n.append(status);
  }
  return n;
}

let logCache;
function keyEvent(frames,i) {
  if (i===0 || i===frames.length-1) return true;
  const f=frames[i], prev=frames[i-1];
  if (!["activity","assistant","tool","tool_end","edit"].includes(f.kind)) return true;
  return ["state","phase","receipt","waiting_after_reconnect"].some(k=>f[k]!==prev[k]);
}
function stepIndex(dir) {
  let i=cursor+dir;
  if (onlyKey) while (i>0 && i<last() && !keyEvent(view.detail.frames,i)) i+=dir;
  return i;
}
function renderLog() {
  const {frames,trace} = view.detail;
  $("moments").setAttribute("aria-pressed",onlyKey);
  const ledger = $("ledger");
  const focus = ledger.contains(document.activeElement);
  if (frames !== logCache?.frames || logCache.lang !== lang || logCache.oldest !== oldest) {
    const oldScroll = ledger.scrollTop;
    const captured = row().captured;
    const nodes = frames.map((f,i)=>eventRow(f,i,trace,captured));
    logCache = {frames,lang,oldest,nodes};
    ledger.replaceChildren(...(oldest ? nodes : [...nodes].reverse()));
    ledger.scrollTop = oldScroll;
  }
  // During playback only update rows crossed by the cursor.
  const {nodes,previous} = logCache;
  const low = previous === undefined ? 0 : Math.min(previous,cursor);
  const high = previous === undefined ? last() : Math.max(previous,cursor);
  for (let i=low; i<=high; i++) {
    nodes[i].setAttribute("aria-current",i===cursor);
    nodes[i].classList.toggle("future",i>cursor);
  }
  logCache.previous = cursor;
  updateLedger(nodes,frames);
  const active = nodes[cursor];
  if (active.hidden) return;
  if (focus) active.focus({preventScroll:true});
  const d = active.getBoundingClientRect().top - ledger.getBoundingClientRect().top;
  if (d < -1 || d + active.offsetHeight > ledger.clientHeight+1) {
    ledger.scrollTop += d - (ledger.clientHeight - active.offsetHeight)/2;
  }
}

function stop() {
  clearInterval(playing);
  playing = null;
  label($("play"),null,"play");
  hint($("play"),"play");
}
function jump(index, keepPlaying=false) {
  if (!view?.detail || onBoard) return;
  if (!keepPlaying) stop();
  cursor = Math.max(0,Math.min(last(),index));
  renderFrame();
}
function play() {
  if (!last()) return;
  if (playing) return stop();
  if (cursor === last()) jump(0);
  label($("play"),null,"pause");
  hint($("play"),"stop");
  playing = setInterval(() => {
    jump(stepIndex(1),true);
    if (cursor === last()) stop();
  },900/speed);
}
function submit(url, request) {
  return fetch(url, {
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(request),signal:AbortSignal.timeout(8000)
  });
}
function connectionLost(request,screen) {
  // A write may already have reached the server. Retry only the read.
  const write=["mark","clear","follow","unfollow"].includes(request.op);
  retryRead=write ? {mode:"live",selected:onBoard ? view?.selected : request.selected} :
    {op:request.op,mode:request.mode,selected:request.selected,screen};
  if (retryRead.mode===view?.mode) delete retryRead.mode;
  $("connection").hidden = false;
  $("mark").disabled = $("star").disabled = true;
  $("recent").disabled = $("findSend").disabled = true;
  if (onBoard && view) {
    overviewChrome();
    renderDesk();
  }
}
async function load(changes={}, auto=false) {
  if (busy) {
    if (!auto && !["mark","clear","follow","unfollow"].includes(changes.op)) pending = {changes,from:view?.mode};
    else if (!auto) toast("actionError");
    return;
  }
  if (view?.mode === "replay" && !changes.mode && !changes.localDetail && !changes.localBatch) return;
  const {screen,at,study,localDetail,localBatch,...fields} = changes;
  const version=namesVersion;
  const refreshing=screen==="find" && finder;
  const originalVisit=refreshing?.visit;
  const failed=()=>{
    // The snapshot can still be browsed locally. A retry in its cached
    // detail would target the wrong mode. Keep it with the range picker.
    if (refreshing) refreshing.error="pageError";
    else connectionLost(request,screen);
  };
  const stale=()=>refreshing && (refreshing!==finder || !onBoard || originalVisit!==refreshing.visit);
  if (refreshing) {
    refreshing.loading=true;
    historyNavigation();
  }
  const request = {op:"load",names:showNames,...fields};
  if (!request.mode && view && request.op !== "replay") request.mode = view.mode;
  if (request.selected === undefined && request.mode === view?.mode)
    request.selected=view?.selected ?? (request.mode==="live" ? previousLive : undefined);
  if (request.mode !== "live" && request.mode !== undefined) request.names=false;
  if (request.op === "recent") request.names = false;
  busy = true;
  if (screen==="find") {
    $("findSend").disabled=true;
    label($("findSend"),"looking","wait");
  }
  if (!auto) stop();
  try {
    let data;
    if (localDetail) {
      data = {mode:"replay",selected:"import",detail:localDetail,imported:true,
        rows:[{key:"import",final:localDetail.frames.at(-1),events:localDetail.trace.events}]};
    } else if (localBatch || (request.mode==="batch" && isBatch())) {
      if (localBatch) {
        dropChecks("batch");
        starredBatch.clear();
      }
      data=batchView(localBatch || view.details,localBatch ? null : request.selected);
    } else if (offline) {
      const selected = bundled.details[request.selected] ? request.selected : bundled.rows[0].key;
      data = {mode:bundled.mode, rows:bundled.rows.map(r=>({...r,events:bundled.details[r.key].trace.events})),
              selected, detail:bundled.details[selected]};
      if (screen==="find") data.window=bundled.window;
    } else {
      const response = await submit("/api", request);
      if (stale()) return;
      if (response.status>=500) {
        failed();
        return;
      }
      if (!response.ok) {
        if (refreshing) failed();
        else toast(screen==="find" ? "failedFind" : "actionError");
        return;
      }
      data = await response.json();
      if (stale()) return;
    }
    if (auto && (paused || playing || finder || anchor!==null || $("dialog").open ||
        cursor !== (view?.detail ? last() : 0))) return;
    $("connection").hidden = true;
    retryRead = undefined;
    const modeChanged = data.mode !== view?.mode || !!localBatch || !!localDetail;
    if (modeChanged || changes.mode || screen) {
      if ($("dialog").open) $("dialog").close();
      $("modalBody").replaceChildren();
    }
    if (modeChanged || changes.mode || screen==="find") desk=null;
    if (modeChanged && isBatch() && !localBatch) {
      dropChecks("batch");
      starredBatch.clear();
    }
    const wasBoard = onBoard;
    let moved=false;
    const fromFinder = !!finder;
    // A response from before a user hid titles may still be in flight.
    if (data.mode==="live") {
      if (modeChanged || !showNames) for (const r of data.rows) r.title="";
      else if (version!==namesVersion) {
        const current=new Map(view.rows.map(r=>[r.key,r.title]));
        for (const r of data.rows) r.title=current.get(r.key) || "";
      }
    }
    recordChanges(data);
    finder = null;
    if (modeChanged || changes.mode || screen==="find") resetBoard();
    if (screen==="find" && data.window && data.rows.length) {
      finder={window:data.window,parent:data,slot:null,visit:0,pages:new Map([[0,data.window]])};
      delete data.window;
      scope="matched";
      onBoard=true;
    } else if (localBatch) onBoard=true;
    else if (screen==="detail" || data.mode==="replay") onBoard=false;
    else if (modeChanged || changes.mode) onBoard=!changes.selected && data.rows.length>1;
    if (data.mode==="live") {
      // A transient outage is not evidence that the previous choice left.
      if (data.problem==="unavailable") {
        restoreBoard = restoreBoard || wasBoard;
        if (request.selected) previousLive=request.selected;
      } else {
        const lostPreview=desk?.selected && !data.rows.some(r=>r.key===desk.selected);
        if (data.problem==="moved" || (request.selected && data.selected!==request.selected) || lostPreview) {
          // A disappearing row must never move a pending check to its neighbour.
          moved=needsSelection=true;
          desk=null;
          resetBoard();
        } else if (screen==="detail" && request.selected) needsSelection=false;
        const firstChoices=isLive() && !view.detail && !request.selected && data.rows.length>1;
        if (firstChoices || needsSelection || (restoreBoard && screen!=="detail")) onBoard=true;
        restoreBoard=false;
        previousLive=needsSelection ? undefined : data.selected;
      }
    }
    if (screen==="detail" && request.selected && !onBoard && data.detail && data.selected===request.selected) {
      changesLog.forEach(c=>{if(data.mode==="live" && c.key===request.selected) c.seen=true;});
    }
    if (modeChanged) {
      if (!view && data.mode === "examples") demoOnly = true;
      filter = "all";
      $("search").value = "";
      namesVersion++;
      showNames = false;
      paused = false;
    }
    const changed = modeChanged || data.selected !== view?.selected || wasBoard !== onBoard || fromFinder;
    view = data;
    cursor = view.detail ? last() : 0;
    if (offline && !localDetail && !finder && data.mode==="replay" && bundled.position) {
      cursor=bundled.position[0];
    }
    if (screen==="detail" && desk && data.selected===request.selected) desk.selected=data.selected;
    if (at && data.selected === request.selected && view.detail) {
      const match=view.detail.frames[at.i];
      if (match?.kind===at.kind && match.t===at.t) cursor=at.i;
    }
    if (changed || localDetail || changes.mode || screen==="detail" || screen==="find") {
      resetInspection();
      if (study && data.mode==="examples" && data.selected==="retry") studyRetry();
      if (offline && !localDetail && data.mode==="replay" && bundled.position?.length===2) {
        anchor=bundled.position[1];
        rangeFocused=true;
      }
      onlyKey = false;
      zoom = 1;
      if (!wasBoard || !onBoard || modeChanged) $("main").scrollTop = 0;
      $("ledger").scrollTop = 0;
    }
    render();
    if (moved && !$("movedNotice").hidden) $("movedNotice").focus();
    if (screen==="detail" && wasBoard && !onBoard && view.detail) $("overview").focus({preventScroll:true});
    if (screen==="find" && finder) $("boardTitle").focus({preventScroll:true});
    if (localBatch) $("boardTitle").focus({preventScroll:true});
    if (["follow","unfollow"].includes(request.op)) {
      const starred=request.op==="follow";
      const confirmed = row()?.key === request.selected && row()?.followed===starred;
      toast(confirmed ? starred ? "starredHere" : "unstarred" : "actionError");
    }
    if (request.op === "mark" || request.op === "clear") {
      const marked = request.op === "mark";
      const confirmed = row()?.key === request.selected && row()?.marked === marked;
      toast(confirmed ? (marked ? "markOK" : "cleared") : "actionError");
    }
  } catch (err) {
    if (!stale()) failed();
    if (!(err instanceof TypeError || err.name === "TimeoutError")) throw err;
  } finally {
    busy = false;
    if (refreshing && refreshing===finder) {
      refreshing.loading=false;
      if (onBoard) historyNavigation();
    }
    if (screen==="find") {
      label($("findSend"),"findSend","clockback");
      $("findSend").disabled=!$("connection").hidden;
    }
    if (pending) {
      const next = pending;
      pending = null;
      // A row number belongs to its source. Never turn a delayed click
      // in a local collection into a request for a live session.
      const cmd=next.changes;
      if (next.from===view?.mode || cmd.mode || cmd.localDetail || cmd.localBatch) load(cmd);
    }
  }
}

function modal(titleKey) {
  stop();
  $("dialog").dataset.panel=titleKey;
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
function copyButton(markdown,body,key) {
  return button("", key, "copy", async () => {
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
  });
}
function exportTrace() {
  const {trace} = view.detail;
  const report = JSON.stringify(trace,null,2);
  const markdown = issueSummary();
  const body = modal("export");
  body.append(el("p","",text("privacy")),el("p","fine",text("exportAll")));
  const summary=el("pre","",markdown);
  summary.id="summaryText";
  summary.tabIndex=0;
  const preview = el("details");
  preview.append(el("summary","",text("preview")),el("pre","",report));
  const actions = el("div","actions");
  actions.append(copyButton(markdown,body,"summary"));
  actions.append(button("","saveMarkdown","file",()=>
    saveFile(new Blob([markdown+"\n"],{type:"text/markdown;charset=utf-8"}),"observation.turnsignal.md")
  ));
  const position=anchor===null ? [cursor] : [cursor,anchor];
  if (!offline || writeOffline) actions.append(button("", "downloadHtml", "file", async e => {
    const control=e.currentTarget;
    control.disabled=true;
    try {
      let blob;
      if (offline) blob=await writeOffline(trace,position);
      else {
        const response=await submit("/viewer",{trace,position});
        if (!response.ok) throw new Error();
        blob=await response.blob();
      }
      if (control.isConnected && $("dialog").open) saveFile(blob,"observation.turnsignal.html");
    } catch {
      if (control.isConnected) {
        control.disabled=false;
        body.append(el("p","fine",text("saveError")));
      }
    }
  }));
  actions.append(button("primary","download","export",() =>
    saveFile(new Blob([report+"\n"], {type:"application/json"}),"observation.turnsignal.json")
  ));
  body.append(summary,preview,actions);
}
function setRail(open, moveFocus=true) {
  const mobile = drawer.matches;
  const overlay = mobile && open;
  document.body.classList.toggle("rail-closed",!mobile && !open);
  $("rail").classList.toggle("visible",overlay);
  $("rail").inert = !open;
  $("cover").hidden = !overlay;
  $("workspace").inert = overlay;
  $("browse").setAttribute("aria-expanded",open);
  if (moveFocus) {
    if (open) {
      ($("search").parentElement.hidden ? $("closeRail") : $("search")).focus();
    } else {
      $("browse").focus({preventScroll:true});
    }
  }
}
function closeRail() {
  if (drawer.matches && $("rail").classList.contains("visible")) setRail(false);
}
drawer.addEventListener("change",()=>{
  setRail(!drawer.matches,false);
  refreshChrome();
});
setTheme(colorScheme.matches);
colorScheme.addEventListener("change",e=>{
  if (!document.documentElement.hasAttribute("data-manual")) setTheme(e.matches);
});
$("theme").onclick = () => {
  document.documentElement.dataset.manual = "";
  setTheme(document.documentElement.dataset.theme !== "dark");
};
$("order").onclick = () => {
  oldest = !oldest;
  syncOrder();
  renderLog();
};
$("less").onclick = () => setZoom(zoom/2);
$("more").onclick = () => setZoom(zoom*2);
$("fit").onclick = () => setZoom(1);
$("speed").onclick = () => {
  speed = speed === 1 ? 2 : speed === 2 ? .5 : 1;
  $("speed").textContent = speed+"×";
  if (playing) {
    stop();
    play();
  }
};


$("live").onclick = () => load({mode:"live"});
$("overview").onclick = toggleBoard;
$("findSend").onclick = startFind;
$("exitFind").onclick = exitFind;
$("inbox").onclick = inboxPanel;
$("resetWindow").onclick = () => { finder.slot=null;scope="matched";boardRows(); };
$("boardSearch").oninput = filterRows;
$("boardSort").onclick = () => {prioritized=!prioritized;filterRows();};
$("moments").onclick = () => { onlyKey=!onlyKey;stop();renderLog(); };
$("titles").onclick = () => $("names").click();
$("hold").onclick = () => $("pause").click();
$("rescan").onclick = () => $("refresh").click();
$("recent").onclick = () => load({op:"recent",selected:row().key});
$("examples").onclick = $("tryDemo").onclick = () => load({mode:"examples"});
$("browse").onclick = () => setRail(true);
$("closeRail").onclick = $("cover").onclick = () => setRail(false);
$("prev").onclick = () => jump(stepIndex(-1));
$("next").onclick = () => jump(stepIndex(1));
$("latest").onclick = () => jump(last());
$("scrub").oninput = e => jump(Number(e.target.value));
$("play").onclick = play;
$("open").onclick = () => $("file").click();
$("save").onclick = exportTrace;
$("close").onclick = () => $("dialog").close();
$("dialog").onclose = () => { if (!$("dialog").open) $("modalBody").replaceChildren(); };
$("help").onclick = () => {
  const body = modal("help");
  const paragraphs = offline ? ["offlineHelp","help2","stepPlayback"] :
    demoOnly ? ["help2","stepPlayback","help4"] : ["help5","help1","help2","help3","stepPlayback"];
  if (isLive()) paragraphs.unshift("signalsHelp");
  if (isLive() || isDemo()) paragraphs.unshift("findHelp");
  if (isLibrary()) paragraphs.unshift("deskHelp");
  paragraphs.push("comparisonHelp","keyHelp","batchHelp");
  for (const k of paragraphs) body.append(el("p","",text(k)));
  const keys = el("dl","shortcuts");
  const bindings = [["keyStep","←","→"],["keyBounds","Home","End"],["keyPlay","Space"],["keyZoom","+","−","0"]];
  bindings.unshift(["quick","Ctrl / ⌘","K"]);
  bindings.push(["keyMoments","M"],["compare","C"]);
  if (isDemo() || isLive()) bindings.push(["keyFindSend","F"]);
  if (isLibrary()) bindings.push(["keyOverview","O"],["keyFind","/"]);
  if (isLibrary()) bindings.push(["deskTitle","I"],["changeCheck","J","K"],["checkKey","E"]);
  if (isLive()) bindings.push(["keyUnread","U"]);
  body.append(el("h3","",text("keys")), keys);
  for (const [name,...items] of bindings) {
    const terms = el("dd");
    for (const key of items) terms.append(el("kbd","",key));
    keys.append(el("dt","",text(name)),terms);
  }
};
$("retry").onclick = () => load(retryRead);
$("refresh").onclick = () => load();
$("pause").onclick = () => {
  paused = !paused;
  if (!paused) load();
  render();
};
$("mark").onclick = () => load({op:row().marked?"clear":"mark"});
$("search").oninput = () => renderRail();
$("language").onclick = () => {
  lang=1-lang;
  translate();
  refreshChrome();
  stop();
  if (view) render();
};
document.addEventListener("keydown",e => {
  if ($("dialog").open || e.altKey || e.isComposing) return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase()==="k" && !e.shiftKey && view) {
      e.preventDefault();
      openPalette();
    }
    return;
  }
  if (e.key === "Escape") {
    if (e.target.matches("input") && e.target.value) return;
    if (!$("cover").hidden) closeRail();
    else if (desk && onBoard) leaveDesk();
    else if (desk) toggleBoard();
    else if (onBoard && finder) exitFind();
    else if (!onBoard && finder) toggleBoard();
    return;
  }
  if (e.target.matches("input,textarea,select")) return;
  if (e.key === "/" && !$("search").parentElement.hidden && !(desk && onBoard)) {
    e.preventDefault();
    if (onBoard) $("boardSearch").focus();
    else setRail(true);
    return;
  }
  if (!view?.detail || !$("cover").hidden) return;
  const key=e.key.toLowerCase();
  if (!e.repeat && key==="o") return desk && onBoard ? leaveDesk() : toggleBoard();
  if (!e.repeat && key==="i" && isLibrary() && !finder)
    return desk ? onBoard ? leaveDesk() : toggleBoard() : showDesk();
  if (desk && onBoard) {
    if (key==="j" || key==="k") return moveCheck(key==="j" ? 1 : -1);
    const focused=e.target.closest(".check-item");
    const checkNow=key==="e" && desk.group==="pendingChecks";
    const openNow=e.key==="Enter" && !e.target.closest("button:not(.check-item)");
    if ((checkNow || openNow) && !e.repeat) {
      // Tab can focus a different row without clicking or changing preview.
      if (focused && focused.dataset.key!==desk.selected) chooseCheck(focused.dataset.key);
      if (checkNow) return decideCheck("doneChecks");
      e.preventDefault();
      if (!$("checkGo").disabled) openCheck();
      return;
    }
  }
  if (!e.repeat && key==="f") return startFind();
  if (!e.repeat && key==="u" && isLive() && !finder) return openChange(changesLog.find(c=>!c.seen && view.rows.some(r=>r.key===c.key)));
  if (onBoard) return;
  if (!e.repeat && key==="c") return $("compare").click();
  if (!e.repeat && key==="m") return $("moments").click();
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault();
    jump(stepIndex(e.key==="ArrowLeft"?-1:1));
  } else if (e.key === "Home" || e.key === "End") {
    e.preventDefault();
    jump(e.key === "Home" ? 0 : last());
  } else if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "0") {
    e.preventDefault();
    setZoom(e.key === "0" ? 1 : zoom*(e.key === "-" ? .5 : 2));
  } else if (e.code === "Space" && !e.target.closest("button") && last()) {
    e.preventDefault();
    if (!e.repeat) play();
  }
});
document.addEventListener("dragover",e => {
  e.preventDefault();
  if (!$("dialog").open) $("drop").hidden=false;
});
document.addEventListener("dragleave",e => {if (!e.relatedTarget) $("drop").hidden=true;});
document.addEventListener("drop",e=>{
  e.preventDefault();$("drop").hidden=true;
  if (!$("dialog").open) openFiles(e.dataTransfer.files);
});
bindReview();
bindCommands();
bindDesk();
bindLibrary();
new ResizeObserver(renderGraph).observe($("graph"));
translate();
refreshChrome();
setRail(!drawer.matches,false);
load();
if (!offline) setInterval(()=>{
  if (isLive() && !finder && anchor===null && !paused && !playing && !$("dialog").open &&
      (!view.detail || cursor===last())) load({},true);
},4000);
