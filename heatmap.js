/* Stacking run map (on the Performance tab): every run you've logged, coloured by how often you've run each street.
   Route history (pre sync) lives in heat-routes.json, encrypted. Its key sits in Supabase behind your sign-in.
   New runs come straight from the daily Strava sync (runs with a poly). */
(function(){
"use strict";
const ML_JS="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.js";
const ML_CSS="https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.css";
const CELL=25, STEP=12;
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const DOW=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const STOPS=[[0,[61,226,112]],[0.35,[190,232,72]],[0.55,[255,206,58]],[0.78,[255,128,42]],[1,[255,46,62]]];

const HM={runs:null,filter:"all",sel:-1,map:null,root:null,state:"idle",err:"",calc:null,shown:0,srcKey:"",tip:null,first:true};
window.HM=HM;

function css(){if(document.getElementById("hmCss"))return;const s=document.createElement("style");s.id="hmCss";s.textContent=`
.hm{--hm-bg:#05070c;--hm-card:#0c0f16;--hm-ink:#eef2f8;--hm-ink2:#a9b3c2;--hm-line:rgba(255,255,255,.08)}
.hm-slot{margin:18px 0 6px}
.hm-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 2px 12px}
.hm-head h2{margin:0;font-size:20px;font-weight:500;letter-spacing:-.01em;color:var(--ink)}
.hm-seg{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:var(--sunken,#141417)}
.hm-seg button{font:inherit;font-size:13px;font-weight:500;padding:7px 12px;border-radius:999px;color:var(--ink2);background:transparent;border:0;white-space:nowrap}
.hm-seg button[aria-pressed="true"]{background:var(--card,#26272b);color:var(--ink)}
html:not(.lite) .hm-seg{background:#15161a}html:not(.lite) .hm-seg button[aria-pressed="true"]{background:#2b2d33;color:#fff}
.hm-box{position:relative;height:min(54vh,480px);min-height:320px;border-radius:22px;overflow:hidden;background:var(--hm-bg);box-shadow:inset 0 0 0 1px var(--hm-line)}
.hm-map{position:absolute;inset:0}
.hm-msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:var(--hm-ink2);font-size:14px;line-height:1.5}
.hm-x{position:absolute;top:12px;right:12px;z-index:3;width:38px;height:38px;border-radius:50%;border:0;background:rgba(14,17,24,.78);color:#fff;font-size:22px;line-height:38px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
.hm-tip{position:absolute;z-index:4;transform:translate(-50%,calc(-100% - 14px));background:rgba(14,17,24,.92);color:var(--hm-ink);padding:10px 13px;border-radius:12px;font-size:13.5px;line-height:1.4;white-space:nowrap;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,.5),inset 0 0 0 1px rgba(255,255,255,.08)}
.hm-tip b{display:block;font-weight:600;color:#fff}.hm-tip span{color:var(--hm-ink2)}
.hm-tip:after{content:"";position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:rgba(14,17,24,.92)}
.hm-leg{display:flex;align-items:center;justify-content:center;gap:12px;margin:16px 0 6px;font-size:13px;color:var(--ink2)}
.hm-bar{width:150px;height:7px;border-radius:99px;background:linear-gradient(90deg,rgb(61,226,112),rgb(190,232,72) 35%,rgb(255,206,58) 55%,rgb(255,128,42) 78%,rgb(255,46,62))}
.hm-cap{text-align:center;color:var(--ink2);font-size:14px;line-height:1.5;margin:6px auto 14px;max-width:520px;text-wrap:balance}
.hm-cap b{color:var(--ink);font-weight:500}
.hm-strip{display:flex;gap:10px;overflow-x:auto;padding:2px 2px 10px;margin:0 -16px;padding-inline:16px;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.hm-strip::-webkit-scrollbar{display:none}
.hm-t{flex:none;width:104px;padding:12px 8px 10px;border-radius:18px;border:0;background:var(--card,#111213);color:var(--ink);display:flex;flex-direction:column;align-items:center;gap:6px;box-shadow:inset 0 0 0 1px var(--line2,rgba(255,255,255,.06))}
html:not(.lite) .hm-t{background:#111213}
.hm-t svg{width:64px;height:48px;overflow:visible}
.hm-t path{fill:none;stroke:#9cc3ff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.hm-t b{font-size:15px;font-weight:600}.hm-t small{font-size:12.5px;color:var(--ink2)}
.hm-t[aria-pressed="true"]{box-shadow:inset 0 0 0 2px #4f86ff;background:#0f1a30}
html.lite .hm-t[aria-pressed="true"]{background:#e8efff}
.hm-t[aria-pressed="true"] path{stroke:#ff8a2a}
.hm .maplibregl-ctrl-attrib{background:rgba(14,17,24,.8)!important;color:#c9d2df}
.hm .maplibregl-ctrl-attrib a{color:#c9d2df}
.hm .maplibregl-ctrl-attrib-button{filter:invert(1)}
.hm .maplibregl-ctrl-attrib.maplibregl-compact{margin:0 12px 12px 0}
`;document.head.appendChild(s);}

/* ---------- helpers ---------- */
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));}
function dec(s){const out=[];let i=0,lat=0,lng=0;while(i<s.length){let b,sh=0,r=0;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5;}while(b>=32);lat+=(r&1)?~(r>>1):(r>>1);sh=0;r=0;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5;}while(b>=32);lng+=(r&1)?~(r>>1):(r>>1);out.push([lng/1e5,lat/1e5]);}return out;}
function pd(t){const m=String(t||"").match(/(\d{4})-(\d\d)-(\d\d)/);return m?{y:+m[1],m:+m[2],d:+m[3]}:null;}
function dShort(t){const p=pd(t);return p?p.d+" "+MON[p.m-1]:"";}
function dLong(t){const p=pd(t);if(!p)return "";const w=new Date(p.y,p.m-1,p.d).getDay();return DOW[w]+", "+p.d+" "+MON[p.m-1]+" "+p.y;}
function dTip(t){const p=pd(t);if(!p)return "";const w=new Date(p.y,p.m-1,p.d).getDay();const y=new Date().getFullYear();return DOW[w]+", "+p.d+" "+MON[p.m-1]+(p.y!==y?" "+p.y:"");}
function col(t){t=Math.max(0,Math.min(1,t));for(let i=1;i<STOPS.length;i++){if(t<=STOPS[i][0]){const a=STOPS[i-1],b=STOPS[i],f=(t-a[0])/(b[0]-a[0]);return "rgb("+a[1].map((v,k)=>Math.round(v+(b[1][k]-v)*f)).join(",")+")";}}return "rgb(255,46,62)";}
const RAD=Math.PI/180;
function ck(lng,lat){const cb=Math.cos(Math.round(lat)*RAD);return (Math.floor(lat*111320/CELL)+500000)*2000000+(Math.floor(lng*111320*cb/CELL)+1000000);}
function nb(k){const y=Math.floor(k/2000000),x=k-y*2000000;const o=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)o.push((y+dy)*2000000+(x+dx));return o;}
function segLen(a,b){const cb=Math.cos(((a[1]+b[1])/2)*RAD);const dx=(b[0]-a[0])*111320*cb,dy=(b[1]-a[1])*111320;return Math.sqrt(dx*dx+dy*dy);}
function samples(a,b,cb){const n=Math.max(1,Math.ceil(segLen(a,b)/STEP));for(let i=0;i<=n;i++){const f=i/n;cb(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f);}}
function median(a){const s=a.slice().sort((x,y)=>x-y);return s[s.length>>1];}

/* ---------- data ---------- */
function b64(x){return Uint8Array.from(atob(x),c=>c.charCodeAt(0));}
async function archive(){
  if(window.HM_TEST)return window.HM_TEST.archive;
  const {data,error}=await SB.from("mt_docs").select("data").eq("collection","heatmap").eq("id","key").maybeSingle();
  if(error)throw new Error("key");if(!data||!data.data||!data.data.k)return [];
  const r=await fetch("heat-routes.json?v=1");if(!r.ok)throw new Error("file");const j=await r.json();
  const key=await crypto.subtle.importKey("raw",b64(data.data.k),"AES-GCM",false,["decrypt"]);
  const pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b64(j.iv)},key,b64(j.ct));
  const txt=await new Response(new Blob([pt]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  return JSON.parse(txt).runs||[];
}
function isRun(r){const t=String(r.type||r.sport||"").toLowerCase();return /run/.test(t)&&!/virtual/.test(t);}
function merge(arch){
  const seen=new Set(),list=[];
  const live=window.HM_TEST?[]:Object.values((window.S&&S.runs)||{});
  live.forEach(r=>{if(!r||!r.poly||!isRun(r))return;const id=String(r.stravaId||r.id||"");if(!id||seen.has(id))return;seen.add(id);
    const tm=String(r.start||"").match(/T(\d\d):?(\d\d)/);const t=(r.date||String(r.start||"").slice(0,10))+"T"+(tm?tm[1]+":"+tm[2]:"00:00");
    list.push({id,t,m:Math.round((+r.km||0)*1000),n:r.title||"Run",ll:dec(r.poly)});});
  arch.forEach(a=>{if(seen.has(a.id))return;seen.add(a.id);list.push({id:a.id,t:a.t,m:a.m,n:a.n,ll:dec(a.p)});});
  list.forEach(r=>{if(!r.m&&r.ll.length>1){let s=0;for(let i=1;i<r.ll.length;i++)s+=segLen(r.ll[i-1],r.ll[i]);r.m=Math.round(s);}});
  return list.filter(r=>r.ll.length>1).sort((a,b)=>b.t.localeCompare(a.t));
}
function liveKey(){const L=window.HM_TEST?[]:Object.values((window.S&&S.runs)||{}).filter(r=>r&&r.poly);return L.length+":"+L.map(r=>r.stravaId||"").sort().slice(-3).join(",");}

/* ---------- heat ---------- */
function inFilter(r,f){if(f==="all")return true;if(f==="year")return r.t.slice(0,4)===String(new Date().getFullYear());
  const d=new Date();d.setDate(d.getDate()-30);const iso=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");return r.t.slice(0,10)>=iso;}
function compute(f){
  const idx=[];HM.runs.forEach((r,i)=>{if(inFilter(r,f))idx.push(i);});
  const count=new Map(),last=new Map();
  idx.forEach(i=>{const r=HM.runs[i];const base=new Set();for(let k=1;k<r.ll.length;k++)samples(r.ll[k-1],r.ll[k],(x,y)=>base.add(ck(x,y)));
    const dil=new Set();base.forEach(c=>nb(c).forEach(n=>dil.add(n)));
    dil.forEach(c=>{count.set(c,(count.get(c)||0)+1);const l=last.get(c);if(!l||l<r.t)last.set(c,r.t);});});
  let max=1;count.forEach(v=>{if(v>max)max=v;});
  const lm=Math.log(Math.max(2,max));const bucket=c=>Math.round(Math.log(Math.max(1,c))/lm*24);
  const feats=[];let hot=null,hotC=0;
  idx.forEach(i=>{const r=HM.runs[i];const ll=r.ll;const v=[];
    for(let k=1;k<ll.length;k++){const s=[];samples(ll[k-1],ll[k],(x,y)=>{const c=count.get(ck(x,y))||1;s.push(c);if(c>hotC){hotC=c;hot=[x,y];}});v.push(median(s));}
    const sm=v.map((_,k)=>median(v.slice(Math.max(0,k-2),k+3)));
    let st=0;for(let k=1;k<=sm.length;k++){if(k===sm.length||bucket(sm[k])!==bucket(sm[st])){const b=bucket(sm[st]);
      feats.push({type:"Feature",properties:{r:i,b,c:col(b/24)},geometry:{type:"LineString",coordinates:ll.slice(st,k+1)}});st=k;}}});
  let tot=0;idx.forEach(i=>tot+=HM.runs[i].m);
  return {f,idx,count,last,max,feats,hot,tot};
}
function calc(){const key=HM.filter+"|"+HM.runs.length;if(!HM.calc||HM.calc.key!==key){HM.calc=compute(HM.filter);HM.calc.key=key;}return HM.calc;}

/* ---------- map ---------- */
function style(){
  const S2="omt";
  const w=(a)=>["interpolate",["exponential",1.6],["zoom"]].concat(a);
  return {version:8,name:"Stacking x-ray",
    sources:{[S2]:{type:"vector",url:"https://tiles.openfreemap.org/planet"}},
    light:{anchor:"viewport",color:"#7fb0ff",intensity:0.32,position:[1.3,200,40]},
    layers:[
      {id:"bg",type:"background",paint:{"background-color":"#04070d"}},
      {id:"park",type:"fill",source:S2,"source-layer":"park",paint:{"fill-color":"#06130f","fill-opacity":0.8}},
      {id:"wood",type:"fill",source:S2,"source-layer":"landcover",filter:["in",["get","class"],["literal",["wood","grass","farmland","wetland"]]],paint:{"fill-color":"#050f0c","fill-opacity":0.7}},
      {id:"sand",type:"fill",source:S2,"source-layer":"landcover",filter:["==",["get","class"],"sand"],paint:{"fill-color":"#0b0e14","fill-opacity":0.8}},
      {id:"water",type:"fill",source:S2,"source-layer":"water",paint:{"fill-color":"#071a31"}},
      {id:"water-glow",type:"line",source:S2,"source-layer":"water",paint:{"line-color":"#1a6bd0","line-width":w([8,2,16,10]),"line-blur":w([8,2,16,9]),"line-opacity":0.28}},
      {id:"water-edge",type:"line",source:S2,"source-layer":"water",paint:{"line-color":"#3f8fe6","line-width":w([8,0.5,16,1.6]),"line-opacity":0.75}},
      {id:"waterway",type:"line",source:S2,"source-layer":"waterway",paint:{"line-color":"#2a72c8","line-width":w([10,0.4,16,2.2]),"line-opacity":0.7}},
      {id:"path",type:"line",source:S2,"source-layer":"transportation",minzoom:13,filter:["in",["get","class"],["literal",["path","track","pedestrian"]]],paint:{"line-color":"#1d3a66","line-width":w([13,0.4,17,1.4]),"line-opacity":0.8}},
      {id:"minor",type:"line",source:S2,"source-layer":"transportation",filter:["in",["get","class"],["literal",["minor","service","tertiary","busway"]]],layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#2b5594","line-width":w([11,0.3,14,1,17,4]),"line-opacity":["interpolate",["linear"],["zoom"],10,0.35,14,0.85]}},
      {id:"major-glow",type:"line",source:S2,"source-layer":"transportation",filter:["in",["get","class"],["literal",["motorway","trunk","primary","secondary"]]],paint:{"line-color":"#2a6fe0","line-width":w([8,2,16,16]),"line-blur":w([8,2,16,12]),"line-opacity":0.3}},
      {id:"major",type:"line",source:S2,"source-layer":"transportation",filter:["in",["get","class"],["literal",["motorway","trunk","primary","secondary"]]],layout:{"line-cap":"round","line-join":"round"},paint:{"line-color":"#5b93e8","line-width":w([8,0.5,12,1.2,17,5]),"line-opacity":0.9}},
      {id:"rail",type:"line",source:S2,"source-layer":"transportation",filter:["in",["get","class"],["literal",["rail","transit"]]],paint:{"line-color":"#24406e","line-width":w([10,0.4,16,1.6]),"line-dasharray":[3,2]}},
      {id:"building",type:"fill-extrusion",source:S2,"source-layer":"building",minzoom:13,paint:{
        "fill-extrusion-color":["interpolate",["linear"],["coalesce",["get","render_height"],6],0,"#0c1a33",20,"#15305a",60,"#1f4680"],
        "fill-extrusion-height":["interpolate",["linear"],["zoom"],13,0,14.5,["coalesce",["get","render_height"],6]],
        "fill-extrusion-base":["coalesce",["get","render_min_height"],0],
        "fill-extrusion-opacity":0.82}}
    ]};
}
function loadML(){if(window.maplibregl)return Promise.resolve();if(HM._ml)return HM._ml;
  HM._ml=new Promise((res,rej)=>{const c=document.createElement("link");c.rel="stylesheet";c.href=ML_CSS;document.head.appendChild(c);
    const s=document.createElement("script");s.src=ML_JS;s.onload=res;s.onerror=()=>{HM._ml=null;rej(new Error("lib"));};document.head.appendChild(s);});return HM._ml;}
function webgl(){try{const c=document.createElement("canvas");return !!(c.getContext("webgl2")||c.getContext("webgl"));}catch(e){return false;}}

function buildRoot(){
  const el=document.createElement("div");el.className="hm";
  el.innerHTML='<div class="hm-head"><h2>Your run map</h2><div class="hm-seg" role="group" aria-label="Which runs">'+
    '<button type="button" data-hmf="all">All</button><button type="button" data-hmf="year">'+new Date().getFullYear()+'</button><button type="button" data-hmf="30">30 days</button></div></div>'+
    '<div class="hm-box"><div class="hm-map" id="hmMap"></div><div class="hm-msg" id="hmMsg">Loading your routes</div><button type="button" class="hm-x" id="hmX" aria-label="Show all runs" hidden>×</button><div class="hm-tip" id="hmTip" hidden></div></div>'+
    '<div class="hm-leg"><span>Once</span><span class="hm-bar" aria-hidden="true"></span><span id="hmMax"></span></div>'+
    '<p class="hm-cap" id="hmCap"></p><div class="hm-strip" id="hmStrip" aria-label="Runs"></div>';
  el.querySelectorAll("[data-hmf]").forEach(b=>b.onclick=()=>setFilter(b.dataset.hmf));
  el.querySelector("#hmX").onclick=()=>select(-1);
  const st=el.querySelector("#hmStrip");st.addEventListener("scroll",()=>{if(st.scrollLeft+st.clientWidth>st.scrollWidth-300)moreThumbs();},{passive:true});
  st.addEventListener("click",e=>{const b=e.target.closest("[data-hmr]");if(!b)return;const i=+b.dataset.hmr;select(HM.sel===i?-1:i);});
  return el;
}
const $h=s=>HM.root&&HM.root.querySelector(s);
function msg(t){const m=$h("#hmMsg");if(!m)return;m.hidden=!t;m.textContent=t||"";}

function initMap(){
  if(HM.map)return;
  if(!webgl()){msg("This device can't draw the 3D map.");return;}
  const c=calc();const center=c.hot||[144.99,-37.91];
  const map=new maplibregl.Map({container:$h("#hmMap"),style:style(),center,zoom:12.4,pitch:52,bearing:-12,maxPitch:70,attributionControl:false,dragRotate:true,fadeDuration:0,cooperativeGestures:matchMedia("(pointer:coarse)").matches});
  map.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}),"bottom-right");
  map.touchZoomRotate.enableRotation();
  HM.map=map;
  map.on("load",()=>{
    map.addSource("heat",{type:"geojson",data:{type:"FeatureCollection",features:[]},tolerance:0.3});
    const lw=(k)=>["interpolate",["exponential",1.5],["zoom"],10,1.1*k,13,2.2*k,16,4.6*k,18,7*k];
    map.addLayer({id:"heat-glow",type:"line",source:"heat",layout:{"line-cap":"round","line-join":"round","line-sort-key":["get","b"]},paint:{"line-color":["get","c"],"line-width":lw(3.2),"line-blur":lw(2.4),"line-opacity":0.38}});
    map.addLayer({id:"heat",type:"line",source:"heat",layout:{"line-cap":"round","line-join":"round","line-sort-key":["get","b"]},paint:{"line-color":["get","c"],"line-width":lw(1)}});
    HM.ready=true;paint();msg("");
  });
  map.on("error",e=>{if(e&&e.error&&/tiles|source|style/i.test(String(e.error.message||"")))console.warn(e.error);});
  map.on("click",e=>tap(e));
  map.on("movestart",()=>hideTip());
}
function paint(){
  if(!HM.ready)return;const c=calc();
  const feats=HM.sel>=0?c.feats.filter(f=>f.properties.r===HM.sel):c.feats;
  HM.map.getSource("heat").setData({type:"FeatureCollection",features:feats});
}
function fitTo(idxs,opt){
  if(!HM.map||!idxs.length)return;let a=180,b=90,c=-180,d=-90;
  idxs.forEach(i=>HM.runs[i].ll.forEach(p=>{if(p[0]<a)a=p[0];if(p[1]<b)b=p[1];if(p[0]>c)c=p[0];if(p[1]>d)d=p[1];}));
  HM.map.fitBounds([[a,b],[c,d]],Object.assign({padding:{top:70,bottom:50,left:40,right:40},pitch:52,maxZoom:15.5,duration:900},opt||{}));
}
function tap(e){
  const c=calc();const f=HM.map.queryRenderedFeatures([[e.point.x-10,e.point.y-10],[e.point.x+10,e.point.y+10]],{layers:["heat"]});
  if(!f.length){hideTip();return;}
  const k=ck(e.lngLat.lng,e.lngLat.lat);let n=c.count.get(k)||0,l=c.last.get(k)||"";
  if(!n){nb(k).forEach(q=>{const v=c.count.get(q)||0;if(v>n){n=v;l=c.last.get(q)||"";}});}
  if(HM.sel>=0){n=1;l=HM.runs[HM.sel].t;}
  if(!n){hideTip();return;}
  const t=$h("#hmTip");t.innerHTML="<b>"+n+(n===1?" run here":" runs here")+"</b><span>Last on "+esc(dTip(l))+"</span>";
  t.style.left=e.point.x+"px";t.style.top=e.point.y+"px";t.hidden=false;
}
function hideTip(){const t=$h("#hmTip");if(t)t.hidden=true;}

function setFilter(f){HM.filter=f==="30"?"30":f;HM.sel=-1;hideTip();HM.calc=null;refresh(true);}
function select(i){HM.sel=i;hideTip();$h("#hmX").hidden=i<0;paint();caption();
  HM.root.querySelectorAll("[data-hmr]").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.hmr===i)));
  if(i>=0)fitTo([i]);else{const c=calc();if(c.f!=="all")fitTo(c.idx);}}
function caption(){
  const c=calc(),cap=$h("#hmCap");
  $h("#hmMax").textContent=c.max+(c.max===1?" run":" runs");
  if(HM.sel>=0){const r=HM.runs[HM.sel];cap.innerHTML="<b>"+esc(r.n)+"</b>, "+esc(dLong(r.t))+", "+(r.m/1000).toFixed(2)+" km. Tap it again to show them all.";return;}
  if(!c.idx.length){cap.textContent=HM.filter==="year"?"No mapped runs in "+new Date().getFullYear()+" yet.":"No mapped runs in the last 30 days.";return;}
  const yrs=HM.filter==="all"?(()=>{const a=HM.runs[HM.runs.length-1].t.slice(0,4),b=HM.runs[0].t.slice(0,4);return a===b?" in "+a:" since "+a;})():"";
  cap.innerHTML=c.idx.length.toLocaleString("en-AU")+" runs, "+Math.round(c.tot/1000).toLocaleString("en-AU")+" km"+yrs+". Tap a line to see how often you've run it.";
}
function thumb(i){const r=HM.runs[i];const ll=r.ll;let a=180,b=90,c=-180,d=-90;ll.forEach(p=>{if(p[0]<a)a=p[0];if(p[1]<b)b=p[1];if(p[0]>c)c=p[0];if(p[1]>d)d=p[1];});
  const cb=Math.cos(((b+d)/2)*RAD);const w=(c-a)*cb||1e-6,h=(d-b)||1e-6;const s=Math.min(64/w,48/h);const ox=(64-w*s)/2,oy=(48-h*s)/2;
  const step=Math.max(1,Math.floor(ll.length/60));let p="";for(let k=0;k<ll.length;k+=step){const x=ox+(ll[k][0]-a)*cb*s,y=oy+(d-ll[k][1])*s;p+=(p?"L":"M")+x.toFixed(1)+" "+y.toFixed(1);}
  const L=ll[ll.length-1];p+="L"+(ox+(L[0]-a)*cb*s).toFixed(1)+" "+(oy+(d-L[1])*s).toFixed(1);
  return '<button type="button" class="hm-t" data-hmr="'+i+'" aria-pressed="'+(HM.sel===i)+'" aria-label="'+esc(r.n)+', '+esc(dLong(r.t))+'"><svg viewBox="0 0 64 48" aria-hidden="true"><path d="'+p+'"/></svg><b>'+(r.m/1000).toFixed(1)+' km</b><small>'+esc(dShort(r.t))+'</small></button>';}
function thumbs(){HM.shown=0;$h("#hmStrip").innerHTML="";moreThumbs();$h("#hmStrip").scrollLeft=0;}
function moreThumbs(){const c=calc();if(HM.shown>=c.idx.length)return;const part=c.idx.slice(HM.shown,HM.shown+40);HM.shown+=part.length;$h("#hmStrip").insertAdjacentHTML("beforeend",part.map(thumb).join(""));}

function refresh(fit){
  if(!HM.root||!HM.runs)return;
  HM.root.querySelectorAll("[data-hmf]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.hmf===HM.filter)));
  $h("#hmX").hidden=HM.sel<0;caption();thumbs();
  if(!HM.map){if(window.maplibregl)initMap();}
  else{paint();if(fit){const c=calc();if(c.f==="all"&&c.hot)HM.map.flyTo({center:c.hot,zoom:12.4,pitch:52,duration:900});else fitTo(c.idx);}}
}

async function boot(){
  if(HM.state==="loading")return;HM.state="loading";msg("Loading your routes");
  try{
    const [arch]=await Promise.all([archive(),loadML().catch(()=>null)]);
    HM.arch=arch;HM.runs=merge(arch);HM.srcKey=liveKey();HM.state="ok";
    if(!HM.runs.length){msg("No runs with a map yet. They'll appear after the next Strava sync.");caption();return;}
    if(!window.maplibregl){msg("The map couldn't load. Check your connection and open this tab again.");HM.state="idle";refresh();return;}
    msg("Drawing your map");setTimeout(()=>refresh(),40);
  }catch(e){HM.state="idle";msg(e&&e.message==="file"?"Your route history couldn't be loaded. Open this tab again in a moment.":"Couldn't open your route history. Try signing out and back in.");console.warn(e);}
}

/* called by the app */
HM._t={merge,compute,dec,thumb};
window.hmView=function(){return '<div id="hmSlot"></div>';};
window.hmMount=function(){
  css();const slot=document.getElementById("hmSlot");if(!slot)return;
  if(!HM.root)HM.root=buildRoot();
  slot.appendChild(HM.root);
  if(HM.state==="ok"&&HM.arch&&liveKey()!==HM.srcKey){HM.runs=merge(HM.arch);HM.srcKey=liveKey();HM.calc=null;refresh();}
  if(HM.map)requestAnimationFrame(()=>HM.map.resize());
  if(HM.state==="ok"&&HM.arch&&!HM.arch.length&&!HM._retried){HM._retried=1;HM.state="idle";}
  if(HM.state==="idle")boot();
};
})();
