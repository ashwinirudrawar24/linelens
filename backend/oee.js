"use strict";
// Copied from public/app.js so the server and the browser always agree.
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
function calc(rows){let p=0,d=0,sl=0,ql=0,gm=0,it=0,u=0,rj=0;
 for(const r of rows){const run=r.planned-r.down,i=Math.min(r.units*r.cycle/60,run),q=r.units?r.rej/r.units*i:0;p+=r.planned;d+=r.down;sl+=run-i;ql+=q;gm+=i-q;it+=i;u+=r.units;rj+=r.rej}
 if(!p)return null;const run=p-d;return{p,d,sl,ql,gm,u,rj,A:run/p,P:run?it/run:0,Q:it?gm/it:0,oee:gm/p}}
module.exports={parseStops,makeRow,calc};
