"use client";
import {useEffect,useRef,useState} from "react";
import {api,categories,hiCategories,decimal,Icon,money,localDay} from "./ui";
import {availableCategories,initialCatalog} from "./workspace-catalog";
import FeatureHelp from "./feature-help";
import Voice from "./voice";
import {SampleText,sampleBankSMS} from "./sample-documents";
import ShareTracker from "./share-tracker";
import {trackShares} from "./share-state.mjs";

function ExpenseFields({fields,field,day,setDay,note,setNote,hi,t,merchants,income=false,choices}) {
  return <>
    <label>{t("Merchant or payee","व्यापारी या प्राप्तकर्ता")}<input name="merchant" autoComplete="off" list={merchants?.length?"capture-merchants":undefined} required maxLength={100} value={fields.merchant} onChange={e=>field("merchant",e.target.value)}/></label>
    {!!merchants?.length&&<datalist id="capture-merchants">{merchants.map(name=><option key={name} value={name}/>)}</datalist>}
    <div className="pair"><label>{t("Amount (₹)","राशि (₹)")}<input name="amount" required inputMode="decimal" type="number" min=".01" max="10000000000" step=".01" value={fields.amount} onChange={e=>field("amount",e.target.value)}/></label><label>{t("Date","तारीख")}<input name="date" type="date" required max={localDay()} value={day} onChange={e=>setDay(e.target.value)}/></label></div>
    {choices?<label>{t("Category","श्रेणी")}<select required name="category" value={fields.catalogId||fields.category} onChange={e=>field("catalogId",e.target.value)}><option value="">{t("Choose category","श्रेणी चुनें")}</option>{choices.map(row=><option key={row.id} value={row.id}>{row.root?row.label:row.parent+" / "+row.label}</option>)}</select></label>:
    !income&&<label>{t("Category","श्रेणी")}<select name="category" value={fields.category} onChange={e=>field("category",e.target.value)}>{categories.map((category,index)=><option key={category} value={category}>{hi?hiCategories[index]:category}</option>)}</select></label>}
    {setNote&&<label>{t("Note","नोट")}<input name="note" autoComplete="off" maxLength={300} value={note} onChange={e=>setNote(e.target.value)}/></label>}
  </>;
}

export function ExpenseDetail({catalog,row,hi,t,save,openAssistant,openSplit}) {
  const [editing,setEditing]=useState(false);
  return editing ? <ExpenseEditor catalog={catalog} row={row} hi={hi} t={t} save={save} close={()=>setEditing(false)}/> : <>
    <div className="expense-overview">
      <h3>{row.merchant}</h3><strong>{money(row.amount_paise)}</strong>
      <p>{row.categoryLabel||(hi ? hiCategories[categories.indexOf(row.category)] : row.category)} · <time dateTime={row.date}>{new Date(row.date+"T12:00:00").toLocaleDateString(hi?"hi-IN":"en-IN",{dateStyle:"medium"})}</time></p>
      {row.note&&<p className="multiline">{row.note}</p>}
    {row.attachment&&<a href={row.attachment.url} download={row.attachment.name}>{row.attachment.name}</a>}
    {row.receipt&&<details><summary>{t("Receipt items","रसीद की वस्तुएँ")}</summary><ul>{[...row.receipt.lines,...row.receipt.adjustments].map((item,index)=><li key={item.id||index}>{item.description} · {money(item.line_paise||item.amount_paise||0)}</li>)}</ul></details>}
    </div>
    <div className="expense-detail-actions">
      <button className="primary" onClick={()=>setEditing(true)}>{t("Edit expense","खर्च बदलें")}</button>
      <button onClick={()=>openSplit(row.id)}><Icon name="split"/>{t("Split with UPI","UPI से बाँटें")}</button>
      <button onClick={()=>openAssistant(row)}><Icon name="spark"/>{t("Ask about this expense","इस खर्च के बारे में पूछें")}</button>
    </div>
  </>;
}

function ExpenseEditor({catalog=initialCatalog,row,hi,t,save,close}) {
  const original=useRef(row).current;
  const choices=catalog.filter(item=>availableCategories(catalog,"expense").some(choice=>choice.id===item.id)||item.id===(row.catalogId||row.category));
  const [fields,setFields]=useState({merchant:row.merchant||"",amount:decimal(row.amount_paise),category:row.category,catalogId:row.catalogId||row.category});
  const [day,setDay]=useState(row.date);
  const [note,setNote]=useState(row.note||"");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const chosen=choices.find(item=>item.id===fields.catalogId);
      const fieldsToSave=await api("ledger/entry",{...fields,category:chosen.parent});
      Object.assign(fieldsToSave,{catalogId:chosen.id,categoryLabel:chosen.label});
      await save(original,{...fieldsToSave,date:day,note:note.trim()});
      close();
    } catch(err) {setError(err.message);}
    finally {setBusy(false);}
  }
  return <form className="expense-editor" onSubmit={submit}>
    <fieldset disabled={busy}>
      <legend>{t("Edit expense","खर्च बदलें")}</legend>
      <ExpenseFields choices={choices} fields={fields} field={(key,value)=>setFields(previous=>({...previous,[key]:value}))} day={day} setDay={setDay} note={note} setNote={setNote} hi={hi} t={t}/>
      {error&&<p role="alert">{error}</p>}
      <div className="actions"><button type="button" onClick={close}>{t("Cancel","रद्द करें")}</button><button className="primary">{t("Save changes","बदलाव सहेजें")}</button></div>
    </fieldset>
  </form>;
}

function MerchantMatch({merchant, candidates, mode, t, onUse}) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sample = mode === "demo";
  if (!merchant.trim() || !candidates.length || candidates.some(name => name.toLowerCase() === merchant.trim().toLowerCase())) return null;

  async function check() {
    setBusy(true);
    setError("");
    try {
      setResult(await api("ledger/merchant-match",{merchant, candidates, sample}));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return <div className="phase-source merchant-match">
    <h3>{t("Match to a merchant","व्यापारी से मिलाएँ")}</h3>
    {!result&&<>
      <small>{sample
        ? t("Sample match: Swiggy order → Swiggy.","नमूना: Swiggy order → Swiggy।")
        : t("Checking sends this name and recent merchant names to Sarvam.","जाँच के लिए यह नाम और हाल के व्यापारियों के नाम Sarvam को भेजे जाते हैं।")}</small>
      <div className="actions"><button type="button" disabled={busy} onClick={check}><Icon name="search"/>{busy?t("Checking…","जाँच रहे हैं…"):t("Check for a match","मिलान जाँचें")}</button></div>
    </>}
    {error&&<p role="alert">{error}</p>}
    {result?.match&&<>
      <p role="status">{t("Suggested merchant","सुझाया गया व्यापारी")} <strong>{result.match}</strong></p>
      <div className="actions">
        <button type="button" onClick={()=>onUse(result.match)}>{t("Use suggested name","सुझाया गया नाम लगाएँ")}</button>
        <button type="button" onClick={()=>setResult({kept:true})}>{t("Keep original name","मूल नाम रखें")}</button>
      </div>
    </>}
    {result&&!result.match&&<p role="status">{result.kept?t("Original name kept.","मूल नाम रखा गया।"):t("No clear match. You can keep the name you entered.","साफ़ मिलान नहीं मिला। दर्ज नाम रख सकते हैं।")}</p>}
  </div>;
}

export function QuickLog({catalog=initialCatalog,t,hi,close,save,mode,openAccess,initialDraft,entries=[],openReceipt,openSplit,inline=false}) {
  const dialog=useRef(null);
  const heading=useRef(null);
  const saving=useRef(false);
  const draftId=useRef(null);
  const [matchSample] = useState(() => inline && mode === "demo" && typeof window !== "undefined"
    && new URLSearchParams(window.location.search).get("capture") === "merchant-match");
  const [method,setMethod]=useState(matchSample ? "manual" : initialDraft?.method||null);
  const [text,setText]=useState(initialDraft?.text||"");
  const [fields,setFields]=useState({merchant:matchSample?"Swiggy order":initialDraft?.merchant||"",amount:matchSample?"245.50":initialDraft?.amount||"",category:initialDraft?.category||"Food"});
  const [day,setDay]=useState(()=>initialDraft?.date||localDay());
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [draft,setDraft]=useState(null);
  const [note,setNote]=useState("");
  const [confirmClose,setConfirmClose]=useState(false);
  const [dictate,setDictate]=useState(() => inline && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("capture") === "dictate");
  const [captureLanguage,setCaptureLanguage]=useState("auto");
  const [remaining,setRemaining]=useState([]);
  const [confirmed,setConfirmed]=useState([]);
  const [duplicateApproved,setDuplicateApproved]=useState(false);
  const [kind,setKind]=useState("expense");
  const [calculation,setCalculation]=useState("");
  const [attachment,setAttachment]=useState(null);
  const [shareAfter,setShareAfter]=useState(false);
  const choices=availableCategories(catalog,kind);
  const choice=choices.find(item=>item.id===(fields.catalogId||fields.category))||(kind==="income"?choices.find(item=>item.id==="income/Other income"):null)||choices[0];
  const merchantHistory=[...new Set(entries.slice().reverse().map(row=>row.merchant).filter(Boolean))].slice(0,30);
  const voiceHistory=entries.filter(row=>row.captureSource==="voice").slice(-4).reverse();
  const similar=entries.find(row=>row.date===day&&row.merchant.toLocaleLowerCase()===fields.merchant.trim().toLocaleLowerCase()&&row.amount_paise===Math.round(Number(fields.amount)*100));
  const capture=method==="text"||method==="sms";
  const editor=method==="manual"||method==="review";
  const title=method==="review"?t("Review expense","खर्च की जाँच"):method==="voice"?t("Voice expense","आवाज़ से खर्च"):method==="text"?t("Describe an expense","खर्च के बारे में लिखें"):method==="sms"?t("Paste bank SMS","बैंक SMS पेस्ट करें"):t("Log expense","खर्च जोड़ें");
  const Surface=inline?"section":"dialog";

  useEffect(()=>{
    if(inline) return;
    const el=dialog.current;
    const opener=document.activeElement;
    el.showModal();
    return ()=>{
      el.close();
      queueMicrotask(()=>{
        if(document.querySelector("dialog[open]")) return;
        const fallback=document.querySelector(".workspace-nav .phase-mobile-add")?.getClientRects().length
          ?document.querySelector(".workspace-nav .phase-mobile-add"):document.querySelector(".workspace-header .global-log");
        (opener instanceof HTMLElement&&opener!==document.body&&opener.isConnected?opener:fallback)?.focus({preventScroll:true});
      });
    };
  },[inline]);
  useEffect(()=>{heading.current?.focus({preventScroll:true});dialog.current.scrollTop=0;},[method,confirmClose]);

  function requestClose(){
    if(busy) return;
    if(!confirmClose&&(attachment||confirmed.length||draft||text.trim()||fields.merchant||fields.amount||note)) setConfirmClose(true);
    else close();
  }

  function loadMovement(expense){
    setKind(expense?.kind==="income"?"income":"expense");
    setDay(expense?.date&&expense.date<=localDay()?expense.date:localDay());
    setNote(expense?.note||"");
    setDuplicateApproved(false);
    setFields(expense?{merchant:expense.merchant,category:expense.category,amount:decimal(expense.amount_paise)}:{merchant:"",amount:"",category:"Food"});
  }

  function review(result,origin){
    const [first,...rest]=result.entries?.length?result.entries:[result.expense];
    setDraft({...result,expense:first,origin});
    setRemaining(rest);
    setConfirmed([]);
    loadMovement(first);
    setError("");
    setMethod("review");
  }

  function nextMovement(){
    const [next,...rest]=remaining;
    setDraft(previous=>({...previous,expense:next}));
    setRemaining(rest);
    loadMovement(next);
  }

  function useCalculation(){
    if(!/^\s*\d+(?:\.\d{1,2})?(?:\s*[+-]\s*\d+(?:\.\d{1,2})?)*\s*$/.test(calculation)){
      setError(t("Use numbers with + or − and up to two decimal places.","संख्याओं के साथ + या − और दो दशमलव तक इस्तेमाल करें।"));return;
    }
    const terms=calculation.replace(/\s/g,"").match(/[+-]?\d+(?:\.\d{1,2})?/g);
    const paise=terms.reduce((sum,value)=>sum+Math.round(Number(value)*100),0);
    if(!Number.isSafeInteger(paise)||paise<=0||paise>10**12){
      setError(t("Enter a positive amount within the supported limit.","सीमा के भीतर धनात्मक राशि डालें।"));return;
    }
    setFields(previous=>({...previous,amount:decimal(paise)}));
    setDuplicateApproved(false);
    setError("");
  }
  function attach(event) {
    const file=event.target.files[0];
    setAttachment(null);
    if(!file) return;
    if(!["image/png","image/jpeg","application/pdf"].includes(file.type)||!file.size||file.size>250*1024) {
      event.target.value="";
      setError(t("Choose a PNG, JPEG or PDF up to 250 KB for local storage.","स्थानीय संग्रह के लिए 250 KB तक का PNG, JPEG या PDF चुनें।"));
      return;
    }
    setError("");
    setBusy(true);
    const reader=new FileReader();
    reader.onload=()=>setAttachment({name:file.name,url:reader.result});
    reader.onerror=()=>setError(t("The attachment couldn’t be read.","फ़ाइल पढ़ी नहीं जा सकी।"));
    reader.onloadend=()=>setBusy(false);
    reader.readAsDataURL(file);
  }

  async function submit(event){
    event.preventDefault();
    if(saving.current) return;
    saving.current=true;
    setBusy(true);
    setError("");
    try {
      if(method==="sms"){
        const row=await api("ledger/parse-sms",{text});
        review({transcript:text,expense:row},"sms");
      } else if(method==="text"){
        const result=mode==="demo"?{transcript:text,expense:null,mode:"transcript_only"}:await api("ledger/expense-draft",{text,batch:true});
        review(result,"text");
      } else {
        if(initialDraft?.receipt&&Math.round(Number(fields.amount)*100)!==initialDraft.receipt.total_paise) {
          setError(t("Keep the reviewed receipt total. Correct the receipt in Bill Check to change it.","जाँची गई रसीद की कुल राशि रखें। राशि बदलने के लिए बिल जाँच में सुधार करें।"));
          return;
        }
        if(kind==="expense"&&similar&&!duplicateApproved) {
          setError(t("An entry on this date has the same merchant and amount. Check it before saving another.","इस तारीख पर इसी व्यापारी और राशि की एंट्री है। दूसरी एंट्री सहेजने से पहले जाँचें।"));
          return;
        }
        draftId.current??=crypto.randomUUID();
        const row=await api("ledger/entry",{...fields,category:choice.parent});
        const movement={...row,catalogId:choice.id,categoryLabel:choice.label,note:note.trim(),id:draftId.current+":"+confirmed.length,date:day,kind,
          captureSource:draft?.origin||initialDraft?.source||"manual",
          ...(attachment&&{attachment}),
          ...(initialDraft?.receipt&&{receipt:initialDraft.receipt})};
        if(remaining.length) {
          setConfirmed([...confirmed,movement]);
          nextMovement();
          return;
        }
        await save([...confirmed,movement]);
        close();
        if(shareAfter&&kind==="expense") openSplit(movement.id);
      }
    } catch(err){setError(err.message);}
    finally {saving.current=false;setBusy(false);}
  }

  function choose(next){
    draftId.current=null;
    setError("");
    setDraft(null);
    setRemaining([]);
    setConfirmed([]);
    setAttachment(null);
    setShareAfter(false);
    setKind("expense");
    setDuplicateApproved(false);
    setNote("");
    setDay(localDay());
    setFields({merchant:"",amount:"",category:"Food"});
    setMethod(next);
  }

  return <Surface ref={dialog} className={inline?"card phase-capture phase-inline-capture":"expense-dialog phase-capture"} onCancel={event=>{event.preventDefault();requestClose();}} aria-labelledby="log-heading">
    <header className="section-title phase-capture-heading">
      <h2 id="log-heading" tabIndex={-1} ref={heading}>{confirmClose?t("Discard expense draft?","खर्च का ड्राफ़्ट हटाएँ?"):title}</h2>
      <div className="capture-header-actions">
        {!confirmClose&&<FeatureHelp key={method} feature={method==="review"?"manual":method||"add"} t={t} placement="panel"/>}
        <button type="button" className="square" disabled={busy} aria-label={t("Close","बंद करें")} onClick={requestClose}><Icon name="close"/></button>
      </div>
    </header>
    {confirmClose?<div className="phase-capture-body">
      <p>{t("The draft hasn’t been saved to Activity.","ड्राफ़्ट अभी लेनदेन में सहेजा नहीं गया है।")}</p>
      <div className="actions"><button type="button" onClick={close}>{t("Discard draft","ड्राफ़्ट हटाएँ")}</button><button type="button" className="primary" onClick={()=>setConfirmClose(false)}>{t("Keep editing","बदलाव जारी रखें")}</button></div>
    </div>:<>
      {(capture||editor||method==="voice")&&<ol className="phase-capture-steps" aria-label={t("Entry progress","एंट्री की प्रगति")}>
        <li aria-current={editor?undefined:"step"}>{t("Capture","इनपुट")}</li><li aria-current={editor?"step":undefined}>{t("Review & save","जाँचें और सहेजें")}</li>
      </ol>}
      {(!method||method==="voice")&&<div className="phase-capture-body log-methods">
        <p>{t("Say what you spent or received, including the merchant and amount in rupees. Review each entry before saving.","एक खर्च बोलें। व्यापारी और रुपये की राशि बताएँ। सहेजने से पहले जानकारी जाँचें।")}</p>
        <label>{t("Spoken language","बोली की भाषा")}<select value={captureLanguage} onChange={event=>setCaptureLanguage(event.target.value)}>
          <option value="auto">{t("Auto detect","अपने आप पहचानें")}</option><option value="en-IN">English</option><option value="hi-IN">हिन्दी</option><option value="ta-IN">தமிழ்</option><option value="te-IN">తెలుగు</option><option value="bn-IN">বাংলা</option><option value="mr-IN">मराठी</option>
        </select></label>
        <div className="segments" role="group" aria-label={t("Voice entry mode","आवाज़ एंट्री मोड")}>
          <button type="button" aria-pressed={!dictate} onClick={()=>setDictate(false)}>{t("Quick voice entry","आवाज़ से एंट्री")}</button>
          <button type="button" aria-pressed={dictate} onClick={()=>setDictate(true)}>{t("Dictate multiple expenses","Dictate से कई खर्च")}</button>
        </div>
        {dictate&&<p>{t("Record one note up to 30 seconds. Give each purchase an amount, then review every draft before saving the batch.","30 सेकंड में सभी खर्च और उनकी राशि बोलें। सहेजने से पहले हर एंट्री जाँचें।")}</p>}
        <Voice key={String(dictate)} dictate={dictate} purpose="expense" batch language={captureLanguage} t={t} mode={mode} openAccess={()=>{close();openAccess();}} onResult={result=>review(result,"voice")}/>
        <div className="phase-capture-options">
          <button type="button" onClick={()=>choose("text")}><Icon name="spark"/>{t("Describe an expense","खर्च के बारे में लिखें")}</button>
          <button type="button" onClick={()=>choose("sms")}><Icon name="chat"/>{t("Paste bank SMS","बैंक SMS पेस्ट करें")}</button>
          <button type="button" onClick={()=>choose("manual")}><Icon name="plus"/>{t("Enter manually","खुद दर्ज करें")}</button>
          <button type="button" onClick={openReceipt}><Icon name="scan"/>{t("Add a receipt","रसीद जोड़ें")}</button>
        </div>
        <details><summary>{t("Try saying","ऐसा बोलकर देखें")}</summary><p>{t("₹80 for coffee today, ₹300 for lunch yesterday, and I received ₹1,000 from Ananya.","आज कॉफ़ी पर ₹80, कल खाने पर ₹300 और अनन्या से ₹1,000 मिले।")}</p></details>
        <section><div className="section-title"><h3>{t("Added by voice","आवाज़ से दर्ज")}</h3><a href="#activity" onClick={close}>{t("Open Activity","लेनदेन खोलें")}</a></div>
          {voiceHistory.length?<ul>{voiceHistory.map(row=><li key={row.id}>{row.merchant} · {money(row.amount_paise)} · {row.date}</li>)}</ul>:<p>{t("Saved voice entries will appear here.","सहेजी गई आवाज़ एंट्री यहाँ दिखेंगी।")}</p>}
        </section>
      </div>}
      {(capture||editor)&&<form onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&event.key==="Enter"){event.preventDefault();event.currentTarget.requestSubmit();}}} className="phase-capture-body" onSubmit={submit}>
        <fieldset disabled={busy}>
          {editor&&(confirmed.length>0||remaining.length>0)&&<p role="status">{t("Reviewing entry","एंट्री जाँचें")} {confirmed.length+1} / {confirmed.length+remaining.length+1}</p>}
          {capture?<label>{method==="sms"?t("UPI or bank message","UPI या बैंक संदेश"):t("What did you pay for?","आपने किसके लिए भुगतान किया?")}
            <textarea name="capture" autoComplete="off" required maxLength={method==="sms"?4000:2000} rows={4} value={text} placeholder={method==="sms"?t("INR 245.50 debited to Swiggy…","Swiggy को INR 245.50 का भुगतान…"):t("₹240 for lunch at Sagar Ratna…","Sagar Ratna में खाने के लिए ₹240…")} onChange={event=>setText(event.target.value)}/>
          </label>:<>
            {draft&&<section className="phase-source">
              <h3>{draft.origin==="sms"?t("Bank message","बैंक संदेश"):draft.mode==="sample"?t("Sample transcript","नमूना ट्रांसक्रिप्ट"):draft.origin==="voice"?t("Transcript","ट्रांसक्रिप्ट"):t("Your description","आपका विवरण")}</h3>
              <p>{draft.transcript}</p>
              <small>{draft.expense?t("Check the merchant, amount, date and category before saving.","सहेजने से पहले व्यापारी, राशि, तारीख और श्रेणी जाँचें।"):t("Fill in the missing details below.","नीचे बाकी जानकारी भरें।")}</small>
            </section>}
            {!draft&&initialDraft?.text&&<p className="phase-source">{initialDraft.text}</p>}
            {initialDraft?.receipt&&<details className="phase-source"><summary>{t("Reviewed receipt items","जाँची गई रसीद की वस्तुएँ")}</summary>
              <ul>{[...initialDraft.receipt.lines,...initialDraft.receipt.adjustments].map((row,index)=><li key={row.id||index}>{row.description} · {money(row.line_paise||row.amount_paise||0)}</li>)}</ul>
            </details>}
            {method==="manual"&&!initialDraft?.receipt&&entries.length>0&&<details><summary>{t("Repeat a recent expense","हाल का खर्च दोहराएँ")}</summary>
              <div className="phase-capture-options">{entries.slice(-3).reverse().map(row=><button type="button" key={row.id} onClick={()=>{setFields({merchant:row.merchant,amount:decimal(row.amount_paise),category:row.category});setDay(localDay());setDuplicateApproved(false);}}>{row.merchant} · {money(row.amount_paise)}</button>)}</div>
            </details>}
            <label>{t("Direction","प्रकार")}<select value={kind} onChange={event=>setKind(event.target.value)}><option value="expense">{t("Money out","खर्च")}</option><option value="income">{t("Money in","आय")}</option></select></label>
            <ExpenseFields choices={choices} fields={{...fields,catalogId:choice?.id}} field={(key,value)=>{setDuplicateApproved(false);setFields(previous=>({...previous,[key]:value}));}} day={day}
              setDay={value=>{setDay(value);setDuplicateApproved(false);}} note={note} setNote={setNote} hi={hi} t={t} merchants={merchantHistory} income={kind==="income"}/>
            {kind==="expense"&&<MerchantMatch key={fields.merchant + ":" + confirmed.length} merchant={fields.merchant}
              candidates={merchantHistory} mode={mode} t={t} onUse={merchant=>{
                setDuplicateApproved(false);
                setFields(previous=>({...previous,merchant}));
              }}/>}
            {kind==="expense"&&method==="manual"&&!initialDraft?.receipt&&entries.some(row=>row.merchant.toLocaleLowerCase()===fields.merchant.trim().toLocaleLowerCase())&&
              <button type="button" onClick={()=>{const prior=entries.findLast(row=>row.merchant.toLocaleLowerCase()===fields.merchant.trim().toLocaleLowerCase());setFields(previous=>({...previous,category:prior.category,catalogId:prior.catalogId||prior.category}));}}>{t("Use previous merchant category","व्यापारी की पिछली श्रेणी लगाएँ")}</button>}
            <details><summary>{t("Amount calculator","राशि कैलकुलेटर")}</summary><label>{t("Add or subtract INR amounts","रुपये जोड़ें या घटाएँ")}<input inputMode="text" value={calculation} onChange={event=>setCalculation(event.target.value)} placeholder="150 + 35.50"/></label><button type="button" onClick={useCalculation}>{t("Use amount","राशि इस्तेमाल करें")}</button></details>
            {method==="manual"&&!initialDraft?.receipt&&<details><summary>{t("Attachment and split","फ़ाइल और बँटवारा")}</summary>
              <label>{t("Local attachment · up to 250 KB","स्थानीय फ़ाइल · अधिकतम 250 KB")}<input type="file" accept="image/jpeg,image/png,application/pdf" onChange={attach}/></label>
              {kind==="expense"&&<label><input type="checkbox" checked={shareAfter} onChange={event=>setShareAfter(event.target.checked)}/>{t("Open split after saving","सहेजने के बाद बँटवारा खोलें")}</label>}
            </details>}
            {similar&&kind==="expense"&&<label><input type="checkbox" checked={duplicateApproved} onChange={event=>setDuplicateApproved(event.target.checked)}/>{t(`Keep a separate entry from ${similar.merchant} · ${money(similar.amount_paise)} · ${similar.date}`,`${similar.merchant} · ${money(similar.amount_paise)} · ${similar.date} से अलग एंट्री रखें`)}</label>}
            {remaining.length>0&&<p role="status">{t(`${remaining.length} more to review`,`${remaining.length} और जाँचें`)}</p>}
          </>}
          {method==="sms"&&<SampleText title={t("Preview sample bank SMS","नमूना बैंक SMS देखें")} text={sampleBankSMS}
            action={t("Use sample SMS","नमूना SMS इस्तेमाल करें")} disabled={busy} onUse={()=>{setText(sampleBankSMS);setError("");}}/>}
          {error&&<p role="alert">{error}</p>}
          <div className="actions phase-capture-actions">
            <button type="button" onClick={()=>choose(draft?.origin||null)}>{t("Back","वापस")}</button>
            {remaining.length>0&&<button type="button" onClick={nextMovement}>{t("Discard this entry","यह एंट्री छोड़ें")}</button>}
            <button className="primary">{busy?(capture?t("Preparing draft…","ड्राफ़्ट बन रहा है…"):t("Saving…","सहेज रहे हैं…")):capture?t("Review expense","खर्च जाँचें"):remaining.length?t("Review next entry","अगली एंट्री जाँचें"):confirmed.length?t("Save reviewed entries","जाँची गई एंट्री सहेजें"):kind==="income"?t("Save income","आय सहेजें"):t("Save expense","खर्च सहेजें")}<Icon name="arrow" size={16}/></button>
          </div>
        </fieldset>
      </form>}
    </>}
  </Surface>;
}

export function Split({groupId,entries,t,initialExpense="",initialDraft,splits,updateSplits,mode,locale}){
  const [view,setView]=useState(()=>initialDraft?.tracked || splits.some(split=>split.expenseId===initialExpense)?"tracked":"calculate");
  const [payer,setPayer]=useState("");
  const tracking=useRef(false);
  const breakdown=useRef(null);
  const [id,setId]=useState(initialExpense);
  const [total,setTotal]=useState(initialDraft?.amount || "");
  const [custom,setCustom]=useState(false);
  const [people,setPeople]=useState(()=>initialDraft?.members?initialDraft.members.map(name=>({name,amount:""})):Array.from({length:initialDraft?.people || 2},()=>({name:"",amount:""})));
  const [result,setResult]=useState(null);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [copied,setCopied]=useState(false);
  useEffect(()=>{
    if(result && breakdown.current){
      breakdown.current.focus({preventScroll:true});
      breakdown.current.scrollIntoView({block:"nearest"});
    }
  },[result]);
  const current=entries.find(e=>e.id===id);
  function update(i,key,value){setPeople(people.map((p,j)=>i===j?{...p,[key]:value}:p))}
  function clear(){setResult(null);setPayer("");setStatus("");setCopied(false)}
  async function calculate(e){
    e.preventDefault();clear();setBusy(true);
    const fields=new FormData(e.currentTarget);
    const vpa=fields.get("vpa").trim();
    const name=fields.get("payee").trim();
    if(Boolean(vpa)!==Boolean(name)){setStatus(t("Enter both the payee name and UPI ID.","प्राप्तकर्ता का नाम और UPI ID दोनों भरें।"));setBusy(false);return}
    try{const calculated=await api("split/calculate",{...(current?{amount_paise:current.amount_paise}:{amount:fields.get("total")}),names:people.map(p=>p.name),shares:custom?people.map(p=>p.amount):null,payee:vpa?{vpa,name}:null});setResult({...calculated,draftId:crypto.randomUUID()})}
    catch(err){setStatus(err.message)}finally{setBusy(false)}
  }
  const shareText=result&&[(current?.merchant||t("Bill split","बिल विभाजन"))+" · "+money(result.total_paise),...result.people.map(p=>p.name+" — "+money(p.amount_paise)+(p.upi?"\n"+p.upi.uri:""))].join("\n");
  async function track(){
    if(tracking.current||!result||payer==="") return;
    tracking.current=true;
    setBusy(true);
    try {
      await updateSplits(splits=>trackShares(splits,{
        id:result.draftId, groupId, expenseId:current?.id||null, label:current?.merchant||t("Custom bill","नया बिल"),
        people:result.people, payer:Number(payer),
      }));
      setView("tracked");
    } catch {
      setStatus(t("Could not save shares in this browser.","इस ब्राउज़र में हिस्से सहेजे नहीं जा सके।"));
    } finally {
      tracking.current=false;
      setBusy(false);
    }
  }
  const alreadyTracked=splits.some(split=>split.id===result?.draftId||(current&&split.expenseId===current.id));
  return <><div className="segments" aria-label={t("UPI Split","UPI बाँटें")}>
    <button type="button" aria-pressed={view==="calculate"} onClick={()=>setView("calculate")}>{t("Split a bill","बिल बाँटें")}</button>
    <button type="button" aria-pressed={view==="tracked"} onClick={()=>setView("tracked")}>{t("Who owes me","मुझे कौन देगा")}</button>
  </div>
  <div hidden={view!=="calculate"}><div className={result ? "bento-grid tool-grid" : "single-tool"}><form className="card form-card split-form" onChange={clear} onSubmit={calculate}><fieldset disabled={busy}><h2>{t("Bill details","बिल विवरण")}</h2>
    <SampleText title={t("Preview sample split","नमूना बँटवारा देखें")}
      text={t("Lakeview Cafe · ₹960.01 split evenly between Asha, Riya and Dev.","लेकव्यू कैफ़े · ₹960.01 आशा, रिया और देव के बीच बराबर बाँटें।")}
      action={t("Use sample split","नमूना बँटवारा इस्तेमाल करें")} onUse={()=>{
        clear();
        setId("");
        setTotal("960.01");
        setCustom(false);
        setPeople(["Asha","Riya","Dev"].map(name=>({name,amount:""})));
      }}/>
    <div className="pair bill-source"><label>{t("Expense","खर्च")}<select value={id} onChange={e=>setId(e.target.value)}><option value="">{t("Custom bill","नया बिल")}</option>{entries.slice().reverse().map(row=><option value={row.id} key={row.id}>{row.merchant} · {money(row.amount_paise)} · {row.date}</option>)}</select></label>
    {!current&&<label>{t("Bill total (₹)","बिल की राशि (₹)")}<input required type="number" name="total" value={total} onChange={event=>setTotal(event.target.value)} min=".01" step=".01" placeholder="0.00"/></label>}</div>
    <label>{t("Split method","बाँटने का तरीका")}</label><div className="segments">{[false,true].map(mode=><button key={String(mode)} type="button" aria-pressed={mode===custom} onClick={()=>{clear();setCustom(mode)}}>{mode?t("Custom shares","अलग हिस्से"):t("Even split","बराबर हिस्से")}</button>)}</div>
    <div className="split-people">{people.map((p,i)=><div className="person-row" key={i}><input required aria-label={t("Person","व्यक्ति")+" "+(i+1)} placeholder={t("Person","व्यक्ति")+" "+(i+1)} value={p.name} maxLength={100} onChange={e=>update(i,"name",e.target.value)}/>{custom&&<input required type="number" min="0" step=".01" aria-label={t("Share in rupees","हिस्सा रुपये में")+" "+(i+1)} placeholder="₹" value={p.amount} onChange={e=>update(i,"amount",e.target.value)}/>}
    {people.length>2&&<button type="button" aria-label={t("Remove person","व्यक्ति हटाएँ")+" "+(i+1)} onClick={()=>{clear();setPeople(people.filter((_,j)=>j!==i))}}>×</button>}</div>)}</div>
    <details className="upi-fields"><summary>{t("Add UPI payment details (optional)","UPI भुगतान विवरण जोड़ें (वैकल्पिक)")}</summary><div className="pair">
      <label>{t("Payee name","प्राप्तकर्ता का नाम")}<input name="payee" maxLength={100} autoComplete="off"/></label>
      <label>{t("Payee UPI ID","प्राप्तकर्ता की UPI ID")}<input name="vpa" maxLength={100} placeholder="name@bank" autoComplete="off"/></label>
    </div></details>
    <div className="actions"><button type="button" disabled={people.length>=50} onClick={()=>{clear();setPeople([...people,{name:"",amount:""}])}}><Icon name="plus"/>{t("Add person","व्यक्ति जोड़ें")}</button><button className="primary">{t("Calculate shares","हिस्से निकालें")}</button></div>
    {!result&&status&&<p role="alert">{status}</p>}</fieldset></form>
    {result&&<section ref={breakdown} tabIndex={-1} className="card form-card split-result" aria-label={t("Per-person breakdown","प्रति व्यक्ति हिस्सा")} aria-live="polite"><div className="card-heading"><span className="iconbox blue"><Icon name="split"/></span><h2>{t("Per-person breakdown","प्रति व्यक्ति हिस्सा")}</h2><strong className="pill blue">{money(result.total_paise)}</strong></div><div className="share-grid">{result.people.map(p=><div className="share-card" key={p.name}><div className="transaction"><strong>{p.name}</strong><b>{money(p.amount_paise)}</b></div>{p.upi&&<div className="upi-payment"><img src={p.upi.qr} alt={t("UPI QR for ","UPI QR · ")+p.name+" · "+money(p.amount_paise)} width="144" height="144"/><a href={p.upi.uri}>{t("Open in UPI app","UPI ऐप में खोलें")}</a></div>}</div>)}</div>
    {alreadyTracked ? <button type="button" onClick={()=>setView("tracked")}>{t("View tracked shares","सहेजे हुए हिस्से देखें")}</button>
      : <fieldset disabled={busy}><label>{t("I paid the bill. My share is","मैंने बिल चुकाया। मेरा हिस्सा है")}
        <select value={payer} onChange={event=>setPayer(event.target.value)}><option value="">{t("Choose yourself","अपना नाम चुनें")}</option>
          {result.people.map((person,index)=><option key={person.name} value={index}>{person.name} · {money(person.amount_paise)}</option>)}
        </select>
      </label><button type="button" className="primary" disabled={payer===""||!result.people.some((person,index)=>index!==Number(payer)&&person.amount_paise>0)} onClick={track}>{t("Track these shares","इन हिस्सों को सहेजें")}</button></fieldset>}
    <button onClick={async()=>{try{await navigator.clipboard.writeText(shareText);setCopied(true)}catch{setStatus(shareText)}}}>{copied?t("Copied","कॉपी हुआ"):t("Copy for WhatsApp / UPI","WhatsApp / UPI के लिए कॉपी करें")}</button>{status&&<p className="multiline" role="status">{status}</p>}</section>}</div></div>
    {view==="tracked"&&<ShareTracker splits={splits} update={updateSplits} mode={mode} locale={locale} t={t}/>}
  </>;
}
