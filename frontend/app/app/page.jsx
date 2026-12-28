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
      if(url.searchParams.has("demo")||!intent){
        if(url.searchParams.has("demo")||!saved.mode||saved.accountId){
          sessionStorage.setItem(store,JSON.stringify({mode:"demo"}));
        }
        if(url.searchParams.has("demo")){
          sessionStorage.removeItem("bachat.demo.personal.v1");
        }
        setStage("legacy");
        return;
      }
      try{
        let user=null;
        try{user=await accountRequest("account/me");}catch(e){if(e.status!==401)throw e;}
        if(!active)return;
        if(user){
          const same=saved.accountId===user.id;
          setProfile(user);setMode(same?saved.mode:"demo");
          if(!same)sessionStorage.setItem(store,JSON.stringify({mode:"demo",accountId:user.id}));
          setStage(same&&saved.configured?"workspace":"setup");
        }else{
          if(saved.accountId)sessionStorage.removeItem(store);
          setStage(intent==="register"?"register":"signin");
        }
      }catch(e){if(active){setError(e.status===503?"Email accounts are temporarily unavailable. You can still explore the demo.":e.message);setStage("error");}}
    }
    initialize();
    function sync(e){if(e.key===changed) location.reload();}
    function restore(e){if(e.persisted)location.reload();}
    window.addEventListener("storage",sync);window.addEventListener("pageshow",restore);
    return ()=>{active=false;window.removeEventListener("storage",sync);window.removeEventListener("pageshow",restore);};
  },[]);
  function authenticated(user,signup){
    setProfile(user);setMode("demo");sessionStorage.setItem(store,JSON.stringify({mode:"demo",accountId:user.id,configured:!signup}));
    localStorage.setItem(changed,String(Date.now()));setStage(signup?"setup":"workspace");
  }
  function ready(next,value){setEditingAccess(false);sessionStorage.setItem(store,JSON.stringify({mode:next,value,accountId:profile.id,configured:true}));setMode(next);setStage("workspace");}
  async function exit(){
    if(profile)await accountRequest("logout",{});
    sessionStorage.removeItem(store);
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
  return <AccountEntry stage={stage} setStage={setStage} profile={profile} onAuthenticated={authenticated} onReady={ready} onCancel={editingAccess?()=>{setEditingAccess(false);setStage("workspace");}:undefined} onDemo={openDemo}/>;
}