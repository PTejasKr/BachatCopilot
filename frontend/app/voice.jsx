"use client";
import {access,request} from "./session";
import {useEffect,useRef,useState} from "react";
import {Icon} from "./ui";

// Only assistant turns end on silence. Other voice forms keep manual review.
function monitorTurn(stream, stop, silence){
  const meter={level:0,close(){}};
  let context;
  try{
    context=new AudioContext();
    const analyser=context.createAnalyser();
    analyser.fftSize=2048;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples=new Float32Array(analyser.fftSize);
    let voiced=0,lastVoice=0,noise=.003;
    const started=performance.now();
    const timer=setInterval(()=>{
      if(context.state!=="running")return;
      analyser.getFloatTimeDomainData(samples);
      const rms=Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length);
      meter.level=.65*meter.level+.35*Math.min(1,rms*12);
      const now=performance.now();
      if(rms>Math.max(.009,noise*3)){
        voiced++;
        if(voiced>=3)lastVoice=now;
      }else{
        voiced=0;
        noise=.93*noise+.07*rms;
      }
      if(lastVoice&&now-lastVoice>=1300)stop();
      else if(!lastVoice&&now-started>=8000)silence();
    },50);
    meter.close=()=>{
      clearInterval(timer);
      context.close().catch(()=>{});
      meter.close=()=>{};
    };
  }catch{context?.close().catch(()=>{})}
  return meter;
}

export default function Voice({purpose,onResult,t,disabled,mode,openAccess,canRecord=true,batch=false,dictate=false,children,language="auto"}){
  const recording=useRef(null);
  const alive=useRef(false);
  const busy=useRef(false);
  const [phase,setPhase]=useState("");
  const [error,setError]=useState("");
  const [accessIssue,setAccessIssue]=useState(null);
  const demo=mode==="demo";
  useEffect(()=>{
    alive.current=true;
    return ()=>{
      alive.current=false;
      const active=recording.current;
      recording.current=null;
      if(active) active.stop();
    };
  },[]);
  async function upload(file,format,sample=false){
    busy.current=true;
    setPhase("upload");setError("");
    try{
      const body=new FormData();
      body.set("purpose",purpose);
      if(dictate) body.set("engine","dictate");
      if(batch) body.set("batch","true");
      if(language!=="auto") body.set("language",language);
      if(sample) body.set("sample","true");
      else body.set("file",file,"voice."+format);
      const response=await request("/api/ledger/voice-log",{method:"POST",body});
      const data=await response.json();
      if(!sample && response.status===503) {
        let issue="unavailable";
        if(mode==="live") {
          try {
            const verification=await request("/api/access/verify",{
              method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:access().value})
            });
            if(verification.ok) issue="shared-key";
            if(verification.status===403) issue="code";
          } catch {}
        }
        if(alive.current) setAccessIssue(issue);
        return;
      }
      if(!response.ok) {
        throw Error(typeof data.detail==="string"?data.detail:t("Voice input failed.","आवाज़ दर्ज नहीं हुई।"));
      }
      if(alive.current) onResult(data,{sample});
    }catch(err){if(alive.current)setError(err.message)}
    finally{busy.current=false;if(alive.current)setPhase("")}
  }
  async function start(){
    if(busy.current) return;
    if(recording.current){recording.current.stop();return}
    setError("");
    const mime=["audio/webm","audio/mp4"].find(type=>globalThis.MediaRecorder?.isTypeSupported(type));
    if(!mime||!navigator.mediaDevices?.getUserMedia){
      setError(t("Microphone recording is unavailable. Try the sample or type instead.","माइक उपलब्ध नहीं है। नमूना आज़माएँ या लिखें।"));return;
    }
    setPhase("permission");
    let stream;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!alive.current){stream.getTracks().forEach(track=>track.stop());return}
      const recorder=new MediaRecorder(stream,{mimeType:mime});
      const parts=[];
      recorder.ondataavailable=e=>{if(e.data.size) parts.push(e.data)};
      let meter;
      function stop(){
        meter?.close();
        if(recorder.state!=="inactive") recorder.stop();
        stream.getTracks().forEach(track=>track.stop());
        clearTimeout(timer);
      }
      recorder.onstop=()=>{
        meter?.close();
        clearTimeout(timer);
        stream.getTracks().forEach(track=>track.stop());
        if(recording.current?.stop!==stop) return;
        recording.current=null;
        if(alive.current) upload(new Blob(parts,{type:mime}),mime.split("/")[1]);
      };
      recorder.onerror=()=>{
        recording.current=null;stop();
        if(alive.current){setPhase("");setError(t("Recording failed.","रिकॉर्डिंग विफल रही।"))}
      };
      recorder.start();
      const timer=setTimeout(stop,30000);
      if(purpose==="assistant"){
        meter=monitorTurn(stream,stop,()=>{
          recording.current=null;
          stop();
          setPhase("");
          setError(t("I didn’t hear anything. Try again.","कुछ सुनाई नहीं दिया। फिर कोशिश करें।"));
        });
      }
      recording.current={stop,meter};
      setPhase("recording");
    }catch{
      stream?.getTracks().forEach(track=>track.stop());
      if(alive.current){setPhase("");setError(t("Microphone access failed. Try the sample or type instead.","माइक नहीं खुला। नमूना आज़माएँ या लिखें।"))}
    }
  }
  const accessMessage={
    "shared-key":t("Your access code is valid, but the server’s Sarvam API key is unavailable. You can use your own key for live transcription.","आपका एक्सेस कोड मान्य है, लेकिन सर्वर की Sarvam API कुंजी उपलब्ध नहीं है। लाइव ट्रांसक्रिप्शन के लिए अपनी कुंजी इस्तेमाल करें।"),
    code:t("Your access code is no longer recognized. Re-enter the code to record again.","आपका एक्सेस कोड अब मान्य नहीं है। दोबारा रिकॉर्ड करने के लिए कोड फिर से डालें।"),
    unavailable:t("Live transcription is unavailable for this session. Check your access settings and try again.","इस सत्र में लाइव ट्रांसक्रिप्शन उपलब्ध नहीं है। एक्सेस सेटिंग्स जाँचकर दोबारा कोशिश करें।"),
  }[accessIssue];
  if(children) return children({
    phase, meter:recording.current?.meter, error:accessMessage||error,
    start:accessIssue?openAccess:start, accessIssue,
    sample:()=>upload(null,null,true),
    discard:()=>{
      const active=recording.current;
      recording.current=null;
      active?.stop();
      setPhase("");
    }
  });
  return <div className="voice-input">
    <div className="voice-buttons"><button type="button" disabled={disabled||phase==="permission"||phase==="upload"||(!demo&&!accessIssue&&!canRecord&&phase!=="recording")} onClick={demo||accessIssue?openAccess:start}>
      <Icon name="mic"/>{demo?t("Enable voice recording","आवाज़ रिकॉर्डिंग चालू करें"):accessIssue?t("Check voice access","आवाज़ की पहुँच जाँचें"):phase==="recording"?t("Stop recording","रिकॉर्डिंग रोकें"):dictate?t("Record a Dictate note","Dictate नोट रिकॉर्ड करें"):t("Record for Sarvam","Sarvam के लिए रिकॉर्ड करें")}</button>
      <button type="button" disabled={disabled||Boolean(phase)} onClick={()=>upload(null,null,true)}>{dictate?t("Try three-expense sample","तीन खर्चों का नमूना"):t("Try voice sample","आवाज़ का नमूना")}</button></div>
    {!demo&&<small>Recording sends your audio to Sarvam when you stop, up to 30 seconds.</small>}
    {demo&&<small>{t("Live transcription requires a Sarvam access code or your own API key.","लाइव ट्रांसक्रिप्शन के लिए Sarvam एक्सेस कोड या आपकी API कुंजी चाहिए।")}</small>}
    {accessMessage&&<p role="alert">{accessMessage}</p>}
    {phase&&<small role="status">{phase==="recording"?t("Recording · up to 30 seconds","रिकॉर्डिंग · अधिकतम 30 सेकंड"):phase==="upload"?t("Transcribing…","लिख रहे हैं…"):t("Waiting for microphone…","माइक की अनुमति चाहिए…")}</small>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
