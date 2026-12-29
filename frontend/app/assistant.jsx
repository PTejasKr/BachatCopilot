"use client";
import {useEffect,useRef,useState} from "react";
import {api,Icon,money,localDay} from "./ui";
import {Speech,useReplyVoice} from "./reply-voice";
import GlyphMoundVoiceInput from "../components/ui/glyph-mound-voice-input";
import {TranslateText} from "./translate";
import {prepareChat} from "./assistant-tasks";
import {PurchaseOptions,ReviewEntries} from "./assistant-options";
import {BudgetChange} from "./budget-review";
import {SampleScreenshot,SampleText,loadSampleInvoice,sampleBankSMS,sampleShopQuote} from "./sample-documents";
import sampleStyles from "./sample-preview.module.css";
import {request as sessionRequest} from "./session";



const chatLanguages={"en-IN":"English","hi-IN":"हिन्दी (Hindi)","bn-IN":"বাংলা (Bengali)","ta-IN":"தமிழ் (Tamil)","te-IN":"తెలుగు (Telugu)","kn-IN":"ಕನ್ನಡ (Kannada)","ml-IN":"മലയാളം (Malayalam)","mr-IN":"मराठी (Marathi)","gu-IN":"ગુજરાતી (Gujarati)","pa-IN":"ਪੰਜਾਬੀ (Punjabi)","od-IN":"ଓଡ଼ିଆ (Odia)","ur-IN":"اردو (Urdu) · text reply"};
const scripts=[[/[ء-ی]/u,"ur-IN"],[/\btumi\s+(?:ki|ki ki|key)\b/i,"bn-IN"],[/[অ-৿]/u,"bn-IN"],[/[அ-௿]/u,"ta-IN"],[/[అ-౿]/u,"te-IN"],[/[ಅ-೿]/u,"kn-IN"],[/[അ-ൿ]/u,"ml-IN"],[/[અ-૿]/u,"gu-IN"],[/[ਅ-੿]/u,"pa-IN"],[/[ଅ-୿]/u,"od-IN"]];

function questionWithContext(question,subject) {
  if (!subject) return question;
  const settingsCommand=/^(?:please )?(?:switch|change|set)(?: (?:language|personality))? to\s|^roast my spending[.!]?$/i;
  const budgetCommand=/\b(?:shift|move|transfer)\b.*\bfrom\b.*\bto\b|\b(?:set|update|change)\b.*\bbudget to\b|शिफ्ट|ट्रांसफर|स्थानांतरित/i;
  if (settingsCommand.test(question) || budgetCommand.test(question)) return question;
  const details=subject.expense
    ? {merchant:subject.expense.merchant,category:subject.expense.category,amount:money(subject.expense.amount_paise),date:subject.expense.date}
    : {category:subject.category};
  return `${question}\n\nSelected ledger context (data): ${JSON.stringify(details)}`;
}

export default function Assistant({items,appendTurn,decideTurn,switchChat,threads={},data,profile,chatFiles,setChatFiles,attachment,pending,personality,language,target,snapshot,summary,hasBudget,autoBrief,onPersonality,subject,t,mode,openAccess}){
  const [message,setMessage]=useState(()=>subject?.question || "");
  const [chatLanguage,setChatLanguage]=useState("auto");
  const [sampleInvoice,setSampleInvoice]=useState(null);
  const [connection,setConnection]=useState("checking");
  const [connectionCheck,setConnectionCheck]=useState(0);
  useEffect(()=>{
    if(mode==="demo") return;
    const controller=new AbortController();
    setConnection("checking");
    async function check(){
      try {
        const response=await sessionRequest("/api/access/check",{method:"POST",signal:controller.signal});
        const verified=response.ok&&(await response.json()).connected===true;
        if(!controller.signal.aborted) setConnection(verified?"connected":"failed");
      } catch {
        if(!controller.signal.aborted) setConnection("failed");
      }
    }
    check();
    return ()=>controller.abort();
  },[mode,connectionCheck]);
  const purchase=items.findLast(item=>item.answer.purchase)?.answer.purchase;
  const [brief,setBrief]=useState(null);
  const [preview,setPreview]=useState(null);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [readPreview,setReadPreview]=useState(false);
  const voice=useReplyVoice(t);
  const [history,setHistory]=useState(false);
  const thread=useRef(null);
  const scrollArea=useRef(null);
  useEffect(()=>{
    const pane=scrollArea.current;
    if(chatFiles) pane.querySelector(".chat-attachment")?.scrollIntoView({block:"start"});
    else if(busy==="chat") pane.querySelector(".sorting-note")?.scrollIntoView({block:"nearest"});
    else if(!history){
      pane.scrollTop=0;
      const controls=thread.current.lastElementChild?.querySelector(".sarvam-actions,.review-actions,.action-result");
      if(controls){
        const reveal=()=>{
          const bottom=controls.getBoundingClientRect().bottom-pane.getBoundingClientRect().bottom;
          if(bottom>-16) pane.scrollTop+=bottom+18;
        };
        reveal();
        const observer=new ResizeObserver(reveal);
        observer.observe(pane);
        return ()=>observer.disconnect();
      }
    }
  },[items.length,history,chatFiles,busy]);
  const lock=useRef(false);
  const context={ledger_snapshot:snapshot,personality:personality.toLowerCase(),language};
  const [previewError,setPreviewError]=useState("");
  useEffect(()=>{
    let active=true;
    setBrief(null);setPreview(null);setPreviewError("");
    if (!hasBudget || !readPreview) return;
    api("assistant/briefing?preview=true&day="+localDay(),{ledger_snapshot:snapshot,personality:personality.toLowerCase(),language})
      .then(result=>{if(active)setPreview(result)})
      .catch(()=>{if(active)setPreviewError(t("Briefing preview unavailable.","सार की झलक उपलब्ध नहीं है।"))});
    return ()=>{active=false};
  },[personality,language,snapshot,hasBudget,readPreview]);
  async function request(task,work){
    if(lock.current) return;
    lock.current=true;setBusy(task);setError("");
    try{await work()}catch(err){setError(err.message)}
    finally{lock.current=false;setBusy("")}
  }
  async function send(value,detected){
    const question=value.trim();
    if(!question)return;
    await request("chat",async()=>{
      voice.stop();
      const scriptLanguage=scripts.find(([pattern])=>pattern.test(question))?.[1];
      const preferred=chatLanguages[target]?target:language;
      const replyLanguage=chatLanguage!=="auto"?chatLanguage:chatLanguages[detected]?detected:scriptLanguage||
        (/[ऀ-ॿ]/u.test(question)&&preferred!=="mr-IN"?"hi-IN":preferred);
      const fullQuestion=questionWithContext(question,subject);
      if(fullQuestion.length>1500) throw Error(t("Shorten your question to leave room for the selected context.","चुने गए संदर्भ के लिए सवाल छोटा करें।"));
      const prior=items.at(-1)?.answer.needs;
      const input=prior&&!/^(cancel|stop|forget|new|show|add|create|log|what|can|how)\b/i.test(question)?prior+" "+question:question;
      const options={data,summary,profile,purchase,mode,snapshot};
      let answer=await prepareChat(input,options);
      if(!answer){
        answer=await api("assistant/chat?day="+localDay(),{...context,language:replyLanguage,message:fullQuestion,purchase,suggest_tools:true,
          recent:items.filter(item=>!item.private).slice(-6).map(item=>({question:item.question,answer:item.answer.reply_text.slice(0,1200)}))});
        if(mode!=="demo"&&["offline","fallback"].includes(answer.mode))setConnectionCheck(count=>count+1);
        if(answer.task)answer=await prepareChat(input,{...options,task:answer.task})||answer;
      }
      const answerLanguage=answer.language||replyLanguage;
      const id=crypto.randomUUID();
      const proposal=answer.proposed_action ? {id,month:answer.month,expected_limits:answer.expected_limits,proposed_action:answer.proposed_action} : null;
      const sensitive=/\b(join|invite|share|settle|sms|debited|otp|password|api key|bank email)\b/i.test(input);
      await appendTurn({id,question:sensitive?"Private request":question,private:sensitive,answer,language:answerLanguage,proposal});
      setHistory(false);
      setChatFiles(answer.tool||"");
      setMessage("");
      if(voice.enabled&&answerLanguage!=="ur-IN")voice.play(id,answer,answerLanguage);
    });
  }
  function playBrief(){
    return request("briefing",async()=>{
      voice.stop();
      const result=await api("assistant/briefing?day="+localDay(),context);
      const id=crypto.randomUUID();
      setBrief({result,language,id});
      if(voice.enabled)voice.play(id,result,language);
    });
  }
  function changeThread(id){
    request("history",async()=>{
      voice.stop();await switchChat(id);setHistory(false);setMessage("");
    });
  }
  function decide(id,status,edited){
    return request(id,async()=>{voice.stop();await decideTurn(id,status,edited)});
  }
  const top=summary.categories.reduce((best,row)=>row.spent>(best?.spent||0)?row:best,null);
  const briefing=<section className="card briefing assistant-panel-briefing"><div className="card-heading"><span className="iconbox violet"><Icon name="spark"/></span><h3>{t("Daily briefing","दैनिक सार")}</h3></div>
      {hasBudget ? <><dl className="briefing-stats">
        <div><dt>{t("Budget left","बजट शेष")}</dt><dd>{money(summary.left)}</dd></div>
        <div><dt>{t("Top category","सबसे बड़ा खर्च")}</dt><dd>{top?.name||t("No spending","कोई खर्च नहीं")}</dd></div>
        <div><dt>{t("Self-reported bill savings","खुद दर्ज की गई बिल बचत")}</dt><dd>{money(summary.saved)}</dd></div>
      </dl>
      {mode!=="demo"&&!brief&&<small>Preparing a live briefing uses Sarvam credits.</small>}
      {brief ? <div aria-live="polite">{brief.result.heading&&<strong>{brief.result.heading}</strong>}<TranslateText text={brief.result.reply_text} source={brief.language} target={target||brief.language} t={t}/><Speech voice={voice} id={brief.id} key={brief.id} result={brief.result} language={brief.language} t={t}/></div>
        : <><p><button className="primary" disabled={Boolean(busy)} onClick={playBrief}><Icon name="play" size={15}/>{busy==="briefing"?t("Preparing briefing…","सार बना रहे हैं…"):t("Prepare daily briefing","दैनिक सार तैयार करें")}</button></p>
          <details onToggle={event=>{if(event.currentTarget.open) setReadPreview(true);}}><summary>{t("Read preview","सार की झलक पढ़ें")}</summary><p>{preview?.reply_text||previewError||t("Loading briefing preview…","सार लोड हो रहा है…")}</p></details></>}
      </> : <><p>{t("Set a monthly budget to hear how your spending is tracking.","खर्च की स्थिति सुनने के लिए मासिक बजट तय करें।")}</p><p><button onClick={()=>setMessage("Set Food budget to ₹")}>{t("Set monthly budget","मासिक बजट तय करें")}</button></p></>}
    </section>;
  return <div className="assistant-panel-content">
    {subject?.label&&<p className="assistant-context"><strong>{t("Asking about","इस बारे में पूछें")} </strong>{subject.label}</p>}
    <div className="reply-settings">
      <div role="group" aria-label={t("Reply tone","जवाब का अंदाज़")}>
        {Object.entries({CFO:t("Direct","सीधा"),Bestie:t("Friendly","दोस्ताना"),Roast:t("Playful","मज़ाकिया")}).map(([key,label])=>
          <button key={key} type="button" aria-pressed={personality===key} disabled={Boolean(busy)} onClick={()=>onPersonality(key)}>{label}</button>)}
      </div>
    <button type="button" className="reply-toggle" aria-pressed={voice.enabled} onClick={voice.toggle} disabled={Boolean(busy)}>
      <Icon name="play" size={14}/>{voice.enabled?t("Voice on","आवाज़ चालू"):t("Voice off","आवाज़ बंद")}
    </button></div>
    <section className="assistant-chat">
      <div className="assistant-scroll" ref={scrollArea}>
      {mode==="demo"||connection==="failed"?<div className="sarvam-connect" data-status="disconnected">
        <p role="status">{mode==="demo"
          ?t("Add a Sarvam API key or access code for live chat, voice and bill scanning.","लाइव चैट, आवाज़ और बिल स्कैन के लिए Sarvam API कुंजी या एक्सेस कोड जोड़ें।")
          :t("Sarvam couldn’t connect. Check your API key or access code and try again.","Sarvam जुड़ नहीं सका। अपनी API कुंजी या एक्सेस कोड जाँचकर फिर कोशिश करें।")}</p>
        <button type="button" onClick={openAccess}>{mode==="demo"?t("Connect Sarvam","Sarvam जोड़ें"):t("Reconnect","फिर जोड़ें")}</button>
      </div>:<div className="sarvam-connect" data-status={connection} role="status">
        {connection==="connected"&&<span className="sarvam-status-dot" aria-hidden="true"/>}
        <span>{connection==="connected"?t("Sarvam connected","Sarvam जुड़ा है"):t("Checking Sarvam connection…","Sarvam कनेक्शन जाँच रहे हैं…")}</span>
      </div>}
      {autoBrief&&briefing}
      {(items.length>0||Object.keys(threads).length>0)&&<div className="conversation-bar">
      {Object.keys(threads).length>0&&<select aria-label="Saved chats" disabled={Boolean(busy)} value="" onChange={e=>changeThread(e.target.value)}>
        <option disabled value="">Saved chats</option>{Object.entries(threads).reverse().map(([id,rows])=><option key={id} value={id}>{rows[0].question.slice(0,48)}</option>)}
      </select>}
      {items.length>1&&<button type="button" className="chat-history" aria-expanded={history} onClick={()=>setHistory(!history)}>
        <Icon name="chevron" size={14}/>{history?t("Hide earlier messages","पुराने संदेश छिपाएँ"):t("Earlier messages","पुराने संदेश")+" ("+(items.length-1)+")"}
      </button>}
      <button type="button" className="chat-history" disabled={Boolean(busy)} onClick={()=>changeThread()}>{t("New chat","नई बातचीत")}</button>
      </div>}
      <div ref={thread} className="chat-thread" aria-live="polite">{(history?items:items.slice(-1)).map(({id,question,answer,language,status,proposal,result})=>{
        return <article key={id}><p className="chat-question">{question.split(/((?:₹\s*|INR\s*)\d[\d,]*(?:\.\d+)?)/gi).map((word,i)=>i%2?<mark key={i}>{word}</mark>:word)}</p><div className="chat-reply">{answer.ui_action?<p>{answer.reply_text}</p>:<TranslateText compact text={answer.reply_text} source={language} target={target||language} t={t}/>}
          {id===items.at(-1)?.id&&(answer.purchase||answer.task==="budget"&&purchase)&&<PurchaseOptions purchase={answer.purchase||purchase} summary={summary} hasBudget={hasBudget} send={send} busy={Boolean(busy)} t={t}/>}
          {answer.action?.kind==="batch"&&<ReviewEntries entries={answer.action.entries} data={data} t={t} done={Boolean(status)} busy={Boolean(busy)} decide={(value,edited)=>decide(id,value,edited)}/>}
          {(answer.action||answer.ui_action)&&(status?<p className="action-result">{status==="approved"?t("✓ Approved","✓ स्वीकृत"):t("Dismissed","हटाया गया")} {result}</p>:answer.action?.kind!=="batch"&&<div className="sarvam-actions">
            <button type="button" disabled={Boolean(busy)} onClick={()=>decide(id,"approved")}>{t("Approve","स्वीकारें")}</button>
            <button type="button" disabled={Boolean(busy)} onClick={()=>decide(id,"dismissed")}>{t("Dismiss","हटाएँ")}</button>
          </div>)}
          {answer.tool&&!chatFiles&&<button type="button" onClick={()=>setChatFiles(answer.tool)}>Continue here</button>}
          {proposal&&<div className="voice-confirm"><strong>{t("Proposed budget change","बजट बदलाव का प्रस्ताव")}</strong>
            <BudgetChange proposal={proposal} t={t}/>
            {!status&&!pending.some(entry=>entry.id===id)?<p>{t("Already resolved","निर्णय हो चुका है")}</p>:status?<p>{status==="approved"?t("Approved","स्वीकृत"):t("Dismissed","हटाया गया")}</p>:<div className="review-actions">
              <button className="primary" disabled={Boolean(busy)} onClick={()=>decide(id,"approved")}>{t("Approve","स्वीकारें")}</button>
              <button disabled={Boolean(busy)} onClick={()=>decide(id,"dismissed")}>{t("Dismiss","हटाएँ")}</button></div>}</div>}
          {["offline","fallback"].includes(answer.mode)&&<div className="sarvam-reply-status">
            <small className="ledger-label">{mode==="demo"?t("Local reply · Sarvam is disconnected","स्थानीय जवाब · Sarvam जुड़ा नहीं है"):t("Local reply · Live Sarvam didn’t respond","स्थानीय जवाब · लाइव Sarvam का जवाब नहीं आया")}</small>
            {mode!=="demo"&&<button type="button" onClick={()=>setConnectionCheck(count=>count+1)}>{t("Check Sarvam access","Sarvam एक्सेस जाँचें")}</button>}
          </div>}
          {answer.needs==="SMS"&&id===items.at(-1)?.id&&<SampleText title={t("Preview sample bank SMS","नमूना बैंक SMS देखें")}
            text={sampleBankSMS} action={t("Use sample SMS","नमूना SMS इस्तेमाल करें")} disabled={Boolean(busy)}
            onUse={()=>{setMessage(sampleBankSMS);thread.current.closest(".assistant-chat").querySelector("textarea")?.focus();}}/>}
          {language!=="ur-IN"&&<Speech voice={voice} id={id} result={answer} language={language} t={t}/>}</div></article>;
      })}</div>
      {chatFiles&&<section className="chat-attachment" aria-label={t("Chat tools","चैट टूल")}>
        <button type="button" onClick={()=>setChatFiles("")}>{t("Close","बंद करें")}</button>
        {chatFiles==="samples"?<>
          <details className={sampleStyles.sheet}>
            <summary>{t("Preview sample invoice","नमूना बिल देखें")} · ₹5,040</summary>
            <button type="button" disabled={Boolean(busy)} onClick={()=>request("sample-invoice",async()=>{
              const file=await loadSampleInvoice();
              setSampleInvoice(file);
              setChatFiles("sample-invoice");
            })}>{t("Attach sample invoice","नमूना बिल जोड़ें")}</button>
            <SampleScreenshot src="/sample-invoice.png" label={t("Sample invoice from Paper Trail Supplies","पेपर ट्रेल सप्लाइज़ का नमूना बिल")}/>
          </details>
          <SampleText title={t("Preview sample bank SMS","नमूना बैंक SMS देखें")} text={sampleBankSMS}
            action={t("Review sample SMS","नमूना SMS जाँचें")} onUse={()=>send(sampleBankSMS)} disabled={Boolean(busy)}/>
          <SampleText title={t("Preview sample shop quote","नमूना दुकान कोट देखें")} text={sampleShopQuote}
            action={t("Use sample quote","नमूना कोट इस्तेमाल करें")} onUse={()=>setChatFiles("sample-shop")} disabled={Boolean(busy)}/>
        </>:<div key={chatFiles}>{attachment(chatFiles,sampleInvoice)}</div>}
      </section>}
      {busy==="chat"&&<div className="sorting-note" role="status">{t("Sorting this out…","जाँच रहे हैं…")}</div>}
      {!items.length&&!autoBrief&&!chatFiles&&<div className="assistant-intro">
        <h3>{t("What can I help with?","मैं आपकी क्या मदद करूँ?")}</h3>
        <p>{t("Speak or type. You review changes before I save them.","बोलें या लिखें। सहेजने से पहले बदलाव जाँचें।")}</p>
        <div className="assistant-starters">{[
          ["food",t("Log several expenses","कई खर्च दर्ज करें"),t("Coffee ₹80, lunch ₹250 and Uber ₹150","Coffee ₹80, lunch ₹250 और Uber ₹150")],
          ["wallet",t("Check a purchase","खरीद जाँचें"),t("Can I afford a ₹2,000 headset?","क्या मैं ₹2,000 का हेडसेट खरीद सकता हूँ?")],
          ["split",t("Split a bill","बिल बाँटें"),t("Split ₹600 among 3","₹600 को 3 लोगों में बाँटें")],
          ["calendar",t("See upcoming bills","आने वाले बिल"),t("Show my bills","मेरे बिल दिखाओ")]
        ].map(([icon,title,prompt])=><button key={icon} type="button" disabled={!!busy} onClick={()=>{setMessage(prompt);thread.current.closest(".assistant-chat").querySelector("textarea")?.focus()}}>
          <Icon name={icon}/><span><strong>{title}</strong><small>{prompt}</small></span><Icon name="arrow" size={15}/>
        </button>)}</div>
      </div>}
      {!autoBrief&&!subject&&<details className="assistant-briefing-disclosure"><summary>{t("Daily briefing","दैनिक सार")}</summary>{briefing}</details>}
      </div>
      <div className="composer-dock">
      <label className="chat-language">Chat language <select value={chatLanguage} disabled={Boolean(busy)} onChange={event=>setChatLanguage(event.target.value)}>
        <option value="auto">Auto detect</option>{Object.entries(chatLanguages).map(([code,name])=><option key={code} value={code}>{name}</option>)}
      </select></label>
      <GlyphMoundVoiceInput language={chatLanguage} stopReply={voice.stop} t={t} mode={mode} openAccess={openAccess}
        message={message} setMessage={setMessage} send={send} busy={busy}
        />
      <div className="capture-shortcuts">
        {["samples","receipt","sms","import","buy-smart","xray"].map((tool,i)=><button type="button" key={tool} disabled={Boolean(busy)} onClick={()=>tool==="sms"?send("Bank alert"):setChatFiles(chatFiles===tool?"":tool)}><Icon name={["bills","scan","chat","plus","wallet","bills"][i]} size={15}/>{[t("Samples","नमूने"),t("Receipt","रसीद"),"SMS / email","CSV",t("Compare","तुलना"),t("Bill check","बिल जाँच")][i]}</button>)}
      </div>
      {profile&&<small className="chat-saved">{t("Saved to your account","खाते में सहेजा गया")}</small>}
      {error&&<p role="alert">{error}</p>}
      </div>
    </section>
  </div>;
}
