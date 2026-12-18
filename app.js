"use strict";
/* AI counter — six categories, one design. Gemini Live voice only
   (no browser voice), live Firestore catalog via /api/catalog,
   tap selection silent. Category popup on load, no sign-up. */
const CATS=[
 {id:"bus",label:"BUS",title:"KAHAN JANA HAI?",itemLabel:"ROUTE",unitLabel:"SEATS",docLabel:"TICKET NO"},
 {id:"clinics",label:"CLINICS",title:"DOCTOR SE MILNA HAI?",itemLabel:"DOCTOR",unitLabel:"PATIENTS",docLabel:"TOKEN NO"},
 {id:"salons",label:"SALONS",title:"KONSI SERVICE CHAHIYE?",itemLabel:"SERVICE",unitLabel:"PERSONS",docLabel:"BOOKING NO"},
 {id:"gyms",label:"GYMS",title:"KONSA PLAN CHAHIYE?",itemLabel:"PLAN",unitLabel:"MEMBERS",docLabel:"MEMBERSHIP NO"},
 {id:"restaurants",label:"RESTAURANTS",title:"KYA KHANA HAI?",itemLabel:"ITEM",unitLabel:"QUANTITY",docLabel:"ORDER NO"},
 {id:"institutes",label:"INSTITUTES",title:"KONSA COURSE CHAHIYE?",itemLabel:"COURSE",unitLabel:"STUDENTS",docLabel:"ADMISSION NO"}
];
const fmt=n=>"RS "+Number(n||0).toLocaleString("en-IN");
const esc=s=>String(s||"").replace(/[&<>\"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function presenceStats(cur,bg,W,H){
 let cTot=0,cChanged=0,wChanged=0;
 const x0=Math.floor(W*0.22),x1=Math.ceil(W*0.78),y0=Math.floor(H*0.05),y1=Math.ceil(H*0.95);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,changed=Math.abs(cur[i]-bg[i])>18;
  if(changed)wChanged++;
  if(x>=x0&&x<x1&&y>=y0&&y<y1){cTot++;if(changed)cChanged++;}
 }
 return{center:cTot?cChanged/cTot:0,whole:wChanged/(W*H)};
}
if(typeof module!=="undefined"&&module.exports){module.exports={CATS,presenceStats};}

if(typeof document!=="undefined"){
const $=id=>document.getElementById(id);
let state={category:null,items:[],item:null,time:0,units:new Set(),quantity:1,screen:"home"};
let liveState="off";
const cat=()=>CATS.find(c=>c.id===state.category)||CATS[0];
const slot=()=>state.item&&state.item.slots[state.time];
const price=()=>slot()?(slot().price!=null?slot().price:state.item.price):0;
const unitCount=()=>state.category==="bus"?state.units.size:state.quantity;
const total=()=>price()*unitCount();
function show(name){state.screen=name;document.querySelectorAll(".screen").forEach(el=>el.classList.remove("active"));$("screen-"+name).classList.add("active");window.scrollTo(0,0);}

/* Category popup on load */
$("cat-box").innerHTML=CATS.map(c=>`<button class="cat-tab" data-cat="${c.id}">${c.label}</button>`).join("");
document.querySelectorAll(".cat-tab").forEach(b=>b.onclick=()=>pickCategory(b.dataset.cat));
async function pickCategory(id){
 state.category=id;state.item=null;state.units=new Set();state.quantity=1;state.time=0;
 $("cat-popup").hidden=true;
 $("home-title").textContent=cat().title;document.title=cat().title;
 show("home");$("items").innerHTML="";
 try{
  const r=await fetch("/api/catalog?category="+id);const d=await r.json();
  if(!d.ok)throw new Error(d.error||"api");
  state.items=d.items||[];
 }catch(e){console.warn("catalog",e);state.items=[];}
 renderItems();
 if(autoOn)startWatcher();
}
function renderItems(){
 $("items").innerHTML=state.items.map((it,i)=>`<button class="card" data-i="${i}"><span class="dot" style="background:${esc(it.color||"#b7c3ad")}"></span><span class="city">${esc(it.name)}</span>${it.subtitle?`<span class="sub">${esc(it.subtitle)}</span>`:""}<span class="fare">${fmt(it.price)}</span></button>`).join("");
 document.querySelectorAll("#items .card").forEach(b=>b.onclick=()=>pickItem(+b.dataset.i));
}
function pickItem(i){
 state.item=state.items[i];state.time=0;state.units=new Set();state.quantity=1;
 $("detail-title").textContent=state.category==="bus"?"LAHORE TO "+(state.item.city||state.item.name):state.item.name;
 renderTimes();renderUnits();show("detail");
}
function renderTimes(){
 $("times").innerHTML=(state.item.slots||[]).map((s,i)=>`<button class="time-card ${i===state.time?"selected":""}" data-i="${i}">${esc(s.label)}<span>${fmt(s.price!=null?s.price:state.item.price)}</span></button>`).join("");
 document.querySelectorAll(".time-card").forEach(b=>b.onclick=()=>{state.time=+b.dataset.i;state.units=new Set();renderTimes();renderUnits();});
}
function renderUnits(){
 if(state.category==="bus"){
  const booked=new Set(slot()&&slot().bookedSeats||[]);
  const female=new Set(state.item.femaleSeats||[]),male=new Set(state.item.maleSeats||[]);
  const n=state.item.totalSeats||40;
  $("units").innerHTML=Array.from({length:n},(_,i)=>i+1).map(x=>{
   const tag=female.has(x)?"FEMALE":male.has(x)?"MALE":"";
   return `<button class="seat ${booked.has(x)?"booked":""} ${state.units.has(x)?"selected":""} ${female.has(x)?"female":""}" data-n="${x}">${x}${tag?`<small>${tag}</small>`:""}</button>`;
  }).join("");
  document.querySelectorAll("#units .seat").forEach(b=>b.onclick=()=>{
   const x=+b.dataset.n;if(booked.has(x))return;
   state.units.has(x)?state.units.delete(x):state.units.add(x);renderUnits();
  });
 }else{
  $("units").innerHTML=Array.from({length:10},(_,i)=>i+1).map(x=>
   `<button class="seat ${state.quantity===x?"selected":""}" data-n="${x}">${x}</button>`).join("");
  document.querySelectorAll("#units .seat").forEach(b=>b.onclick=()=>{state.quantity=+b.dataset.n;renderUnits();});
 }
}
$("continue-btn").onclick=()=>{if(unitCount()>0)showPay();};

const DEMO_MODE=new URLSearchParams(location.search).get("demo")==="1";
function detailRows(){
 const rows=[[cat().itemLabel,state.category==="bus"?"LAHORE TO "+(state.item.city||state.item.name):state.item.name]];
 if(state.item.subtitle)rows.push([state.category==="bus"?"STATION":"DETAIL",state.category==="bus"?(state.item.station||state.item.subtitle):state.item.subtitle]);
 rows.push(["TIME",slot().label]);
 rows.push([cat().unitLabel,state.category==="bus"?[...state.units].sort((a,b)=>a-b).join(", "):String(state.quantity)]);
 if(state.category==="bus"){
  if(state.item.company)rows.push(["COMPANY",state.item.company]);
  if(state.item.busName)rows.push(["BUS",state.item.busName]);
  if(state.item.busNumber)rows.push(["BUS NO",state.item.busNumber]);
 }
 return rows;
}
const rowsHtml=rows=>rows.map(r=>`<div class="row"><span>${esc(r[0])}</span><span>${esc(r[1])}</span></div>`).join("");
function showPay(){
 if(payState.phase!=="waiting")payState.ticket=null;
 $("pay-total").textContent=fmt(total());
 $("pay-rows").innerHTML=rowsHtml(detailRows());
 $("pay-demo-wrap").hidden=!DEMO_MODE;
 drawQR();show("pay");
 pay("QR"); // QR already on screen, waiting starts at once, no QR click
}
function drawQR(){
 const c=$("qr"),x=c.getContext("2d"),n=25,s=c.width/n;let seed=total()+unitCount()*97;
 const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
 x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.fillStyle="#111";
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(rnd()>0.52)x.fillRect(i*s,j*s,s,s);
 const eye=(a,b)=>{x.fillStyle="#111";x.fillRect(a*s,b*s,7*s,7*s);x.fillStyle="#fff";x.fillRect((a+1)*s,(b+1)*s,5*s,5*s);x.fillStyle="#111";x.fillRect((a+2)*s,(b+2)*s,3*s,3*s);};
 eye(0,0);eye(n-7,0);eye(0,n-7);
}
let payState={phase:"idle",ticket:null,method:null,poll:null,deadline:0,booking:null};
function stopPoll(){if(payState.poll){clearInterval(payState.poll);payState.poll=null;}}
function renderPayMethod(method){
 const card=method==="CARD";
 $("qr-card").hidden=card;$("card-msg").hidden=!card;
 $("pay-card").hidden=card;$("pay-qr").hidden=!card;
}
async function pay(method){
 method=method||"QR";
 if(payState.phase==="booking"){payState.method=method;renderPayMethod(method);return;}
 if(payState.phase==="waiting"){payState.method=method;payState.deadline=Date.now()+180000;renderPayMethod(method);return;}
 payState.phase="booking";payState.method=method;
 if(!payState.ticket){
  try{
   const r=await fetch("/api/book",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({category:state.category,itemId:state.item.id,time:slot().label,
     seats:[...state.units],quantity:state.quantity,payment:method})});
   const d=await r.json().catch(()=>({}));
   if(r.status===409){payState.phase="idle";console.warn(d.error||"FULL");show("detail");renderUnits();return;}
   if(!r.ok||!d.ok)throw new Error(d.error||"booking failed");
   payState.ticket=d.ticket;payState.booking=d;
   if(state.category==="bus"&&slot())slot().bookedSeats=[...new Set([...(slot().bookedSeats||[]),...state.units])];
  }catch(e){
   payState.ticket="TKT-"+Math.floor(100000+Math.random()*900000);payState.demoLocal=true;payState.booking=null;
  }
 }
 method=payState.method||method;
 payState.phase="waiting";payState.deadline=Date.now()+180000;
 renderPayMethod(method);
 stopPoll();
 payState.poll=setInterval(async()=>{
  if(Date.now()>payState.deadline){stopPoll();payState.phase="idle";return;}
  if(payState.demoLocal)return;
  try{const r=await fetch("/api/payment-status?ticket="+encodeURIComponent(payState.ticket));
   const d=await r.json().catch(()=>({}));
   if(d.ok&&d.status==="PAID")paymentDone();
   else if(d.ok&&d.status==="FAILED"){stopPoll();payState.phase="idle";}
  }catch(e){}
 },2500);
}
function paymentDone(){
 stopPoll();payState.phase="paid";
 const rows=detailRows();
 if(payState.booking&&payState.booking.token)rows.push(["TOKEN",String(payState.booking.token)]);
 rows.push([cat().docLabel,payState.ticket]);
 rows.push(["TOTAL",fmt(total())]);
 $("t-title").textContent=state.category==="bus"?"LAHORE TO "+(state.item.city||state.item.name):state.item.name;
 $("t-rows").innerHTML=rowsHtml(rows);
 show("ticket");
 scheduleTicketReset();
}
$("pay-demo").onclick=async()=>{
 if(payState.phase!=="waiting")return;
 if(payState.demoLocal){paymentDone();return;}
 try{const r=await fetch("/api/payment-status",{method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify({ticket:payState.ticket,demo:true,method:payState.method})});
  const d=await r.json().catch(()=>({}));
  if(d.ok&&d.status==="PAID")paymentDone();
 }catch(e){}
};
$("pay-cancel").onclick=()=>{stopPoll();payState.phase="idle";payState.ticket=null;show("detail");};
$("pay-qr").onclick=()=>pay("QR");$("pay-card").onclick=()=>pay("CARD");
$("print-btn").onclick=()=>window.print();
function reset(){stopPoll();payState={phase:"idle",ticket:null,method:null,poll:null,deadline:0,booking:null};renderPayMethod("QR");state.item=null;state.units=new Set();state.quantity=1;state.time=0;show("home");}
$("done-btn").onclick=()=>freshCustomer();

async function toggleLive(handoffStream){
 if(liveState==="connecting"||!state.category)return;
 if(!(handoffStream&&handoffStream.getAudioTracks))handoffStream=null;
 stopWatcher();lastActivity=Date.now();
 if(liveState==="on"){window.LiveVoice.stop();liveState="off";$("avatar-bar").classList.remove("listening");startWatcher();return;}
 liveState="connecting";
 try{
  await window.LiveVoice.start({
   onEnd:()=>{liveState="off";$("avatar-bar").classList.remove("listening");startWatcher();},
   onActivity:()=>{lastActivity=Date.now();},
   onTool:(name,args)=>{
    if(name==="select_item"&&args.name){
      const i=state.items.findIndex(x=>x.name===String(args.name).toUpperCase());
      if(i<0)return{ok:false};
      pickItem(i);
      return{ok:true,slots:state.item.slots.map(s=>s.label+" "+fmt(s.price!=null?s.price:state.item.price)).join(", ")};}
    if(name==="check_item"&&args.name){
      const q=String(args.name).toUpperCase().trim();
      const i=state.items.findIndex(x=>x.name.includes(q)||q.includes(x.name)||(x.city&&x.city===q));
      if(i>=0){pickItem(i);return{ok:true,available:true,item:state.item.name,
        slots:state.item.slots.map(s=>s.label+" "+fmt(s.price!=null?s.price:state.item.price)).join(", ")};}
      return{ok:true,available:false,availableItems:state.items.map(x=>x.name).join(", ")};}
    if(name==="select_time"&&args.time){
      const i=state.item?state.item.slots.findIndex(s=>s.label===args.time):-1;
      if(i>=0){state.time=i;state.units=new Set();renderTimes();renderUnits();
        return{ok:true,bookedSeats:slot().bookedSeats||[],price:price()};}
      return{ok:false};}
    if(name==="select_units"&&args.units){
      if(state.category==="bus"){
        const booked=new Set(slot()&&slot().bookedSeats||[]);
        const want=args.units.map(Number).filter(n=>n>=1&&n<=(state.item.totalSeats||40));
        const taken=want.filter(n=>booked.has(n));
        want.filter(n=>!booked.has(n)).forEach(n=>state.units.add(n));renderUnits();
        return{ok:taken.length===0,taken,selected:[...state.units],total:total()};}
      state.quantity=Math.max(1,Math.min(10,Number(args.units[0])||1));renderUnits();
      return{ok:true,quantity:state.quantity,total:total()};}
    if(name==="show_payment"){if(unitCount()>0){showPay();return{ok:true,total:total()};}return{ok:false,error:"nothing selected"};}
    if(name==="select_payment"&&args.method){const m=String(args.method).toUpperCase()==="CARD"?"CARD":"QR";
      if(state.screen!=="pay"&&unitCount()>0)showPay();
      if(payState.phase==="waiting")pay(m);else if(m==="CARD")pay("CARD");
      return{ok:true,method:m,total:total()};}
    return{ok:true};
   }
  },{micStream:handoffStream,category:state.category});
  liveState="on";$("avatar-bar").classList.add("listening");
 }catch(e){
  liveState="off";
  if(!autoOn||/superseded/.test(String(e.message||e)))return;
  console.error("[live]",e);
 }
}
function resetAll(){if(liveState!=="off"){window.LiveVoice.stop();liveState="off";$("avatar-bar").classList.remove("listening");}reset();}

// ---- AUTO-START: presence (camera) / voice activity, toggled by avatar pill ----
// Browser rule: mic/camera need a user gesture + permission once. Tapping the
// avatar pill turns auto-start ON (watching; customer detected -> Gemini starts,
// booking processed, ticket+payment confirmed -> session closes/resets fresh
// for the next customer) or OFF (watcher + any live session stop). Each
// customer gets a fresh session: auto-reset after ticket (25s) or
// inactivity (120s), then watcher resumes while auto stays on.
let lastActivity=Date.now(),watcher=null,autoCooldownUntil=0,ticketTimer=null;
["click","keydown","touchstart"].forEach(ev=>document.addEventListener(ev,()=>{lastActivity=Date.now();},true));
function scheduleTicketReset(){
 clearTimeout(ticketTimer);
 ticketTimer=setTimeout(()=>{if(state.screen==="ticket")freshCustomer();},25000);
}
function freshCustomer(){
 clearTimeout(ticketTimer);
 autoCooldownUntil=Date.now()+5000; // let previous customer walk away
 resetAll();startWatcher();
}
setInterval(()=>{ // inactivity: customer walked away mid-flow -> fresh for next
 if(liveState!=="off"&&state.screen!=="ticket"&&payState.phase!=="waiting"
    &&Date.now()-lastActivity>120000)freshCustomer();
},5000);
let presenceBg=null; // persists across watcher restarts: empty-scene background
function setWatchStatus(t){if(t)console.log("[auto]",t);}
function stopWatcher(keepStream){
 if(!watcher)return;
 watcher.stop=true;
 if(!keepStream)try{watcher.stream&&watcher.stream.getTracks().forEach(t=>t.stop());}catch(e){}
 try{watcher.ctx&&watcher.ctx.close();}catch(e){}
 watcher=null;setWatchStatus("");
}
async function startWatcher(){
 if(watcher||liveState!=="off")return;
 if(localStorage.getItem("aiCounterAuto")!=="1")return;
 const audio={echoCancellation:true,noiseSuppression:true};
 let stream=null;
 try{stream=await navigator.mediaDevices.getUserMedia({audio,video:{width:{ideal:640},height:{ideal:480},facingMode:"user"}});}
 catch(e){try{stream=await navigator.mediaDevices.getUserMedia({audio});}catch(e2){return;}}
 if(liveState!=="off"){stream.getTracks().forEach(t=>t.stop());return;}
 const w=watcher={stream,stop:false,ctx:null};
 const hasCam=stream.getVideoTracks().length>0;
 setWatchStatus(hasCam?"\u25CB WATCHING \u2014 CAMERA + VOICE":"\u25CB WATCHING \u2014 VOICE ONLY");
 // Pre-warm Gemini token now and keep it fresh while watching (instant greeting).
 const warm=()=>{try{window.LiveVoice.prewarm(state.category).catch(()=>{});}catch(e){}};
 warm();const warmTimer=setInterval(()=>{if(w.stop||watcher!==w){clearInterval(warmTimer);return;}warm();},60000);
 // Voice activity: adaptive noise floor, low threshold, short sustain.
 let analyser=null,noiseFloor=0.008,loudSince=0;
 try{w.ctx=new (window.AudioContext||window.webkitAudioContext)();
  const src=w.ctx.createMediaStreamSource(stream);
  analyser=w.ctx.createAnalyser();analyser.fftSize=512;src.connect(analyser);if(w.ctx.state==="suspended")w.ctx.resume().catch(()=>{});}catch(e){}
 // Camera presence: current frame vs adaptive background, center-weighted.
 let video=null,prev=null,settle=presenceBg?0:3,presentSince=0,strongFrames=0;
 if(hasCam){
  video=document.createElement("video");video.muted=true;video.playsInline=true;
  video.srcObject=stream;video.play().catch(()=>{});
 }
 // Face presence (Chrome FaceDetector where available; motion/presence fallback).
 let faceDetector=null,faceHits=0,faceBusy=false,lastFaceCheck=0;
 try{if(window.FaceDetector)faceDetector=new FaceDetector({fastMode:true,maxDetectedFaces:3});}catch(e){faceDetector=null;}
 const W=96,H=72;
 const cv=document.createElement("canvas");cv.width=W;cv.height=H;
 const cx=cv.getContext("2d",{willReadFrequently:true});
 const tick=()=>{
  if(w.stop||watcher!==w)return;
  const now=Date.now();
  let trigger=false,why="";
  if(analyser){
   const buf=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(buf);
   let sum=0;for(let i=0;i<buf.length;i++){const v=(buf[i]-128)/128;sum+=v*v;}
   const rms=Math.sqrt(sum/buf.length);
   if(rms<noiseFloor*1.8)noiseFloor=Math.min(0.03,Math.max(0.003,noiseFloor*0.95+rms*0.05));
   const thr=Math.max(0.022,noiseFloor*2.8);
   if(rms>thr){
    if(!loudSince)loudSince=now;
    const need=rms>Math.max(0.08,thr*3)?100:250;
    if(now-loudSince>=need){trigger=true;why="voice";}
   }else loudSince=0;
  }
  if(video&&video.readyState>=2){
   try{cx.drawImage(video,0,0,W,H);
    const d=cx.getImageData(0,0,W,H).data;
    const cur=new Float32Array(W*H);
    for(let i=0,p=0;i<d.length;i+=4,p++)cur[p]=(d[i]+d[i+1]+d[i+2])/3;
    if(settle>0){ // build empty-scene background from first frames
     if(!presenceBg)presenceBg=Float32Array.from(cur);
     else for(let p=0;p<cur.length;p++)presenceBg[p]=presenceBg[p]*0.5+cur[p]*0.5;
     settle--;
    }else if(presenceBg){
     const s=presenceStats(cur,presenceBg,W,H);
     if(s.whole>0.55){ // sudden lighting change, not a person: re-learn scene
      presenceBg=Float32Array.from(cur);presentSince=0;strongFrames=0;
     }else{
      if(s.center>0.25){strongFrames++;if(strongFrames>=2){trigger=true;why="presence-strong";}}
      else strongFrames=0;
      if(s.center>0.05){
       if(!presentSince)presentSince=now;
       const need=s.center>0.12?200:400;
       if(now-presentSince>=need){trigger=true;why="presence";}
      }else presentSince=0;
      // Adapt background only when scene is (nearly) empty, so a standing
      // customer is never absorbed into the background.
      if(s.center<0.03)for(let p=0;p<cur.length;p++)presenceBg[p]+= (cur[p]-presenceBg[p])*0.08;
      else if(s.center<0.05)for(let p=0;p<cur.length;p++)presenceBg[p]+= (cur[p]-presenceBg[p])*0.01;
     }
    }
    prev=cur;
   }catch(e){}
   if(faceDetector&&!faceBusy&&now-lastFaceCheck>250){
    lastFaceCheck=now;faceBusy=true;
    faceDetector.detect(video).then(faces=>{
     faceBusy=false;
     if(w.stop||watcher!==w)return;
     const big=(faces||[]).some(f=>f.boundingBox&&video.videoWidth&&f.boundingBox.width>video.videoWidth*0.10);
     const huge=(faces||[]).some(f=>f.boundingBox&&video.videoWidth&&f.boundingBox.width>video.videoWidth*0.22);
     faceHits=big?faceHits+1:0;
     if((huge||faceHits>=2)&&Date.now()>autoCooldownUntil&&state.screen==="home"&&liveState==="off")
      fire("face");
    }).catch(()=>{faceBusy=false;faceDetector=null;});
   }
  }
  const fire=reason=>{
   if(w.stop||watcher!==w)return;
   console.log("[auto-start] detected:",reason);
   setWatchStatus("\u25CF CUSTOMER DETECTED");
   const s=w.stream;stopWatcher(true);setWatchStatus("\u25CF CUSTOMER DETECTED");
   lastActivity=Date.now();toggleLive(s);
  };
  if(trigger&&now>autoCooldownUntil&&state.screen==="home"&&liveState==="off"){fire(why);return;}
  setTimeout(tick,100); // 10 fps checks
 };
 tick();
}
let autoOn=localStorage.getItem("aiCounterAuto")==="1";
function renderAuto(){
 $("avatar-bar").classList.toggle("auto-on",autoOn);
 $("pill").setAttribute("aria-pressed",autoOn?"true":"false");
 if(!autoOn)setWatchStatus("\u25CB AUTO OFF");
}
async function toggleAuto(){
 if(autoOn){ // tap again: auto off — stop watching and any live session
  autoOn=false;localStorage.setItem("aiCounterAuto","0");
  stopWatcher();clearTimeout(ticketTimer);
  if(liveState!=="off"){window.LiveVoice.stop();liveState="off";$("avatar-bar").classList.remove("listening");}
  reset();renderAuto();
  return;
 }
 try{ // this tap is the browser-required gesture for mic/camera permission
  const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:true})
   .catch(()=>navigator.mediaDevices.getUserMedia({audio:true}));
  stream.getTracks().forEach(t=>t.stop());
  autoOn=true;localStorage.setItem("aiCounterAuto","1");
  renderAuto();startWatcher();
 }catch(e){
  console.warn("AUTO START KE LIYE MIC/CAMERA PERMISSION CHAHIYE");
 }
}
$("pill").onclick=toggleAuto;
renderAuto();
if(autoOn)startWatcher(); // kiosk reload: resume watching if auto was left on
}
