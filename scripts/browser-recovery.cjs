// Regression checks on the two original, unmodified browser-fixture sessions.
"use strict";
const assert = require("node:assert/strict");

module.exports = async function checkRecovery({pageFor,waitFor,checkWidth,browser,url}) {
  async function scenario(width, run) {
    const page = await pageFor(browser,url,width,884,"en-US");
    try {
      await run(page);
      await checkWidth(page);
    } finally {
      await page.close();
    }
  }

  await scenario(390,async page => {
    let empty=true;
    await page.route(url+"api",route=>{
      const {op}=route.request().postDataJSON();
      if (!empty) return route.fallback();
      if (op==="load") return route.fulfill({json:{mode:"live",rows:[],selected:null,detail:null}});
      if (op==="health") return route.fulfill({json:{status:"partial",sessions:0,
        sources:{catalog:"ok",history:"busy",queue:"legacy",goals:"missing"}}});
      return route.fallback();
    });
    await page.reload();
    await page.click("#emptyHealth");
    await waitFor(page,".health-heading","Partial access");
    assert.deepEqual(await page.locator(".source-row span").allTextContents(),
      ["Readable","Busy","Older format","Not found"]);
    await page.keyboard.press("Escape");
    empty=false;
    await page.click("#browse");
    await page.click("#refresh");
    await page.waitForSelector('[data-id="go-02"]');
    assert.ok(await page.isDisabled("#mark"));
    assert.ok(await page.isHidden("#cover"));
  });

  await scenario(390,async page => {
    await page.click('[data-id="go-01"] strong');
    await page.waitForSelector("#graph svg");
    for (const [mode,key] of [["examples","retry"],["live","02"]]) {
      await page.click("#browse");
      await page.waitForSelector("#cover");
      await page.click("#"+mode);
      const target = '[data-id="go-'+key+'"] strong';
      await page.waitForSelector(target);
      assert.ok(await page.isHidden("#cover"));
      assert.equal(await page.locator("#workspace").evaluate(node=>node.inert),false);
      await checkWidth(page);
      await page.click(target);
      await page.waitForSelector("#graph svg");
    }
  });

  await scenario(1360,async page => {
    await page.click('[data-id="go-02"] strong');
    await waitFor(page,"#heading","Session 02");
    let problem = "unavailable";
    await page.route(url+"api", async route => {
      const req = route.request().postDataJSON();
      if (req.op!=="load" || !problem) return route.fallback();
      if (problem==="unavailable") {
        return route.fulfill({json:{mode:"live",selected:null,rows:[],detail:null,problem}});
      }
      // Model the server's fallback to 01 after 02 has left the catalog.
      const response = await route.fetch({postData:{...req,selected:"01"}});
      const data = await response.json();
      data.rows = data.rows.filter(row=>row.key==="01");
      if (req.selected==="02") data.problem = "moved";
      return route.fulfill({json:data});
    });
    await page.click("#refresh");
    await page.waitForSelector("#empty");
    assert.ok(await page.isDisabled("#mark"));
    problem = null;
    await page.click("#refresh");
    await waitFor(page,"#heading","Session 02");
    problem = "moved";
    await page.click("#refresh");
    await page.waitForSelector("#movedNotice");
    assert.ok(await page.isVisible('[data-id="go-01"]'));
    assert.ok(await page.isDisabled("#mark"));
    // Even a later scan that finds both rows must not silently pick one.
    problem = null;
    await page.click("#rescan");
    await page.waitForSelector('[data-id="go-02"]');
    assert.ok(await page.isVisible("#movedNotice"));
    assert.ok(await page.isDisabled("#mark"));
    await page.click('[data-id="go-01"] strong');
    await waitFor(page,"#heading","Session 01");
    await page.waitForSelector("#mark:enabled");
    assert.ok(await page.isHidden("#movedNotice"));
  });

  await scenario(1360,async page => {
    const title = "<b>private-test-title</b>";
    const lookups = [];
    const assertMasked = async () => {
      assert.ok(!/private-test-title|Another session/.test(await page.content()),"Title left in DOM");
      // A search field's current value isn't serialized by page.content().
      for (const field of ["#search","#boardSearch"]) assert.equal(await page.inputValue(field),"");
    };
    page.on("request", r => {
      if (r.url()===url+"api" && r.postDataJSON().op==="titles") lookups.push(r.method());
    });
    await page.click('[data-id="go-01"] strong');
    await page.click("#prev");
    await page.waitForSelector("#timeNote");
    const position = async () => [await page.inputValue("#scrub"),await page.textContent("#stamp")];
    const before = await position();
    await page.click("#names");
    await waitFor(page,"#heading",title);
    assert.deepEqual(lookups,["POST"]);
    assert.deepEqual(await position(),before);
    assert.ok(await page.isVisible("#timeNote"));
    await page.fill("#search","private-test-title");
    await page.click("#names");
    await waitFor(page,"#heading","Session 01");
    assert.deepEqual(await position(),before);
    await assertMasked();
    await page.click("#overview");
    await page.click("#findSend");
    await page.waitForSelector("#windowTitle");
    const captured = await page.textContent("#windowTitle");
    await page.click("#titles");
    await waitFor(page,"#sessions",title);
    assert.deepEqual(lookups,["POST","POST"]);
    await page.fill("#boardSearch","private-test-title");
    await page.click('[data-id="go-01"] strong');
    await waitFor(page,"#heading",title);
    await page.click("#maskTitles");
    await waitFor(page,"#heading","Session 01");
    await assertMasked();
    await page.click("#returnLive");
    await page.waitForSelector("#windowTitle");
    assert.equal(await page.textContent("#windowTitle"),captured);
    await assertMasked();
  });

  await scenario(1360,async page => {
    await page.click('[data-id="go-02"] strong');
    await page.click("#recent");
    await page.waitForSelector("#returnLive");
    // Simulate failed fetches without producing expected browser console errors.
    // A mark must never reach the shared test server, even if retry regresses.
    await page.evaluate(() => {
      const send = window.fetch;
      window.attempts = [];
      window.fetch = async (url,init) => {
        if (new URL(url,location.href).pathname!=="/api") return send(url,init);
        const {op,mode,selected} = JSON.parse(init.body);
        window.attempts.push([op,mode,selected]);
        if (window.attempts.length===1) throw new TypeError("Offline");
        if (op==="mark" || window.failReads) return new Response("Unavailable",{status:500});
        return send(url,init);
      };
    });
    await page.click("#returnLive");
    await page.waitForSelector("#retry");
    await page.click("#retry");
    await waitFor(page,"#heading","Session 02");
    assert.ok(await page.isHidden("#connection"));
    const load = ["load","live","02"];
    assert.deepEqual(await page.evaluate(()=>window.attempts.slice(0,2)),[load,load]);
    await page.click("#mark");
    await page.waitForSelector("#retry");
    assert.ok(await page.isDisabled("#mark"));
    await page.click("#retry");
    await page.waitForSelector("#mark:enabled");
    assert.ok(await page.isHidden("#connection"));
    const ops = await page.evaluate(()=>window.attempts.map(a=>a[0]));
    assert.deepEqual(ops.filter(op=>op!=="load"),["mark"]);
    assert.equal(ops.at(-1),"load");
    await page.click("#pause");
    await page.click("#overview");
    await page.evaluate(()=>{ window.failReads = true; });
    await page.click("#rescan");
    await page.waitForSelector("#retry");
    assert.ok(await page.isDisabled("#findSend"));
    await page.evaluate(()=>{ window.failReads = false; });
    await page.click("#retry");
    await page.waitForSelector("#findSend:enabled");
    assert.ok(await page.isHidden("#connection"));
  });
  console.log("Mobile navigation, unavailable and moved sessions, title privacy and safe retries OK");
};
