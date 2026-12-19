// The rails encode observations. A line spans only a pair of matching signals.
function drawGraph(host, trace, frames, cursor, jump, text, format) {
  const width = Math.max(235, Math.floor(host.getBoundingClientRect().width));
  const compact = width < 460;
  const left = compact ? 65 : 97;
  const right = width - (compact ? 12 : 19);
  const duration = Math.max(1, trace.until);
  const at = t => left + (right - left) * t / duration;
  const rail = kind => {
    if (["mark","input","queued","cleared","conflict","conflict_end"].includes(kind)) return "delivery";
    if (["disconnect","reconnect","connected"].includes(kind)) return "connection";
    if (["tool","tool_end","activity","edit","assistant"].includes(kind)) return "progress";
    return "phase";
  };
  const colors = {delivery:"#76baff", connection:"#ffbf75", phase:"#ae9aff", progress:"#46d9bf"};
  const lanes = ["delivery", "connection", "phase", "progress"]
    .filter(k => k !== "connection" || trace.events.some(e => rail(e[1]) === k));
  const y = lane => 25 + 34 * lanes.indexOf(lane);
  const base = 34 * lanes.length + 12;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", [0, 0, width, base + 25].join(" "));
  svg.setAttribute("aria-hidden", "true");
  function add(tag, attrs, label, parent = svg) {
    const n = document.createElementNS(ns, tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (label !== undefined) n.textContent = label;
    parent.append(n);
    return n;
  }
  const ticks = Math.min(compact ? 3 : 6, duration);
  for (let i = 0; i <= ticks; i++) {
    const t = Math.round(i * duration / ticks);
    const x = at(t);
    add("line", {x1:x,x2:x,y1:8,y2:base,stroke:"#344666","stroke-dasharray":"2 4"});
    add("text", {x, y:base + 17, fill:"#afc0db", class:"tick",
      "text-anchor": i === 0 ? "start" : i === ticks ? "end" : "middle"}, format(t));
  }
  for (const lane of lanes) {
    add("text", {x:0,y:y(lane)+4,fill:"#cedaf2",class:"lane"}, text(lane));
    add("line", {x1:left, x2:right, y1:y(lane), y2:y(lane), stroke:"#405270", "stroke-width":1});
  }
  const activeTime = frames[cursor].t;
  const playX = at(activeTime);
  const events = [];
  let queueStart, outage;
  for (const [i, [t, kind]] of trace.events.entries()) {
    if (kind === "queued") queueStart = t;
    if (kind === "disconnect") outage = t;
    const lane = rail(kind);
    const x = at(t), cy = y(lane), color = colors[lane];
    const alpha = i <= cursor ? 1 : 0.33;
    let from;
    if (kind === "cleared" && queueStart !== undefined) {
      from = queueStart;
      queueStart = undefined;
    }
    if (kind === "reconnect" && outage !== undefined) {
      from = outage;
      outage = undefined;
    }
    if (from !== undefined) {
      add("rect", {x:at(from), y:cy-4, width:x-at(from), height:8, fill:color, opacity:0.24*alpha});
    }
    if (kind === "mark") {
      add("line", {x1:x, x2:x, y1:7,y2:base, stroke:color, "stroke-dasharray":"4 4", opacity:alpha});
    }
    events.push({x,cy,kind,i,t,color,alpha});
  }
  add("line", {x1:playX, x2:playX, y1:4, y2:base, stroke:"#f8fafc","stroke-width":1.5});
  add("path", {d:"M"+(playX-4)+" 2h8l-4 6z",fill:"#fff"});
  for (const {x,cy,kind,i,t,color,alpha} of events) {
    const g = add("g", {opacity:alpha, class:"dot", "data-index":i});
    add("title", {}, format(t)+" · "+text("ev_"+kind), g);
    if (cursor === i) add("circle",{cx:x,cy,r:9,stroke:"#fff",fill:"none"},undefined,g);
    const shape = {stroke:"#142641", "stroke-width":1.8, fill:color};
    if (kind === "mark" || kind === "conflict") {
      add("path", {...shape, d:"M"+x+" "+(cy-7)+"l7 7 -7 7 -7 -7z"},undefined,g);
    } else if (["activity","tool","tool_end","edit"].includes(kind)) {
      add("rect", {...shape, x:x-3.5,y:cy-8,width:7,height:16,rx:3}, undefined, g);
    } else {
      add("circle",{...shape,cx:x,cy,r:5.5},undefined,g);
    }
    add("circle",{cx:x,cy,r:10,fill:"transparent"},undefined,g);
  }
  svg.addEventListener("click", event => {
    const dot = event.target.closest("[data-index]");
    if (dot) return jump(Number(dot.dataset.index));
    const x = event.clientX - svg.getBoundingClientRect().left;
    if (x < left - 8) return;
    let best = frames.length - 1;
    frames.forEach((f,i) => {
      if (Math.abs(at(f.t)-x) < Math.abs(at(frames[best].t)-x)) best = i;
    });
    jump(best);
  });
  host.replaceChildren(svg);
}
