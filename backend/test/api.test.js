"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("fs"),os=require("os"),path=require("path");
process.env.DATA_DIR=fs.mkdtempSync(path.join(os.tmpdir(),"linelens-"));
const app=require("../server"),{makeRow,calc,parseStops}=require("../oee");
let srv,base;const W="a".repeat(32),H={"Content-Type":"application/json","X-Workspace":W};
const row={date:"2026-01-05",machine:"M1",shift:"A",planned:480,units:400,rej:20,cycle:60,stops:"Breakdown:60"};
const post=(b,h=H)=>fetch(base+"/api/shifts",{method:"POST",headers:h,body:JSON.stringify(b)});
test.before(()=>new Promise(r=>{srv=app.listen(0,()=>{base="http://127.0.0.1:"+srv.address().port;r()})}));
test.after(()=>srv.close());

test("OEE maths: 79.2% and A x P x Q equals OEE",()=>{const c=calc([makeRow(row).r]);assert.ok(Math.abs(c.oee-.7917)<.001);assert.ok(Math.abs(c.A*c.P*c.Q-c.oee)<1e-9)});
test("validation refuses rejects above units",()=>assert.ok(makeRow({...row,rej:999}).e));
test("validation rejects impossible calendar dates",()=>assert.ok(makeRow({...row,date:"2026-02-31"}).e));
test("stops parse into minutes",()=>assert.equal(parseStops("A:25; B:15").down,40));
test("health check",async()=>assert.equal((await fetch(base+"/api/health")).status,200));
test("serves accessible frontend landmarks",async()=>{const r=await fetch(base+"/");assert.equal(r.status,200);assert.match(r.headers.get("content-type")||"",/text\/html/);const html=await r.text();assert.match(html,/<h1[^>]*class="logo"/);assert.match(html,/<a class="skip-link" href="#main">/);assert.match(html,/<main id="main"/);assert.equal((html.match(/role="tabpanel"/g)||[]).length,3)});
test("workspace header is required",async()=>assert.equal((await fetch(base+"/api/shifts")).status,400));
test("create, list, summarise, delete",async()=>{
 let r=await post(row);assert.equal(r.status,201);const {row:made}=await r.json();
 assert.match(made.id,/^[a-z0-9]{6,20}$/);
 assert.equal((await (await fetch(base+"/api/shifts",{headers:H})).json()).rows.length,1);
 const s=await (await fetch(base+"/api/summary",{headers:H})).json();assert.ok(Math.abs(s.oee-.7917)<.001);assert.equal(s.topStops[0].reason,"Breakdown");
 assert.equal((await fetch(base+"/api/shifts/"+made.id,{method:"DELETE",headers:H})).status,204);
 assert.equal((await (await fetch(base+"/api/shifts",{headers:H})).json()).rows.length,0)});
test("invalid shift returns 400 with a message",async()=>{const r=await post({...row,machine:""});assert.equal(r.status,400);assert.match((await r.json()).error,/Machine/)});
test("bulk import keeps valid rows and reports bad ones",async()=>{const r=await fetch(base+"/api/shifts/bulk",{method:"POST",headers:H,body:JSON.stringify({rows:[row,{...row,units:-1}]})});const b=await r.json();assert.equal(b.added,1);assert.equal(b.rejected,1)});
test("workspaces are isolated",async()=>{const r=await fetch(base+"/api/shifts",{headers:{"X-Workspace":"b".repeat(32)}});assert.equal((await r.json()).rows.length,0)});
