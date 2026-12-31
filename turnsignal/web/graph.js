// Use the same color and icon family in the chart and the event ledger.
function signalLane(kind) {
  if (["mark","input","queued","cleared","conflict","conflict_end"].includes(kind)) return "delivery";
  if (["disconnect","reconnect","connected"].includes(kind)) return "connection";
  if (["tool","tool_end","activity","edit","assistant"].includes(kind)) return "progress";
  if (["snapshot","window","gap","tail"].includes(kind)) return "boundary";
  return "phase";
}

const laneIcons = {delivery:"send", connection:"link", phase:"turns", progress:"pulse"};
const captions = {
  mark:"shortMark", input:"shortInput", turn:"shortStart", end:"shortEnd", tool:"shortWork",
  edit:"shortEdit", assistant:"shortReply", approval:"shortWait", quota:"shortLimit", conflict:"shortConflict"
};

// Pack only colliding markers on the same lane. Keep their original event
// indices so that the list and step controls always refer to the same records.
function stackMarkers(points,lanes) {
  const groups=[];
  for (const lane of lanes) {
    const row=[];
    for (const p of points) {
      if (p.lane !== lane) continue;
      let g={lane,items:[p],x:p.x,r:5};
      while (row.length && g.x-row.at(-1).x < g.r+row.at(-1).r) {
        const earlier=row.pop();
        const items=earlier.items.concat(g.items);
        g={lane,items,x:(items[0].x+p.x)/2,r:8+String(items.length).length*3.5};
      }
      row.push(g);
    }
    groups.push(...row);
  }
  return groups;
}

function tickStep(range, slots, seconds) {
  const ideal = range / slots;
  if (seconds) {
    const units=[1,2,5,10,15,20,30,60,120,180,300,600,900,1200,1800,3600,7200,10800,21600,43200,86400];
    return units.find(n=>n>=ideal) || Math.ceil(ideal/86400)*86400;
  }
  const scale = 10**Math.floor(Math.log10(ideal));
  return Math.max(1,[1,2,2.5,5,10].map(n=>Math.round(n*scale)).find(n=>n>=ideal) || Math.ceil(ideal));
}

function drawGraph(host, trace, frames, cursor, jump, text, format, zoom, tip, anchor=null) {
  const width = Math.floor(host.getBoundingClientRect().width);
  if (!width) return;
  const compact = width < 520;
  const small = width < 400;
  const left = small ? 74 : compact ? 101 : 126;
  const right = width - (compact ? 10 : 18);
  const active = frames[cursor].t;
  const extent = Math.max(1,trace.until);
  const range = extent / zoom;
  const start = Math.max(0,Math.min(active-range/2,extent-range));
  const end = start+range;
  const at = t => left+(right-left)*(t-start)/range;
  const playX = at(active);
  const lanes = ["delivery","connection","phase","progress"].filter(k=>{
    if (k === "connection") return trace.events.some(e=>signalLane(e[1])===k);
    return k !== "progress" || trace.source !== "history";
  });
  const pitch = compact ? 38 : 43;
  const axis = 35;
  const base = axis+pitch*lanes.length;
  const y = lane => axis+pitch*(lanes.indexOf(lane)+.5);
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox", [0,0,width,base+4].join(" "));
  svg.setAttribute("aria-hidden","true");
  function add(tag, attrs, label, parent=svg) {
    const n=document.createElementNS(svg.namespaceURI,tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if (label !== undefined) n.textContent=label;
    parent.append(n);
    return n;
  }
  function line(x1,y1,x2,y2,cls) {
    add("line",{x1,y1,x2,y2,class:cls});
  }
  const defs=add("defs",{});
  const hatchId=host.id+"-hatch";
  const hatch=add("pattern",{id:hatchId,width:6,height:6,patternUnits:"userSpaceOnUse",patternTransform:"rotate(35)"},undefined,defs);
  add("path",{d:"M0 0V6",class:"hatch"},undefined,hatch);
  // Only a pair of explicit start and end observations can form a band.
  const bands=[];
  const points=[];
  const open={};
  const terminators={cleared:"queued",reconnect:"disconnect"};
  for (const [i,[t,kind]] of trace.events.entries()) {
    const lane=signalLane(kind);
    const x=at(t);
    if (kind==="queued" || kind==="disconnect") open[kind]=t;
    const begin=terminators[kind];
    if (begin && open[begin]!==undefined) {
      const from=open[begin];
      delete open[begin];
      if (from<=end && t>=start && from<t) {
        bands.push({i,lane,from,t,a:Math.max(left,at(from)),b:Math.min(right,x)});
      }
    }
    if (t>=start && t<=end) points.push({x,i,t,kind,lane});
  }

  const aX = anchor===null ? null : at(frames[anchor].t);
  const stamp=(anchor===null?"":"B ")+format(active);
  const stampWidth=stamp.length*7.35+15;
  const center=Math.max(stampWidth/2+1,Math.min(playX,width-stampWidth/2-1));
  const labelA = aX!==null && aX>=left && aX<=right && Math.abs(aX-center)>stampWidth/2+18;
  if (aX!==null) {
    const edge = Math.min(right,Math.max(left,aX));
    add("rect",{x:Math.min(edge,playX),y:axis-5,width:Math.abs(playX-edge),
      height:base-axis+5,rx:4,class:"selection"});
    if (edge===aX && aX!==playX) line(aX,axis-5,aX,base,"anchor-line");
    if (labelA) {
      add("rect",{x:aX-10,y:3,width:20,height:21,rx:6,class:"anchor-tag"});
      add("text",{x:aX,y:18,class:"anchor-text","text-anchor":"middle"},"A");
    }
  }
  const spacing=Math.max(compact?60:89,format(extent).length*7.2+20);
  const step=tickStep(range,Math.max(1,Math.floor((right-left)/spacing)),trace.clock==="seconds");
  for (let t=Math.ceil(start/step)*step;t<=Math.min(end,trace.until);t+=step) {
    const x=at(t);
    line(x,axis-5,x,base,"gridline");
    if (labelA && Math.abs(x-aX)<format(t).length*3.6+18) continue;
    if (Math.abs(x-center)<stampWidth/2+format(t).length*3.6+7 || x+format(t).length*3.6>width) continue;
    add("text",{x,y:19,class:"tick","text-anchor":"middle"},format(t));
  }
  for (const lane of lanes) {
    const cy=y(lane);
    const g=add("g",{class:lane});
    const glyph=icon(laneIcons[lane]);
    glyph.setAttribute("x",1);
    glyph.setAttribute("y",cy-8);
    glyph.setAttribute("width","16");
    glyph.setAttribute("height","16");
    g.append(glyph);
    add("title",{},text(lane),g);
    add("text",{x:compact?22:26,y:cy+4,class:"lane"},text(small?"mini_"+lane:lane),g);
    line(left,cy,right,cy,"track");
  }
  const occupied=Object.fromEntries(lanes.map(l=>[l,[]]));
  for (const {lane,a,b,i,from,t} of bands) {
    const cy=y(lane);
    const g=add("g",{class:lane+" band"+(i>cursor?" future":"")});
    const box={x:a,y:cy-11,width:b-a,height:22,rx:5};
    add("rect",{...box,class:"interval"},undefined,g);
    if (lane==="connection") add("rect",{...box,fill:"url(#"+hatchId+")"},undefined,g);
    const caption=text(lane==="delivery"?"shortQueue":"shortOffline");
    const delta = trace.clock==="seconds" ? "  "+(t-from)+text("seconds") : "";
    const label=add("text",{x:(a+b)/2,y:cy+4,class:"interval-label","text-anchor":"middle"},caption+delta,g);
    label.dataset.short=delta.trim() || caption;
    occupied[lane].push([a-6,b+6]);
    label.dataset.space=b-a-18;
    if (playX>a+8 && playX<b-8) label.remove();
  }
  for (const {x,kind,i} of points) {
    if (kind==="mark" || kind==="gap" || kind==="tail" || kind==="window") {
      line(x,axis-5,x,base,(kind==="mark"?"checkpoint-line":"boundary-line")+(i>cursor?" future":""));
    }
  }
  line(playX,25,playX,base,"playhead");
  add("rect",{x:center-stampWidth/2,y:2,width:stampWidth,height:23,rx:6,class:"cursor-tag"});
  add("text",{x:center,y:18,class:"cursor-text","text-anchor":"middle"},stamp);

  const groups=stackMarkers(points,lanes);
  const hits=[];
  for (const {lane,items,x:midpoint,r} of groups) {
    const group=items.length>1;
    const x=group ? Math.min(width-r-1,Math.max(left,midpoint)) : midpoint;
    const cy=y(lane);
    const pos=items.findIndex(p=>p.i===cursor);
    const selected=pos!==-1;
    const item=items[selected?pos:0];
    const kind=item.kind;
    const g=add("g",{class:"dot "+lane+(item.i>cursor?" future":""),"data-hit":hits.length});
    hits.push({items,pos});
    occupied[lane].push([x-r-3,x+r+3]);
    if (group) {
      // Keep a true time mark outside the counter for longer dense sequences.
      for (const p of items) {
        if (Math.abs(p.x-x)>r) add("rect",{x:p.x-1,y:cy-6,width:2,height:12,rx:1,class:"notch","data-index":p.i},undefined,g);
      }
      add("rect",{x:x-r,y:cy-10,width:2*r,height:20,rx:7,class:"cluster"+(selected?" selected":"")},undefined,g);
      add("text",{x,y:cy+4,"text-anchor":"middle",class:"cluster-count"},items.length,g);
    } else {
      if (selected) add("circle",{cx:x,cy,r:10,class:"selected-dot"},undefined,g);
      if (kind==="mark" || kind==="conflict") {
        add("rect",{x:x-5,y:cy-5,width:10,height:10,rx:2,transform:"rotate(45 "+x+" "+cy+")",class:"point"},undefined,g);
      } else if (["activity","tool","tool_end","edit"].includes(kind)) {
        add("rect",{x:x-3.5,y:cy-8,width:7,height:16,rx:2.5,class:"point"},undefined,g);
      } else {
        const hollow=["reconnect","cleared","end"].includes(kind);
        add("circle",{cx:x,cy,r:hollow?4.1:5.2,class:hollow?"hollow":"point"},undefined,g);
      }
      add("circle",{cx:x,cy,r:10,fill:"transparent"},undefined,g);
    }
  }
  if (zoom>1 && !bands.length && !points.length && !compact) {
    add("text",{x:(left+right)/2,y:axis+pitch+4,"text-anchor":"middle",class:"empty-range"},text("emptyRange"));
  }

  // Measure labels with the actual script and font. A note near the right
  // edge can move to the left of its marker if that side has room.
  const labels=[];
  for (const {x,items,lane} of groups) {
    const {i,kind}=items[0];
    if (items.length>1 || !captions[kind] || small) continue;
    const n=add("text",{x:x+11,y:y(lane)+4,class:lane+" annotation"+(i>cursor?" future":"")},text(captions[kind]));
    labels.push({n,lane,x});
  }
  host.replaceChildren(svg);
  for (const n of svg.querySelectorAll(".interval-label")) {
    if (n.getComputedTextLength()>Number(n.dataset.space)) n.textContent=n.dataset.short;
    if (n.getComputedTextLength()>Number(n.dataset.space)) n.remove();
  }
  const widths=labels.map(({n})=>n.getComputedTextLength());
  for (const [j,{n,lane,x}] of labels.entries()) {
    const size=widths[j];
    const fits=a=>{
      const b=a+size;
      return a>=left && b<=right+4 && !(aX!==null && aX>a-4 && aX<b+4) && !(playX>a-4 && playX<b+4) &&
        !occupied[lane].some(([lo,hi])=>b+2>lo && a<hi);
    };
    const start=[x+12,x-12-size].find(fits);
    if (start===undefined) n.remove();
    else {
      n.setAttribute("x",start);
      occupied[lane].push([start-5,start+size+5]);
    }
  }
  function nearest(event, advance=false) {
    const tick=event.target.closest("[data-index]");
    if (tick) return Number(tick.dataset.index);
    const dot=event.target.closest("[data-hit]");
    if (dot) {
      const {items,pos}=hits[dot.dataset.hit];
      const offset=pos<0 ? 0 : (pos+Number(advance))%items.length;
      return items[offset].i;
    }
    const x=event.clientX-svg.getBoundingClientRect().left;
    if (x<left-9 || x>right+10) return -1;
    let best=cursor;
    for (const [i,f] of frames.entries()) {
      if (f.t<start || f.t>end) continue;
      if (Math.abs(at(f.t)-x)<Math.abs(at(frames[best].t)-x)) best=i;
    }
    return best;
  }
  svg.addEventListener("click",event=>{
    const i=nearest(event,true);
    if (i>=0) jump(i);
  });
  svg.addEventListener("pointermove",event=>{
    if (event.pointerType==="touch") return;
    const i=nearest(event);
    tip.hidden=i<0;
    if (i<0) return;
    const f=frames[i], lane=signalLane(f.kind);
    const hit=hits[event.target.closest("[data-hit]")?.dataset.hit];
    const count=hit && hit.items.length>1 ? "  ·  "+text("eventGroup")+" "+
      (1+hit.items.findIndex(p=>p.i===i))+"/"+hit.items.length : "";
    tip.textContent=format(f.t)+"  "+text("ev_"+f.kind)+count;
    const w=tip.offsetWidth;
    const x=Math.min(width-w,Math.max(0,at(f.t)-w/2));
    tip.style.left=x+"px";
    tip.style.top=((lane==="boundary" ? axis+pitch : y(lane))-tip.offsetHeight-13)+"px";
  });
  svg.addEventListener("pointerleave",()=>{tip.hidden=true;});
}
