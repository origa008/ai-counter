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
if(typeof module!=="undefined"&&module.exports){module.exports={parseInput,fareFor,ROUTES,TIMES};}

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
 renderRoutes();$("live-status").textContent="";
}).catch(()=>{$("live-status").textContent="DEMO DATA — LIVE DATABASE NOT CONNECTED";});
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
function goPay(){
 const seats=[...state.seats].sort((a,b)=>a-b);
 $("pay-total").textContent=fmt(total());
 $("pay-route").textContent="LAHORE TO "+state.route.city;
 $("pay-time").textContent=TIMES[state.time].label;
 $("pay-seats").textContent=seats.join(", ");
 $("pay-status").textContent="";
 drawQR();show("pay");
 speak(`Total ${total()} rupay. Payment ke liye screen par QR ya card se pay kar dein.`);
}
function drawQR(){
 const c=$("qr"),x=c.getContext("2d"),n=25,s=c.width/n;let seed=total()+state.seats.size*97;
 const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
 x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.fillStyle="#111";
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(rnd()>0.52)x.fillRect(i*s,j*s,s,s);
 const eye=(a,b)=>{x.fillStyle="#111";x.fillRect(a*s,b*s,7*s,7*s);x.fillStyle="#fff";x.fillRect((a+1)*s,(b+1)*s,5*s,5*s);x.fillStyle="#111";x.fillRect((a+2)*s,(b+2)*s,3*s,3*s);};
 eye(0,0);eye(n-7,0);eye(0,n-7);
}
async function pay(method){
 $("pay-status").textContent="PROCESSING";
 const seats=[...state.seats].sort((a,b)=>a-b);
 let no=null;
 try{
  const r=await fetch("/api/book",{method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify({city:state.route.city,time:TIMES[state.time].label,seats,payment:method||"QR"})});
  const d=await r.json().catch(()=>({}));
  if(r.status===409){$("pay-status").textContent="SEAT ALREADY BOOKED — CHOOSE ANOTHER";speak("Ye seat book ho chuki hai, doosri seat select karein.");return;}
  if(!r.ok||!d.ok)throw new Error(d.error||"booking failed");
  no=d.ticket;
  const k=state.route.city+"|"+TIMES[state.time].label;
  DEPARTURES[k]=[...new Set([...(DEPARTURES[k]||[]),...seats])];
 }catch(e){
  no="TKT-"+Math.floor(100000+Math.random()*900000);
  $("pay-status").textContent="DEMO BOOKING — DATABASE NOT CONNECTED";
 }
 setTimeout(()=>{
  const booking={customer:"CUSTOMER",route:"LAHORE TO "+state.route.city,seats:seats.join("-"),fare:total(),status:"PAID",time:TIMES[state.time].label,no,at:Date.now()};
  try{const all=JSON.parse(localStorage.getItem("aiCounterBookings")||"[]");all.unshift(booking);localStorage.setItem("aiCounterBookings",JSON.stringify(all));}catch(e){}
  $("t-route").textContent=booking.route;$("t-time").textContent=booking.time;
  $("t-seats").textContent=seats.join(", ");$("t-no").textContent=no;$("t-total").textContent=fmt(total());
  show("ticket");speak("Payment ho gayi. Aapki ticket tayyar hai.");
 },600);
}
$("pay-qr").onclick=()=>pay("QR");$("pay-card").onclick=()=>pay("CARD");
$("print-btn").onclick=()=>window.print();
function reset(){state={route:null,time:0,seats:new Set(),screen:"route"};show("route");}
$("done-btn").onclick=reset;$("reset-btn").onclick=reset;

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
 if(state.screen==="pay"&&/qr|card|pay/.test(text.toLowerCase()))pay();
}
$("type-input").addEventListener("keydown",e=>{if(e.key==="Enter"){handle(e.target.value);e.target.value="";}});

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
async function toggleLive(){
 if(liveState==="connecting")return; // guard double clicks -> one session only
 if(liveState==="on"){window.LiveVoice.stop();liveState="off";$("avatar-bar").classList.remove("listening");return;}
 liveState="connecting";
 try{window.speechSynthesis&&speechSynthesis.cancel();}catch(e){}
 if(listening&&rec){try{rec.stop();}catch(e){}}
 try{
  $("live-status").textContent="CONNECTING";
  await window.LiveVoice.start({
   onEnd:()=>{liveState="off";$("avatar-bar").classList.remove("listening");},
   onTool:(name,args)=>{
    if(name==="select_route"&&args.city){pickRouteSilent(args.city);
      const deps=TIMES.map((t,i)=>t.label+" "+fmt(fareFor(state.route,i))).join(", ");
      return{ok:true,departures:deps};}
    if(name==="select_time"&&args.time){const i=TIMES.findIndex(t=>t.label===args.time);
      if(i>=0){pickTime(i,false);return{ok:true,bookedSeats:[...BOOKED]};}return{ok:false};}
    if(name==="select_seats"&&args.seats){
      const want=args.seats.map(Number).filter(n=>n>=1&&n<=40);
      const taken=want.filter(n=>BOOKED.has(n));
      want.filter(n=>!BOOKED.has(n)).forEach(n=>state.seats.add(n));renderSeats();
      return{ok:taken.length===0,taken,selected:[...state.seats],total:total()};}
    if(name==="show_payment"){if(state.seats.size){goPaySilent();return{ok:true,total:total()};}return{ok:false,error:"no seat selected"};}
    return{ok:true};
   }
  });
  liveState="on";$("live-status").textContent="";$("avatar-bar").classList.add("listening");
 }catch(e){
  liveState="off";
  console.error("[live]",e);
  $("live-status").textContent="LIVE VOICE UNAVAILABLE — TAP OR TYPE ("+String(e.message||e).slice(0,80)+")";
  toggleVoice();
 }
}
function pickRouteSilent(city){
 state.route=ROUTES.find(r=>r.city===city);state.time=0;state.seats=new Set();
 $("route-title").textContent="LAHORE TO "+city;
 refreshBooked();renderTimes();renderSeats();show("time");
}
function goPaySilent(){
 const seats=[...state.seats].sort((a,b)=>a-b);
 $("pay-total").textContent=fmt(total());
 $("pay-route").textContent="LAHORE TO "+state.route.city;
 $("pay-time").textContent=TIMES[state.time].label;
 $("pay-seats").textContent=seats.join(", ");
 $("pay-status").textContent="";drawQR();show("pay");
}
function resetAll(){if(liveState!=="off"){window.LiveVoice.stop();liveState="off";$("avatar-bar").classList.remove("listening");}try{window.speechSynthesis&&speechSynthesis.cancel();}catch(e){}reset();}
$("done-btn").onclick=resetAll;$("reset-btn").onclick=resetAll;
$("mic-btn").onclick=toggleLive;$("pill").onclick=toggleLive;
}
