"use strict";

// Keep filenames, local clocks and user-supplied strings outside the library.
// A batch is validated atomically and disappears when its view is replaced.
const isBatch = () => view?.mode==="batch";
const isLibrary = () => isDemo() || isLive() || isBatch();
const rowTime = (r,t) => r.clock==="steps" ? "#"+t : duration(t);

function batchView(details,key) {
  const rows=details.map(({trace,frames},i)=>({
    key:pad(i+1),final:frames.at(-1),events:trace.events,clock:trace.clock,source:trace.source
  }));
  const chosen=rows.findIndex(r=>r.key===key);
  const index=chosen<0 ? 0 : chosen;
  return {mode:"batch",details,rows,selected:rows[index].key,detail:details[index]};
}

let importRequest=0;
async function openFiles(list) {
  if (!list?.length) return;
  const current=++importRequest;
  if (list.length>12) return toast("batchLimit");
  const files=Array.from(list);
  const details=[];
  try {
    for (const f of files) {
      if (f.size>65536) throw new Error();
      const parsed=readLocalTrace(await f.text());
      if (current!==importRequest) return;
      details.push(parsed);
    }
  } catch {
    if (current===importRequest) toast(files.length===1 ? "import-error" : "batchError",details.length+1);
    return;
  }
  if (current!==importRequest) return;
  closeRail();
  if (details.length===1) return load({op:"replay",localDetail:details[0]});
  return load({op:"replay",localBatch:details});
}

function closeLibrary() {
  if (finder) return toggleBoard();
  if (offline) return load({mode:bundled.mode});
  if (demoOnly) return load({mode:"examples"});
  return load({mode:"live",selected:previousLive});
}

// Each page stays a normal five-minute v1 trace. Only the capture timestamp
// and the slice number are sent back, never an array of session identifiers.
function historyNavigation() {
  const n=$("historyNav");
  n.hidden=!finder || !isLive();
  if (n.hidden) return;
  const {page}=finder.window;
  const menu=$("historyPage");
  menu.replaceChildren();
  for (let i=0;i<12;i++) {
    const from=5*i, to=from+5;
    const caption=i===0 ? text("pageNow") : from+"–"+to+(lang ? " 分钟前" : " min ago");
    const option=el("option","",caption);
    option.value=i;
    menu.append(option);
  }
  menu.value=page;
  menu.disabled=$("freshWindow").disabled=!!finder.loading;
  $("olderWindow").disabled=!!finder.loading || page===11;
  $("newerWindow").disabled=!!finder.loading || page===0;
  const hint=$("historyHint");
  hint.classList.toggle("warning",!!finder.error);
  hint.textContent=text(finder.loading ? "looking" : finder.error || "pageNote");
}
function switchWindow(data) {
  finder.window=data;
  finder.slot=null;
  scope="matched";
  $("main").scrollTop=0;
  render();
}
async function visitWindow(page) {
  if (!isLive() || !finder || !onBoard || finder.loading || page<0 || page>11) return;
  const saved=finder, visit=finder.visit;
  saved.error=null;
  if (saved.pages.has(page)) return switchWindow(saved.pages.get(page));
  const focus=$("historyNav").contains(document.activeElement) ? document.activeElement : null;
  saved.loading=true;
  historyNavigation();
  try {
    const {anchor}=saved.window;
    const response=await submit("/api",{op:"find",mode:"live",anchor,page});
    if (!response.ok) throw new Error();
    const result=await response.json();
    if (saved!==finder || visit!==finder.visit || !onBoard) return;
    const w=result.window;
    if (!w || w.anchor!==anchor || w.page!==page) throw new Error();
    // Hold the original catalog stable across pages. New or missing rows
    // require an explicit new search instead of silently mixing sessions.
    const keys=saved.parent.rows.map(r=>r.key);
    if (Object.keys(w.entries).length!==keys.length || keys.some(key=>!w.entries[key])) {
      saved.error="pageGone";
      return;
    }
    saved.pages.set(page,w);
    switchWindow(w);
  } catch {
    if (saved===finder && visit===saved.visit) saved.error="pageError";
  } finally {
    saved.loading=false;
    if (saved===finder && onBoard) {
      historyNavigation();
      if (focus && visit===saved.visit && document.activeElement===document.body)
        (focus.disabled ? $("historyPage") : focus).focus({preventScroll:true});
    }
  }
}
// Searching never reads hidden titles, message content, filenames or raw logs.
// Use both dictionaries so a query survives a language switch.
const eventSynonyms = {
  disconnect:"断线 掉线 断网", reconnect:"重连 恢复连接",
  approval:"等待批准 等待审批 授权 permission", question:"等待输入 等待回复",
  cleared:"排队消失", queued:"排队中", quota:"额度受限 配额", error:"报错 失败",
  conflict:"队列冲突 排队冲突", interrupted:"已中断", turn:"新回合", input:"新输入",
  tool:"调用工具", edit:"改文件", retrying:"重试中", gap:"记录不完整"
};
function matchRow(item,query) {
  const r=item.r;
  if (!query) return true;
  const name=title(r).toLowerCase();
  if (finder) return name.includes(query);
  const exactClock=/^(?:\d+:)?\d\d:\d\d$|^#\d+$/.test(query);
  for (let i=r.events.length-1;i>=0;i--) {
    const [t,kind]=r.events[i];
    if (kind==="window" || kind==="tail") continue;
    const label=rowTime(r,t);
    const matches=exactClock ? label===query :
      [kind,eventSynonyms[kind],...(words["ev_"+kind] || [])]
        .some(s=>s && s.toLowerCase().includes(query));
    if (matches) {
      item.hit={i,t,kind};
      return true;
    }
  }
  return name.includes(query) || words[statusKey(r.final)]?.some(s=>s.toLowerCase().includes(query));
}
function searchSummary(subset,query) {
  const n=$("searchStatus");
  n.hidden=!query || !subset.length;
  n.replaceChildren();
  if (n.hidden) return;
  const total=subset.length;
  n.append(el("strong","",lang ? total+" 个结果" : total+(total===1?" result":" results")));
  if (subset.some(item=>item.hit)) n.append(el("span","",text("lastMatch")));
  const instruction=el("span","");
  instruction.append(el("kbd","","Enter"),text("searchEnter"));
  n.append(instruction);
}
function bindLibrary() {
  $("boardSearch").onkeydown=e=>{
    if (e.isComposing || e.repeat || !e.currentTarget.value.trim()) return;
    const first=$("sessions").querySelector(".session-go");
    if (!first || !["Enter","ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    if (e.key==="Enter") first.click();
    else first.focus();
  };
  $("file").onchange=e=>{openFiles(e.target.files);e.target.value="";};
  $("returnLive").onclick=$("exitBatch").onclick=closeLibrary;
  $("historyPage").onchange=e=>visitWindow(Number(e.target.value));
  $("olderWindow").onclick=()=>visitWindow(finder.window.page+1);
  $("newerWindow").onclick=()=>visitWindow(finder.window.page-1);
  $("freshWindow").onclick=()=>load({op:"find",screen:"find"});
}
