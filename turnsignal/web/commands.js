"use strict";

// The palette only dispatches normal navigation. Mutating a checkpoint or
// following a session still requires its own explicit button in the viewer.
function commandItems() {
  const items = [];
  function add(label,glyph,info,action,aliases="") {
    const terms = (label+" "+aliases).toLowerCase();
    items.push({label,glyph,info,action,terms});
  }
  function control(id,key,glyph,info="") {
    const n=$(id);
    if (!n.disabled && !n.closest("[hidden]")) add(text(key),glyph,info,()=>n.click(),words[key].join(" "));
  }
  const context = finder?.parent || view;
  if (!finder && isLibrary() && view?.detail) {
    if (desk && onBoard) {
      control("deskClose","overview","back","Esc");
      control("deskSummary","handoff","file");
      control("checkGo","inspectCheck","unfold","Enter");
    } else if (!desk) {
      add(text("deskTitle"),"checklist","I",()=>desk?toggleBoard():showDesk(),words.deskTitle.join(" "));
    }
  }
  if (isBatch() && onBoard && !desk) control("exitBatch","batchClose","back");
  if (isDemo() && onBoard && !desk) control("caseStudy","caseStudy","compare");
  if (!onBoard && view?.detail) {
    control("overview",finder?"backFind":desk?"deskTitle":isBatch()?"batchTitle":isDemo()?"sampleTitle":"overview","overview","O");
    if (!finder) control("returnLive",returnKey(),"back");
    control("compare",anchor===null?"compare":"endComparison","compare","C");
    if (anchor!==null) {
      control("swapEnds","swapEnds","swap");
      control("setA","setA","pin");
    }
    add(text("eventFilter"),"search","",()=>{
      if ($("filterBar").hidden) toggleEventFilter();
      else $("eventQuery").focus();
    },words.eventFilter[0]);
    control("latest","latest","last","End");
    control("recent","recent","clockback");
    control("save","export","export");
  }
  if (finder && onBoard) control("exitFind","overview","back");
  if (!finder && (isDemo() || isLive()) && view.detail && $("connection").hidden)
    add(text("findSend"),"clockback","F",startFind,words.findSend[0]);
  if (isLive()) {
    control("health","health","signal");
    if (!finder) control("inbox","inbox","bell");
  }
  control("open","open","folder","JSON");
  if (!demoOnly && !offline && !finder) {
    if (!isDemo()) add(text("examples"),"stack","",()=>load({mode:"examples"}),"examples");
    if (!isLive()) add(text("live"),"radio","",()=>load({mode:"live",selected:previousLive}),"live");
  }
  control("help","help","help");
  control("theme",document.documentElement.dataset.theme==="dark"?"light":"dark","sun");
  control("language","language","translate");
  if (context && context.mode!=="replay") {
    for (const r of context.rows) {
      if (finder && !finder.window.entries[r.key]) continue;
      const demo=context.mode==="examples";
      const select=()=>{
        if (finder && !onBoard) toggleBoard();
        openSession(r.key);
      };
      add(title(r,context),demo?"stack":"chat",demo?text("case"):isBatch()?text("batchTrace")+" "+r.key:text("session")+" "+r.key,
        select,r.key+" "+(demo?words["ex_"+r.key].join(" "):text(statusKey(r.final))));
    }
  }
  if (view?.detail && !onBoard) {
    const {trace,frames}=view.detail;
    frames.forEach((f,i)=>add(text("ev_"+f.kind),eventIcons[f.kind] || "pulse",
      eventStamp(f,trace,row().captured)+" · "+(i+1),()=>jump(i),eventKeywords(f)));
  }
  return items;
}
function openPalette() {
  if (!view || $("dialog").open) return;
  closeRail();
  const items=commandItems();
  const body=modal("quick");
  const field=el("div","quick-field"), input=el("input");
  const results=el("div","jump-results"), footer=el("div","jump-footer");
  input.id="jumpInput";
  input.type="search";
  input.maxLength=128;
  input.placeholder=text("jumpPlaceholder");
  input.autocomplete="off";
  input.spellcheck=false;
  input.setAttribute("aria-label",text("quick"));
  input.setAttribute("role","combobox");
  input.setAttribute("aria-expanded","true");
  input.setAttribute("aria-autocomplete","list");
  input.setAttribute("aria-controls","jumpResults");
  results.id="jumpResults";
  results.setAttribute("role","listbox");
  results.setAttribute("aria-label",text("matches"));
  field.append(icon("search"),input);
  footer.append(el("kbd","","↑ ↓"),text("choose"),el("kbd","","Enter"),text("runCommand"),
    el("kbd","","Esc"),text("close"));
  body.append(field,results,footer);
  let choices=[],active=0;
  function execute(i) {
    if (!choices[i]) return;
    $("dialog").close();
    choices[i].action();
  }
  function select(i) {
    if (!choices.length) return;
    results.children[active]?.setAttribute("aria-selected",false);
    active=(i+choices.length)%choices.length;
    const selected=results.children[active];
    selected.setAttribute("aria-selected",true);
    selected.scrollIntoView({block:"nearest"});
    input.setAttribute("aria-activedescendant",selected.id);
  }
  function filterCommands() {
    active=0;
    results.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    const query=input.value.trim().toLowerCase().split(/\s+/);
    choices=items.filter(item=>query.every(q=>item.terms.includes(q)));
    choices.forEach(({label,glyph,info},i)=>{
      const opt=el("div","jump-choice");
      opt.id="option-"+i;
      opt.setAttribute("role","option");
      opt.setAttribute("aria-selected",false);
      opt.append(icon(glyph),el("span","",label),el("small","",info));
      opt.title=label;
      opt.onmousedown=e=>e.preventDefault();
      opt.onclick=()=>execute(i);
      results.append(opt);
    });
    if (!choices.length) results.append(el("p","",text("noCommand")));
    else select(0);
  }
  input.oninput=filterCommands;
  input.onkeydown=e=>{
    if (e.isComposing) return;
    if (e.key==="ArrowDown" || e.key==="ArrowUp") {
      e.preventDefault();
      select(active+(e.key==="ArrowDown"?1:-1));
    } else if (e.key==="Enter") {
      e.preventDefault();
      execute(active);
    }
  };
  filterCommands();
  input.focus();
}

async function inspectSources() {
  if (!isLive() || offline) return;
  const body=modal("health"), panel=el("div","health-panel");
  const footer=el("div","actions");
  panel.setAttribute("role","status");
  panel.append(el("p","",text("checking")));
  body.append(panel,footer);
  try {
    const response=await submit("/api",{op:"health",mode:"live"});
    if (!response.ok) throw new Error();
    const {sources,status,sessions}=await response.json();
    if (!panel.isConnected) return;
    const head=el("div","health-heading");
    head.append(icon(status==="ready"?"shield":"info"),el("strong","",text("health_"+status)));
    if (sessions!==null) head.append(el("small","",text("recentCount")+" "+sessions));
    panel.replaceChildren(head);
    if (sessions===0) panel.append(el("p","",text("emptyBody")));
    for (const source of ["catalog","history","queue","goals"]) {
      const state=sources[source];
      const line=el("div","source-row");
      const name=el("strong","",text("source_"+source));
      const value=el("span",state==="ok"?"green":"gold");
      value.append(icon(state==="ok"?"ok":"alert"),text("health_"+state));
      line.append(name,value);
      if (state!=="ok") line.append(el("small","",text("fix_"+state)));
      panel.append(line);
    }
    panel.append(el("p","fine",text("healthLimit")));
  } catch {
    if (panel.isConnected) panel.replaceChildren(el("p","",text("lost")));
  }
  if (panel.isConnected) footer.append(button("","recheck","refresh",inspectSources));
}

// Titles are requested separately. Revealing them must not move the playhead,
// refresh a frozen finder snapshot or advance any checkpoint.
let namesVersion=0;
function hideTitles() {
  namesVersion++;
  showNames=false;
  for (const model of new Set([view,finder?.parent])) {
    if (model?.mode==="live") for (const r of model.rows) r.title="";
  }
  $("boardSearch").value=$("search").value="";
  $("modalBody").replaceChildren();
  if ($("dialog").open) $("dialog").close();
  render();
}
async function toggleTitles() {
  if (showNames) return hideTitles();
  if (!isLive()) return;
  const version=++namesVersion;
  const context=finder;
  try {
    const response=await submit("/api",{op:"titles",mode:"live",names:true});
    if (!response.ok) throw new Error();
    const {titles}=await response.json();
    if (version!==namesVersion || !isLive() || context!==finder) return;
    for (const r of view.rows) r.title=titles[r.key] || "";
    showNames=true;
    render();
  } catch {
    if (namesVersion===version) toast("actionError");
  }
}
function bindCommands() {
  $("quick").onclick=openPalette;
  $("health").onclick=$("emptyHealth").onclick=inspectSources;
  $("names").onclick=toggleTitles;
  $("maskTitles").onclick=hideTitles;
  if (navigator.platform?.includes("Mac")) $("quick").querySelector("kbd").textContent="⌘ K";
}
