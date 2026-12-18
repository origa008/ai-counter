"use strict";
/* Gemini Live voice client. Ephemeral token from /api/gemini-token; key never in browser. */
window.LiveVoice=(function(){
 let ws=null,micStream=null,audioCtx=null,processor=null,playCtx=null,nextPlay=0,active=false,connecting=false,session=0,handlers={},sources=new Set();
 // Pre-warmed ephemeral token: fetched while idle/watching so greeting starts
 // instantly on detection. Token is single-use, new-session window 5 min,
 // so cache is trusted for 3.5 min and refreshed by the watcher.
 let warm=null,warmAt=0,warmPromise=null,warmCategory="bus";
 const WARM_MS=210000;
 async function fetchToken(category){
  const r=await fetch("/api/gemini-token",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({category:category||"bus"})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.token)throw new Error(d.error||"Gemini token unavailable");
  return d;
 }
 function prewarm(category){
  category=category||"bus";
  if(warm&&warmCategory===category&&Date.now()-warmAt<WARM_MS)return Promise.resolve(warm);
  if(warmPromise&&warmCategory===category)return warmPromise;
  warmCategory=category;warm=null;
  warmPromise=fetchToken(category).then(d=>{warm=d;warmAt=Date.now();warmPromise=null;return d;})
   .catch(e=>{warmPromise=null;warm=null;throw e;});
  return warmPromise;
 }
 const b64=buf=>{let s="";const b=new Uint8Array(buf);for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s);};
 const unb64=s=>{const bin=atob(s),b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return b;};
 function playPCM(bytes){
  playCtx=playCtx||new (window.AudioContext||window.webkitAudioContext)({sampleRate:24000});
  if(playCtx.state==="suspended")playCtx.resume();
  const n=Math.floor(bytes.length/2),buf=playCtx.createBuffer(1,n,24000),ch=buf.getChannelData(0),dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<n;i++)ch[i]=dv.getInt16(i*2,true)/32768;
  const src=playCtx.createBufferSource();src.buffer=buf;src.connect(playCtx.destination);
  sources.add(src);src.onended=()=>sources.delete(src);
  nextPlay=Math.max(nextPlay,playCtx.currentTime);src.start(nextPlay);nextPlay+=buf.duration;
 }
 function stopPlayback(){sources.forEach(s=>{try{s.stop();}catch(e){}});sources.clear();nextPlay=0;}
 async function start(h,opts){
  stop(); // one live session only: kill any previous/connecting session first
  const my=++session;connecting=true;
  handlers=h||{};
  let d;
  try{
   const category=(opts&&opts.category)||"bus";
   if(warm&&warmCategory===category&&Date.now()-warmAt<WARM_MS){d=warm;warm=null;} // consume pre-warmed token
   else d=await prewarm(category).then(x=>{warm=null;return x;});
   if(my!==session)throw new Error("superseded");
   // Reuse watcher's already-permitted mic stream when handed over (instant),
   // else ask browser for mic.
   const handed=opts&&opts.micStream&&opts.micStream.getAudioTracks().some(t=>t.readyState==="live")?opts.micStream:null;
   micStream=handed||await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
   if(my!==session){micStream.getTracks().forEach(t=>t.stop());throw new Error("superseded");}
  }catch(e){if(my===session)connecting=false;throw e;}
  ws=new WebSocket(d.ws+"?access_token="+encodeURIComponent(d.token));
  ws.binaryType="arraybuffer"; // Gemini sends binary frames; default Blob breaks JSON.parse
  await new Promise((resolve,reject)=>{
   let settled=false;
   const fail=msg=>{if(!settled){settled=true;clearTimeout(to);if(my===session)connecting=false;console.error("[live]",msg);reject(new Error(msg));}};
   const to=setTimeout(()=>fail("Gemini Live connect timeout (no setupComplete)"),12000);
   ws.onopen=()=>{ws.send(JSON.stringify({setup:d.setup}));};
   ws.onmessage=async ev=>{
    let txt=ev.data;
    if(txt instanceof ArrayBuffer)txt=new TextDecoder().decode(txt);
    else if(typeof Blob!=="undefined"&&txt instanceof Blob)txt=await txt.text();
    let m;try{m=JSON.parse(txt);}catch(e){console.error("[live] unparseable frame",String(txt).slice(0,200));return;}
    if(m.setupComplete&&!settled){settled=true;clearTimeout(to);active=true;connecting=false;resolve();}
    handle(m);
   };
   ws.onerror=()=>fail("Gemini Live connection failed");
   ws.onclose=ev=>{
    if(my!==session)return; // stale session already replaced/stopped
    const detail="closed "+ev.code+(ev.reason?": "+ev.reason:"");
    if(!settled)fail("Gemini Live "+detail);
    else if(active){active=false;stopPlayback();console.error("[live]",detail);handlers.onEnd&&handlers.onEnd(detail);}
   };
  });
  audioCtx=new (window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==="suspended")await audioCtx.resume();
  const src=audioCtx.createMediaStreamSource(micStream);
  processor=audioCtx.createScriptProcessor(4096,1,1);
  src.connect(processor);processor.connect(audioCtx.destination);
  processor.onaudioprocess=e=>{
   if(!active||!ws||ws.readyState!==1)return;
   const input=e.inputBuffer.getChannelData(0),ratio=audioCtx.sampleRate/16000;
   const outLen=Math.floor(input.length/ratio),pcm=new Int16Array(outLen);
   for(let i=0;i<outLen;i++){const v=Math.max(-1,Math.min(1,input[Math.floor(i*ratio)]));pcm[i]=v*32767;}
   ws.send(JSON.stringify({realtimeInput:{audio:{mimeType:"audio/pcm;rate=16000",data:b64(pcm.buffer)}}}));
  };
  // greeting trigger
  ws.send(JSON.stringify({clientContent:{turns:[{role:"user",parts:[{text:"(naya customer counter par aaya hai. Assalamu Alaikum se baat shuru karein, sirf Urdu mein.)"}]}],turnComplete:true}}));
 }
 function handle(m){
  if((m.serverContent||m.toolCall)&&handlers.onActivity)handlers.onActivity();
  if(m.serverContent&&m.serverContent.modelTurn){
   for(const p of m.serverContent.modelTurn.parts||[]){
    if(p.inlineData&&p.inlineData.data)playPCM(unb64(p.inlineData.data));
   }
  }
  if(m.serverContent&&m.serverContent.interrupted){stopPlayback();}
  if(m.toolCall&&m.toolCall.functionCalls){
   const responses=m.toolCall.functionCalls.map(fc=>{
    let result={ok:true};
    try{result=handlers.onTool?handlers.onTool(fc.name,fc.args||{}):{ok:true};}catch(e){result={ok:false,error:String(e.message||e)};}
    return{id:fc.id,name:fc.name,response:result};
   });
   ws.send(JSON.stringify({toolResponse:{functionResponses:responses}}));
  }
 }
 function stop(){
  session++;active=false;connecting=false;stopPlayback();
  try{processor&&processor.disconnect();}catch(e){}
  try{audioCtx&&audioCtx.close();}catch(e){}
  try{micStream&&micStream.getTracks().forEach(t=>t.stop());}catch(e){}
  try{ws&&ws.close();}catch(e){}
  ws=null;processor=null;audioCtx=null;micStream=null;nextPlay=0;
 }
 return{start,stop,prewarm,isActive:()=>active||connecting};
})();
