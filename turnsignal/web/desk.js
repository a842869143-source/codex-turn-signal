"use strict";

// Review decisions stay in this tab. None of these maps are used to
// build a trace, talk to Codex, or decide whether a message was delivered.
let desk = null, undoCheck = null;
const decisions = new Map();
const taskId = (r, mode=view.mode) => mode + "/" + r.key;
const unreadFor = r => isLive() ? changesLog.filter(c=>c.key===r.key && !c.seen).length : 0;
const checkGroups = ["pendingChecks","deferredChecks","doneChecks"];

function checkSignal(r) {
  const f = r.final;
  // A ticking duration, renaming a session, and ordinary tool progress do
  // not re-open a check. A new input in another completed turn must.
  return JSON.stringify([f.state,f.phase,f.receipt,f.network,f.queued,f.goal,r.queue,
    r.marked,r.turnRev,r.inputRev,r.missing]);
}
function recordCheck(r, changed) {
  const id = taskId(r,"live");
  const before = decisions.get(id);
  if (!changed && !before) return;
  const signature = checkSignal(r);
  if (changed || signature!==before.signature) {
    if (undoCheck?.id===id) undoCheck=null;
    if (changed) decisions.set(id,{signature,group:"pendingChecks"});
    else decisions.delete(id);
  }
}
function dropChecks(mode, keys=new Set()) {
  for (const id of decisions.keys()) {
    if (id.startsWith(mode+"/") && !keys.has(id.slice(mode.length+1))) {
      decisions.delete(id);
      if (undoCheck?.id===id) undoCheck=null;
    }
  }
}
function checkGroup(r) {
  const record = decisions.get(taskId(r));
  if (record?.group==="deferredChecks" && Date.now()>=record.until) return "pendingChecks";
  return record?.group || (isReview(r) || unreadFor(r) ? "pendingChecks" : null);
}
function checkRows(group) {
  return view.rows.filter(r=>checkGroup(r)===group).sort((a,b)=>{
    if (group==="deferredChecks") return decisions.get(taskId(a)).until-decisions.get(taskId(b)).until;
    return priority(a)-priority(b) || Number(followed(b))-Number(followed(a)) ||
      Number(!!unreadFor(b))-Number(!!unreadFor(a));
  });
}
function reviewTotal() {
  return view.rows.filter(r=>checkGroup(r)==="pendingChecks").length;
}
function showDesk(group="pendingChecks") {
  if (!view?.detail || finder || !isLibrary()) return;
  stop();
  closeRail();
  resetInspection();
  const scroll = onBoard ? $("main").scrollTop : 0;
  onBoard=true;
  cursor=last();
  desk={group,selected:null,scroll};
  render();
  $("main").scrollTop=0;
  $("deskTitle").focus({preventScroll:true});
}
function leaveDesk() {
  if (!desk) return;
  const scroll=desk.scroll;
  desk=null;
  render();
  $("main").scrollTop=scroll;
  $("reviewStart").focus({preventScroll:true});
}
function browseDesk(group, key=null) {
  if (!desk || !onBoard) return;
  desk.group=group;
  desk.selected=key;
  renderDesk();
}
function chooseCheck(key, focus=false) {
  desk.selected=key;
  renderDesk();
  if (focus) focusCheck();
}
function focusCheck() {
  const target=$("checkList").querySelector("[aria-current=true]");
  if (!target) return $("deskTitle").focus({preventScroll:true});
  if (matchMedia("(max-width: 740px)").matches) {
    $("main").scrollTop=0;
    $("checkName").focus({preventScroll:true});
  } else {
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"nearest"});
  }
}
function moveCheck(by) {
  const rows=checkRows(desk.group);
  const i=rows.findIndex(r=>r.key===desk.selected);
  if (rows[i+by]) chooseCheck(rows[i+by].key,true);
}
function decideCheck(action) {
  if (!desk || !onBoard || $("dialog").open) return;
  const rows=checkRows(desk.group);
  const i=rows.findIndex(r=>r.key===desk.selected);
  const r=rows[i];
  if (!r) return;
  const id=taskId(r), before=decisions.get(id);
  const next={group:action,signature:checkSignal(r)};
  if (action==="deferredChecks") next.until=Date.now()+Number($("snoozeLength").value)*60000;
  undoCheck={id,key:r.key,group:desk.group,before,next};
  decisions.set(id,next);
  desk.selected=rows[i+1]?.key ?? rows[i-1]?.key ?? null;
  renderDesk();
  focusCheck();
}
function undoDecision() {
  if (!desk || !undoCheck) return;
  const {id,key,group,before,next}=undoCheck;
  undoCheck=null;
  const r=view.rows.find(r=>taskId(r)===id);
  if (!r || decisions.get(id)!==next || next.signature!==checkSignal(r)) return renderDesk();
  if (before) decisions.set(id,before);
  else decisions.delete(id);
  browseDesk(group,key);
  focusCheck();
}
function openCheck(at=null) {
  if (desk?.selected && (!isLive() || $("connection").hidden)) openSession(desk.selected,at);
}
function checkItem(r) {
  const item=button("check-item "+tone(r.final),null,null,()=>chooseCheck(r.key,true));
  item.dataset.id="check-"+r.key;
  item.dataset.key=r.key;
  item.setAttribute("aria-current",r.key===desk.selected);
  const glyph=el("i","check-glyph");
  glyph.append(icon(isDemo() ? caseIcon(r) : stateIcon(r.final.state)));
  const copy=el("span","check-copy");
  const name=el("strong","",title(r));
  name.title=title(r);
  const state=el("span","check-state");
  state.append(el("i","status-dot"),text(statusKey(r.final)));
  copy.append(name,state);
  item.append(glyph,copy);
  if (followed(r)) item.append(icon("star"));
  if (unreadFor(r)) item.append(unreadBadge(r));
  if (desk.group==="deferredChecks") {
    const d=new Date(decisions.get(taskId(r)).until);
    item.append(el("time","",pad(d.getHours())+":"+pad(d.getMinutes())));
  }
  return item;
}
function unreadBadge(r) {
  const n=unreadFor(r);
  const badge=el("span","unread-flag",n);
  badge.title=text("unread")+" "+n;
  badge.setAttribute("aria-label",badge.title);
  return badge;
}
function deskGraph() {
  if (!desk || !onBoard || $("checkPreview").hidden || $("reviewDesk").hidden) return;
  const r=view.rows.find(r=>r.key===desk.selected);
  if (!r) return;
  const trace={events:r.events,until:r.final.t,clock:r.clock || "seconds",source:r.source};
  const frames=trace.events.map(([t,kind])=>({t,kind}));
  frames.push(r.final);
  const at=i=>openCheck({i,...frames[i]});
  $("checkTip").hidden=true;
  drawGraph($("checkGraph"),trace,frames,frames.length-1,at,text,t=>rowTime(r,t),1,$("checkTip"));
}
function renderPreview(r) {
  $("checkName").textContent=$("checkName").title=title(r);
  $("checkVerdict").className=tone(r.final);
  $("checkVerdict").textContent=frameLabel(r.final);
  $("checkAdvice").textContent=text("why_"+describe(r.final)[1]);
  $("checkGlyph").className="check-glyph "+tone(r.final);
  $("checkGlyph").replaceChildren(icon(uncertain(r.final)?"help":stateIcon(r.final.state)));
  const n=unreadFor(r);
  const note=$("checkFresh");
  note.hidden=!n;
  note.textContent=n ? text("unread")+" "+n : "";
  const events=r.events.map(([t,kind],i)=>({t,kind,i}));
  const key=events.filter(f=>!["tool","tool_end","edit","activity","assistant","connected","window","tail"].includes(f.kind));
  const recent = (key.length ? key : events).slice(-3);
  $("checkRecords").replaceChildren(...recent.map(f=>{
    const b=button("flat check-record",null,null,()=>openCheck(f));
    b.dataset.id="record-"+f.i;
    b.disabled=isLive() && !$("connection").hidden;
    const mark=el("i","log-icon "+signalLane(f.kind));
    mark.append(icon(eventIcons[f.kind] || "pulse"));
    b.append(el("time","",rowTime(r,f.t)),mark,el("span","",text("ev_"+f.kind)));
    return b;
  }));
  $("checkRecords").hidden=!recent.length;
  $("checkLimit").hidden=!events.some(f=>["tail","gap"].includes(f.kind));
  $("checkAxisTitle").textContent=text(r.clock==="steps"?"stepAxis":"timeline");
  $("checkDuration").textContent=rowTime(r,r.final.t);
  $("checkGo").disabled=isLive() && !$("connection").hidden;
  deskGraph();
}
function renderDesk() {
  const active=!!(desk && onBoard && view.detail);
  $("reviewDesk").hidden=!active;
  if (!active) {
    $("checkList").replaceChildren();
    $("checkName").textContent=$("checkName").title="";
    $("checkGraph").replaceChildren();
    return;
  }
  const focus = document.activeElement;
  const restore=focus.closest("#checkList button, #checkTabs button, #checkRecords button")?.dataset.id;
  const rows=checkRows(desk.group);
  const groups=checkGroups.map(k=>{
    const b=button("flat",k,null,()=>browseDesk(k));
    b.dataset.id="tab-"+k;
    b.setAttribute("aria-pressed",desk.group===k);
    b.append(el("small","count",checkRows(k).length));
    return b;
  });
  $("checkTabs").replaceChildren(...groups);
  const r=rows.find(item=>item.key===desk.selected) || rows[0];
  desk.selected=r?.key ?? null;
  const idx=rows.indexOf(r);
  const list=$("checkList"), scroll=list.scrollTop;
  list.replaceChildren(...rows.map(checkItem));
  list.scrollTop=scroll;
  $("reviewDesk").classList.toggle("no-checks", !r);
  $("checkEmpty").hidden=!!r;
  $("checkEmptyTitle").textContent=text("empty_"+desk.group);
  $("checkEmptyNote").textContent=text(desk.group==="pendingChecks"?"emptyCheckedNote":"emptyLaterNote");
  $("checkBack").textContent=text(desk.group==="pendingChecks"?"overview":"pendingChecks");
  $("deskNote").textContent=text(isLive() ? !$("connection").hidden ? "lost" : paused ? "pausedView" : "checkLive" :
    isDemo() ? "checkDemo" : "checkBatch");
  $("deskNote").classList.toggle("scanning",isLive() && !paused && $("connection").hidden);
  $("checkPreview").hidden=$("checkStepper").hidden=!r;
  const count=reviewTotal();
  $("deskCount").textContent=lang ? "剩余 "+count+" 个" : count+" left";
  $("checkUndo").hidden=!undoCheck || !undoCheck.id.startsWith(view.mode+"/");
  $("deskNames").hidden=!isLive();
  label($("deskNames"),null,showNames?"hide":"eye");
  hint($("deskNames"),showNames?"hide":"names");
  $("deskSummary").disabled=!view.rows.length;
  if (r) {
    $("checkPos").textContent=(idx+1)+" / "+rows.length;
    $("checkPrev").disabled=idx<=0;
    $("checkNext").disabled=idx+1===rows.length;
    $("checkDone").hidden=$("deferGroup").hidden=desk.group!=="pendingChecks";
    $("checkRestore").hidden=desk.group==="pendingChecks";
    renderPreview(r);
  } else {
    $("checkName").textContent=$("checkName").title="";
    $("checkGraph").replaceChildren();
  }
  if (restore) {
    const target=[...$("reviewDesk").querySelectorAll("button[data-id]")].find(n=>n.dataset.id===restore);
    (target || $("deskTitle")).focus({preventScroll:true});
  }
}
function showBrief() {
  // Aggregate fixed labels and counts only. A handoff must not identify any
  // individual row, even while the local operator is looking at real titles.
  const source=isDemo() ? "sim" : isLive() ? "actual" : "batchTitle";
  const lines=["## Turn Signal · "+text("handoff"),"",text(source)+" · "+text("totalItems")+" "+view.rows.length,""];
  const groups=new Map(checkGroups.map(group=>[group,checkRows(group)]));
  for (const [group,rows] of groups) lines.push("- "+text(group)+" · "+rows.length);
  lines.push("","### "+text("pendingChecks"),"");
  const summary=new Map();
  for (const r of groups.get("pendingChecks")) {
    // Two receipts may share advice but require distinct headlines.
    // History rows use a fixed heading rather than per-trace event counts.
    const [headline,advice]=describe(r.final);
    const k=headline+"/"+advice;
    if (!summary.has(k)) summary.set(k,{n:0,headline,advice});
    summary.get(k).n++;
  }
  if (!summary.size) lines.push(text("empty_pendingChecks"));
  for (const {n,headline,advice} of summary.values())
    lines.push("- **"+text(headline)+"** × "+n+" — "+text("why_"+advice));
  lines.push("",text("handoffCaution"));
  const result=lines.join("\n");
  const body=modal("handoff");
  const preview=el("pre","",result);
  preview.tabIndex=0;
  preview.id="handoffPreview";
  const buttons=el("div","actions");
  buttons.append(copyButton(result,body,"copyHandoff"),
    button("primary","saveMarkdown","export",()=>saveFile(
      new Blob([result+"\n"],{type:"text/markdown;charset=utf-8"}),"turn-signal-overview.md")));
  body.append(el("p","fine",text("handoffPrivacy")),preview,buttons);
}
function bindDesk() {
  $("reviewStart").onclick=()=>showDesk();
  $("deskClose").onclick=leaveDesk;
  $("checkBack").onclick=()=>desk.group==="pendingChecks" ? leaveDesk() : browseDesk("pendingChecks");
  $("checkPrev").onclick=()=>moveCheck(-1);
  $("checkNext").onclick=()=>moveCheck(1);
  $("checkGo").onclick=()=>openCheck();
  $("checkUndo").onclick=undoDecision;
  $("checkDone").onclick=()=>decideCheck("doneChecks");
  $("checkLater").onclick=()=>decideCheck("deferredChecks");
  $("checkRestore").onclick=()=>decideCheck("pendingChecks");
  $("deskSummary").onclick=showBrief;
  $("deskNames").onclick=toggleTitles;
  new ResizeObserver(deskGraph).observe($("checkGraph"));
  let expiry;
  function wake() {
    clearTimeout(expiry);
    let next=Infinity, changed=false;
    for (const [id,d] of decisions) {
      if (d.group!=="deferredChecks") continue;
      if (d.until>Date.now()) next=Math.min(next,d.until);
      else {
        decisions.set(id,{signature:d.signature,group:"pendingChecks"});
        if (undoCheck?.id===id) undoCheck=null;
        changed=true;
      }
    }
    if (changed && view?.detail && onBoard && !finder) {
      if (desk) renderDesk();
      else updateDeskEntry();
    }
    if (Number.isFinite(next)) expiry=setTimeout(wake,Math.max(50,next-Date.now()+10));
  }
  $("checkLater").addEventListener("click",wake);
  $("checkUndo").addEventListener("click",wake);
  document.addEventListener("visibilitychange",()=>{if (!document.hidden) wake();});
}
function updateDeskEntry() {
  $("reviewStart").hidden=!!finder;
  if (finder || !isLibrary()) return;
  const n=reviewTotal();
  label($("reviewStart"),"deskTitle","checklist");
  $("reviewStart").append(el("small","",n));
  $("reviewStart").title=text("keyDesk");
}
