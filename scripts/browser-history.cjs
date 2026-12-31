"use strict";

// Run before the live fixture changes. Real loopback reads and local files,
// with a controlled pause for reproducing navigation races without sleeps.
const assert=require("node:assert/strict");
const secret="private-test-title";
const trace={format:"turn-signal/1",source:"example",clock:"seconds",until:47,events:[[0,"turn"],[15,"end"]]};
const input=i=>({name:"sample-"+i+".json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(trace))});

async function browse({pageFor,waitFor,checkWidth,browser,url,download}) {
  const page=await pageFor(browser,url,1210,840,"en-US");
  const queries=[];
  page.on("request",req=>{
    if (req.url()===url+"api") queries.push(req.postDataJSON());
  });
  try {
    await page.click("#findSend");
    await page.waitForSelector("#historyPage");
    const original=await page.textContent("#windowTitle");
    assert.equal(await page.locator("#historyPage option").count(),12);
    assert.ok(await page.isDisabled("#newerWindow"));
    await page.click("#olderWindow");
    await page.waitForFunction(()=>document.getElementById("historyPage").value==="1");
    assert.notEqual(await page.textContent("#windowTitle"),original);
    assert.deepEqual(await page.locator("#windowStats span").allTextContents(),["1 input","1 turn"]);
    const prior=await page.textContent("#windowTitle");
    const boundary=prior.split(" – ")[1];
    assert.equal(boundary,original.split(" – ")[0]);
    await page.click('[data-id="slot-9"]');
    const end=await page.textContent("#windowTitle");
    assert.ok(!end.endsWith(boundary));
    await page.click("#resetWindow");
    await page.click('[data-id="go-01"] strong');
    await waitFor(page,"#context","older snapshot");
    const data=JSON.parse(await download(page,"Save JSON"));
    assert.equal(data.until,300);
    assert.deepEqual(data.events.map(e=>e[1]),["window","turn","input"]);
    assert.deepEqual(Object.keys(data).sort(),["clock","events","format","source","until"]);
    await page.keyboard.press("Escape");
    await page.click("#newerWindow");
    assert.equal(await page.textContent("#windowTitle"),original);
    await page.click("#olderWindow");
    assert.equal(await page.textContent("#windowTitle"),prior);
    assert.equal(queries.filter(q=>q.op==="find").length,2,"Visited windows should be cached");
    await page.selectOption("#historyPage","11");
    await page.waitForFunction(()=>document.getElementById("historyPage").value==="11");
    assert.ok(await page.isDisabled("#olderWindow"));
    assert.equal(queries.at(-1).anchor,queries.find(q=>q.page===1).anchor);
    assert.equal(queries.at(-1).names,undefined);
    for (const width of [320,390,800,1280]) {
      await page.setViewportSize({width,height:800});
      await checkWidth(page);
    }
    // A failed, expired or changed window cannot replace the previous snapshot.
    const saved=await page.textContent("#windowTitle");
    await page.evaluate(()=>{
      const fetchReal=window.fetch;
      window.fetch=async (url,init)=>{
        if (JSON.parse(init.body).page===10) return new Response("invalid",{status:400});
        return fetchReal(url,init);
      };
    });
    await page.click("#newerWindow");
    await waitFor(page,"#historyHint","Could not load");
    assert.equal(await page.textContent("#windowTitle"),saved);
    await page.click("#freshWindow");
    await page.waitForFunction(()=>document.getElementById("historyPage").value==="0");
    await page.click("#titles");
    await waitFor(page,"#sessions",secret);
    await page.evaluate(()=>{
      const send=window.fetch;
      window.fetch=async ()=>{
        window.fetch=send;
        return new Response("down",{status:500});
      };
    });
    await page.click("#freshWindow");
    await waitFor(page,"#historyHint","Could not load");
    assert.ok(await page.isHidden("#connection"));
    await page.click('[data-id="go-01"] strong');
    await waitFor(page,"#heading",secret);
    assert.ok(await page.isHidden("#connection"));
    await page.keyboard.press("Escape");
    await page.evaluate(()=>{
      const send=window.fetch;
      const gate=new Promise(resolve=>window.resumeFind=resolve);
      window.fetch=async (url,init)=>{
        const response=await send(url,init);
        if (JSON.parse(init.body).op==="find") {
          window.held=true;
          await gate;
        }
        return response;
      };
    });
    await page.click("#freshWindow");
    await page.waitForFunction(()=>window.held);
    await page.click('[data-id="go-01"] strong');
    await waitFor(page,"#heading",secret);
    await page.evaluate(()=>window.resumeFind());
    await page.waitForFunction(()=>!busy);
    assert.ok(await page.isVisible("#graph"));
    await page.setInputFiles("#file",input(1));
    await waitFor(page,"#heading","Shared observations");
    await page.click("#returnLive");
    await waitFor(page,"#heading","Session 01");
    assert.equal(queries.at(-1).names,false);
    assert.ok(!(await page.content()).includes(secret));
    await page.click("#overview");
    await page.click("#titles");
    await waitFor(page,"#sessions",secret);
    await page.evaluate(()=>{
      const text=File.prototype.text;
      const hold=new Promise(resolve=>window.continueRead=resolve);
      File.prototype.text=async function(){await hold;return text.call(this);};
    });
    await page.setInputFiles("#file",[input(1),input(2)]);
    await page.keyboard.press("Control+k");
    await waitFor(page,"#jumpResults",secret);
    await page.evaluate(()=>window.continueRead());
    await waitFor(page,"#boardTitle","Local traces");
    assert.ok(await page.isHidden("#dialog"));
    assert.ok(!(await page.content()).includes(secret));
    // A delayed navigation out of a batch must not apply the second
    // local trace's numeric key to the live catalog.
    await page.evaluate(()=>{
      const fetchReal=window.fetch;
      const hold=new Promise(resolve=>window.continueMode=resolve);
      window.fetch=async (url,init)=>{await hold;return fetchReal(url,init);};
    });
    await page.click("#live");
    await page.click('[data-id="go-02"] strong');
    await page.evaluate(()=>window.continueMode());
    await page.waitForFunction(()=>!busy);
    await waitFor(page,"#boardTitle","Session overview");
    assert.ok(await page.isVisible('[data-id="go-01"]'));
    assert.equal(queries.at(-1).selected,undefined);
  } finally {
    await page.close();
  }
}

async function changes({pageFor,waitFor,browser,url}) {
  const page=await pageFor(browser,url,1220,860,"en-US");
  try {
    await page.evaluate(()=>{
      const send=window.fetch;
      window.signals={turn:0,input:0,error:null};
      window.fetch=async(url,init)=>{
        const req=JSON.parse(init.body);
        if (req.op!=="load") return send(url,init);
        const {turn,input,error}=window.signals;
        if (error==="down") return new Response("outage",{status:500});
        if (error==="missing") return Response.json({mode:"live",selected:null,
          rows:[],detail:null,problem:"unavailable"});
        const response=await send(url,init);
        const data=await response.json();
        if (error==="moved") {
          data.rows=data.rows.filter(r=>r.key!=="02");
          data.selected="01";
          data.problem="moved";
        }
        if (window.signals.second && data.rows[1]) data.rows[1].inputRev++;
        data.rows[0].turnRev+=turn;
        data.rows[0].inputRev+=input;
        return Response.json(data);
      };
    });
    const signal=next=>page.evaluate(v=>Object.assign(window.signals,v),next);
    const scan=async next=>{
      await signal(next);
      await page.click("#rescan");
      await page.waitForFunction(()=>!busy);
    };
    await scan({turn:1});
    await waitFor(page,"#inbox .unread","1");
    await page.click("#reviewStart");
    await page.waitForSelector('[data-id="check-01"]');
    await page.click("#checkDone");
    await page.click("#deskClose");
    await scan({});
    assert.equal(await page.textContent("#reviewStart small"),"0");
    await scan({input:1});
    await waitFor(page,"#reviewStart small","1");
    await waitFor(page,"#inbox .unread","2");
    await page.click('[data-id="scope-unreadRows"]');
    assert.equal(await page.locator(".session-go").count(),1);
    await page.click("#inbox");
    await waitFor(page,".inbox-stats","1 session · 2 unread changes");
    await page.keyboard.press("Escape");
    await page.click("#reviewStart");
    await page.click("#checkLater");
    await page.click("#deskClose");
    await scan({turn:2});
    await waitFor(page,"#reviewStart small","1");
    await waitFor(page,"#inbox .unread","3");
    await page.click("#reviewStart");
    await signal({error:"down"});
    await page.click("#checkGo");
    await page.waitForSelector("#connection");
    assert.ok(await page.isDisabled("#checkGo"));
    assert.ok(await page.isDisabled("#checkRecords button:first-child"));
    assert.equal(await page.textContent("#inbox .unread"),"3");
    await signal({error:"missing"});
    await page.click("#retry");
    await page.waitForSelector("#empty");
    await page.keyboard.press("Escape");
    assert.ok(await page.isVisible("#empty"));
    assert.equal(await page.textContent("#inbox .unread"),"3");
    await signal({error:null});
    await page.click("#refresh");
    await page.waitForSelector("#reviewDesk");
    await page.waitForSelector("#checkGo:enabled");
    await waitFor(page,"#inbox .unread","3");
    await page.keyboard.press("u");
    await waitFor(page,"#heading","Session 01");
    assert.equal(await page.locator("#inbox .unread").count(),0);
    await page.keyboard.press("Escape");
    assert.equal(await page.textContent("#deskCount"),"1 left");
    await page.click("#deskClose");
    await scan({second:true});
    await page.click("#reviewStart");
    await page.click('[data-id="check-02"]');
    await signal({error:"moved"});
    await page.click("#checkGo");
    await page.waitForSelector("#movedNotice");
    assert.ok(await page.isHidden("#reviewDesk"));
    assert.equal(await page.evaluate(()=>document.activeElement.id),"movedNotice");
    await page.keyboard.press("e");
    assert.equal(await page.textContent("#reviewStart small"),"1");
    assert.ok(await page.isVisible('[data-id="go-01"]'));
  } finally {
    await page.close();
  }
}
module.exports=async function testHistory(ctx) {
  await browse(ctx);
  await changes(ctx);
  console.log("One-hour history, delayed navigation, title masking, unread and check lifecycle OK");
};
