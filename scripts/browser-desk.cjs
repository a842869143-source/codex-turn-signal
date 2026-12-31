// User-facing review queue, local collections and aggregate-only handoff.
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");

const tab = name => '[data-id="tab-'+name+'Checks"]';
const current = '#checkList [aria-current="true"]';
async function counts(page, pending, later, done) {
  assert.deepEqual(await page.locator("#checkTabs .count").allTextContents(),
    [pending,later,done].map(String));
  assert.match(await page.textContent("#deskCount"),new RegExp("\\b"+pending+"\\b"));
}
async function focusOn(page, selector) {
  assert.ok(await page.locator(selector).evaluate(el=>el===el.ownerDocument.activeElement),
    "Expected focus on "+selector);
}

async function review(page, waitFor, checkWidth) {
  // Set up the virtual clock before the app registers its snooze timer.
  await page.clock.install();
  await page.reload();
  await waitFor(page,"#reviewStart small","5");
  await page.keyboard.press("i");
  await focusOn(page,"#deskTitle");
  await counts(page,5,0,0);
  await page.waitForSelector("#checkGraph svg");
  const first = await page.getAttribute(current,"data-id");
  await page.keyboard.press("j");
  await focusOn(page,current);
  const second = await page.getAttribute(current,"data-id");
  assert.notEqual(first,second);
  await page.keyboard.press("k");
  assert.equal(await page.getAttribute(current,"data-id"),first);
  await page.keyboard.press("Enter");
  await focusOn(page,"#overview");
  await page.keyboard.press("Escape");
  await focusOn(page,current);
  assert.equal(await page.getAttribute(current,"data-id"),first);
  // Tab changes focus without changing selection. Enter must open the
  // focused record, not the one previously previewed.
  await page.keyboard.press("Tab");
  await focusOn(page,'[data-id="'+second+'"]');
  const focusedTitle=await page.textContent('[data-id="'+second+'"] strong');
  await page.keyboard.press("Enter");
  await waitFor(page,"#heading",focusedTitle);
  await page.keyboard.press("Escape");
  assert.equal(await page.getAttribute(current,"data-id"),second);
  await page.keyboard.press("k");
  const record = page.locator("#checkRecords button").last();
  const stamp = await record.locator("time").textContent();
  await record.click();
  await waitFor(page,"#stamp",stamp);
  await page.click("#overview");
  await counts(page,5,0,0);

  await page.keyboard.press("e");
  await counts(page,4,0,1);
  assert.equal(await page.getAttribute(current,"data-id"),second);
  await page.click("#checkUndo");
  await counts(page,5,0,0);
  await focusOn(page,current);
  assert.equal(await page.getAttribute(current,"data-id"),first);
  assert.ok(await page.isHidden("#checkUndo"));

  await page.selectOption("#snoozeLength","15");
  await page.click("#checkLater");
  await counts(page,4,1,0);
  await page.click(tab("deferred"));
  assert.equal(await page.getAttribute(current,"data-id"),first);
  await page.click("#checkRestore");
  await counts(page,5,0,0);
  assert.ok(await page.isVisible("#checkEmpty"));
  await page.click("#checkBack");
  await page.selectOption("#snoozeLength","5");
  await page.click("#checkLater");
  await page.clock.fastForward(4*60000);
  await counts(page,4,1,0);
  await page.clock.fastForward(2*60000);
  await counts(page,5,0,0);
  assert.ok(await page.isHidden("#checkUndo"));

  await page.click("#language");
  await page.click("#theme");
  await waitFor(page,"#deskTitle","核对清单");
  for (const width of [320,390,740,741,885,1280]) {
    await page.setViewportSize({width,height:800});
    await checkWidth(page);
    await page.keyboard.press("j");
    await focusOn(page,width<=740 ? "#checkName" : current);
    await page.keyboard.press("k");
    await counts(page,5,0,0);
  }
  await page.click("#language");
  await page.click("#checkDone");
  for (let i=0;i<4;i++) await page.keyboard.press("e");
  await counts(page,0,0,5);
  await focusOn(page,"#deskTitle");
  await waitFor(page,"#checkEmpty","Nothing left");
  await page.click(tab("done"));
  await page.click("#checkRestore");
  await counts(page,1,0,4);
  await page.keyboard.press("Escape");
  await focusOn(page,"#reviewStart");
  await waitFor(page,"#reviewStart small","1");
  assert.equal(await page.locator(".session-go").count(),7);
  await page.reload();
  await waitFor(page,"#reviewStart small","5");
}

async function handoff(page, total) {
  await page.click("#deskSummary");
  const preview=await page.textContent("#handoffPreview");
  assert.ok(preview.includes("Total "+total));
  assert.doesNotMatch(preview,/private-test|Another session|Session \d+|Trace \d+|\d\d:\d\d/);
  const saved=page.waitForEvent("download");
  await page.getByRole("button",{name:"Save Markdown",exact:true}).click();
  const file=await saved;
  assert.equal(file.suggestedFilename(),"turn-signal-overview.md");
  assert.equal(await fs.readFile(await file.path(),"utf8"),preview+"\n");
  return preview;
}

// All filenames are synthetic and must stay out of the DOM and exports.
const input=(data,i)=>({name:"private-test-"+i+".json",mimeType:"application/json",
  buffer:Buffer.from(typeof data==="string"?data:JSON.stringify(data))});
async function collection(page, waitFor, checkWidth, download) {
  const good={format:"turn-signal/1",source:"rollout",clock:"seconds",until:5389,
    events:[[0,"turn"],[5389,"end"]]};
  const steps={...good,source:"exec",clock:"steps",until:12,events:[[0,"turn"],[7,"error"]]};
  const gap={...good,source:"history",until:300,events:[[0,"window"],[77,"input"],[300,"gap"]]};
  await page.setInputFiles("#file",[good,steps,gap].map(input));
  await waitFor(page,"#boardTitle","Local traces");
  await focusOn(page,"#boardTitle");
  assert.equal(await page.locator(".session-go").count(),3);
  assert.ok(await page.isHidden("#findSend"));
  assert.equal(await page.textContent('[data-id="go-02"] time'),"#12");
  await page.fill("#boardSearch","#7");
  assert.equal(await page.locator(".session-go").count(),1);
  await page.keyboard.press("Enter");
  await waitFor(page,"#stamp","#7");
  await page.click("#overview");
  await page.fill("#boardSearch","");
  await page.click('[data-id="star-02"]');
  await page.keyboard.press("Control+k");
  await page.fill("#jumpInput","Review queue");
  await page.keyboard.press("Enter");
  await counts(page,2,0,0);
  assert.equal(await page.textContent("#checkDuration"),"#12");
  assert.equal(await page.textContent("#checkAxisTitle"),"Event sequence");
  await page.click("#checkNext");
  assert.ok(await page.isVisible("#checkLimit"));
  await page.click("#checkDone");
  await counts(page,1,0,1);
  const summary=await handoff(page,3);
  assert.match(summary,/Reviewed · 1/);
  assert.doesNotMatch(summary,/rollout|exec\b|5389/);
  await page.click("#deskClose");

  // A malformed, oversized or excessive selection must not partially replace
  // the current collection, including its stars and review decisions.
  const large=JSON.stringify(good).padEnd(65536);
  for (const [files,message] of [
    [[steps,{...good,title:"private-test-secret"},good],"file 2"],
    [[steps,good,large+" "],"file 3"],
    [Array(13).fill(steps),"up to 12"]
  ]) {
    await page.setInputFiles("#file",files.map(input));
    await waitFor(page,"#toast",message);
    assert.equal(await page.locator(".session-go").count(),3);
    assert.equal(await page.getAttribute('[data-id="star-02"]',"aria-pressed"),"true");
    assert.equal(await page.textContent("#reviewStart small"),"1");
    assert.equal(await page.inputValue("#file"),"");
    assert.ok(!(await page.content()).includes("private-test"));
  }
  await page.setViewportSize({width:340,height:770});
  await checkWidth(page);
  await page.click("#reviewStart");
  await checkWidth(page);
  await page.click("#checkGo");
  await waitFor(page,"#stamp","#12");
  await checkWidth(page);
  assert.deepEqual(JSON.parse(await download(page,"Save JSON")),steps);
  const html=String(await download(page,"Save offline HTML"));
  assert.doesNotMatch(html,/private-test|"source":"rollout"|"source":"history"/);
  const bundle=JSON.parse(html.match(/const bundled = (.+);\n/)[1]);
  assert.deepEqual(Object.keys(bundle.details),["import"]);
  assert.deepEqual(bundle.details.import.trace,steps);
  await page.keyboard.press("Escape");
  await counts(page,1,0,1);

  // Drop the maximum batch size, including a file exactly at the byte limit.
  await page.evaluate(files=>{
    const dataTransfer=new DataTransfer();
    files.forEach((body,i)=>dataTransfer.items.add(
      new File([body],"private-test-"+i+".json",{type:"application/json"})));
    document.dispatchEvent(new DragEvent("drop",{dataTransfer,cancelable:true}));
  },[large,...Array(11).fill(JSON.stringify(steps))]);
  await waitFor(page,"#reviewStart small","11");
  assert.equal(await page.locator(".session-go").count(),12);
  assert.equal(await page.getAttribute('[data-id="star-02"]',"aria-pressed"),"false");
  assert.ok(!(await page.content()).includes("private-test"));
  await page.click("#reviewStart");
  await counts(page,11,0,0);
  assert.ok(await page.isHidden("#checkUndo"));
  await page.keyboard.press("Escape");
  const receipts=["turn","input"].map(kind=>({...good,source:"desktop",until:20,
    events:[[0,"turn"],[1,"mark"],[2,"queued"],[4,kind]]}));
  await page.setInputFiles("#file",receipts.map(input));
  await waitFor(page,"#reviewStart small","2");
  await page.click("#reviewStart");
  const distinct=await handoff(page,2);
  assert.match(distinct,/New turn, still queued\*\* × 1/);
  assert.match(distinct,/New input, still queued\*\* × 1/);
  await page.click("#deskClose");
  await page.click("#exitBatch");
  await waitFor(page,"#reviewStart small","5");
  assert.equal(await page.locator(".session-go").count(),7);
}

async function privateHandoff(page,url,waitFor) {
  // One synthetic alert with an explicitly revealed title. Keep the server's
  // fixture unchanged, and catch any attempt to submit a write from this UI.
  const ops=[];
  await page.route(url+"api",async route=>{
    const request=route.request().postDataJSON();
    ops.push(request.op);
    if (!["load","titles"].includes(request.op)) return route.fulfill({status:400});
    const response=await route.fetch();
    if (request.op==="titles") return route.fulfill({response});
    const data=await response.json();
    const r=data.rows.find(row=>row.key==="01");
    Object.assign(r.final,{state:"error",phase:"error"});
    r.events.push([r.final.t,"error"]);
    if (data.selected===r.key) {
      data.detail.trace.events=r.events;
      data.detail.frames.splice(-1,1,{...r.final,kind:"error"},r.final);
    }
    await route.fulfill({response,json:data});
  });
  await page.reload();
  await page.waitForSelector('[data-id="go-01"]');
  await page.click("#reviewStart");
  const masked=await handoff(page,2);
  await page.click("#deskNames");
  await waitFor(page,"#checkName","private-test-title");
  assert.equal(await page.locator("#checkName b").count(),0);
  assert.equal(await handoff(page,2),masked);
  // Masking in the queue must scrub the now-hidden detail heading as well.
  await page.click("#checkGo");
  await waitFor(page,"#heading","private-test-title");
  await page.keyboard.press("i");
  await page.click("#deskNames");
  await waitFor(page,"#checkName","Session 01");
  assert.ok(!(await page.content()).includes("private-test-title"));
  assert.ok(ops.every(op=>op==="load" || op==="titles"));
}

module.exports=async function({pageFor,waitFor,checkWidth,browser,url,demoURL,download}) {
  const demo=await pageFor(browser,demoURL,1300,880,"en-US");
  try {
    await review(demo,waitFor,checkWidth);
    await collection(demo,waitFor,checkWidth,download);
  } finally {await demo.close();}
  const live=await pageFor(browser,url,1200,850,"en-US");
  try {await privateHandoff(live,url,waitFor);}
  finally {await live.close();}
  console.log("Review queue, keyboard focus, snooze, local collections and private handoff OK");
};
