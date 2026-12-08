"use strict";
const KEY="linelens.v1",MAX=5000,BM={A:90,P:95,Q:99,O:85};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const n0=v=>Math.round(v).toLocaleString("en-IN"),pc=v=>(v*100).toFixed(1)+"%",tm=m=>m>=600?(m/60).toFixed(1)+" h":n0(m)+" min";
const st=(v,b)=>v*100>=b?"g":v*100>=b-10?"a":"r";
const byDate=(a,b)=>a.date.localeCompare(b.date),say=t=>{const m=$("#msg");if(m)m.textContent=t};
let S={rows:[]},F={m:"All",d:30},W={d:30,s:20,q:30,p:40},tab="over";
try{const x=JSON.parse(localStorage.getItem(KEY));if(x&&Array.isArray(x.rows))S.rows=x.rows.filter(r=>r&&r.date&&r.machine&&r.planned>0&&Array.isArray(r.stops)).slice(0,MAX)}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};

/* ---------- backend sync: the API is the source of truth; browser storage is the cache and offline fallback ---------- */
let online=false;
const WS=(()=>{const ok=w=>/^[a-f0-9]{32}$/.test(w||"");let w=null;try{w=localStorage.getItem("linelens.ws")}catch(e){}
 if(!ok(w)){w=[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,"0")).join("");try{localStorage.setItem("linelens.ws",w)}catch(e){}}return w})();
async function api(p,o){const r=await fetch("/api"+p,{...o,headers:{"Content-Type":"application/json","X-Workspace":WS}});
 if(!r.ok){let m="Request failed ("+r.status+")";try{m=(await r.json()).error||m}catch(e){}throw new Error(m)}return r.status===204?null:r.json()}
async function pull(){try{const r=(await api("/shifts")).rows;if(!r.length&&S.rows.length)await api("/shifts/bulk",{method:"POST",body:JSON.stringify({rows:S.rows})});else S.rows=r;online=true;save()}catch(e){online=false}}
async function sync(fn){if(!online)return;try{await fn()}catch(e){say("Saved in this browser only. "+e.message)}}

/* ---------- logic ---------- */
function parseStops(s){const list=String(s||"").split(/[;,]/).map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.lastIndexOf(":");return{r:(i>0?x.slice(0,i).trim():"Other").slice(0,30),m:Math.round(+(i>0?x.slice(i+1):x)||0)}}).filter(x=>x.m>0);return{list,down:list.reduce((a,x)=>a+x.m,0)}}
function makeRow(o){const date=String(o.date||"").trim(),machine=String(o.machine||"").trim().slice(0,30),shift=String(o.shift||"A").trim().slice(0,10)||"A",planned=+o.planned,units=+o.units,rej=+o.rej||0,cycle=+o.cycle,s=parseStops(o.stops);
 const parsedDate=/^\d{4}-\d{2}-\d{2}$/.test(date)?new Date(date+"T00:00:00Z"):null;
 if(!parsedDate||Number.isNaN(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==date)return{e:"Date must be a real date in YYYY-MM-DD format."};
 if(!machine)return{e:"Machine name is required."};
 if(!(planned>0&&planned<=1440))return{e:"Planned minutes must be between 1 and 1440."};
 if(!(Number.isFinite(units)&&units>=0&&units<=1e7))return{e:"Units made must be between 0 and 10,000,000."};
 if(rej<0||rej>units)return{e:"Rejects must be between 0 and units made."};
 if(!(cycle>0&&cycle<=1e5))return{e:"Ideal seconds per unit must be above 0."};
 if(s.down>planned)return{e:"Stops add up to more than planned time."};
 return{r:{id:Math.random().toString(36).slice(2),date,machine,shift,planned,units,rej,cycle,stops:s.list,down:s.down}}}
function parseCSV(t){const rows=[];let f="",r=[],q=false;const end=()=>{r.push(f);f="";if(r.some(x=>x.trim()!==""))rows.push(r);r=[]};
 for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c=='"'){if(t[i+1]=='"'){f+='"';i++}else q=false}else f+=c}else if(c=='"')q=true;else if(c==","){r.push(f);f=""}else if(c=="\n"||c=="\r"){if(c=="\r"&&t[i+1]=="\n")i++;end()}else f+=c}
 if(f!==""||r.length)end();return rows}
function calc(rows){let p=0,d=0,sl=0,ql=0,gm=0,it=0,u=0,rj=0;
 for(const r of rows){const run=r.planned-r.down,i=Math.min(r.units*r.cycle/60,run),q=r.units?r.rej/r.units*i:0;p+=r.planned;d+=r.down;sl+=run-i;ql+=q;gm+=i-q;it+=i;u+=r.units;rj+=r.rej}
 if(!p)return null;const run=p-d;return{p,d,sl,ql,gm,u,rj,A:run/p,P:run?it/run:0,Q:it?gm/it:0,oee:gm/p}}
function view(){let r=S.rows;if(F.m!=="All")r=r.filter(x=>x.machine===F.m);
 if(F.d!=="all"&&S.rows.length){const mx=S.rows.reduce((a,x)=>x.date>a?x.date:a,""),d=new Date(mx+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-F.d+1);const c=d.toISOString().slice(0,10);r=r.filter(x=>x.date>=c)}return r}
const days=r=>new Set(r.map(x=>x.date)).size||1;
const weak=k=>{const g=[["Availability",k.A*100-BM.A],["Performance",k.P*100-BM.P],["Quality",k.Q*100-BM.Q]].sort((a,b)=>a[1]-b[1])[0];return g[1]<0?g[0]:"None"};
const proj=(c,w)=>{const gm=c.p-c.d*(1-w.d/100)-c.sl*(1-w.s/100)-c.ql*(1-w.q/100);return{oee:gm/c.p,dg:gm-c.gm}};

/* ---------- views ---------- */
const empty=()=>`<div class="box"><h2>Find where paid machine time is lost</h2><p>Small factories often track output in notebooks and spreadsheets, making it hard to see how much planned time becomes good product. LineLens turns shift records into OEE, highlights the biggest losses, and helps you decide what to improve first.</p><p>Add your shift data or load a sample factory to see the analysis.</p><button class="btn demo">Load demo data</button></div>`;
const bindEmpty=()=>{const b=$("#p-"+tab+" .demo");if(b)b.onclick=()=>{const d=demo();S.rows=S.rows.concat(d).slice(-MAX);save();show(tab);sync(()=>api("/shifts/bulk",{method:"POST",body:JSON.stringify({rows:d})}))}};
function wf(c){const B=[["Planned time",c.p,c.p,0,"#27384A"],["Stops",c.d,c.p,c.p-c.d,"#D03636"],["Slow running",c.sl,c.p-c.d,c.p-c.d-c.sl,"#E3A100"],["Rejects",c.ql,c.p-c.d-c.sl,c.gm,"#9A5BC4"],["Fully productive",c.gm,c.gm,0,"#1B8F52"]],y=v=>190-170*v/c.p;
 let s=`<svg viewBox="0 0 640 240" role="img" aria-label="Where planned time goes: ${tm(c.d)} stops, ${tm(c.sl)} slow running, ${tm(c.ql)} rejects, ${tm(c.gm)} fully productive">`;
 B.forEach((b,i)=>{const x=14+i*126,y1=y(b[2]),h=Math.max(2,y(b[3])-y1);
  s+=`<rect x="${x}" y="${y1}" width="96" height="${h}" fill="${b[4]}"/>`+(i<4?`<line x1="${x+96}" x2="${x+126}" y1="${y(B[i+1][2])}" y2="${y(B[i+1][2])}" stroke="#7a8791" stroke-dasharray="3"/>`:"")+`<text x="${x+48}" y="210" text-anchor="middle">${b[0]}</text><text x="${x+48}" y="228" text-anchor="middle">${tm(b[1])} (${Math.round(b[1]/c.p*100)}%)</text>`});
 return s+"</svg>"}
function insights(c,ms,top,r){const lost=c.p-c.gm;if(lost<=0)return["No losses recorded."];
 const L=[["stops",c.d],["slow running",c.sl],["rejects",c.ql]].sort((a,b)=>b[1]-a[1]),o=[`Of ${tm(lost)} lost, ${Math.round(L[0][1]/lost*100)}% is ${L[0][0]}. Start there.`];
 if(top.length){const [k,v]=top[0],by={};r.forEach(x=>x.stops.forEach(s=>{if(s.r===k)by[x.machine]=(by[x.machine]||0)+s.m}));const mm=Object.entries(by).sort((a,b)=>b[1]-a[1])[0];
  o.push(`${esc(k)} is the biggest stop reason (${tm(v)}), mostly on ${esc(mm[0])}. Cutting it by 30% adds about ${(v*.3/c.p*100).toFixed(1)} OEE points.`)}
 if(ms.length>1){const w=ms[0];o.push(`${esc(w.m)} has the lowest OEE at ${pc(w.c.oee)}, ${((c.oee-w.c.oee)*100).toFixed(1)} points under the average. Its weakest factor is ${weak(w.c).toLowerCase()}.`)}
 return o}
function over(){const r=view(),c=calc(r),el=$("#p-over");if(!c){el.innerHTML=empty();bindEmpty();return}
 const ms=[...new Set(r.map(x=>x.machine))].map(m=>({m,c:calc(r.filter(x=>x.machine===m))})).sort((a,b)=>a.c.oee-b.c.oee),rs={};
 r.forEach(x=>x.stops.forEach(s=>rs[s.r]=(rs[s.r]||0)+s.m));const top=Object.entries(rs).sort((a,b)=>b[1]-a[1]),gap=c.oee*100-BM.O;let cum=0;
 el.innerHTML=`<div class="box hero"><div><div class="big t${st(c.oee,BM.O)}">${pc(c.oee)}</div><strong>Overall equipment effectiveness</strong><p class="mute">${gap>=0?gap.toFixed(1)+" points above":(-gap).toFixed(1)+" points below"} the 85% world-class mark. ${n0(c.u)} units made, ${n0(c.rj)} rejected.</p></div><div>${wf(c)}</div></div>
 <div class="strip"><div class="${st(c.A,BM.A)}"><b>${pc(c.A)}</b>Availability, target 90%</div><div class="${st(c.P,BM.P)}"><b>${pc(c.P)}</b>Performance, target 95%</div><div class="${st(c.Q,BM.Q)}"><b>${pc(c.Q)}</b>Quality, target 99%</div></div>
 <div class="cols"><div class="box"><h3>Why machines stopped</h3>${top.slice(0,6).map(([k,v])=>{cum+=v;return`<div class="pr"><span>${esc(k)}</span><div class="pb"><i style="width:${v/top[0][1]*100}%"></i></div><span>${tm(v)}<br><small class="mute">${Math.round(cum/c.d*100)}% cumulative</small></span></div>`}).join("")||'<p class="mute">No stops recorded.</p>'}</div>
 <div class="box"><h3>What stands out</h3><ul>${insights(c,ms,top,r).map(x=>`<li>${x}</li>`).join("")}</ul></div></div>
 <div class="box" style="overflow-x:auto"><h3>Machines, worst first</h3><table><tr><th>Machine</th><th class="n">OEE</th><th class="n">Availability</th><th class="n">Performance</th><th class="n">Quality</th><th>Weakest</th></tr>${ms.map(({m,c:k})=>`<tr><td>${esc(m)}</td><td class="n t${st(k.oee,BM.O)}"><strong>${pc(k.oee)}</strong></td><td class="n">${pc(k.A)}</td><td class="n">${pc(k.P)}</td><td class="n">${pc(k.Q)}</td><td>${weak(k)}</td></tr>`).join("")}</table></div>`}
function wres(){const r=view(),c=calc(r),n=days(r),p=proj(c,W),u=dg=>Math.round(dg*(c.gm?(c.u-c.rj)/c.gm:0)*30/n),
 lv=[["stops",c.d],["slow running",c.sl],["rejects",c.ql]].map(([k,v])=>({k,pts:v*.1/c.p*100,dg:v*.1})).sort((a,b)=>b.pts-a.pts);
 $("#wres").innerHTML=`<div class="box"><div class="big tg">${pc(p.oee)}</div><p><strong>Projected OEE</strong>, up from ${pc(c.oee)} (+${((p.oee-c.oee)*100).toFixed(1)} points)</p><p>About <strong>${n0(u(p.dg))}</strong> more good units and <strong>₹${n0(u(p.dg)*W.p)}</strong> more profit per 30 days, based on ${n} days of data.</p></div>
 <div class="box"><h3>Which fix pays most per 10% cut</h3><ul>${lv.map(x=>`<li>Cutting ${x.k} by 10%: +${x.pts.toFixed(1)} points, about ₹${n0(u(x.dg)*W.p)} per 30 days</li>`).join("")}</ul></div>`}
function what(){const c=calc(view()),el=$("#p-what");if(!c){el.innerHTML=empty();bindEmpty();return}
 const sl=(k,l)=>`<label for="w${k}">${l}: <output id="o${k}" for="w${k}">${W[k]}%</output><input id="w${k}" type="range" min="0" max="90" step="5" value="${W[k]}" aria-valuetext="${W[k]} percent" data-k="${k}"></label>`;
 el.innerHTML=`<h2>What if we fixed it?</h2><p class="mute">Cut each loss and see the effect. Planned time stays the same.</p><div class="cols"><div class="box">${sl("d","Cut stop time")}${sl("s","Cut slow running")}${sl("q","Cut rejects")}<label>Profit per good unit (₹)<input type="number" id="pf" min="0" max="100000" value="${W.p}"></label></div><div id="wres"></div></div>`;
 el.oninput=e=>{const k=e.target.dataset.k;if(k){W[k]=+e.target.value;$("#o"+k).value=W[k]+"%";e.target.setAttribute("aria-valuetext",W[k]+" percent")}else if(e.target.id==="pf")W.p=Math.max(0,+e.target.value||0);wres()};wres()}

/* ---------- data tab ---------- */
function importCSV(text){const t=parseCSV(text.replace(/^\uFEFF/,"")),h=(t[0]||[]).map(x=>x.trim().toLowerCase()),ix=k=>h.indexOf(k),miss=["date","machine","planned_min","units","ideal_cycle_sec"].filter(k=>ix(k)<0),o={n:0,bad:0,msgs:[]};
 if(t.length<2||miss.length){o.msgs.push(miss.length?"Missing columns: "+miss.join(", ")+".":"No data rows found.");return o}
 t.slice(1,MAX+1).forEach((r,i)=>{const g=k=>ix(k)<0?"":r[ix(k)]||"",m=makeRow({date:g("date"),machine:g("machine"),shift:g("shift")||"A",planned:g("planned_min"),units:g("units"),rej:g("rejects"),cycle:g("ideal_cycle_sec"),stops:g("stops")});
  if(m.e){o.bad++;if(o.msgs.length<3)o.msgs.push("Row "+(i+2)+": "+m.e)}else if(S.rows.length<MAX){S.rows.push(m.r);o.n++}});return o}
function exportCSV(){const q=v=>{let s=String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return/[",\n;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
 const l=["date,machine,shift,planned_min,units,rejects,ideal_cycle_sec,stops",...S.rows.map(r=>[r.date,q(r.machine),q(r.shift),r.planned,r.units,r.rej,r.cycle,q(r.stops.map(s=>s.r+":"+s.m).join("; "))].join(","))];
 const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([l.join("\n")],{type:"text/csv"}));a.download="linelens-shifts.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function demo(){let a=11;const R=()=>{let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296};
 const P=[["Press-1",30,.93,.02,[["Breakdown",.6,140],["Minor stoppage",.3,12],["Material shortage",.15,25]]],["CNC-2",90,.96,.01,[["Changeover",.9,110],["Tool change",.35,15],["Breakdown",.12,40]]],["Packing-3",12,.8,.01,[["Minor stoppage",.7,15],["Material shortage",.3,30],["Operator absent",.1,30]]],["Weld-4",45,.95,.08,[["Breakdown",.2,45],["Changeover",.25,25],["Quality check",.3,12]]]],o=[];
 for(let k=20;k>=0;k--){const d=new Date();d.setDate(d.getDate()-k);const date=d.toLocaleDateString("sv-SE");
  for(const[m,c,sp,rr,ss]of P)for(const sh of["A","B"]){const stops=[];ss.forEach(([r,p,x])=>{if(R()<p)stops.push({r,m:Math.round(4+R()*x)})});
   const down=stops.reduce((s,x)=>s+x.m,0),units=Math.floor((480-down)*60/c*sp*(.94+R()*.06)),rej=Math.round(units*rr*(.5+R()));
   o.push({id:Math.random().toString(36).slice(2),date,machine:m,shift:sh,planned:480,units,rej,cycle:c,stops,down})}}return o}
function data(){const ms=[...new Set(S.rows.map(r=>r.machine))],rs=[...S.rows].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,20),el=$("#p-data");
 el.innerHTML=`<h2>Shift data</h2><p class="mute">One row per machine per shift. ${online?"Saved to the server and cached in this browser.":"Server not reachable, so data stays in this browser only."}</p>
 <div class="row"><button class="btn" id="bD">Load demo data</button><button class="btn alt" id="bI">Import CSV</button><input type="file" id="fI" accept=".csv,text/csv" hidden><button class="btn alt" id="bE">Export CSV</button><button class="btn alt" id="bC">Clear all</button></div>
 <p id="msg" role="status" aria-live="polite" aria-atomic="true"></p>
 <form class="box" id="frm"><h3>Add a shift</h3><div class="row"><label>Date<input type="date" name="date" value="${new Date().toLocaleDateString("sv-SE")}" required></label><label>Machine<input name="machine" list="ml" maxlength="30" required></label><datalist id="ml">${ms.map(m=>`<option value="${esc(m)}">`).join("")}</datalist><label>Shift<select name="shift"><option>A</option><option>B</option><option>C</option></select></label></div>
 <div class="row"><label>Planned minutes<input type="number" name="planned" value="480" min="1" max="1440" required></label><label>Units made<input type="number" name="units" min="0" required></label><label>Rejects<input type="number" name="rej" min="0" value="0"></label><label>Ideal seconds per unit<input type="number" name="cycle" min="0.1" step="0.1" required></label></div>
 <div class="row"><label>Stops, as reason:minutes<input name="stops" placeholder="Breakdown:25; Changeover:15"></label><button class="btn">Add shift</button></div></form>
 <div class="box" style="overflow-x:auto"><h3>Latest ${rs.length} of ${S.rows.length} shifts</h3><table><thead><tr><th scope="col">Date</th><th scope="col">Machine</th><th scope="col">Shift</th><th class="n" scope="col">Units</th><th class="n" scope="col">Rejects</th><th class="n" scope="col">Stops (min)</th><th scope="col">Actions</th></tr></thead><tbody>${rs.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(r.machine)}</td><td>${esc(r.shift)}</td><td class="n">${n0(r.units)}</td><td class="n">${n0(r.rej)}</td><td class="n">${n0(r.down)}</td><td><button class="btn alt" data-del="${esc(r.id)}" aria-label="Delete ${esc(r.machine)} ${esc(r.date)}">Delete</button></td></tr>`).join("")}</tbody></table></div>`;
 $("#bD").onclick=()=>{if(!S.rows.length||confirm("Add demo data to your existing rows?")){const d=demo();S.rows=S.rows.concat(d).slice(-MAX);save();data();sync(()=>api("/shifts/bulk",{method:"POST",body:JSON.stringify({rows:d})}));say("Added demo data: 4 machines, 21 days, 2 shifts a day.")}};
 $("#bI").onclick=()=>$("#fI").click();
 $("#fI").onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>1e6)return say("File is over 1 MB. Split it and import in parts.");const rd=new FileReader();rd.onload=()=>{const had=new Set(S.rows.map(r=>r.id)),x=importCSV(String(rd.result));S.rows.sort(byDate);save();data();const fresh=S.rows.filter(r=>!had.has(r.id));sync(()=>api("/shifts/bulk",{method:"POST",body:JSON.stringify({rows:fresh})}));say(`Imported ${x.n} rows, skipped ${x.bad}. ${x.msgs.join(" ")}`)};rd.readAsText(f)};
 $("#bE").onclick=exportCSV;
 $("#bC").onclick=()=>{if(confirm("Delete all shift data from this browser and the server?")){S.rows=[];save();data();sync(()=>api("/shifts",{method:"DELETE"}))}};
 $("#frm").onsubmit=e=>{e.preventDefault();const m=makeRow(Object.fromEntries(new FormData(e.target)));if(m.e)return say(m.e);S.rows.push(m.r);S.rows.sort(byDate);save();data();say("Shift added.");sync(()=>api("/shifts",{method:"POST",body:JSON.stringify(m.r)}))};
 el.onclick=e=>{const b=e.target.closest("[data-del]");if(b){const id=b.dataset.del;S.rows=S.rows.filter(r=>r.id!==id);save();data();sync(()=>api("/shifts/"+encodeURIComponent(id),{method:"DELETE"}))}}}

/* ---------- shell ---------- */
const T=[["over","Overview",over],["what","What-if",what],["data","Data",data]],cur=()=>T.find(t=>t[0]===tab)[2]();
function filt(){const ms=[...new Set(S.rows.map(r=>r.machine))].sort();if(F.m!=="All"&&!ms.includes(F.m))F.m="All";
 $("#flt").innerHTML=`<label>Machine<select id="fm"><option>All</option>${ms.map(m=>`<option${m===F.m?" selected":""}>${esc(m)}</option>`).join("")}</select></label><label>Period<select id="fd">${[[7,"Last 7 days"],[30,"Last 30 days"],["all","All data"]].map(([v,l])=>`<option value="${v}"${String(v)===String(F.d)?" selected":""}>${l}</option>`).join("")}</select></label>`;
 $("#fm").onchange=e=>{F.m=e.target.value;cur()};$("#fd").onchange=e=>{F.d=e.target.value==="all"?"all":+e.target.value;cur()}}
function show(id,focusTab=false){tab=id;T.forEach(t=>$("#p-"+t[0]).hidden=t[0]!==id);$("#flt").hidden=id==="data";
 $("#tabs").innerHTML=T.map(t=>`<button id="tab-${t[0]}" role="tab" aria-selected="${t[0]===id}" aria-controls="p-${t[0]}" tabindex="${t[0]===id?0:-1}" data-t="${t[0]}">${t[1]}</button>`).join("");if(id!=="data")filt();cur();if(focusTab)$("#tab-"+id).focus()}
$("#tabs").onclick=e=>{const b=e.target.closest("[data-t]");if(b)show(b.dataset.t,true)};
$("#tabs").onkeydown=e=>{const i=T.findIndex(t=>t[0]===tab);let next;
 if(e.key==="ArrowRight")next=(i+1)%T.length;
 else if(e.key==="ArrowLeft")next=(i-1+T.length)%T.length;
 else if(e.key==="Home")next=0;
 else if(e.key==="End")next=T.length-1;
 else return;
 e.preventDefault();show(T[next][0],true)};

/* ---------- self-tests: open index.html#test and read the console ---------- */
function selfTest(){const t=(n,ok)=>console[ok?"log":"error"]((ok?"PASS ":"FAIL ")+n);
 const o=makeRow({date:"2026-01-05",machine:"M1",shift:"A",planned:480,units:400,rej:20,cycle:60,stops:"Breakdown:60"}).r,c=calc([o]);
 t("OEE is 79.2%",Math.abs(c.oee-.7917)<.001);t("A x P x Q equals OEE",Math.abs(c.A*c.P*c.Q-c.oee)<1e-9);
 t("impossible calendar date refused",!!makeRow({...o,date:"2026-02-31"}).e);
 t("rejects above units refused",!!makeRow({date:"2026-01-05",machine:"M1",planned:480,units:5,rej:9,cycle:1}).e);
 t("stops parse",parseStops("Breakdown:25; Setup:15").down===40);t("csv quotes",parseCSV('a,"b,c"\n1,2')[0][1]==="b,c");t("escape",esc("<i>")==="&lt;i&gt;")}
if(location.hash==="#test")selfTest();
show("over");pull().then(()=>{if(online)show(tab)});
