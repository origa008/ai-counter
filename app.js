"use strict";
/* AI bus ticket counter — Gemini Live voice + Firestore via /api, tap/type + browser-speech fallback. */
const ROUTES=[
 {city:"ISLAMABAD",fare:2800,color:"#c9a8c8",keys:["islamabad","islam abad"]},
 {city:"MULTAN",fare:1900,color:"#c96f2e",keys:["multan"]},
 {city:"KARACHI",fare:4700,color:"#7d94c4",keys:["karachi"]},
 {city:"FAISALABAD",fare:1200,color:"#173f3a",keys:["faisalabad","faisal abad"]},
 {city:"PESHAWAR",fare:3100,color:"#b7c3ad",keys:["peshawar"]}
];
const TIMES=[{label:"9:00 AM",factor:1},{label:"11:30 AM",factor:0.786},{label:"2:00 PM",factor:0.571}];
let BOOKED=new Set([4,6,11,14,20,24,27,31,37]);
let DEPARTURES={}; // city|time -> booked seats from Firestore
const NUM={ek:1,one:1,do:2,two:2,teen:3,three:3,char:4,four:4,paanch:5,panch:5,five:5,chhe:6,chay:6,six:6,saat:7,seven:7,aath:8,eight:8,nau:9,nine:9,das:10,ten:10,gyarah:11,eleven:11,barah:12,twelve:12,terah:13,thirteen:13,chaudah:14,fourteen:14,pandrah:15,fifteen:15,solah:16,sixteen:16,satrah:17,seventeen:17,atharah:18,eighteen:18,unnis:19,nineteen:19,bees:20,twenty:20,ikkees:21,baees:22,teees:23,chaubees:24,pachees:25,chhabbees:26,sattaees:27,athaaees:28,untees:29,tees:30,thirty:30};
const fmt=n=>"RS "+n.toLocaleString("en-IN");
const fareFor=(route,t)=>Math.round(route.fare*TIMES[t].factor/100)*100;

function parseInput(raw){
 const s=" "+String(raw||"").toLowerCase().replace(/[^a-z0-9: ]/g," ")+" ";
 const out={};
 for(const r of ROUTES) if(r.keys.some(k=>s.includes(k))) out.route=r.city;
 // time
 if(/11\s*:\s*30|gyarah|eleven/.test(s)) out.time=1;
 else if(/\b2\s*:\s*00\b|\b14\b|do baje|two o|2 baje|2 pm/.test(s)) out.time=2;
 else if(/\b9\b|nau baje|nine|9 baje|9 am/.test(s)) out.time=0;
 // seats: numbers after "seat", else standalone numbers that are not the time
 const seatNums=[];
 const seatPart=s.split("seat")[1];
 const scan=(txt)=>{ if(!txt)return;
   (txt.match(/\d+/g)||[]).forEach(d=>{const n=+d; if(n>=1&&n<=40)seatNums.push(n);});
   txt.split(/\s+/).forEach(w=>{ if(NUM[w]&&NUM[w]>=1&&NUM[w]<=40)seatNums.push(NUM[w]); });
 };
 if(seatPart!==undefined) scan(seatPart);
 else if(out.time===undefined && !out.route) scan(s);
 else if(out.time!==undefined){ const rest=s.replace(/11\s*:\s*30/g," ").replace(/\b(9|2|14)\b/g," "); if(/seat/.test(s))scan(rest); }
 out.seats=[...new Set(seatNums)].filter(n=>!BOOKED.has(n));
 return out;
}
// Presence vs adaptive background (grayscale frames). Center-weighted:
// a customer at the counter fills the middle; passers-by at edges count less.
// Returns changed-pixel fractions; a standing-still person stays "present"
// (unlike frame-to-frame motion, which stops when they stop moving).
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
if(typeof module!=="undefined"&&module.exports){module.exports={parseInput,fareFor,ROUTES,TIMES,presenceStats};}

if(typeof document!=="undefined"){
const $=id=>document.getElementById(id);
let state={route:null,time:0,seats:new Set(),screen:"route"};
let liveState="off"; // off | connecting | on — browser TTS is fallback only, never with Gemini Live
const speak=t=>{if(liveState!=="off")return;try{const u=new SpeechSynthesisUtterance(t);u.lang="ur-PK";const v=speechSynthesis.getVoices().find(v=>/ur/i.test(v.lang));if(v)u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){}};
function show(name){state.screen=name;document.querySelectorAll(".screen").forEach(el=>el.classList.remove("active"));$("screen-"+name).classList.add("active");window.scrollTo(0,0);}

function renderRoutes(){
 $("routes").innerHTML=ROUTES.map(r=>`<button class="card" data-city="${r.city}"><span class="dot" style="background:${r.color}"></span><span class="city">${r.city}</span><span class="fare">${fmt(r.fare)}</span></button>`).join("");
 document.querySelectorAll("#routes .card").forEach(b=>b.onclick=()=>pickRoute(b.dataset.city));
}
renderRoutes();
fetch("/api/routes").then(r=>r.json()).then(d=>{
 if(!d.ok)throw new Error(d.error||"api");
 d.routes.forEach(apiR=>{const r=ROUTES.find(x=>x.city===apiR.city);if(r){r.fare=apiR.fare;if(apiR.color)r.color=apiR.color;}
  (apiR.departures||[]).forEach(dep=>{DEPARTURES[apiR.city+"|"+dep.label]=dep.bookedSeats||[];});});
 renderRoutes();
}).catch(e=>{console.warn("demo data",e);});
function refreshBooked(){
 if(!state.route)return;
 const booked=DEPARTURES[state.route.city+"|"+TIMES[state.time].label];
 BOOKED=new Set(booked!==undefined?booked:[4,6,11,14,20,24,27,31,37]);
 [...state.seats].forEach(n=>{if(BOOKED.has(n))state.seats.delete(n);});
}

function pickRoute(city){
 state.route=ROUTES.find(r=>r.city===city);state.time=0;state.seats=new Set();
 $("route-title").textContent="LAHORE TO "+city;
 refreshBooked();renderTimes();renderSeats();show("time");
 speak(`Lahore se ${city} ki buses subah 9 baje, saarhe gyarah baje, aur dopeher 2 baje available hain. Konsa time chahiye?`);
}
function renderTimes(){
 $("times").innerHTML=TIMES.map((t,i)=>`<button class="time-card ${i===state.time?"selected":""}" data-i="${i}">${t.label}<span>${fmt(fareFor(state.route,i))}</span></button>`).join("");
 document.querySelectorAll(".time-card").forEach(b=>b.onclick=()=>pickTime(+b.dataset.i,true));
}
function pickTime(i,announce){state.time=i;refreshBooked();renderTimes();renderSeats();if(announce)speak(`${TIMES[i].label} select ho gaya. Konsi seat chahiye? Seat number bata dein.`);}
function renderSeats(){
 $("seats").innerHTML=Array.from({length:40},(_,i)=>i+1).map(n=>`<button class="seat ${BOOKED.has(n)?"booked":""} ${state.seats.has(n)?"selected":""}" data-n="${n}">${n}</button>`).join("");
 document.querySelectorAll(".seat").forEach(b=>b.onclick=()=>{const n=+b.dataset.n;if(BOOKED.has(n))return;state.seats.has(n)?state.seats.delete(n):state.seats.add(n);renderSeats();});
}
$("continue-btn").onclick=()=>{if(!state.seats.size){speak("Pehle seat select karein.");return;}goPay();};
function total(){return fareFor(state.route,state.time)*state.seats.size;}
const DEMO_MODE=new URLSearchParams(location.search).get("demo")==="1";
function showPay(){
 if(payState.phase!=="waiting")payState.ticket=null;
 const seats=[...state.seats].sort((a,b)=>a-b);
 $("pay-total").textContent=fmt(total());
 $("pay-route").textContent="LAHORE TO "+state.route.city;
 $("pay-time").textContent=TIMES[state.time].label;
 $("pay-seats").textContent=seats.join(", ");
 $("pay-demo-wrap").hidden=!DEMO_MODE;
 drawQR();show("pay");
 // QR is already on screen: start waiting for the payment signal at once,
 // no QR button click. Small CARD option switches to POS text.
 pay("QR");
}
function goPay(){showPay();}
function drawQR(){
 const c=$("qr"),x=c.getContext("2d"),n=25,s=c.width/n;let seed=total()+state.seats.size*97;
 const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
 x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.fillStyle="#111";
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(rnd()>0.52)x.fillRect(i*s,j*s,s,s);
 const eye=(a,b)=>{x.fillStyle="#111";x.fillRect(a*s,b*s,7*s,7*s);x.fillStyle="#fff";x.fillRect((a+1)*s,(b+1)*s,5*s,5*s);x.fillStyle="#111";x.fillRect((a+2)*s,(b+2)*s,3*s,3*s);};
 eye(0,0);eye(n-7,0);eye(0,n-7);
}
let payState={phase:"idle",ticket:null,method:null,poll:null,deadline:0};
function stopPoll(){if(payState.poll){clearInterval(payState.poll);payState.poll=null;}}
function renderPayMethod(method){
 const card=method==="CARD";
 $("qr-card").hidden=card;$("card-msg").hidden=!card;
 $("pay-card").hidden=card;$("pay-qr").hidden=!card;
}
async function pay(method){
 method=method||"QR";
 if(payState.phase==="booking"){payState.method=method;renderPayMethod(method);return;}
 if(payState.phase==="waiting"){ // switch QR <-> card while waiting
  payState.method=method;payState.deadline=Date.now()+180000;renderPayMethod(method);
  speak(method==="CARD"?"POS machine par apna card scan kar lein.":"Screen par QR scan kar dein.");
  return;
 }
 const seats=[...state.seats].sort((a,b)=>a-b);
 payState.phase="booking";payState.method=method;
 if(!payState.ticket){
  console.log("processing");
  try{
   const r=await fetch("/api/book",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({city:state.route.city,time:TIMES[state.time].label,seats,payment:method})});
   const d=await r.json().catch(()=>({}));
   if(r.status===409){payState.phase="idle";console.warn("SEAT ALREADY BOOKED \u2014 CHOOSE ANOTHER");speak("Ye seat book ho chuki hai, doosri seat select karein.");return;}
   if(!r.ok||!d.ok)throw new Error(d.error||"booking failed");
   payState.ticket=d.ticket;
   const k=state.route.city+"|"+TIMES[state.time].label;
   DEPARTURES[k]=[...new Set([...(DEPARTURES[k]||[]),...seats])];
  }catch(e){
   payState.ticket="TKT-"+Math.floor(100000+Math.random()*900000);payState.demoLocal=true;
  }
 }
 // Waiting state: booking stays PENDING_PAYMENT until POS/bank (or labelled demo) confirms.
 method=payState.method||method;
 payState.phase="waiting";payState.deadline=Date.now()+180000;
 console.warn(payState.demoLocal?"DEMO BOOKING \u2014 DATABASE NOT CONNECTED":"");
 renderPayMethod(method);
 speak(method==="CARD"?`Total ${total()} rupay. POS machine par apna card scan kar lein.`:`Total ${total()} rupay. Screen par QR scan kar dein, ya card se pay kar lein.`);
 stopPoll();
 payState.poll=setInterval(async()=>{
  if(Date.now()>payState.deadline){stopPoll();payState.phase="idle";
   console.warn("PAYMENT NAHI AAYI \u2014 DOBARA TRY KAREIN");return;}
  if(payState.demoLocal)return;
  try{const r=await fetch("/api/payment-status?ticket="+encodeURIComponent(payState.ticket));
   const d=await r.json().catch(()=>({}));
   if(d.ok&&d.status==="PAID")paymentDone();
   else if(d.ok&&d.status==="FAILED"){stopPoll();payState.phase="idle";
    console.warn("PAYMENT FAIL \u2014 DOBARA TRY KAREIN");}
  }catch(e){}
 },2500);
}
function paymentDone(){
 stopPoll();payState.phase="paid";
 const seats=[...state.seats].sort((a,b)=>a-b),no=payState.ticket;
 const booking={customer:"CUSTOMER",route:"LAHORE TO "+state.route.city,seats:seats.join("-"),fare:total(),status:"PAID",time:TIMES[state.time].label,no,at:Date.now()};
 try{const all=JSON.parse(localStorage.getItem("aiCounterBookings")||"[]");all.unshift(booking);localStorage.setItem("aiCounterBookings",JSON.stringify(all));}catch(e){}
 $("t-route").textContent=booking.route;$("t-time").textContent=booking.time;
 $("t-seats").textContent=seats.join(", ");$("t-no").textContent=no;$("t-total").textContent=fmt(total());
 show("ticket");speak("Payment ho gayi. Aapki ticket tayyar hai.");
 scheduleTicketReset();
}
$("pay-demo").onclick=async()=>{
 if(payState.phase!=="waiting")return;
 if(payState.demoLocal){paymentDone();return;}
 try{const r=await fetch("/api/payment-status",{method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify({ticket:payState.ticket,demo:true,method:payState.method})});
  const d=await r.json().catch(()=>({}));
  if(d.ok&&d.status==="PAID")paymentDone();
  else console.warn("DEMO CONFIRM FAIL: "+String(d.error||r.status).slice(0,60));
 }catch(e){console.warn("DEMO CONFIRM FAIL");}
};
$("pay-cancel").onclick=()=>{stopPoll();payState.phase="idle";payState.ticket=null;show("time");};
$("pay-qr").onclick=()=>pay("QR");$("pay-card").onclick=()=>pay("CARD");
$("print-btn").onclick=()=>window.print();
function reset(){stopPoll();payState={phase:"idle",ticket:null,method:null,poll:null,deadline:0};renderPayMethod("QR");state={route:null,time:0,seats:new Set(),screen:"route"};show("route");}
$("done-btn").onclick=reset;

function handle(text){
 const p=parseInput(text);
 if(state.screen==="route"&&p.route){pickRoute(p.route);
   if(p.time!==undefined)pickTime(p.time,false);
   if(p.seats.length){p.seats.forEach(n=>state.seats.add(n));renderSeats();setTimeout(goPay,600);}
   return;}
 if(state.screen==="time"){
   if(p.route&&p.route!==state.route.city){pickRoute(p.route);return;}
   if(p.time!==undefined&&!p.seats.length){pickTime(p.time,true);return;}
   if(p.time!==undefined)pickTime(p.time,false);
   if(p.seats.length){p.seats.forEach(n=>state.seats.add(n));renderSeats();speak(`Seat ${p.seats.join(", ")} select ho gayi.`);setTimeout(goPay,700);return;}
   if(p.time!==undefined)return;
 }
 if(state.screen==="pay"){const t=text.toLowerCase();
   if(/card/.test(t))pay("CARD");else if(/qr/.test(t))pay("QR");}
}

// Voice (browser speech — not realtime AI)
let rec=null,listening=false;
function toggleVoice(){
 if(liveState!=="off")return; // Gemini Live owns voice while connecting/active
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SR){speak("Voice is browser mein available nahi. Type kar dein.");return;}
 if(listening){rec.stop();return;}
 rec=new SR();rec.lang="ur-PK";rec.interimResults=false;
 rec.onstart=()=>{listening=true;$("avatar-bar").classList.add("listening");};
 rec.onend=()=>{listening=false;$("avatar-bar").classList.remove("listening");};
 rec.onerror=()=>{listening=false;$("avatar-bar").classList.remove("listening");};
 rec.onresult=e=>handle(e.results[0][0].transcript);
 rec.start();
}
async function toggleLive(handoffStream){
 if(liveState==="connecting")return;
 if(!(handoffStream&&handoffStream.getAudioTracks))handoffStream=null;
 stopWatcher();lastActivity=Date.now(); // guard double clicks -> one session only
 if(liveState==="on"){window.LiveVoice.stop();liveState="off";$("avatar-bar").classList.remove("listening");startWatcher();return;}
 liveState="connecting";
 try{window.speechSynthesis&&speechSynthesis.cancel();}catch(e){}
 if(listening&&rec){try{rec.stop();}catch(e){}}
 try{
  console.log("connecting");
  await window.LiveVoice.start({
   onEnd:()=>{liveState="off";$("avatar-bar").classList.remove("listening");startWatcher();},
   onActivity:()=>{lastActivity=Date.now();},
   onTool:(name,args)=>{
    if(name==="select_route"&&args.city){pickRouteSilent(args.city);
      const deps=TIMES.map((t,i)=>t.label+" "+fmt(fareFor(state.route,i))).join(", ");
      return{ok:true,departures:deps};}
    if(name==="check_route"&&args.city){
      const city=String(args.city).toUpperCase().trim();
      const r=ROUTES.find(x=>x.city===city||x.keys.some(k=>k.toUpperCase()===city));
      if(r){pickRouteSilent(r.city);
        return{ok:true,available:true,city:r.city,departures:TIMES.map((t,i)=>t.label+" "+fmt(fareFor(r,i))).join(", ")};}
      return{ok:true,available:false,city,availableRoutes:ROUTES.map(x=>x.city).join(", ")};}
    if(name==="select_time"&&args.time){const i=TIMES.findIndex(t=>t.label===args.time);
      if(i>=0){pickTime(i,false);return{ok:true,bookedSeats:[...BOOKED]};}return{ok:false};}
    if(name==="select_seats"&&args.seats){
      const want=args.seats.map(Number).filter(n=>n>=1&&n<=40);
      const taken=want.filter(n=>BOOKED.has(n));
      want.filter(n=>!BOOKED.has(n)).forEach(n=>state.seats.add(n));renderSeats();
      return{ok:taken.length===0,taken,selected:[...state.seats],total:total()};}
    if(name==="show_payment"){if(state.seats.size){showPay();return{ok:true,total:total()};}return{ok:false,error:"no seat selected"};}
    if(name==="select_payment"&&args.method){const m=String(args.method).toUpperCase()==="CARD"?"CARD":"QR";
      if(state.screen!=="pay"&&state.seats.size)showPay();
      if(payState.phase==="waiting")pay(m);else if(m==="CARD")pay("CARD");
      return{ok:true,method:m,total:total()};}
    return{ok:true};
   }
  },{micStream:handoffStream});
  liveState="on";$("avatar-bar").classList.add("listening");
 }catch(e){
  liveState="off";
  if(!autoOn||/superseded/.test(String(e.message||e)))return; // operator tapped pill: auto off
  console.error("[live]",e);
  console.warn("LIVE VOICE UNAVAILABLE — TAP OR TYPE ("+String(e.message||e).slice(0,80)+")");
  toggleVoice();
 }
}
function pickRouteSilent(city){
 state.route=ROUTES.find(r=>r.city===city);state.time=0;state.seats=new Set();
 $("route-title").textContent="LAHORE TO "+city;
 refreshBooked();renderTimes();renderSeats();show("time");
}
function resetAll(){if(liveState!=="off"){window.LiveVoice.stop();liveState="off";$("avatar-bar").classList.remove("listening");}try{window.speechSynthesis&&speechSynthesis.cancel();}catch(e){}reset();}
$("done-btn").onclick=()=>freshCustomer();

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
 const warm=()=>{try{window.LiveVoice.prewarm().catch(()=>{});}catch(e){}};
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
     if((huge||faceHits>=2)&&Date.now()>autoCooldownUntil&&state.screen==="route"&&liveState==="off")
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
  if(trigger&&now>autoCooldownUntil&&state.screen==="route"&&liveState==="off"){fire(why);return;}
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
  try{window.speechSynthesis&&speechSynthesis.cancel();}catch(e){}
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
