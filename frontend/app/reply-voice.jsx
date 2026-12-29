"use client";
import {useEffect,useRef,useState} from "react";
import {request} from "./session";
import {Icon,api} from "./ui";

export function useReplyVoice(t){
  const current=useRef(null);
  const clips=useRef(new Map());
  const alive=useRef(true);
  const [state,setState]=useState({});
  const [enabled,setEnabled]=useState(true);
  useEffect(()=>{
    try{setEnabled(sessionStorage.getItem("bachat.readReplies")!=="off")}catch{}
  },[]);
  function stop(){
    current.current?.abort();
    current.current=null;
    if(alive.current)setState({});
  }
  useEffect(()=>{
    alive.current=true;
    return ()=>{
      alive.current=false;
      stop();
      clips.current.forEach(url=>URL.revokeObjectURL(url));
      clips.current.clear();
    };
  },[]);

  async function play(id,result,language){
    if(!alive.current)return;
    stop();
    const controller=new AbortController();
    current.current=controller;
    const {signal}=controller;
    function update(phase,note){
      if(!signal.aborted)setState({id,phase,note});
    }
    const end=()=>update("ended");
    const unavailable=()=>update("failed",t("Voice unavailable. Try again.","आवाज़ उपलब्ध नहीं है। फिर कोशिश करें।"));
    async function device(){
      if(signal.aborted)return;
      const engine=window.speechSynthesis;
      if(!engine)return unavailable();
      // Edge may populate local voices only after the first getVoices call.
      if(!engine.getVoices().some(v=>v.localService)){
        update("loading");
        await new Promise(resolve=>{
          const finish=()=>{
            clearTimeout(timer);
            engine.removeEventListener("voiceschanged",ready);
            signal.removeEventListener("abort",finish);
            resolve();
          };
          const ready=()=>{if(engine.getVoices().some(v=>v.localService))finish()};
          const timer=setTimeout(finish,2500);
          engine.addEventListener("voiceschanged",ready);
          signal.addEventListener("abort",finish,{once:true});
          ready();
        });
      }
      if(signal.aborted)return;
      const voices=engine.getVoices().filter(v=>v.localService);
      const voice=voices.find(v=>v.lang.toLowerCase()===language.toLowerCase())||
        voices.find(v=>v.lang.startsWith(language.slice(0,2)));
      if(!voice)return unavailable();
      const line=new SpeechSynthesisUtterance(result.speech_text||result.reply_text);
      line.voice=voice;line.lang=voice.lang;
      if(result.delivery){
        line.rate=result.delivery.pace;
        line.pitch=1+result.delivery.pitch;
        line.volume=Math.min(1,result.delivery.loudness);
      }
      line.onend=end;
      line.onerror=unavailable;
      signal.addEventListener("abort",()=>{if(engine.speaking||engine.pending)engine.cancel()},{once:true});
      update("playing");
      engine.speak(line);
    }
    if(!result.speech_id)return device();
    update("loading");
    try{
      if(!clips.current.has(id)){
        const response=await request("/api/assistant/speech/"+result.speech_id,{signal});
        if(!response.ok)throw Error();
        const blob=await response.blob();
        if(signal.aborted)return;
        clips.current.set(id,URL.createObjectURL(blob));
      }
      const player=new Audio(clips.current.get(id));
      signal.addEventListener("abort",()=>player.pause(),{once:true});
      player.onended=end;
      await player.play();
      player.onerror=()=>{
        URL.revokeObjectURL(clips.current.get(id));
        clips.current.delete(id);
        device();
      };
      update("playing");
    }catch(err){
      if(err.name==="NotAllowedError")update("blocked",t("Tap to listen.","सुनने के लिए टैप करें।"));
      else if(!signal.aborted&&clips.current.has(id)){
        URL.revokeObjectURL(clips.current.get(id));
        clips.current.delete(id);
        device();
      }else if(!signal.aborted)device();
    }
  }
  return {state,stop,play,enabled,toggle(){
    stop();
    try{sessionStorage.setItem("bachat.readReplies",enabled?"off":"on")}catch{}
    setEnabled(!enabled);
  }};
}

function pathLabel(result){
  return result.speech_id?"Sarvam voice":"Device voice";
}

export function Speech({id,result,language,t,voice}){
  const [trace,setTrace]=useState(null);
  const state=voice.state.id===id?voice.state:{};
  const active=state.phase==="playing"||state.phase==="loading";
  const label=state.phase==="loading"?t("Cancel audio","ऑडियो रद्द करें"):active?t("Stop","रोकें"):
    state.phase==="blocked"?t("Play","सुनें"):t("Replay","फिर सुनें");
  return <div className="assistant-speech">
    <button type="button" onClick={()=>active?voice.stop():voice.play(id,result,language)}>
      <Icon name={active?"close":"play"} size={14}/>{label}
    </button>
    {state.note&&<small role="status">{state.note}</small>}
    <details onToggle={event=>{
      if(event.currentTarget.open&&result.speech_id)
        api("assistant/speech/"+result.speech_id+"/trace").then(setTrace).catch(()=>{});
    }}><summary>{t("Audio details","ऑडियो विवरण")}</summary>
      <div className="reply-details">
        <span>{pathLabel(result)}</span>
        {result.llm_ms!=null&&<span>Reply · {(result.llm_ms/1000).toFixed(1)}s</span>}
        {trace?.ttfb_ms!=null&&<span>First audio · {trace.ttfb_ms}ms</span>}
        {trace?.status&&<span>{trace.status}</span>}
      </div>
    </details>
  </div>;
}
