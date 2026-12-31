"use strict";

// All keys here are temporary viewer numbers or public example slugs.
// Nothing in the overview or the change list is persisted in the browser.
let onBoard = false, finder = null, scope = "all", prioritized = false;
const starredExamples = new Set(), starredBatch = new Set();
const changesLog = [];
let lastLive = new Map();
const choice = () => document.activeElement?.closest("#scopes button, #sessions button, #buckets button");
const followed = r => isDemo() ? starredExamples.has(r.key) : isBatch() ? starredBatch.has(r.key) : !!r.followed;
const starLabel = r => followed(r) ? (isDemo()?"unfollowCase":"unfollow") : (isDemo()?"followCase":"follow");
const positionAt = t => finder.window.captured == null ? duration(t) :
  new Date((finder.window.captured - 300 + t)*1000).toTimeString().slice(0,8);

function statusKey(f) {
  if (uncertain(f)) return "r_unconfirmed";
  return f.state === "unknown" ? "freshUnknown" : "st_"+f.state;
}
function isReview(r) {
  return (r.final.state !== "unknown" && needsReview(r)) || uncertain(r.final);
}
function priority(r) {
  const f = r.final;
  if (["conflict","error","approval","question","quota"].includes(f.state)) return 0;
  if (uncertain(f) || f.queued) return 1;
  if (isReview(r)) return 2;
  if (f.state === "running") return 3;
  return 4;
}

function setStar(button, r) {
  label(button,null,"star");
  button.disabled = isLive() && (paused || !$("connection").hidden);
  button.setAttribute("aria-pressed",followed(r));
  button.title = text(starLabel(r));
  button.setAttribute("aria-label",button.title+" · "+title(r));
  button.onclick = () => {
    if (isDemo() || isBatch()) {
      const stars=isDemo() ? starredExamples : starredBatch;
      if (followed(r)) stars.delete(r.key);
      else stars.add(r.key);
      render();
      toast(followed(r) ? "starredDemo" : "unstarred");
    } else if (isLive()) {
      load({op:followed(r)?"unfollow":"follow",selected:r.key});
    }
  };
}

// Track actual state transitions, never the ticking clock, a session title,
// the focus selection, or our own checkpoint/follow toggles.
function recordChanges(data) {
  if (data.mode!=="live" || data.problem==="unavailable") return;
  const next = new Map();
  for (const r of data.rows) {
    const f=r.final;
    const current={status:statusKey(f),receipt:f.receipt,queue:r.queue,marked:r.marked,
      turn:r.turnRev,input:r.inputRev,phase:f.phase};
    next.set(r.key,current);
    const before=lastLive.get(r.key);
    let change=null;
    if (before && before.marked===current.marked) {
      if (before.status!==current.status) change=[before.status,current.status];
      else if (before.receipt!==current.receipt && ["new_turn","new_input","unconfirmed"].includes(f.receipt))
        change=["r_"+before.receipt,"r_"+f.receipt];
      else if (current.turn>before.turn) change=[before.status,"newTurnSeen"];
      else if (current.input>before.input) change=[before.status,"newInputSeen"];
      else if (before.queue!=null && current.queue!=null && current.queue!==before.queue)
        change=[before.queue,current.queue];
      else if (before.phase!==f.phase) change=["st_"+before.phase,"st_"+f.phase];
    }
    if (change) changesLog.unshift({key:r.key,from:change[0],to:change[1],at:Date.now(),seen:false});
    recordCheck(r,!!change);
  }
  dropChecks("live",new Set(next.keys()));
  lastLive = next;
  changesLog.splice(40);
}
function syncInbox() {
  const n = changesLog.filter(c=>!c.seen).length;
  const visible = isLive() && !finder;
  $("inbox").hidden = !visible;
  document.title = (visible && n ? "("+n+") " : "")+"Turn Signal for Codex";
  if (!visible) return;
  label($("inbox"),null,"bell");
  if (n) $("inbox").append(el("small","unread",n));
  const caption = text("inbox")+(n ? " · "+text("unread")+" "+n+" (U)" : "");
  $("inbox").title=caption;
  $("inbox").setAttribute("aria-label",caption);
}
function openChange(change) {
  if (!change || !isLive()) return;
  if ($("dialog").open) $("dialog").close();
  if (!view.rows.some(r=>r.key===change.key)) return toast("leftList");
  openSession(change.key);
}
function inboxPanel() {
  const body = modal("inbox");
  body.append(el("p","fine",text(changesLog.length ? "inboxNote" : "noChanges")));
  if (!changesLog.length) return;
  const allRead = button("flat","readAll","ok",()=>{
    changesLog.forEach(c=>{c.seen=true;});
    body.querySelectorAll(".unseen").forEach(n=>n.classList.remove("unseen"));
    allRead.disabled = true;
    stats.hidden=true;
    render();
  });
  allRead.disabled = changesLog.every(c=>c.seen);
  const changeText = k => typeof k==="number" ? text("queueCount")+" "+k : text(k);
  const tools=el("div","inbox-tools");
  const pending=changesLog.filter(c=>!c.seen && view.rows.some(r=>r.key===c.key));
  const count=new Set(pending.map(c=>c.key)).size;
  if (view.detail) tools.append(button("","deskTitle","checklist",()=>{
    $("dialog").close();
    showDesk();
  }));
  tools.append(allRead);
  const stats=el("p","inbox-stats",lang ? count+" 个会话有 "+pending.length+" 次未读变化" :
    count+" "+(count===1?"session":"sessions")+" · "+pending.length+
    (pending.length===1?" unread change":" unread changes"));
  stats.hidden=!pending.length;
  body.append(tools,stats);
  for (const c of changesLog) {
    const session = view.rows.find(r=>r.key===c.key);
    const item = button("change"+(c.seen ? "" : " unseen"),null,null,()=>openChange(c));
    item.disabled = !session;
    const copy = el("div","change-copy");
    const line = el("div","transition");
    line.append(el("span","",changeText(c.from)),icon("right"),el("span","",changeText(c.to)));
    copy.append(el("strong","",session ? title(session) : text("leftList")),line);
    item.append(copy,el("time","",new Date(c.at).toTimeString().slice(0,8)));
    body.append(item);
  }
}
function resetBoard() {
  scope = "all";
  prioritized = false;
  $("boardSearch").value = "";
  $("main").scrollTop = 0;
}
function openSession(key, at=null) {
  if (finder) return reviewResult(key,at);
  closeRail();
  load({selected:key,screen:"detail",at});
}
function toggleBoard() {
  if (!view?.detail) return;
  if (finder && !onBoard) {
    stop();
    resetInspection();
    view = finder.parent;
    cursor = last();
    onBoard = true;
    render();
    $("main").scrollTop = finder.scroll;
    $("sessions").querySelector('[data-id="go-'+finder.key+'"]')?.focus({preventScroll:true});
  } else if (!onBoard && isLibrary()) {
    stop();
    closeRail();
    resetInspection();
    onBoard = true;
    cursor = last();
    render();
    $("main").scrollTop = 0;
    if (desk) focusCheck();
    else $("boardTitle").focus({preventScroll:true});
    if (isLive() && !paused) load({},true);
  }
}
function startFind() {
  if ((!isLive() && !isDemo()) || finder || !view.detail || !$("connection").hidden) return;
  closeRail();
  load({op:"find",screen:"find"});
}
function exitFind() {
  if (!finder) return;
  if (!onBoard) toggleBoard();
  finder = null;
  resetBoard();
  render();
  $("findSend").focus({preventScroll:true});
  if (isLive() && !paused) load({},true);
}
function reviewResult(key, at) {
  stop();
  resetInspection();
  const detail = finder.window.entries[key];
  const r = {key:"recent",captured:finder.window.captured,final:detail.frames.at(-1)};
  finder.visit++;
  finder.scroll = $("main").scrollTop;
  finder.key = key;
  view = {mode:"replay",rows:[r],selected:r.key,detail};
  onBoard = false;
  zoom = 1;
  onlyKey = false;
  cursor = at?.i ?? last();
  if (!at && finder.slot !== null) {
    for (let i=1;i<last();i++) {
      const f = detail.frames[i];
      if (inSlice(f.t) && ["turn","input"].includes(f.kind)) cursor = i;
    }
  }
  $("main").scrollTop = 0;
  render();
  $("returnLive").focus({preventScroll:true});
}

// The final second belongs to the last interval. Every other boundary belongs
// to the interval on its right, so counts are never doubled.
const slotOf = t => Math.min(9,Math.floor(t/30));
const inSlice = t => finder.slot === null || slotOf(t) === finder.slot;
function windowStats(r) {
  const item = finder.window.entries[r.key], events = item.trace.events;
  const matches = events.filter(([t,k])=>(k==="input" || k==="turn") && inSlice(t));
  return {events, inputs:matches.filter(e=>e[1]==="input").length,
    turns:matches.filter(e=>e[1]==="turn").length, partial:item.frames.at(-1).state==="incomplete",
    last:matches.at(-1)?.[0] ?? -1};
}
function windowHeader(entries) {
  const totals=Array.from({length:10},()=>({inputs:0,turns:0}));
  let inputs=0, turns=0, partial=0;
  for (const {stats} of entries) {
    inputs+=stats.inputs;
    turns+=stats.turns;
    partial+=Number(stats.partial);
    for (const [t,k] of stats.events) {
      if (k==="turn") totals[slotOf(t)].turns++;
      if (k==="input") totals[slotOf(t)].inputs++;
    }
  }
  const slot = finder.slot;
  const interval = i => positionAt(30*i)+" – "+positionAt(30*i+(i===9 && !finder.window.page ? 30 : 29));
  $("windowTitle").textContent = slot === null ? positionAt(0)+" – "+positionAt(300) : interval(slot);
  const totalsLabel = counts({inputs,turns}).split(" · ");
  $("windowStats").replaceChildren(...totalsLabel.map((part,i)=>
    el("span",totalsLabel.length===1 ? "" : "point-count "+(i?"phase":"delivery"),part)));
  $("resetWindow").disabled = slot === null;
  const limit = Math.max(1,...totals.map(n=>Math.max(n.inputs,n.turns)));
  $("buckets").replaceChildren();
  $("buckets").setAttribute("aria-label",text("findAdvice"));
  totals.forEach((n,i)=>{
    const bar = button("slice",null,null,()=>{
      finder.slot = finder.slot === i ? null : i;
      scope = "matched";
      boardRows();
    });
    bar.dataset.id = "slot-"+i;
    bar.setAttribute("aria-pressed",slot===i);
    bar.title = interval(i)+" · "+counts(n);
    bar.setAttribute("aria-label",bar.title);
    for (const [cls,value] of [["delivery",n.inputs],["phase",n.turns]]) {
      const stem = el("i",cls);
      stem.style.height=(value?Math.max(6,40*value/limit):2)+"px";
      stem.classList.toggle("zero",value===0);
      bar.append(stem);
    }
    $("buckets").append(bar);
  });
  $("windowAxis").replaceChildren(...[0,60,120,180,240,300].map(t=>
    el("time","",positionAt(t))));
  $("windowNote").replaceChildren(el("span","",text("findAdvice")));
  if (partial) $("windowNote").append(el("strong","",text("incompleteCount")+" "+partial));
}

// Event stems are located on the real trace clock. Closed ranges require both
// observations, so a single queued or disconnected sample never invents a span.
function strip(events, end, hit) {
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("aria-hidden","true");
  function draw(tag,attrs) {
    const node=document.createElementNS(svg.namespaceURI,tag);
    for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
    svg.append(node);
  }
  // Only positions scale with the row. Marker diameters and strokes stay
  // in screen pixels, even when the browser changes the column width.
  const x = t => (100*t/Math.max(1,end))+"%";
  const ends={cleared:"queued",reconnect:"disconnect"};
  if (finder && finder.slot!==null)
    draw("rect",{x:x(finder.slot*30),y:"5%",width:"10%",height:"90%",rx:4,class:"slice-bg"});
  draw("line",{x1:0,y1:"50%",x2:"100%",y2:"50%",class:"rail-line"});
  for (let k=1;k<5;k++)
    draw("line",{x1:k*20+"%",x2:k*20+"%",y1:"40%",y2:"60%",class:"rail-tick"});
  const starts = {};
  for (const [t,k] of events) {
    if (k==="queued" || k==="disconnect") starts[k]=t;
    const first=starts[ends[k]];
    if (first===undefined) continue;
    if (t>first) draw("rect",{x:x(first),width:x(t-first),y:"50%",transform:"translate(0 -6)",
                               height:12,rx:3,class:"run "+signalLane(k)});
    delete starts[ends[k]];
  }
  for (const [t,k] of events) {
    if (k==="window" || k==="tail") continue;
    const a=x(t), active=!finder || inSlice(t) || k==="gap";
    const kind = ["conflict","error","gap","quota","interrupted","approval","question"].includes(k) ?
      "risk" : signalLane(k);
    const cls = "stem "+kind+(active ? "" : " dim");
    if (k==="mark") {
      draw("rect",{x:a,y:"50%",width:8,height:8,rx:1,class:cls+" diamond"});
    } else if (["turn","input","end","cleared","reconnect"].includes(k)) {
      const y = finder ? (k==="input"?"29%":"71%") : "50%";
      draw("circle",{cx:a,cy:y,r:3.9,class:cls+(["end","cleared","reconnect"].includes(k)?" ring":"")});
    } else {
      const height = {assistant:16,activity:8,tool:13,tool_end:10,edit:19}[k] || 21;
      draw("rect",{x:a,y:"50%",transform:"translate(-1.9 "+(-height/2)+")",
                   width:3.8,height,rx:1.9,class:cls});
    }
  }
  if (hit) draw("circle",{cx:x(hit.t),cy:"50%",r:9.5,class:"hit-ring"});
  return svg;
}
function stripTarget(e, host, events, end) {
  if (!host.contains(e.target)) return null;
  const box=host.firstElementChild.getBoundingClientRect();
  const t=(e.clientX-box.x)/box.width*end;
  let best=null;
  for (const [i,[when,kind]] of events.entries()) {
    if (["window","gap","tail"].includes(kind) || (finder && !inSlice(when))) continue;
    const vertical = finder && (e.clientY<box.top+box.height/2) !== (kind==="input") ? 9 : 0;
    const distance = Math.hypot(Math.abs(when-t)*box.width/Math.max(1,end), vertical);
    if (!best || distance<=best.distance) best={i,t:when,kind,distance};
  }
  return best && best.distance <= 17 ? best : null;
}
function inspectStrip(bar, events, end, r) {
  const tip = el("div","strip-tip");
  tip.hidden = true;
  tip.setAttribute("aria-hidden","true");
  bar.append(tip);
  bar.onpointermove=e=>{
    if (e.pointerType==="touch") return;
    const target=stripTarget(e,bar,events,end);
    tip.hidden=!target;
    if (!target) return;
    tip.textContent=(finder ? positionAt(target.t) : rowTime(r,target.t))+"  "+text("ev_"+target.kind);
    const width=bar.clientWidth;
    const half=tip.offsetWidth/2;
    const spot=6+(width-12)*target.t/Math.max(1,end);
    tip.style.left=Math.min(width-half,Math.max(half,spot))+"px";
  };
  bar.onpointerleave=()=>{tip.hidden=true;};
}
function boardSubtitle(r) {
  const f=r.final;
  if (f.state==="incomplete") return text("partial");
  if (f.queued && ["new_input","new_turn"].includes(f.receipt)) return text("r_"+f.receipt);
  if (f.queued && ["interrupted","end","error","quota"].includes(f.phase)) return text("afterTurn");
  if (f.state==="quiet") return text("quietFor")+" "+duration(f.silence);
  if (f.receipt!=="none" && !["pending","unconfirmed"].includes(f.receipt)) return text("r_"+f.receipt);
  if (f.receipt==="unconfirmed") return text("ev_cleared");
  const fact = r.events.filter(e=>!["gap","tail","mark"].includes(e[1])).at(-1);
  if (isLive() && r.updated) return text("moreSession")+" "+localTime(r.updated);
  return fact ? text("ev_"+fact[1])+" · "+rowTime(r,fact[0]) : text("noScan");
}
function sessionLine({r,stats,hit}) {
  const f = r.final;
  const events = stats ? stats.events : r.events;
  const end = stats ? 300 : f.t;
  const info = hit ? rowTime(r,hit.t)+" · "+text("ev_"+hit.kind) :
    stats ? (stats.partial ? text("partial") : stats.inputs ? text("ev_input") : stats.turns ? text("shortStart") : text("noActivity")) :
    boardSubtitle(r);
  const line = el("div","session-line");
  const star = button("icon-only star",null,null,null);
  star.dataset.id="star-"+r.key;
  setStar(star,r);
  star.hidden=!!finder;
  const bar = el("div","strip");
  bar.append(strip(events,end,hit));
  inspectStrip(bar,events,end,r);
  const n = button("session-go",null,null,e=>{
    // An explicit point on the strip takes priority over an event search.
    const point=e.detail ? stripTarget(e,bar,events,end) : null;
    openSession(r.key,point || hit);
  });
  n.dataset.id="go-"+r.key;
  const identity=el("div","identity");
  const glyph=el("i","case-icon "+tone(f));
  glyph.append(icon(caseIcon(r)));
  const copy=el("div","identity-copy");
  const name=el("strong","",title(r));
  name.title=title(r);
  const sub=el("div","sub");
  if (r.marked && !finder) {
    const pin=icon("pin");
    sub.title=text("marked");
    sub.append(pin);
  }
  const subtitle=el("span",hit?"hit":"",info);
  subtitle.title=info;
  sub.append(subtitle);
  if (!stats && unreadFor(r)) sub.prepend(unreadBadge(r));
  copy.append(name,sub);
  identity.append(glyph,copy);
  const status=el("div","row-status");
  let time;
  if (stats) {
    n.setAttribute("aria-description",text("viewCapture"));
    status.append(el("span","point-count delivery",text("input")+" "+stats.inputs),
      el("span","point-count phase",text("turn")+" "+stats.turns));
    time=el("time",stats.partial?"partial-label":"study",stats.last>=0 ? positionAt(stats.last) : "—");
  } else {
    const toneClass = f.state==="unknown" && !uncertain(f) ? "gray" : tone(f);
    status.classList.add(toneClass);
    status.append(el("i","status-dot"),el("span","",text(statusKey(f))));
    time=el("time","row-span",rowTime(r,end));
  }
  const arrow=icon("right");
  arrow.classList.add("go-arrow");
  n.append(identity,status,bar,time,arrow);
  line.append(star,n);
  return line;
}
function filterRows() {
  // Changing the filter at the bottom of a long list should show its first
  // match without scrolling an already visible introduction out of view.
  const bar=$("board").querySelector(".board-bar");
  const offset=$("sessions").getBoundingClientRect().top-$("main").getBoundingClientRect().top-bar.offsetHeight;
  if (offset<0) $("main").scrollTop+=offset;
  boardRows();
}
function boardRows() {
  const focus = choice()?.dataset.id;
  const all = view.rows.map(r=>({r,stats:finder ? windowStats(r) : null}));
  const matches = {
    all:()=>true,attention:({r})=>isReview(r),
    unreadRows:({r})=>unreadFor(r)>0,
    active:({r})=>!isReview(r) && r.final.state==="running",
    following:({r})=>followed(r),marked:({r})=>r.marked,
    matched:({stats})=>stats.last>=0,partial:({stats})=>stats.partial,
  };
  if (finder) windowHeader(all);
  const keys=finder ? ["matched","all","partial"] : ["all","attention","active","following"];
  if (!finder && isLive()) keys.splice(1,0,"unreadRows");
  if (!finder && isLive() && all.some(({r})=>r.marked)) keys.push("marked");
  if (!keys.includes(scope)) scope=keys[0];
  $("scopes").replaceChildren();
  for (const key of keys) {
    const number=all.filter(matches[key]).length;
    if (key==="partial" && !number) continue;
    const tab=button("flat",key,null,()=>{scope=key;filterRows();});
    tab.dataset.id="scope-"+key;
    tab.setAttribute("aria-pressed",key===scope);
    tab.append(el("small","count",number));
    $("scopes").append(tab);
  }
  const query=$("boardSearch").value.trim().toLowerCase();
  const subset=all.filter(item=>matches[scope](item) && matchRow(item,query));
  searchSummary(subset,query);
  if (finder) subset.sort((a,b)=>b.stats.last-a.stats.last);
  else subset.sort((a,b)=>(prioritized ? priority(a.r)-priority(b.r) : 0) ||
    Number(followed(b.r))-Number(followed(a.r)));
  const sessions=$("sessions");
  sessions.replaceChildren(...subset.map(sessionLine));
  if (!subset.length) {
    const none=el("div","no-results",text(finder && !query && scope==="matched"?"noRecords":!query && scope==="unreadRows"?"unreadEmpty":"noMatch"));
    none.append(button("flat","showEverything",null,()=>{
      $("boardSearch").value="";
      scope="all";
      boardRows();
      $("boardSearch").focus();
    }));
    sessions.append(none);
  }
  $("boardSort").hidden=!!finder;
  if (!finder) {
    hint($("boardSort"),prioritized?"originalOrder":"prioritize");
    $("boardSort").setAttribute("aria-pressed",prioritized);
  }
  if (focus) {
    const restore=[...$("board").querySelectorAll("[data-id]")].find(n=>n.dataset.id===focus);
    (restore || $("scopes").querySelector("[aria-pressed=true]"))?.focus({preventScroll:true});
  }
}
function overviewChrome() {
  const board=onBoard && !!view?.detail;
  const supported=isLibrary();
  if (board) closeRail();
  $("pause").disabled=$("refresh").disabled=false;
  document.body.classList.toggle("is-board",board);
  $("boardBrand").hidden=$("boardModes").hidden=!board;
  $("board").hidden=!board || !!desk;
  $("path").hidden=board;
  $("overview").hidden=board || !view.detail || (!supported && !finder);
  $("source").hidden=supported || !!finder;
  if (!$("overview").hidden) {
    const labelKey=finder ? "findSend" : desk ? "deskTitle" : isBatch() ? "batchTitle" : isDemo() ? "sampleTitle" : "overview";
    label($("overview"),labelKey,finder ? "clockback" : desk ? "checklist" : "overview");
    hint($("overview"),finder ? "backFind" : !desk && isLive() ? "overviewHint" : labelKey);
  }
  $("star").hidden=board || !supported || !view.detail;
  if (!$("star").hidden) setStar($("star"),row());
  else $("star").removeAttribute("aria-label");
  const dock=$(board ? "boardModes" : "railModes");
  const modes=document.querySelector(".modes");
  if (modes.parentNode!==dock) dock.append(modes);
  modes.hidden=offline || demoOnly || !!finder;
  syncInbox();
  if (board) $("heading").textContent = $("heading").title = "";
  if (!board || desk) {
    $("sessions").replaceChildren();
    return;
  }
  const live=isLive();
  $("boardTitle").textContent=text(finder ? "findHeading" : live ? "boardTitle" : isBatch() ? "batchTitle" : "sampleTitle");
  const note=$("boardNote");
  note.classList.toggle("scanning",live && !paused && !finder && $("connection").hidden);
  note.textContent=text(finder ? live?"findNote":"findDemoNote" : live ?
    ($("connection").hidden ? paused?"pausedView":"auto" : "lost") : isBatch()?"batchNote":"sampleNote");
  if (live && !finder && $("connection").hidden && !paused) note.append(" · "+text("liveNote"));
  $("boardSearch").placeholder=text(finder?"searchTime":live?"searchSignals":isBatch()?"searchTraces":"searchCases");
  $("boardSearch").title=text(finder?"searchTime":"searchSignalsTip");
  $("boardSearch").setAttribute("aria-label",$("boardSearch").placeholder);
  $("liveTools").hidden=!live;
  $("caseStudy").hidden=!!finder || !isDemo();
  $("findSend").classList.remove("primary");
  $("exitBatch").hidden=!isBatch();
  updateDeskEntry();
  historyNavigation();
  $("hold").hidden=$("rescan").hidden=!!finder;
  label($("titles"),null,showNames?"hide":"eye");
  hint($("titles"),showNames?"hide":"names");
  label($("hold"),null,paused?"play":"pause");
  hint($("hold"),paused?"resume":"pause");
  $("finder").hidden=$("exitFind").hidden=!finder;
  $("findSend").hidden=!!finder || isBatch();
  $("findSend").disabled=live && !$("connection").hidden;
  $("board").classList.toggle("finding",!!finder);
  $("scopes").setAttribute("aria-label",text("narrow"));
  const headings=[isDemo()?"case":isBatch()?"batchTrace":"session",finder?"events":"state",
    finder?finder.window.page?"olderWindow":"windowFull":"allSignals",finder?"newestTime":isBatch()?"axisEnd":"length"];
  $("columnTitles").replaceChildren(...headings.map(k=>el("span","",text(k))));
  $("legend").replaceChildren();
  for (const key of (finder ? ["delivery","phase"] : ["delivery","phase","progress","connection","risk"])) {
    const legend=el("span","legend-key "+key);
    legend.append(el("i"),text(finder ? key==="delivery"?"input":"turn" : key));
    $("legend").append(legend);
  }
  $("legend").append(el("span","legend-info",text(finder?"freeze":"scaleNote")));
  boardRows();
}
