// Optional Playwright test. The application itself does not use Node.
"use strict";
const assert = require("node:assert/strict");
const {spawn, execFileSync} = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright-core");
const root = path.resolve(__dirname, "..");
const python = process.env.TURN_SIGNAL_PYTHON || "python";
const artifacts = process.env.TURN_SIGNAL_ARTIFACTS;
const options = {cwd:root, windowsHide:true, timeout:15000};
const errors = [];

async function pageFor(browser, url, width, height, locale, deviceScaleFactor=1) {
  const page = await browser.newPage({viewport:{width,height}, locale, deviceScaleFactor, colorScheme:"light"});
  page.setDefaultTimeout(7000);
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => {if (m.type() === "error") errors.push(m.text().slice(0,160));});
  page.on("request", r => {
    if (!r.url().startsWith("file:") && !r.url().startsWith("http://127.0.0.1:") &&
        !r.url().startsWith("data:") && !r.url().startsWith("blob:")) errors.push(["Unexpected request",new URL(r.url()).origin,new URL(r.url()).protocol,r.resourceType()]);
  });
  if (url.startsWith("file:")) {
    await page.context().setOffline(true);
  } else {
    // Exercise the real loopback server and verify the exact assets loaded by this test.
    await page.route(url+"**", async route => {
      const response = await route.fetch();
      const pathname = new URL(route.request().url()).pathname;
      if (route.request().method() === "GET") {
        const file = pathname === "/" ? "index.html" : pathname.slice(1);
        const expected = await fs.readFile(path.join(root,"turnsignal","web",file));
        if (!(await response.body()).equals(expected)) errors.push("Byte mismatch " + file);
      }
      await route.fulfill({response});
    });
  }
  await page.goto(url);
  await page.waitForSelector("#graph svg:visible, #board .session-go:visible");
  await checkWidth(page);
  return page;
}
async function checkWidth(page) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector("main");
    const doc = document.documentElement;
    return Math.max(doc.scrollWidth - doc.clientWidth, main.scrollWidth - main.clientWidth);
  });
  assert.ok(overflow <= 1, "Overflow " + overflow + " at " + page.viewportSize().width);
}
async function waitFor(page, selector, part) {
  await page.locator(selector).filter({hasText:part}).first().waitFor();
}
async function download(page, label) {
  await page.click("#save");
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:label,exact:true}).click();
  return fs.readFile(await (await download).path());
}
async function play(page) {
  await page.click("#prev");
  assert.ok(await page.isVisible("#timeNote"));
  await page.click("#latest");
  assert.ok(await page.isDisabled("#next"));
}
async function replayControls(page) {
  assert.equal(await page.locator("#graph .lane").count(),4);
  assert.equal(await page.locator("#graph .band").count(),2);
  await page.click("#more");
  assert.equal(await page.textContent("#fit"),"2×");
  await page.click("#fit");
  assert.ok(await page.isDisabled("#less"));
  await page.click("#speed");
  assert.equal(await page.textContent("#speed"),"2×");
  await page.click("#order");
  const current = page.locator(".event[aria-current=true] time");
  await page.locator(".event").nth(4).click();
  assert.equal(await current.textContent(),"00:23");
  assert.equal(await page.textContent("#stamp"),"00:23");
  assert.equal(await page.inputValue("#scrub"),"4");
  await page.keyboard.press("ArrowRight");
  assert.equal(await current.textContent(),"00:26");
  await page.keyboard.press("ArrowRight");
  assert.equal(await current.textContent(),"00:32");
  await page.keyboard.press("=");
  assert.equal(await page.textContent("#fit"),"2×");
  await page.keyboard.press("0");
  assert.equal(await page.textContent("#fit"),"1×");
  await page.keyboard.press("End");
  assert.ok(await page.isHidden("#timeNote"));
  await page.locator("#scrub").focus();
  await page.keyboard.press("Home");
  assert.equal(await current.textContent(),"00:00");
  await page.click("#latest");
  await page.click("#order");
  assert.equal(await current.textContent(),"01:06");
  await page.click("#help");
  assert.ok(await page.isVisible("#dialog .shortcuts"));
  await page.keyboard.press("Escape");
  assert.ok(await page.isHidden("#dialog"));
  await page.emulateMedia({colorScheme:"dark"});
  await page.waitForSelector('html[data-theme="dark"]');
  await page.click("#theme");
  assert.equal(await page.locator("html").getAttribute("data-theme"),"light");
  await page.emulateMedia({colorScheme:"light"});
  await page.emulateMedia({colorScheme:"dark"});
  assert.equal(await page.locator("html").getAttribute("data-theme"),"light");
  await checkWidth(page);
}
async function sidebar(page) {
  const drawer = page.viewportSize().width <= 880;
  if (!drawer) await page.click("#closeRail");
  assert.ok(await page.isHidden("#rail"));
  await page.click("#browse");
  assert.equal(await page.isVisible("#cover"),drawer);
  await page.fill("#search","no-such-case");
  assert.equal(await page.locator(".thread").count(),0);
  await page.click(".no-results button");
  assert.equal(await page.locator(".thread").count(),7);
  await page.click('[data-key="silence"]');
  assert.equal(await page.isVisible("#rail"),!drawer);
  assert.equal(await page.textContent("#facts .elapsed"),"03:06");
  assert.match(await page.textContent("#state"), /03:06/);
}
// These interactions run in the downloaded HTML with the network disabled.
async function inspectRange(page) {
  await page.click("#caseStudy");
  await waitFor(page,"#stamp","00:32");
  await waitFor(page,"#pointA","00:23");
  assert.equal(await page.locator("#graph .selection").count(),1);
  assert.equal(await page.locator(".event:visible").count(),3);
  assert.match(await page.textContent("#rangeDuration"),/^9\s?(s|秒)/);
  assert.match(await page.textContent("#rangeStats"),/1 turn|1 个新回合/);
  await checkWidth(page);
  await page.click("#swapEnds");
  await waitFor(page,"#stamp","00:23");
  await waitFor(page,"#pointA","00:32");
  await page.click("#save");
  const summary=await page.textContent("#summaryText");
  assert.ok(["00:23","00:32","01:06","unconfirmed","new_turn"].every(item=>summary.includes(item)));
  assert.ok(!summary.includes("private-test"));
  await page.keyboard.press("Escape");
  await page.click("#rangeOnly");
  assert.equal(await page.locator(".event:visible").count(),13);
  await page.click("#rangeOnly");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  assert.ok(await page.isDisabled("#rangeOnly"));
  assert.equal(await page.locator(".event:visible").count(),13);
  await page.keyboard.press("ArrowLeft");
  assert.equal(await page.locator(".event:visible").count(),2);
  await page.keyboard.press("c");
  assert.ok(await page.isHidden("#rangeBar"));
  await page.click("#eventFilter");
  await page.fill("#eventQuery","00:32");
  assert.equal(await page.locator(".event:visible").count(),1);
  await page.keyboard.press("Enter");
  await waitFor(page,"#stamp","00:32");
  await page.fill("#eventQuery","no such event");
  await page.waitForSelector("#noEvents:visible");
  await page.click("#clearEvents");
  assert.equal(await page.locator(".event:visible").count(),13);
  await page.click("#eventFilter");
  await page.keyboard.press("Control+k");
  await page.fill("#jumpInput","silence");
  await page.keyboard.press("Enter");
  await waitFor(page,"#stamp","03:29");
  await page.click("#quick");
  await page.fill("#jumpInput","00:23");
  await page.keyboard.press("Enter");
  await waitFor(page,"#stamp","00:23");
  await page.keyboard.press("o");
  await page.waitForSelector("#caseStudy:visible");
}

async function shareOffline(page,browser,folder) {
  await page.click("#caseStudy");
  await page.click("#eventFilter");
  await page.fill("#eventQuery","private-test-filter");
  const md=String(await download(page,"Save Markdown"));
  assert.ok(md.includes("00:23") && md.includes("00:32") && md.includes("01:06"));
  assert.ok(!md.includes("private-test"));
  const report=await download(page,"Save offline HTML");
  assert.ok(!report.includes("private-test"));
  assert.ok(!report.includes('"mode":"examples"'));
  assert.ok(!report.includes('"entries":'));
  const file=path.join(folder,"compare.html");
  await fs.writeFile(file,report);
  const first=await pageFor(browser,pathToFileURL(file).href,1150,800,"en-US");
  await waitFor(first,"#pointA","00:23");
  await waitFor(first,"#pointB","00:32");
  assert.equal(await first.locator(".event:visible").count(),3);
  assert.equal(await first.inputValue("#eventQuery"),"");
  assert.ok(await first.isHidden("#returnLive"));
  await first.click("#swapEnds");
  const reversed=await download(first,"Save offline HTML");
  assert.ok(Math.abs(reversed.length-report.length)<16,"Re-export must not embed the parent page");
  const secondPath=path.join(folder,"reverse.html");
  await fs.writeFile(secondPath,reversed);
  const second=await pageFor(browser,pathToFileURL(secondPath).href,375,800,"en-US");
  await waitFor(second,"#pointB","00:23");
  await waitFor(second,"#pointA","00:32");
  await second.close();
  const trace={format:"turn-signal/1",source:"exec",clock:"steps",until:8,events:[[0,"turn"],[3,"input"]]};
  await first.setInputFiles("#file",{name:"private-test-file.json",mimeType:"application/json",
    buffer:Buffer.from(JSON.stringify(trace))});
  await waitFor(first,"#stamp","#8");
  await first.click("#prev");
  const replacement=await download(first,"Save offline HTML");
  for (const token of ['"source":"example"','"kind":"queued"',"private-test-file"])
    assert.ok(!replacement.includes(token));
  const thirdPath=path.join(folder,"replacement.html");
  await fs.writeFile(thirdPath,replacement);
  const third=await pageFor(browser,pathToFileURL(thirdPath).href,885,800,"en-US");
  await waitFor(third,"#stamp","#3");
  assert.ok(await third.isHidden("#rangeBar"));
  assert.deepEqual(JSON.parse(await download(third,"Save JSON")),trace);
  await third.close();
  await first.click("#returnLive");
  await waitFor(first,"#pointA","00:23");
  await waitFor(first,"#pointB","00:32");
  await first.close();
  await page.click("#overview");
  console.log("Offline report round trip, privacy, selected event and A/B positions OK");
}

async function localImport(page) {
  const events=[[0,"mark"],[0,"queued"],[0,"turn"],[0,"input"],[4,"activity"]];
  const trace={format:"turn-signal/1",source:"desktop",clock:"seconds",until:5,events};
  const choose=raw=>page.setInputFiles("#file",{name:"safe.json",mimeType:"application/json",buffer:Buffer.from(raw)});
  await choose(JSON.stringify(trace));
  await waitFor(page,"#result","still queued");
  await page.click("#compare");
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  assert.match(await page.textContent("#rangeDuration"),/same second/i);
  assert.deepEqual(JSON.parse(await download(page,"Save JSON")),trace);
  await choose(JSON.stringify({...trace,title:"private-test-hidden"}));
  await page.waitForSelector("#toast:visible");
  assert.ok(!(await page.content()).includes("private-test-hidden"));
  await waitFor(page,"#stamp","00:00");
  await page.click("#returnLive");
  await page.waitForSelector("#caseStudy:visible");
}

async function checkLibrary(page) {
  assert.equal(await page.locator(".session-go").count(),7);
  // The walkthrough printed in both READMEs must work without a network.
  await page.keyboard.press("f");
  await page.click('[data-id="slot-8"]');
  assert.equal(await page.textContent("#windowTitle"),"04:00 – 04:29");
  assert.equal(await page.locator(".session-go").count(),2);
  await page.click('[data-id="go-retry"] strong');
  await waitFor(page,"#stamp","04:27");
  await page.keyboard.press("Escape");
  assert.equal(await page.getAttribute('[data-id="slot-8"]',"aria-pressed"),"true");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".session-go").count(),7);
  await page.click('[data-id="scope-attention"]');
  assert.equal(await page.locator(".session-go").count(),5);
  await page.click('[data-id="scope-all"]');
  await page.click('[data-id="star-blocked"]');
  assert.equal(await page.locator(".session-go").first().getAttribute("data-id"),"go-blocked");
  await page.click('[data-id="scope-following"]');
  assert.equal(await page.locator(".session-go").count(),1);
  await page.click('[data-id="star-blocked"]');
  await page.click(".no-results button:visible");
  await page.click("#boardSort");
  assert.equal(await page.locator(".session-go").first().getAttribute("data-id"),"go-blocked");
  await page.click("#boardSort");
  await page.keyboard.press("/");
  assert.equal(await page.evaluate(()=>document.activeElement.id),"boardSearch");
  await page.fill("#boardSearch","断线");
  const row='[data-id="go-retry"]';
  await waitFor(page,row+" .hit","00:14");
  assert.ok(await page.isVisible(row+" .hit-ring"));
  await page.keyboard.press("Enter");
  await waitFor(page,"#stamp","00:14");
  await page.click("#overview");
  assert.equal(await page.inputValue("#boardSearch"),"断线");
  await page.fill("#boardSearch","00:26");
  await waitFor(page,row+" .hit","00:26");
  await page.click(row+" strong");
  await waitFor(page,"#stamp","00:26");
  await page.click("#overview");
  await page.fill("#boardSearch","等待批准");
  assert.equal(await page.locator(".session-go").count(),1);
  await page.keyboard.press("ArrowDown");
  assert.ok(await page.locator(".session-go:focus .hit").count());
  await checkWidth(page);
  await page.fill("#boardSearch","no matching example");
  await page.click("#sessions .no-results button");
  await page.click("#findSend");
  assert.equal(await page.locator(".slice").count(),10);
  assert.equal(await page.locator(".session-go").count(),6);
  await checkWidth(page);
  await page.click('[data-id="slot-0"]');
  assert.equal(await page.locator(".session-go").count(),0);
  await page.click('[data-id="slot-9"]');
  assert.equal(await page.locator(".session-go").count(),1);
  await page.click('[data-id="go-same-turn"] strong');
  await page.waitForSelector("#facts .inputCount");
  assert.equal(await page.textContent("#stamp"),"04:38");
  assert.equal(await page.textContent("#facts .inputCount"),"2");
  await checkWidth(page);
  await page.click("#returnLive");
  assert.equal(await page.getAttribute('[data-id="slot-9"]',"aria-pressed"),"true");
  await page.click("#resetWindow");
  assert.equal(await page.locator(".session-go").count(),6);
  await page.keyboard.press("Escape");
  await page.locator('[data-id="go-retry"] strong').click();
  await page.waitForSelector("#graph svg");
  await page.keyboard.press("m");
  assert.equal(await page.locator(".event:visible").count(),9);
  await page.click("#prev");
  assert.equal(await page.textContent("#stamp"),"00:33");
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.textContent("#stamp"),"01:06");
  await page.click("#moments");
  assert.equal(await page.locator(".event:visible").count(),13);
  await page.keyboard.press("o");
  const track=page.locator('[data-id="go-retry"] .strip svg');
  const rect=await track.boundingBox();
  await page.mouse.move(rect.x+rect.width*23/66,rect.y+rect.height/2);
  await waitFor(page,".strip-tip:visible","00:23");
  await page.mouse.click(rect.x+rect.width*23/66,rect.y+rect.height/2);
  await waitFor(page,"#stamp","00:23");
  await page.click("#latest");
}
async function checkBoardLive(page, fixture) {
  await waitFor(page,'[data-id="go-01"]',"Session 01");
  assert.equal(await page.locator(".session-go").count(),2);
  assert.equal(await page.locator("#inbox .unread").count(),0);
  await page.click('[data-id="star-02"]');
  await page.waitForSelector('[data-id="star-02"][aria-pressed=true]');
  assert.equal(await page.locator(".session-go").first().getAttribute("data-id"),"go-02");
  await page.click('[data-id="star-02"]');
  await page.waitForSelector('[data-id="star-02"][aria-pressed=false]');
  await page.click("#health");
  await page.waitForSelector(".source-row");
  assert.equal(await page.locator(".source-row").count(),4);
  assert.ok(!(await page.innerText("#modalBody")).includes("private-test"));
  await page.getByRole("button",{name:"Check again"}).click();
  await page.waitForSelector(".health-heading");
  await page.keyboard.press("Escape");
  await page.click("#hold");
  await waitFor(page,"#boardNote","paused");
  await page.click("#hold");
  await waitFor(page,"#boardNote","Refresh");
  await page.click("#titles");
  await waitFor(page,"#sessions","<b>private-test-title</b>");
  assert.equal(await page.locator("#sessions b").count(),0);
  await page.click("#titles");
  assert.ok(!(await page.content()).includes("private-test-title"));
  await page.click('[data-id="go-01"] strong');
  await page.click("#names");
  await waitFor(page,"#heading","<b>private-test-title</b>");
  await page.click("#overview");
  await page.click("#titles");
  assert.ok(!(await page.content()).includes("private-test-title"));
  fixture("other");
  await page.click("#findSend");
  await waitFor(page,"#windowStats","2 inputs");
  assert.equal(await page.locator(".session-go").count(),2);
  const captured=await page.textContent("#windowTitle");
  fixture("other-again");
  await page.click('[data-id="go-02"] strong');
  await waitFor(page,"#facts .inputCount","1");
  const json=JSON.parse(await download(page,"Save JSON"));
  assert.equal(json.source,"history");
  assert.deepEqual(Object.keys(json).sort(),["clock","events","format","source","until"]);
  assert.equal(json.events.filter(e=>e[1]==="input").length,1);
  const html=await download(page,"Save offline HTML");
  assert.ok(!html.includes("private-test-"));
  assert.ok(!html.includes('"captured":'));
  assert.ok(!html.includes('"entries":'));
  await page.click("#returnLive");
  assert.equal(await page.textContent("#windowTitle"),captured);
  await page.click("#exitFind");
  await page.click("#findSend");
  await waitFor(page,"#windowStats","3 inputs");
  await page.click("#exitFind");
  // A new turn and a later input in that same running turn are distinct
  // observations, collected into one unread session.
  await waitFor(page,"#inbox .unread","2");
  await waitFor(page,'[data-id="scope-unreadRows"] .count',"1");
  await page.keyboard.press("u");
  await waitFor(page,"#heading","Session 02");
  assert.equal(await page.locator("#inbox .unread").count(),0);
  await page.keyboard.press("o");
  await page.click('[data-id="go-01"] strong');
  await page.waitForSelector("#graph svg");
}
async function demo(browser, folder) {
  const offline = path.join(folder,"demo.html");
  await fs.writeFile(offline,execFileSync(python,["-B","-m","turnsignal","html"], options));
  for (const [width,height,locale] of [[1400,888,"en-US"], [1360,900,"zh-CN"],
      [880,800,"en-US"], [390,844,"zh-CN"], [340,780,"en-US"]]) {
    const page = await pageFor(browser,pathToFileURL(offline).href,width,height,locale);
    assert.ok(await page.isHidden("#live"));
    assert.equal(await page.locator(".thread").count(),7);
    if (width===1400) await shareOffline(page,browser,folder);
    await inspectRange(page);
    if (locale==="en-US") await localImport(page);
    await checkLibrary(page);
    await play(page);
    await replayControls(page);
    await sidebar(page);
    await page.click("#language");
    await checkWidth(page);
    await page.close();
    console.log("Offline example library OK", width, locale);
  }
}
async function scenarios(browser, url) {
  for (const [locale,suffix] of [["en-US",""],["zh-CN","-zh"]]) {
    const page = await pageFor(browser,url,1440,920,locale,artifacts ? 2 : 1);
    const capture = async name => {
      if (!artifacts) return;
      await page.mouse.move(0,0);
      await page.screenshot({path:path.join(artifacts,name+".png"),animations:"disabled"});
    };
    await page.click("#examples");
    await page.waitForSelector('[data-id="go-retry"]');
    await capture("overview"+suffix);
    await page.click("#theme");
    await capture("overview"+suffix+"-dark");
    await page.click("#theme");
    await page.click("#caseStudy");
    await page.waitForSelector("#pointB strong");
    await capture("compare"+suffix);
    await page.click("#theme");
    await capture("compare"+suffix+"-dark");
    await page.click("#theme");
    await page.click("#overview");
    await page.click("#findSend");
    await page.waitForSelector('[data-id="slot-8"]');
    await capture("finder"+suffix);
    await page.click("#exitFind");
    await page.click('[data-id="go-retry"] strong');
    await page.waitForSelector('[data-key="retry"][aria-current=true]');
    await capture("retry"+suffix);
    await page.click("#theme");
    await capture("retry"+suffix+"-dark");
    await page.click("#theme");
    await page.click('[data-key="silence"]');
    await page.waitForSelector('[data-key="silence"][aria-current=true]');
    await capture("quiet"+suffix);
    await page.close();
  }
}
async function stressTrace(page) {
  const openTrace = async (clock,until,events) => {
    const trace = {format:"turn-signal/1",source:"exec",clock,until,events};
    await page.setInputFiles("#file",{name:"test.json",mimeType:"application/json",
      buffer:Buffer.from(JSON.stringify(trace))});
    await waitFor(page,"#frameCount",(events.length+1)+" / "+(events.length+1));
  };
  await openTrace("steps",7,[[0,"queued"],[2,"cleared"],[4,"turn"],[6,"tool"]]);
  assert.equal(await page.textContent("#timelineTitle"),"Event sequence");
  assert.equal(await page.textContent("#stamp"),"#7");
  assert.equal(await page.textContent("#facts .source"),"Event order only");
  assert.equal(await page.locator("#graph .interval-label").textContent(),"In queue");
  await openTrace("seconds",5,Array.from({length:512},(_,i)=>[0,i%2?"edit":"tool"]));
  assert.equal(await page.textContent("#graph .cluster-count"),"512");
  await page.click("#graph .cluster");
  assert.equal(await page.inputValue("#scrub"),"0");
  await page.click("#graph .cluster");
  assert.equal(await page.inputValue("#scrub"),"1");
  await page.keyboard.press("End");
  await page.keyboard.press("m");
  assert.equal(await page.locator(".event:visible").count(),2);
  await page.click("#prev");
  assert.equal(await page.inputValue("#scrub"),"0");
  assert.equal(JSON.parse(await download(page,"Save JSON")).events.length,512);
  await page.setViewportSize({width:320,height:720});
  await openTrace("seconds",31622400,[[0,"turn"],[31622400,"end"]]);
  await checkWidth(page);
  await openTrace("seconds",0,[]);
  assert.ok(await page.isDisabled("#play"));
  assert.ok(await page.isDisabled("#more"));
  await checkWidth(page);
}
async function live(browser, url, folder, fixture) {
  const page = await pageFor(browser,url,1380,900,"en-US");
  await checkBoardLive(page,fixture);
  console.log("Live overview, stars, title masking, fixed snapshot and unread shortcut OK");
  assert.equal(await page.textContent("#heading"),"Session 01");
  for (const width of [340,390,620,801,885,1000,1380]) {
    await page.setViewportSize({width,height:900});
    await checkWidth(page);
  }
  await page.click("#names");
  await waitFor(page,"#heading","<b>private-test-title</b>");
  assert.equal(await page.locator("#heading b").count(),0);
  await page.click("#compare");
  for (const id of ["mark","star","pause","refresh"]) assert.ok(await page.isDisabled("#"+id));
  await page.click("#compare");
  await page.click("#mark");
  await waitFor(page,"#mark","Clear checkpoint");
  for (const [step,message] of [["queue","A message is queued"],
      ["clear","Delivery is uncertain"],["turn","A new turn appeared"]]) {
    fixture(step);
    await page.click("#refresh");
    await waitFor(page,"#verdict h2",message);
  }
  const unread=Number(await page.textContent("#inbox .unread"));
  assert.ok(unread>=3);
  await page.click("#refresh");
  await page.click("#inbox");
  assert.equal(await page.locator(".change.unseen").count(),unread);
  assert.equal(await page.locator(".change:not(.unseen)").count(),2);
  await page.getByRole("button",{name:"Mark all read"}).click();
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#inbox .unread").count(),0);
  const json = await download(page, "Save JSON");
  await page.click("#compare");
  const selectedA=await page.textContent("#pointA");
  const html = await download(page, "Save offline HTML");
  const summary=await download(page,"Save Markdown");
  await page.click("#compare");
  for (const buf of [json,html,summary]) assert.ok(!buf.includes("private-test-"));
  const selected = JSON.parse(json);
  assert.equal(selected.source, "desktop");
  assert.ok(selected.events.some(e=>e[1]==="cleared"));
  const report = path.join(folder,"report.html");
  await fs.writeFile(report,html);
  const imported = await pageFor(browser,pathToFileURL(report).href,1120,810,"en-US");
  await waitFor(imported,"#verdict h2","A new turn appeared");
  assert.deepEqual(JSON.parse(await download(imported,"Save JSON")), selected);
  assert.equal(await imported.textContent("#pointA"),selectedA);
  assert.ok(await imported.isVisible("#rangeBar"));
  await imported.close();
  await page.click("#recent");
  await waitFor(page,"#verdict h2","2 inputs · 2 turns");
  await page.click("#returnLive");
  await waitFor(page,"#heading","Session 01");
  await waitFor(page,"#mark","Clear checkpoint");
  await page.click("#mark");
  await waitFor(page,"#mark","Mark before sending");
  await page.click("#prev");
  assert.ok(await page.isDisabled("#star"));
  await page.click("#latest");
  await page.click("#pause");
  assert.ok(await page.isDisabled("#star"));
  assert.ok(await page.isDisabled("#mark"));
  await page.click("#pause");
  fixture("gap");
  await page.click("#refresh");
  await waitFor(page,"#notice","Missing data");
  await waitFor(page,"#result","Some evidence is missing");
  assert.ok(await page.isDisabled("#mark"));
  await page.setInputFiles("#file",{name:"report.json",mimeType:"application/json",buffer:json});
  await waitFor(page,"#verdict h2","A new turn appeared");
  await play(page);
  await stressTrace(page);
  await page.close();
  console.log("Live fixture, checkpoint, queue, five-minute history, privacy, exports and replay OK");
}
async function run() {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(),"turn-signal-browser-"));
  const home = path.join(folder,"test-home");
  const fixture = step => execFileSync(python,["-B","scripts/browser-fixture.py",home,step],options);
  let browser, server;
  try {
    fixture("init");
    server = spawn(python,["-B","-m","turnsignal","live","--no-browser","--home",home],
                   {cwd:root,windowsHide:true});
    server.stderr.on("data",data=>console.error(String(data)));
    const url = await new Promise((resolve,reject)=>{
      server.stdout.once("data",buf=>resolve(String(buf).match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]));
      server.once("error",reject);
      server.once("exit",()=>reject(new Error("Server stopped")));
    });
    assert.ok(url);
    browser = await chromium.launch({channel:process.env.TURN_SIGNAL_CHANNEL,headless:true});
    await demo(browser,folder);
    const demoURL=pathToFileURL(path.join(folder,"demo.html")).href;
    await require("./browser-desk.cjs")({pageFor,waitFor,checkWidth,browser,url,demoURL,download});
    await require("./browser-history.cjs")({pageFor,waitFor,checkWidth,browser,url,download});
    await scenarios(browser,url);
    await require("./browser-recovery.cjs")({pageFor,waitFor,checkWidth,browser,url});
    await live(browser,url,folder,fixture);
    assert.deepEqual(errors,[]);
  } finally {
    if (browser) await browser.close();
    if (server) server.kill();
    const actual=await fs.realpath(folder);
    assert.equal(path.dirname(actual),await fs.realpath(os.tmpdir()));
    assert.match(path.basename(actual),/^turn-signal-browser-[a-z0-9]+$/i);
    await fs.rm(actual,{recursive:true,force:true,maxRetries:3});
  }
}
run().catch(e=>{console.error(errors,e);process.exitCode=1;});
