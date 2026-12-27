// Optional Playwright test. The application itself does not use Node.
"use strict";
const assert = require("node:assert/strict");
const {spawn, execFileSync} = require("node:child_process");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");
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
  await page.waitForSelector("#graph svg");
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
async function demo(browser, folder) {
  const offline = path.join(folder,"demo.html");
  await fs.writeFile(offline,execFileSync(python,["-B","-m","turnsignal","html"], options));
  for (const [width,height,locale] of [[1400,888,"en-US"], [1360,900,"zh-CN"],
      [880,800,"en-US"], [390,844,"zh-CN"], [340,780,"en-US"]]) {
    const page = await pageFor(browser,pathToFileURL(offline).href,width,height,locale);
    assert.ok(await page.isHidden("#live"));
    assert.equal(await page.locator(".thread").count(),7);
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
  assert.equal(await page.textContent("#heading"),"Session 01");
  for (const width of [340,390,620,801,885,1000,1380]) {
    await page.setViewportSize({width,height:900});
    await checkWidth(page);
  }
  await page.click("#names");
  await waitFor(page,"#heading","<b>private-test-title</b>");
  assert.equal(await page.locator("#heading b").count(),0);
  await page.click("#mark");
  await waitFor(page,"#mark","Clear checkpoint");
  for (const [step,message] of [["queue","A message is queued"],
      ["clear","Delivery is uncertain"],["turn","A new turn appeared"]]) {
    fixture(step);
    await page.click("#refresh");
    await waitFor(page,"#verdict h2",message);
  }
  const json = await download(page, "Save JSON");
  const html = await download(page, "Save offline HTML");
  for (const buf of [json,html]) assert.ok(!buf.includes("private-test-"));
  const selected = JSON.parse(json);
  assert.equal(selected.source, "desktop");
  assert.ok(selected.events.some(e=>e[1]==="cleared"));
  const report = path.join(folder,"report.html");
  await fs.writeFile(report,html);
  const imported = await pageFor(browser,pathToFileURL(report).href,1120,810,"en-US");
  await waitFor(imported,"#verdict h2","A new turn appeared");
  assert.deepEqual(JSON.parse(await download(imported,"Save JSON")), selected);
  await imported.close();
  await page.click("#recent");
  await waitFor(page,"#verdict h2","2 inputs · 2 turns");
  await page.click("#returnLive");
  await waitFor(page,"#heading","Session 01");
  await waitFor(page,"#mark","Clear checkpoint");
  await page.click("#mark");
  await waitFor(page,"#mark","Mark before sending");
  await page.click("#pause");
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
    await scenarios(browser,url);
    await live(browser,url,folder,fixture);
    assert.deepEqual(errors,[]);
  } finally {
    if (browser) await browser.close();
    if (server) server.kill();
    await fs.rm(folder,{recursive:true,force:true,maxRetries:3});
  }
}
run().catch(e=>{console.error(errors,e);process.exitCode=1;});
