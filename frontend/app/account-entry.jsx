"use client";
import BrandMark from "./brand-mark";
import {useState} from "react";
import "./account-entry.css";

const apiOrigin = (process.env.NEXT_PUBLIC_API_ORIGIN || "").replace(/\/$/, "");
export async function accountRequest(path,body,method){
  const response=await fetch(apiOrigin+"/api/sharing/"+path,{method:method||(body===undefined?"GET":"POST"),cache:"no-store",credentials:apiOrigin?"include":"same-origin",
    ...(body!==undefined&&{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!data){
    const err=new Error("The account server couldn’t complete the request. Please try again.");
    err.status=response.status;
    throw err;
  }
  if(!response.ok){const err=new Error(typeof data.detail==="string"?data.detail:"Please check the fields and try again.");err.status=response.status;throw err;}
  return data;
}
export function AccountEntry({stage,setStage,profile,onAuthenticated,onReady,onCancel,onDemo}){
  const [choice,setChoice]=useState("manual"),[secret,setSecret]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false),[visible,setVisible]=useState(false);
  const setup=stage==="setup",signup=stage==="register";
  function change(next){setError("");setVisible(false);setStage(next);}
  async function submit(event){
    event.preventDefault();const fields=new FormData(event.currentTarget);setBusy(true);setError("");
    try{
      if(setup){
        if(choice==="live"){
          const response=await fetch("/api/access/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:secret.trim()})});
          if(!response.ok)throw Error(response.status===403?"That access code wasn’t recognized.":"Couldn’t verify the access code. Try again.");
        }
        onReady(choice==="manual"?"demo":choice,choice==="manual"?"":secret.trim());return;
      }
      const user=await accountRequest("account/"+(signup?"register":"login"),Object.fromEntries(fields));
      onAuthenticated(user,signup);
    }catch(err){setError(err.message);}finally{setBusy(false);}
  }
  return <main className="account-entry"><section className="account-intro"><span className="account-brand"><BrandMark/>BachatCopilot</span>
    <h1>{setup?"Connect your workspace":signup?"A workspace of your own":"Welcome back"}</h1>
    <p>{setup?"Choose how you’ll use voice, receipt scanning and your assistant.":signup?"Keep your spending private and choose which bills to share.":"Sign in to review your spending, budgets and shared bills."}</p>
    <div className="account-receipt" aria-hidden="true"><span>MONTHLY REVIEW</span><strong>₹12,480</strong><div>{[20,32,18,54,40,68,56,83,72,98,80,62].map((h,i)=><i key={i} style={{height:h+"%"}}/>)}</div><small>Sample spending</small></div></section>
    <section className="account-form"><form key={stage} onSubmit={submit}><h2>{setup?"Sarvam access":signup?"Create account":"Sign in"}</h2>
    {setup?<><small>{profile?.name} · {profile?.email}</small><fieldset className="account-choices"><legend>Choose an option</legend>{[["manual","Set up later","Use your personal ledger now."],["byok","My Sarvam API key","Use your own Sarvam credits."],["live","Access code","Use credits provided with your invitation."]].map(([id,title,detail])=><label key={id}><input type="radio" checked={choice===id} onChange={()=>{setChoice(id);setSecret("");setError("");}}/><span>{title}<small>{detail}</small></span></label>)}</fieldset>
    {choice!=="manual"&&<label>{choice==="live"?"Access code":"Sarvam API key"}<input required type="password" autoComplete="off" pattern="[!-~]+" value={secret} onChange={e=>setSecret(e.target.value)}/><small>Kept for this browser tab.</small></label>}</>:
    <>{signup&&<label>Your name<input required name="name" maxLength={60} autoComplete="name"/></label>}
    <label>Email address<input required type="email" name="email" maxLength={254} autoCapitalize="none" autoComplete="email" placeholder="you@example.com"/></label>
    <label>Password<input required name="password" type={visible?"text":"password"} minLength={12} maxLength={128} autoComplete={signup?"new-password":"current-password"}/></label>
    <div className="account-password"><small>{signup?"At least 12 characters.":""}</small><button type="button" aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?"Hide password":"Show password"}</button></div></>}
    {error&&<p role="alert">{error}</p>}<button className="account-primary" disabled={busy}>{busy?"Please wait…":setup?"Open my workspace":signup?"Create account":"Sign in"}</button></form>
    {setup&&<button type="button" disabled={busy} onClick={()=>location.assign("/app?account=signin")}>Sign in with a different account</button>}
    {setup&&onCancel&&<button type="button" disabled={busy} onClick={onCancel}>Back to workspace</button>}
    {!setup&&<><button disabled={busy} onClick={()=>change(signup?"signin":"register")}>{signup?"Already registered? Sign in":"New here? Create an account"}</button><button disabled={busy} onClick={()=>{setBusy(true);onDemo().catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>Explore the demo →</button></>}</section></main>;
}