"use client";
import {useEffect,useState} from "react";
import AccessGate from "../access";
import Workspace from "../workspace";
import {AccountEntry,accountRequest} from "../account-entry";
import {access} from "../session";
import "../entry.css";

const store="bachat.access.v1";
const changed="bachat.account.changed";
export default function AppPage(){
  const [stage,setStage]=useState("loading"),[profile,setProfile]=useState(null),[mode,setMode]=useState("demo"),[error,setError]=useState(""),[editingAccess,setEditingAccess]=useState(false);
  useEffect(()=>{
    let active=true;
    async function initialize(){
      const url=new URL(location.href),saved=access(),intent=url.searchParams.get("account");
      if(intent==="signin"||intent==="register"){
        setStage(intent);
        return;
      }
      if(url.searchParams.has("demo")||url.searchParams.has("guest")||url.searchParams.has("code")){
        if(url.searchParams.has("demo"))sessionStorage.removeItem("bachat.demo.personal.v1");
        if(url.searchParams.has("demo")||!saved.mode){
          sessionStorage.setItem("bachat.guest.access.v1",JSON.stringify({mode:"demo"}));
        }
        setStage("legacy");
        return;
      }
      try{
        let user=null;
        try{user=await accountRequest("account/me");}catch(e){if(e.status!==401)throw e;}
        if(!active)return;
        if(user) resume(user,false,true);
        else{
          sessionStorage.removeItem(store);
          setStage("signin");
        }
      }catch(e){if(active){setError(e.status===503?"Email accounts are temporarily unavailable. You can still explore the demo.":e.message);setStage("error");}}
    }
    initialize();
    function sync(e){
      if(e.key!==changed)return;
      sessionStorage.removeItem(store);
      if(!new URLSearchParams(location.search).has("demo"))location.reload();
    }
    function restore(e){if(e.persisted)location.reload();}
    window.addEventListener("storage",sync);window.addEventListener("pageshow",restore);
    return ()=>{active=false;window.removeEventListener("storage",sync);window.removeEventListener("pageshow",restore);};
  },[]);
  function resume(user,signup=false,restoring=false){
    const saved=access();
    const same=!signup&&saved.accountId===user.id;
    const configured=restoring||(!signup&&((same&&saved.configured)||localStorage.getItem("bachat.setup."+user.id)==="done"));
    const next=same?saved:{mode:"demo",accountId:user.id,configured};
    sessionStorage.setItem(store,JSON.stringify(next));
    if(configured&&!restoring)localStorage.setItem("bachat.setup."+user.id,"done");
    setProfile(user);setMode(next.mode);setStage(configured?"workspace":"setup");
  }
  function authenticated(user,signup){
    history.replaceState(history.state,"","/app"+location.hash);
    resume(user,signup);
    localStorage.setItem(changed,String(Date.now()));
  }
  function ready(next,value){
    setEditingAccess(false);
    sessionStorage.setItem(store,JSON.stringify({mode:next,value,accountId:profile.id,configured:true}));
    localStorage.setItem("bachat.setup."+profile.id,"done");
    setMode(next);setStage("workspace");
  }
  async function exit(){
    if(profile)await accountRequest("logout",{});
    if(profile)sessionStorage.removeItem(store);
    sessionStorage.removeItem("bachat.guest.access.v1");
    sessionStorage.removeItem("bachat.demo.personal.v1");
    if(profile)localStorage.setItem(changed,String(Date.now()));
    location.replace("/app?account=signin");
  }
  const logout=()=>exit().catch(e=>setError(e.message));
  async function openDemo(){location.assign("/app?demo=1");}
  if(stage==="loading")return <main className="workspace-loading">Opening workspace…</main>;
  if(stage==="error")return <main className="workspace-loading"><p role="alert">{error}</p><button onClick={()=>location.reload()}>Try again</button><button onClick={openDemo}>Explore demo</button></main>;
  if(stage==="legacy")return <AccessGate app>{({mode,start})=><Workspace mode={mode} openAccess={start} logout={logout}/>}</AccessGate>;
  if(stage==="workspace")return <>{error&&<p role="alert">{error}</p>}<Workspace profile={profile} mode={mode} openAccess={()=>{setEditingAccess(true);setStage("setup");}} logout={logout}/></>;
  return <AccountEntry stage={stage} setStage={next=>{history.replaceState(history.state,"","/app?account="+next);setStage(next);}} profile={profile} onAuthenticated={authenticated} onReady={ready} onCancel={editingAccess?()=>{setEditingAccess(false);setStage("workspace");}:undefined} onDemo={openDemo}/>;
}