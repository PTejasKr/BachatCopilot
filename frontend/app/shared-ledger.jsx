"use client";
import {useEffect,useRef,useState} from "react";
import {localDay,money} from "./ui";

async function call(path,body){
  const response=await fetch("/api/sharing/"+path,{method:body===undefined?"GET":"POST",cache:"no-store",credentials:"same-origin",
    ...(body!==undefined&&{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!data){
    const error=new Error("Sharing is temporarily unavailable. Please refresh and try again.");
    error.status=response.status;
    throw error;
  }
  if(!response.ok){
    const error=new Error(typeof data.detail==="string"?data.detail:"Check the fields and try again.");
    error.status=response.status;throw error;
  }
  return data;
}
function requestId(){
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
function NewBill({group,user,onSave,t}){
  const [review,setReview]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const form=useRef(null);
  function prepare(e){
    e.preventDefault();
    const fields=new FormData(form.current),decimal=fields.get("amount"),members=fields.getAll("member").map(Number).concat(user.id).sort((a,b)=>a-b);
    const amount=Math.round(Number(decimal)*100);
    if(!fields.get("label").trim()||amount<1||!Number.isSafeInteger(amount)){setError(t("Enter a name and a positive amount.","नाम और धनात्मक राशि भरें।"));return;}
    setReview({id:requestId(),label:fields.get("label").trim(),day:fields.get("day"),amount,members});setError("");
  }
  async function publish(){
    setBusy(true);setError("");
    try{await call("groups/"+group.id+"/bills",review);form.current.reset();setReview(null);onSave();}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <section className="card"><h2>{t("Add shared bill","साझा बिल जोड़ें")}</h2>
    <form ref={form} onSubmit={prepare} hidden={!!review}><label>{t("Bill name","बिल का नाम")}<input required name="label" maxLength={100}/></label>
      <div className="pair"><label>{t("Total (₹)","कुल (₹)")}<input required type="number" name="amount" min=".01" step=".01" max="10000000000"/></label>
      <label>{t("Paid on","भुगतान की तारीख")}<input required type="date" name="day" defaultValue={localDay()} max={localDay()}/></label></div>
      <fieldset className="share-members"><legend>{t("Split equally with","बराबर बाँटें")}</legend>{group.members.map(m=><label key={m.id}><input type="checkbox" name={m.id===user.id?undefined:"member"} value={m.id} disabled={m.id===user.id} defaultChecked/>{m.username}{m.id===user.id?" · "+t("you paid","आपने भुगतान किया"):""}</label>)}</fieldset>
      <button>{t("Review shared bill","साझा बिल जाँचें")}</button></form>
    {review&&<div><h3>{review.label} · {money(review.amount)}</h3><p>{review.day} · {t("Visible to everyone in this group","इस समूह के सभी सदस्यों को दिखेगा")}</p>
      <ul>{review.members.map((id,i)=><li key={id}>{group.members.find(m=>m.id===id)?.username} · {money(Math.floor(review.amount/review.members.length)+(i<review.amount%review.members.length?1:0))}</li>)}</ul>
      <div className="actions"><button disabled={busy} onClick={()=>setReview(null)}>{t("Edit","बदलें")}</button><button disabled={busy} className="primary" onClick={publish}>{t("Share bill","बिल साझा करें")}</button></div></div>}
    {error&&<p role="alert">{error}</p>}</section>;
}

export default function SharedLedger({t,workspaceUser}){
  const [account,setAccount]=useState(undefined),[groups,setGroups]=useState([]),[id,setId]=useState(""),[detail,setDetail]=useState(null);
  const [register,setRegister]=useState(false),[action,setAction]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[version,setVersion]=useState(0);
  const refresh=()=>setVersion(v=>v+1);
  useEffect(()=>{
    let active=true,running=false;
    async function load(){
      if(running)return;running=true;
      try{
        const list=await call("groups");
        const selected=id&&list.groups.some(g=>g.id===id)?await call("groups/"+id):null;
        if(active){setAccount(list.user);setGroups(list.groups);setDetail(selected);if(id&&!selected)setId("");}
      }catch(e){if(active){if(e.status===401){setAccount(null);setGroups([]);setDetail(null);setId("");}else setError(e.message);}}
      finally{running=false;}
    }
    load();const timer=setInterval(()=>{if(!document.hidden)load();},3500);
    window.addEventListener("focus",load);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("focus",load);};
  },[id,version]);
  async function perform(task){
    setBusy(true);setError("");
    try{await task();refresh();}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  function select(value){setId(value);setDetail(null);setAction("");setError("");}
  function authenticate(e){
    e.preventDefault();const fields=new FormData(e.currentTarget);
    perform(async()=>{const user=await call(register?"register":"login",Object.fromEntries(fields));setAccount(user);});
  }
  function groupAction(e){
    e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget));
    perform(async()=>select((await call(action==="join"?"join":"groups",body)).id));
  }
  const name=uid=>uid===account?.id?t("You","आप"):detail?.members.find(m=>m.id===uid)?.username;
  return <div className="phase-stack"><header className="workspace-heading"><div><h1>{t("Sharing","साझा खर्च")}</h1>{account&&<small>{account.username}</small>}</div>{account&&!workspaceUser&&<button disabled={busy} onClick={()=>perform(async()=>{await call("logout",{});select("");setAccount(null);setGroups([]);})}>{t("Sign out of sharing","साझा खाते से बाहर निकलें")}</button>}</header>
    {error&&<p role="alert">{error} <button onClick={refresh}>{t("Refresh","फिर देखें")}</button></p>}
    {account===undefined?<p role="status">{t("Loading groups…","समूह लोड हो रहे हैं…")}</p>:!account?<form key={String(register)} className="card group-form" onSubmit={authenticate}>
      <h2>{register?t("Create sharing account","साझा खाता बनाएँ"):t("Sign in to sharing","साझा खाते में प्रवेश")}</h2><p>{t("Use the same account on another device to open your groups. Only bills you explicitly share appear here.","दूसरे डिवाइस पर यही खाता खोलें। यहाँ केवल आपके साझा किए बिल दिखते हैं।")}</p>
      <label>{t("Username","यूज़रनेम")}<input required name="username" minLength={3} maxLength={40} pattern="[a-zA-Z0-9_.\-]+" autoCapitalize="none" autoComplete="username"/></label>
      <label>{t("Password (12 characters or more)","पासवर्ड (कम से कम 12 अक्षर)")}<input required type="password" name="password" minLength={12} maxLength={128} autoComplete={register?"new-password":"current-password"}/></label>
      <div className="actions"><button className="primary" disabled={busy}>{register?t("Create account","खाता बनाएँ"):t("Sign in","प्रवेश करें")}</button><button type="button" onClick={()=>{setRegister(!register);setError("");}}>{register?t("Use existing account","मौजूदा खाता खोलें"):t("Register","पंजीकरण")}</button></div></form>:
      !id?<section className="card"><header className="workspace-heading"><h2>{t("Your shared groups","आपके साझा समूह")}</h2><div className="actions"><button onClick={()=>setAction("join")}>{t("Join with code","कोड से जुड़ें")}</button><button className="primary" onClick={()=>setAction("create")}>{t("New group","नया समूह")}</button></div></header>
        {action&&<form key={action} onSubmit={groupAction}><label>{action==="join"?t("Invite code","आमंत्रण कोड"):t("Group name","समूह का नाम")}<input required name={action==="join"?"code":"name"} maxLength={80}/></label><div className="actions"><button disabled={busy}>{action==="join"?t("Join group","समूह से जुड़ें"):t("Create group","समूह बनाएँ")}</button><button type="button" onClick={()=>setAction("")}>{t("Cancel","रद्द करें")}</button></div></form>}
        {groups.map(g=><button className="group-row" key={g.id} onClick={()=>select(g.id)}>{g.name} →</button>)}
        {!groups.length&&!action&&<p>{t("Create a group or enter a code from its owner.","समूह बनाएँ या मालिक का कोड दर्ज करें।")}</p>}</section>:
      !detail?<p role="status">{t("Opening group…","समूह खुल रहा है…")}</p>:<>
        <header className="workspace-heading"><div><button onClick={()=>select("")}>← {t("Groups","समूह")}</button><h2>{detail.name}</h2></div>{detail.invite&&<details><summary>{t("Invite a member","सदस्य आमंत्रित करें")}</summary><label>{t("Invite code","आमंत्रण कोड")}<input readOnly value={detail.invite} onFocus={e=>e.target.select()}/></label><small>{t("Anyone with this code can join and see group history.","इस कोड वाला व्यक्ति समूह से जुड़कर इतिहास देख सकता है।")}</small></details>}</header>
        <div className="sharing-grid"><section className="card"><h2>{t("Shared bills","साझा बिल")}</h2>{!detail.bills.length&&<p>{t("No shared bills yet.","अभी कोई साझा बिल नहीं है।")}</p>}
          {detail.bills.map(b=><article className="share-card" key={b.id}><h3>{b.label} · {money(b.amount)}</h3><small>{b.day} · {t("Paid by","भुगतानकर्ता")} {name(b.payer)}</small>{b.shares.filter(s=>s.uid!==b.payer).map(s=><div className="catalog-row" key={s.uid}><span>{name(s.uid)} → {name(b.payer)}<br/><strong>{money(s.amount)}</strong> · {s.settled?t("Settled","चुकता"):t("Outstanding","बाकी")}</span>{s.amount>0&&[s.uid,b.payer].includes(account.id)&&<button disabled={busy} onClick={()=>perform(()=>call("groups/"+id+"/bills/"+b.id+"/shares/"+s.uid,{settled:!s.settled}))}>{s.settled?t("Undo settlement","भुगतान पूर्ववत करें"):t("Mark settled","चुकता दर्ज करें")}</button>}</div>)}</article>)}</section>
          <aside className="card" aria-live="polite"><h2>{t("Net balances","कुल शेष")}</h2>{detail.members.map(m=>{const n=detail.balances[m.id];return <p key={m.id} className="shared-balance"><span>{name(m.id)}</span><strong>{n===0?t("Settled","चुकता"):money(Math.abs(n))+" "+(n>0?t("to receive","मिलना है"):t("to pay","देना है"))}</strong></p>;})}</aside></div>
        <NewBill key={id} group={detail} user={account} onSave={refresh} t={t}/></>}
    </div>;
}
