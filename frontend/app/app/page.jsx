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
      const legacyCode=url.searchParams.has("code");
      if(intent){url.searchParams.delete("account");history.replaceState(null,"",url.pathname+url.search+url.hash);}
      try{
        if(url.searchParams.has("demo")){
          await accountRequest("logout",{});
          sessionStorage.setItem(store,JSON.stringify({mode:"demo"}));sessionStorage.removeItem("bachat.demo.personal.v1");
          localStorage.setItem(changed,String(Date.now()));history.replaceState(null,"","/app#dashboard");if(active)setStage("legacy");return;
        }
        let user=null;
        try{user=await accountRequest("account/me");}catch(e){if(e.status!==401&&(!saved.mode||saved.accountId))throw e;}
        if(!active)return;
        if(user){
          const same=saved.accountId===user.id;
          setProfile(user);setMode(same?saved.mode:"demo");
          if(!same)sessionStorage.setItem(store,JSON.stringify({mode:"demo",accountId:user.id}));
          setStage(same&&saved.configured?"workspace":"setup");
        }else if(intent){setStage(intent==="register"?"register":"signin");}
        else if((saved.mode&&!saved.accountId)||legacyCode){setStage("legacy");}
        else{sessionStorage.removeItem(store);setStage("signin");}
      }catch(e){if(active){setError(e.message);setStage("error");}}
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
  async function exit(demo=false){
    await accountRequest("logout",{});sessionStorage.removeItem(store);sessionStorage.removeItem("bachat.demo.personal.v1");
    if(demo)sessionStorage.setItem(store,JSON.stringify({mode:"demo"}));
    localStorage.setItem(changed,String(Date.now()));if(demo){history.replaceState(null,"","/app#dashboard");location.reload();}
    else location.replace("/app?account=signin");
  }
  const logout=()=>exit().catch(e=>setError(e.message));
  if(stage==="loading")return <main className="workspace-loading">Opening workspace…</main>;
  if(stage==="error")return <main className="workspace-loading"><p role="alert">{error}</p><button onClick={()=>location.reload()}>Try again</button><button onClick={()=>{sessionStorage.setItem(store,JSON.stringify({mode:"demo"}));setStage("legacy");}}>Explore demo</button></main>;
  if(stage==="legacy")return <AccessGate app>{({mode,start})=><Workspace mode={mode} openAccess={start} logout={logout}/>}</AccessGate>;
  if(stage==="workspace")return <>{error&&<p role="alert">{error}</p>}<Workspace profile={profile} mode={mode} openAccess={()=>{setEditingAccess(true);setStage("setup");}} logout={logout}/></>;
  return <AccountEntry stage={stage} setStage={setStage} profile={profile} onAuthenticated={authenticated} onReady={ready} onCancel={editingAccess?()=>{setEditingAccess(false);setStage("workspace");}:undefined} onDemo={()=>exit(true)}/>;
}