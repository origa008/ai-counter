"use strict";
/* Gemini Live voice client. Ephemeral token from /api/gemini-token; key never in browser. */
window.LiveVoice=(function(){
 let ws=null,micStream=null,audioCtx=null,processor=null,playCtx=null,nextPlay=0,active=false,handlers={};
 const b64=buf=>{let s="";const b=new Uint8Array(buf);for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode.apply(null,b.subarray(i,i+8192));return btoa(s);};
 const unb64=s=>{const bin=atob(s),b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);return b;};
 function playPCM(bytes){
  playCtx=playCtx||new (window.AudioContext||window.webkitAudioContext)({sampleRate:24000});
  if(playCtx.state==="suspended")playCtx.resume();
  const n=Math.floor(bytes.length/2),buf=playCtx.createBuffer(1,n,24000),ch=buf.getChannelData(0),dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=0;i<n;i++)ch[i]=dv.getInt16(i*2,true)/32768;
  const src=playCtx.createBufferSource();src.buffer=buf;src.connect(playCtx.destination);
  nextPlay=Math.max(nextPlay,playCtx.currentTime);src.start(nextPlay);nextPlay+=buf.duration;
 }
 async function start(h){
  handlers=h||{};
  const r=await fetch("/api/gemini-token",{method:"POST"});
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.token)throw new Error(d.error||"Gemini token unavailable");
  micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
  ws=new WebSocket(d.ws+"?access_token="+encodeURIComponent(d.token));
  ws.binaryType="arraybuffer"; // Gemini sends binary frames; default Blob breaks JSON.parse
  await new Promise((resolve,reject)=>{
   let settled=false;
   const fail=msg=>{if(!settled){settled=true;clearTimeout(to);console.error("[live]",msg);reject(new Error(msg));}};
   const to=setTimeout(()=>fail("Gemini Live connect timeout (no setupComplete)"),12000);
   ws.onopen=()=>{ws.send(JSON.stringify({setup:d.setup}));};
   ws.onmessage=async ev=>{
    let txt=ev.data;
    if(txt instanceof ArrayBuffer)txt=new TextDecoder().decode(txt);
    else if(typeof Blob!=="undefined"&&txt instanceof Blob)txt=await txt.text();
    let m;try{m=JSON.parse(txt);}catch(e){console.error("[live] unparseable frame",String(txt).slice(0,200));return;}
    if(m.setupComplete&&!settled){settled=true;clearTimeout(to);active=true;resolve();}
    handle(m);
   };
   ws.onerror=()=>fail("Gemini Live connection failed");
   ws.onclose=ev=>{
    const detail="closed "+ev.code+(ev.reason?": "+ev.reason:"");
    if(!settled)fail("Gemini Live "+detail);
    else if(active){active=false;console.error("[live]",detail);handlers.onEnd&&handlers.onEnd(detail);}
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
  ws.send(JSON.stringify({clientContent:{turns:[{role:"user",parts:[{text:"(customer arrived at counter)"}]}],turnComplete:true}}));
 }
 function handle(m){
  if(m.serverContent&&m.serverContent.modelTurn){
   for(const p of m.serverContent.modelTurn.parts||[]){
    if(p.inlineData&&p.inlineData.data)playPCM(unb64(p.inlineData.data));
   }
  }
  if(m.serverContent&&m.serverContent.interrupted){nextPlay=0;}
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
  active=false;
  try{processor&&processor.disconnect();}catch(e){}
  try{audioCtx&&audioCtx.close();}catch(e){}
  try{micStream&&micStream.getTracks().forEach(t=>t.stop());}catch(e){}
  try{ws&&ws.close();}catch(e){}
  ws=null;nextPlay=0;
 }
 return{start,stop,isActive:()=>active};
})();
