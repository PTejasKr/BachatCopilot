"use client";
import {useEffect,useRef,useState} from "react";
import Voice from "../../app/voice";
import {Icon} from "../../app/ui";
import "./glyph-mound.css";

// Adapted from kedhareswer/glyph-mound-voice-input. Follow the recorder
// lifecycle and microphone amplitude instead of replaying a scripted take.
const tiers=[".,:;~-=+'","()/|1?ijltfrxvnuczj","JUYXCLQ0Zmwqpdbkhao","*#%&8$BMW@"];
function Mound({meter,active}){
  const canvas=useRef(null);
  useEffect(()=>{
    const el=canvas.current, ctx=el.getContext("2d");
    if(!ctx)return;
    let frame, previous=-100;
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    function draw(ms){
      if(active&&!motion.matches) frame=requestAnimationFrame(draw);
      if(ms-previous<50)return;
      previous=ms;
      const w=el.clientWidth,h=el.clientHeight,dpr=Math.min(devicePixelRatio,2);
      if(!w)return;
      if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){
        el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);
      }
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.fillStyle=getComputedStyle(el).color;
      ctx.font="9px ui-monospace, monospace";
      ctx.textAlign="center";
      const t=active&&!motion.matches?ms/1000:0;
      const env=meter ? .42+.58*meter.level : active ? .68+.16*Math.sin(t*5) : .55;
      const centre=.5+.035*Math.sin(t*2);
      for(let x=4;x<w;x+=6){
        const dx=x/w-centre;
        const tri=Math.max(0,1-Math.abs(dx)/.41)**1.15;
        const bump=Math.exp(-(((dx-.12*Math.sin(t*3+1))/.075)**2));
        const height=env*(.85*tri+.24*bump)*h;
        for(let y=4;y<height+5;y+=8){
          const n=Math.sin(x*12.9898+y*78.233+Math.floor(t*10)*37.719)*43758.5453;
          const seed=n-Math.floor(n);
          const weight=Math.max(0,(height-y)/h/env)*(.75+.4*seed);
          const chars=tiers[Math.min(3,Math.floor(weight*4))];
          ctx.globalAlpha=Math.min(1,.14+weight);
          ctx.fillText(chars[Math.floor(seed*chars.length)],x,h-y);
        }
      }
    }
    function paint(){previous=-100;cancelAnimationFrame(frame);draw(performance.now())}
    const observer=new ResizeObserver(paint);
    observer.observe(el);
    motion.addEventListener("change",paint);
    return ()=>{observer.disconnect();motion.removeEventListener("change",paint);cancelAnimationFrame(frame)};
  },[meter,active]);
  return <canvas ref={canvas} aria-hidden="true"/>;
}

function Composer({voice,stopReply,t,message,setMessage,send,busy,mode,openAccess,}){
  const {phase,meter,start,discard,sample,error,accessIssue}=voice;
  const recording=phase==="recording",demo=mode==="demo",locked=Boolean(phase||busy);
  const [seconds,setSeconds]=useState(0);
  const input=useRef(null);
  const wasUploading=useRef(false);
  useEffect(()=>{
    if(wasUploading.current&&!phase&&!error&&!busy){
      const field=input.current;
      field.focus();
      field.setSelectionRange(field.value.length,field.value.length);
      field.scrollTop=field.scrollHeight;
      if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
        field.animate([{opacity:.25,transform:"translateY(8px)",filter:"blur(3px)"},{opacity:1,transform:"none",filter:"none"}],{duration:320,easing:"ease-out"});
      }
    }
    wasUploading.current=phase==="upload";
  },[phase,error,busy]);
  const tooLong=message.length>1500;
  useEffect(()=>{
    if(!recording)return;
    setSeconds(0);
    const timer=setInterval(()=>setSeconds(s=>s+1),1000);
    return ()=>clearInterval(timer);
  },[recording]);
  const status=recording?t("Listening…","सुन रहा हूँ…"):phase==="permission"?t("Allow microphone access…","माइक की अनुमति दें…"):
    phase==="upload"?t("Transcribing…","लिख रहे हैं…"):busy==="chat"?t("Thinking…","सोच रहा हूँ…"):"";
  const micLabel=recording?t("Stop recording","रिकॉर्डिंग रोकें"):accessIssue?t("Check voice access","आवाज़ की पहुँच जाँचें"):t("Record for Sarvam","Sarvam के लिए रिकॉर्ड करें");
  useEffect(()=>{
    const field=input.current;
    field.style.height="auto";
    field.style.height=Math.min(96,field.scrollHeight)+"px";
  },[message]);
  return <>
    <form className="glyph-chat" onSubmit={e=>{e.preventDefault();if(!locked&&!tooLong)send(message)}}>
      <textarea aria-label={t("Budget chat","बजट चैट")} placeholder={t("What’s on your mind?","क्या पूछना चाहते हैं?")}
        rows={1} ref={input} maxLength={1500} readOnly={locked} value={message} onChange={e=>setMessage(e.target.value)}
        onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();e.currentTarget.form.requestSubmit()}}}/>
      <div className="glyph-controls">
        <div role="status">{status}
          {recording&&<span>0:{String(seconds).padStart(2,"0")}</span>}</div>
        <Mound meter={meter} active={Boolean(status)}/>
        {recording&&<button type="button" aria-label={t("Discard recording","रिकॉर्डिंग हटाएँ")} onClick={discard}><Icon name="close"/></button>}
        {demo?<button type="button" className="sample" aria-label={t("Try voice sample","आवाज़ का नमूना")} disabled={locked} onClick={sample}><Icon name="mic"/><span>{t("Try voice sample","आवाज़ का नमूना")}</span><span>{t("Sample","नमूना")}</span></button>:
          <button type="button" aria-label={micLabel} title={micLabel} disabled={locked&&!recording} onClick={()=>{stopReply();start()}}>{recording?<span className="stop"/>:<Icon name="mic"/>}</button>}
        {!recording&&<button type="submit" className="send" aria-label={t("Send","भेजें")} disabled={locked||!message.trim()||tooLong}><Icon name="arrow"/></button>}
      </div>
    </form>
    {(error||tooLong)&&<p role="alert">{error||t("Shorten your question to 1,500 characters.","सवाल 1,500 अक्षरों तक छोटा करें।")}</p>}
    <div className="glyph-note">{demo?<button type="button" disabled={locked} onClick={openAccess}>{t("Enable voice recording","आवाज़ रिकॉर्डिंग चालू करें")}</button>:<>
      <span>{t("Pause to send to Sarvam · 30s max","रुकने पर आवाज़ और ड्राफ़्ट Sarvam को भेजे जाएँगे (अधिकतम 30 सेकंड)।")}</span>
      <button type="button" disabled={locked} onClick={sample}>{t("Try voice sample","आवाज़ का नमूना")}</button></>}</div>
    {!demo&&<details className="chat-privacy"><summary>{t("Privacy","गोपनीयता")}</summary><small>{t("Sarvam can receive your question, the last six exchanges, the purchase under discussion and budget totals. Voice replies use the answer text.","सवाल, पिछली छह बातचीत, खरीद का विवरण और बजट का संदर्भ Sarvam को जाता है। आवाज़ के लिए जवाब का टेक्स्ट इस्तेमाल होता है।")}</small></details>}
  </>;
}

export default function GlyphMoundVoiceInput(props){
  const {mode,t,openAccess,busy,setMessage}=props;
  return <Voice language={props.language} purpose="assistant" mode={mode} t={t} openAccess={openAccess} disabled={Boolean(busy)}
    onResult={({transcript,language},{sample})=>{
      const question=[props.message.trimEnd(),transcript].filter(Boolean).join(" ");
      setMessage(question);
      if(!sample&&question.length<=1500) props.send(question,language);
    }}>
    {voice=><Composer {...props} voice={voice}/>}
  </Voice>;
}
