"use client";
import BrandMark from "./brand-mark";
import {useEffect,useMemo,useState} from "react";
import Home,{Activity,Budgets,Insights,ReviewQueue} from "./dashboard";
import BudgetSetup from "./budget-setup";
import BudgetReview from "./budget-review";
import Xray from "./xray";
import SavingsHistory from "./savings-history";
import SavingsGoals from "./savings-goals";
import { changeSavingsGoals, removeMissingContributions } from "./savings-goals-state.mjs";
import { recordSavingsCase } from "./savings-history-state.mjs";
import {ExpenseDetail,QuickLog,Split} from "./forms";
import Assistant from "./assistant";
import {applyTask} from "./assistant-tasks";
import UniversalInput from "./universal-input";
import BuySmart from "./buy-smart";
import WorkspacePanel from "./workspace-panel";
import CategoryManager from "./category-manager";
import {accountRequest} from "./account-entry";
import FeatureHelp from "./feature-help";
import WorkspaceSettings from "./workspace-settings";
import SharedLedger from "./shared-ledger";
import SharingGroups from "./sharing-groups";
import {initialCatalog} from "./workspace-catalog";
import LedgerImport from "./ledger-import";
import KeepSyncPanel from "./keep-sync";
import OverviewRecords from "./overview-records";
import {addDays,initialOverview} from "./overview-data";
import {Icon,api,categories,hiCategories,localDay,money} from "./ui";
import "./workspace-phase.css";
import "./activity-capture.css";
import "./home-parity.css";
import "./management.css";
import "./pulse-theme.css";
import "./sotto-glass.css";
import { consumeSharedIntent } from "./native-bridge";
import bundledLedger from "../generated/ledger.json";
import {billTransition,personalSpending} from "./home-state.mjs";
import {BillOccurrence,LedgerDirectory} from "./home-tools";
import ToolsLauncher from "../components/ui/tools-launcher";

const legacyKey="bachat.ledger.v1";
const personalKey="bachat.ledger.personal.v2";
const demoKey="bachat.ledger.demo.v2";
const demoViewKey="bachat.demo.personal.v1";
const prefs="bachat.preferences.v1";
const tabs=[
  ["dashboard","Home","होम","home"],["activity","Activity","लेनदेन","adjust"],
  ["inbox","Inbox","इनबॉक्स","inbox"],["insights","Insights","विश्लेषण","chart"],
  ["recurring","Recurring","नियमित भुगतान","repeat"],
  ["sharing","Sharing","साझा खर्च","people"],["categories","Categories","श्रेणियाँ","dashboard"],
  ["merchants","Merchants","व्यापारी","store"],["import","Import","आयात","upload"],["settings","Settings","सेटिंग्स","preferences"],
  ["budgets","Bills & budgets","बिल और बजट","calendar"],["checks","Purchase checks","खरीद की जाँच","scan"],
];
const tools=[
  {id:"intake",icon:"plus",label:["Universal input","सभी तरह के इनपुट"],description:["Start with text, voice, a bill, or a payment screenshot","टेक्स्ट, आवाज़, बिल या भुगतान स्क्रीनशॉट से शुरू करें"]},
  {id:"buy-smart",icon:"wallet",label:["Buy Smart","स्मार्ट खरीद"],description:["Compare a product listing with other offers","प्रोडक्ट की कीमत दूसरे ऑफ़र से मिलाएँ"]},
  {id:"bills",icon:"calendar",label:["Bill calendar","बिल कैलेंडर"],description:["Manage upcoming bills","आने वाले बिल प्रबंधित करें"]},
  {id:"split",icon:"split",label:["Split a bill","बिल बाँटें"],description:["Calculate and share UPI payments","UPI हिस्से निकालें और साझा करें"]},
  {id:"xray",icon:"scan",label:["Bill Check","बिल जाँच"],description:["Check a quote or paid invoice","अनुमान या भुगतान किया गया बिल जाँचें"]},
  {id:"savings",icon:"wallet",label:["Savings history","बचत का इतिहास"],description:["Review paid invoice comparisons","भुगतान वाले बिलों की तुलना देखें"]},
  {id:"goals",icon:"leaf",label:["Savings goals","बचत के लक्ष्य"],description:["Set targets and assign payment-matched savings","लक्ष्य तय करें और पुष्ट बचत जोड़ें"]},
  {id:"keep-sync",icon:"upload",label:["Sync to Keep","Keep में सिंक"],description:["Send a formatted budget & bills note to Google Keep","बजट और बिल का नोट Google Keep में भेजें"]},
  {id:"assistant",icon:"spark",label:["Ask Sarvam","Sarvam से पूछें"],description:["Ask about your money or hear a briefing","अपने पैसों के बारे में पूछें या सार सुनें"]},
];
const isTab = id => tabs.some(([key]) => key === id);
const isCapturePage = id => ["voice","receipt"].includes(id);
const isTool = id => tools.some(tool => tool.id === id);
const isPanelRoute = id => ["briefing", "xray-replay", "tools", "search", "add", "occurrence", "help"].includes(id) || isTool(id);

function route(){
  const id=location.hash.slice(1).split("?")[0] || location.pathname.slice(1);
  return isTab(id) || isCapturePage(id) || isPanelRoute(id) ? id : "dashboard";
}
function current(key){
  const raw=localStorage.getItem(key);
  return raw?JSON.parse(raw):null;
}
async function locked(key,work){
  return navigator.locks ? navigator.locks.request(key,work) : work();
}
function personalLedger(state) {
  return {
    entries: (state?.entries || []).filter(row => !/^sample-\d+$/.test(row.id)),
    savings: state?.savings || {},
    reviews: {},
    budgets: state?.budgets || {},
  };
}

function monthlyState(state,month) {
  const previous = Object.keys(state.budgets || {}).filter(key => key <= month).sort().at(-1);
  if (!previous || previous === month) return state;
  return {...state,budgets:{...state.budgets,[month]:state.budgets[previous]}};
}

function summaryState(state,month,sample) {
  if (sample || state.budgets?.[month]) return state;
  const limits = Object.fromEntries(categories.map(category => [category,0]));
  return {...state,budgets:{...state.budgets,[month]:limits}};
}

function localSummary(state,day){
  const month=day.slice(0,7);
  const [yr,mo]=month.split("-").map(Number);
  const days=new Date(yr,mo,0).getDate();
  const currentDay=Math.min(Number(day.slice(8,10)),days);
  const budgets=state.budgets?.[month]||{};
  const totals=Object.fromEntries(categories.map(c=>[c,0]));
  const daily=Array(days+1).fill(0);
  for(const row of state.entries||[]){
    if(!row.date?.startsWith(month+"-"))continue;
    const d=Math.min(Math.max(1,Number(row.date.slice(8,10))),days);
    const amt=Number(row.amount_paise||0);
    if(totals[row.category]!==undefined)totals[row.category]+=amt;
    if(d<=currentDay)for(let i=d;i<=days;i++)daily[i]+=amt;
  }
  const spent=categories.reduce((s,c)=>s+totals[c],0);
  const budget=categories.reduce((s,c)=>s+Number(budgets[c]||0),0);
  return {
    month,day:currentDay,days,spent,budget,left:budget-spent,pace:0,pace_percent:0,saved:0,daily,
    categories:categories.map(name=>{
      const b=Number(budgets[name]||0),sp=totals[name];
      return {name,spent:sp,budget:b,left:b-sp,percent:b>0?Math.round(sp/b*100):0};
    }),
    recurring:{items:[]},
  };
}

export default function Workspace({mode,openAccess,profile,logout}) {
  const [sample,setSample] = useState(null);
  const [startBudget,setStartBudget] = useState(false);
  useEffect(() => setSample(!profile && mode === "demo" && sessionStorage.getItem(demoViewKey) !== "personal"), [mode,profile]);
  function switchView(nextSample) {
    sessionStorage.setItem(demoViewKey,nextSample ? "sample" : "personal");
    window.location.hash = "dashboard";
    setStartBudget(!nextSample);
    setSample(nextSample);
  }
  if (sample === null) return null;
  return <LedgerWorkspace profile={profile} logout={logout} key={profile?.id||(sample ? demoKey : personalKey)} sample={sample} mode={mode} openAccess={openAccess} switchView={switchView} startBudget={startBudget}/>;
}

function LedgerWorkspace({profile,logout,sample,mode,openAccess,switchView,startBudget}) {
  const key = profile ? "bachat.account."+profile.id : sample ? demoKey : personalKey;
  const preferenceKey=profile?key+".preferences":prefs;
  const [data,setData]=useState(null);
  async function withWorkspace(work){
    return locked(key,async()=>{
      if(!profile)return work(current(key)||data,next=>localStorage.setItem(key,JSON.stringify(next)));
      const path="account/"+profile.id+"/workspace";
      const snapshot=await accountRequest(path);
      return work(snapshot.data,async next=>{await accountRequest(path,{version:snapshot.version,data:next},"PUT");});
    });
  }
  const [compact,setCompact]=useState(false);
  const [workspaceDay,setWorkspaceDay]=useState(localDay);
  const [tab,setTab]=useState("dashboard");
  const [settingsSection,setSettingsSection]=useState("general");
  const [filter,setFilter]=useState(null);
  const [guestChat,setGuestChat]=useState({});
  const chat=profile?data?.assistantChat||{}:guestChat;
  const conversation=chat.items||[];
  const [chatFiles,setChatFiles]=useState("");
  const [personality,setPersonality]=useState("CFO");
  const [hi,setHi]=useState(false);
  const [theme,setTheme]=useState("dark");
  const [contentLanguage,setContentLanguage]=useState(null);
  const [log,setLog]=useState(false);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [budget,setBudget]=useState(null);
  const [panel,setPanel]=useState(null);
  const [retry,setRetry]=useState(0);
  const ledger=data?.state;
  const month=data?.summary.month;
  const spending=useMemo(()=>data?personalSpending(data.state,data.summary,data.splits||[]):null,[data]);
  const assistantSnapshot=useMemo(()=>spending ? summaryState(spending.state,month,sample) : null,[spending,month,sample]);
  const t=(en,hindi)=>hi?hindi:en;
  useEffect(()=>{
    let canceled=false;
    function navigate(event) {
      const next=route();
      if(next!=="dashboard")setBudget(current=>current?.onboarding?null:current);
      if (isPanelRoute(next)) {
        const previous = event?.oldURL ? new URL(event.oldURL).hash.slice(1).split("?")[0] || "dashboard" : null;
        const origin = history.state?.workspaceTab;
        if (isTab(origin)||isCapturePage(origin)) setTab(origin);
        else if (isTab(previous)||isCapturePage(previous)) {
          setTab(previous);
          history.replaceState({...history.state, workspaceTab: previous}, "");
        }
        setPanel({kind:next==="briefing"?"assistant":next==="xray-replay"?"xray":next,
          autoBrief:next==="briefing",replay:next==="xray-replay",routeLink:true});
        return;
      }
      setPanel(null);
      const [,query]=location.hash.split("?");
      const params=new URLSearchParams(query);
      if(next==="settings") setSettingsSection(params.get("section")||"general");
      const linkedCategories=(params.get("category")||"").split("|").filter(name=>categories.includes(name));
      const date=params.get("day");
      const validDay=/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)?date:null;
      const month=validDay?.slice(0,7)||params.get("month");
      const merchant=params.get("merchant");
      setFilter(next==="activity"&&(/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||merchant||params.get("catalog"))?{catalog:params.get("catalog"),categories:linkedCategories,month,day:validDay,merchant,expensesOnly:params.get("type")==="expense"}:null);
      setTab(next);
      if(event) window.scrollTo(0,0);
    }
    navigate();
    window.addEventListener("hashchange",navigate);
    function sync(e){if(!profile&&e.key===key&&e.newValue)setData(JSON.parse(e.newValue))}
    window.addEventListener("storage",sync);
    async function init(){
      try{
        const pref=JSON.parse(localStorage.getItem(preferenceKey)||"{}");
        setHi(Boolean(pref.hi));setPersonality(pref.personality||"CFO");setContentLanguage(pref.contentLanguage||null);
        await withWorkspace(async(existing,persist)=>{
          if (canceled) return;
          const day=localDay();
          const month=day.slice(0,7);
          const legacy=profile?null:current(legacyKey)?.state;
          const state=monthlyState(existing?.state || (sample ? await api("ledger/seed?day="+day).then(r=>r.state).catch(()=>bundledLedger.state) : personalLedger(legacy)),month);
          const summary=await api("ledger/summary?day="+day,summaryState(state,month,sample)).catch(()=>localSummary(summaryState(state,month,sample),day));
          const fresh={...existing,state,summary,setupDeferred:existing?.setupDeferred || false,
            overview:existing?.overview||initialOverview(sample,day)};
          if (!canceled) {
            if(!profile||!existing)await persist(fresh);
            setData(fresh);
            if ((startBudget || (route()==="dashboard" && !fresh.setupDeferred)) && !sample && !state.budgets?.[month]) setBudget({onboarding:true});
          }
        });
      }catch(err){if(!canceled)setError(err.message)}finally{if(!canceled)setBusy(false)}
    }
    init();return ()=>{canceled=true;window.removeEventListener("hashchange",navigate);window.removeEventListener("storage",sync)};
  },[key,sample,retry,startBudget,workspaceDay]);
  useEffect(()=>{
    const checkDay=()=>setWorkspaceDay(localDay());
    const timer=setInterval(checkDay,30000);
    window.addEventListener("focus",checkDay);
    return ()=>{clearInterval(timer);window.removeEventListener("focus",checkDay);};
  },[]);
  useEffect(()=>{document.documentElement.lang=hi?"hi-IN":"en-IN"},[hi]);
  useEffect(()=>{
    try{
      const saved=localStorage.getItem("bachat.theme.v1");
      const next=saved==="light"||saved==="dark"?saved:"dark";
      setTheme(next);
      document.documentElement.dataset.theme=next;
    }catch{document.documentElement.dataset.theme="dark";}
  },[]);
  function toggleTheme(){
    const next=theme==="dark"?"light":"dark";
    setTheme(next);
    document.documentElement.dataset.theme=next;
    const meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.setAttribute("content",next==="dark"?"#050507":"#f4f2ec");
    try{localStorage.setItem("bachat.theme.v1",next);}catch{}
  }
  useEffect(()=>{
    function onShared(event){
      const detail=event?.detail;
      if(detail?.text) setLog({method:"text",note:detail.text,text:detail.text});
    }
    consumeSharedIntent().then(shared=>{
      if(shared?.text) setLog({method:"text",note:shared.text,text:shared.text});
    });
    window.addEventListener("bachat:shared",onShared);
    return ()=>window.removeEventListener("bachat:shared",onShared);
  },[]);
  useEffect(()=>{
    function shortcut(event) {
      if(event.defaultPrevented||event.repeat||document.querySelector("dialog[open]")) return;
      if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.shiftKey&&!event.target.closest?.("input,textarea,select,[contenteditable],button,a")) {
        const action={v:"capture-voice",r:"capture-receipt",n:"capture-manual","/":"activity-search"}[event.key.toLowerCase()];
        const control=action&&document.querySelector(`[data-shortcut="${action}"],input[name="${action}"]`);
        if(control) {event.preventDefault();control.focus();if(control.tagName==="BUTTON") control.click();}
      }
      if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!document.querySelector("dialog[open]")) {
        const search=document.getElementById("workspace-search");
        if(search) {event.preventDefault();search.focus();search.click();}
      }
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[]);

  function preference(nextHi,nextPersonality,nextContent=contentLanguage){
    setHi(nextHi);setPersonality(nextPersonality);setContentLanguage(nextContent);
    localStorage.setItem(preferenceKey,JSON.stringify({hi:nextHi,personality:nextPersonality,contentLanguage:nextContent}));
  }
  function assistantAction(action){
    if(action.type==="set_personality"){
      const next=["CFO","Bestie","Roast"].find(value=>value.toLowerCase()===action.personality);
      if(next)preference(hi,next);
    }
    if(action.type==="set_language"){
      if(["en-IN","hi-IN"].includes(action.language))preference(action.language==="hi-IN",personality,null);
      else if(["te-IN","ta-IN","mr-IN","bn-IN"].includes(action.language))preference(hi,personality,action.language);
    }
  }
  async function mutate(update,proposalId){
    setBusy(true);
    try{await withWorkspace(async(existing,persist)=>{
      if(proposalId && !existing.proposals?.some(proposal=>proposal.id===proposalId)) {
        throw Error(t("This proposal has already been resolved.","इस प्रस्ताव पर पहले ही निर्णय हो चुका है।"));
      }
      const day=localDay();
      const month=day.slice(0,7);
      const state=await update(monthlyState(existing.state,month),month);
      const summary=await api("ledger/summary?day="+day,summaryState(state,month,sample)).catch(()=>localSummary(summaryState(state,month,sample),day));
      const next={...existing,state,summary};
      if(proposalId) next.proposals=existing.proposals.filter(proposal=>proposal.id!==proposalId);
      await persist(next);setData(next);setError("");
    })}finally{setBusy(false)}
  }
  async function resolveBill(id,action,entryId) {
    await withWorkspace(async(existing,persist)=>{
      const day=localDay();
      const patch=billTransition(existing.overview.bills,existing.state.entries,id,action,day,entryId);
      const state={...existing.state,entries:patch.entries};
      const summary=await api("ledger/summary?day="+day,summaryState(state,day.slice(0,7),sample));
      const next={...existing,overview:{...existing.overview,bills:patch.bills},state,summary};
      await persist(next);
      setData(next);
    });
  }
  async function saveMovements(movements) {
    await withWorkspace(async(existing,persist)=>{
      const day=localDay();
      const income=existing.overview.income;
      const known=new Set([...existing.state.entries,...income].map(row=>row.id));
      const added=movements.filter(row=>!known.has(row.id));
      const nextIncome=[...income,...added.filter(row=>row.kind==="income").map(row=>({...row,name:row.merchant}))];
      const state={...monthlyState(existing.state,day.slice(0,7)),
        entries:[...existing.state.entries,...added.filter(row=>row.kind==="expense")]};
      const summary=await api("ledger/summary?day="+day,summaryState(state,day.slice(0,7),sample));
      const next={...existing,state,summary,overview:{...existing.overview,income:nextIncome}};
      await persist(next);
      setData(next);
    });
  }
  async function deferBudget() {
    try {
      await withWorkspace(async(existing,persist)=>{
        const next={...existing,setupDeferred:true};
        await persist(next);
        setData(next);
      });
      setBudget(null);
    } catch (err) {setError(err.message);}
  }
  async function saveBudget(limits) {
    await mutate((state,month) => ({...state,budgets:{...state.budgets,[month]:limits}}));
    setBudget(null);
  }
  async function updateProposals(update) {
    await withWorkspace(async(existing,persist)=>{
      const next={...existing,proposals:update(existing.proposals||[])};
      await persist(next);
      setData(next);
    });
  }
  async function updateSplits(update) {
    await withWorkspace(async(existing,persist)=>{
      const splits=existing.splits||[];
      const updated=update(splits);
      if(updated===splits) return;
      const next={...existing,splits:updated};
      await persist(next);
      setData(next);
    });
  }
  async function updateSavingsHistory(update) {
    return withWorkspace(async(existing,persist)=>{
      const records = existing.savingsHistory || [];
      const updated = update(records);
      if (updated === records) return false;
      const savingsGoals = removeMissingContributions(existing.savingsGoals, updated);
      const next = { ...existing, savingsHistory: updated, savingsGoals };
      await persist(next);
      setData(next);
      return true;
    });
  }
  async function updateSavingsGoals(action) {
    return withWorkspace(async(existing,persist)=>{
      const previous = existing.savingsGoals || { goals: [], allocations: {} };
      const savingsGoals = changeSavingsGoals(previous, existing.savingsHistory || [], action);
      if (savingsGoals === previous) return false;
      const next = { ...existing, savingsGoals };
      await persist(next);setData(next);
      return true;
    });
  }
  async function updateOverview(kind,update) {
    await withWorkspace(async(existing,persist)=>{
      const overview=existing.overview||initialOverview(sample,localDay());
      const next={...existing,overview:{...overview,[kind]:update(overview[kind])}};
      await persist(next);
      setData(next);
    });
  }
  async function resolveProposal(proposal,status) {
    if(proposal.sample) {
      return mutate((state,currentMonth)=>{
        if(currentMonth!==proposal.month || state.reviews[currentMonth] || state.budgets?.[currentMonth]) {
          throw Error(t("The sample budget changed. Close this review to see the latest state.","नमूना बजट बदल गया है। नई स्थिति देखने के लिए समीक्षा बंद करें।"));
        }
        return {...state,reviews:{...state.reviews,[currentMonth]:status}};
      });
    }
    if(status==="dismissed") return updateProposals(proposals=>proposals.filter(item=>item.id!==proposal.id));
    return mutate(async (state,currentMonth)=>{
      const {month:approvedMonth,limits}=await api("assistant/apply?day="+localDay(),{
        ledger_snapshot:summaryState(state,currentMonth,sample),action:proposal.proposed_action,month:proposal.month,expected_limits:proposal.expected_limits
      });
      return {...state,budgets:{...state.budgets,[approvedMonth]:limits}};
    },proposal.id);
  }
  function saveExpense(original,fields) {
    return mutate(state=>{
      const stored=state.entries.find(row=>row.id===original.id);
      if(!stored || Object.keys(fields).some(key=>(stored[key]??"")!==(original[key]??""))) {
        throw Error(t("This expense changed while you were editing. Reopen it and try again.","यह खर्च संपादन के दौरान बदल गया। इसे फिर से खोलकर कोशिश करें।"));
      }
      return {...state,entries:state.entries.map(row=>row.id===original.id?{...row,...fields}:row)};
    });
  }
  if (!data) return <main className="workspace-loading">{error ? <><p role="alert">{error}</p><button onClick={()=>{setError("");setRetry(value=>value+1);}}>{t("Try again","फिर कोशिश करें")}</button></> : <p role="status">{t("Opening your workspace…","आपका कार्यक्षेत्र खुल रहा है…")}</p>}</main>;
  const hasBudget=sample || Boolean(data.state.budgets?.[month]);
  const openBudget=()=>setBudget({limits:hasBudget ? Object.fromEntries(data.summary.categories.map(row=>[row.name,row.budget])) : null});
  const openLog=()=>setLog({});
  const openAdd=()=>launchTool("add");
  function openCapture(method) {
    if(method==="receipt") {launchTool("intake",{inputMode:"file"});return;}
    if(panel) closePanel();
    setLog({method});
  }
  const openAssistant=()=>launchTool("assistant");
  const openExpense=id=>setPanel({kind:"expense",id});
  const openCategory=name=>setPanel({kind:"category",name});
  const openBriefing=()=>launchTool("briefing");
  const openIncome=id=>setPanel({kind:"income",id});
  const openBills=id=>launchTool("bills",{id});
  const overview=data.overview||initialOverview(sample,localDay());
  const selectedExpense=panel?.kind==="expense" ? data.state.entries.find(row=>row.id===panel.id) : null;
  const selectedCategory=panel?.kind==="category" ? data.summary.categories.find(row=>row.name===panel.name) : null;
  const proposals=[...(data.proposals||[])];
  if(sample&&!data.state.reviews[month]&&!data.state.budgets?.[month]&&data.state.entries.length) {
    proposals.push({id:"sample-budget",sample:true,month,expected_limits:Object.fromEntries(data.summary.categories.map(row=>[row.name,row.budget])),
      proposed_action:{type:"shift_budget",from_category:"Shopping",to_category:"Food",amount_paise:50000}});
  }
  function closePanel() {
    setPanel(null);
    if (!panel?.routeLink) return;
    if (history.state?.workspaceTab === tab) history.back();
    else history.replaceState(history.state, "", "#" + tab);
  }
  function launchTool(destination, fields = {}) {
    if (isPanelRoute(route())) history.replaceState(history.state, "", "#" + destination);
    else history.pushState({...history.state, workspaceTab: tab}, "", "#" + destination);
    setPanel({kind: destination === "briefing" ? "assistant" : destination,
      autoBrief: destination === "briefing", routeLink: true, ...fields});
  }
  // The transcript and ledger use the same versioned write. Never approve
  // against an older account snapshot or reuse an already resolved turn.
  async function writeChat(change){
    return withWorkspace(async(existing,persist)=>{
      const current=profile?existing.assistantChat||{}:guestChat;
      const items=current.items||[];
      if(current.active!==chat.active||items.at(-1)?.id!==conversation.at(-1)?.id)
        throw Error("Chat changed on another device. Refresh before continuing.");
      let next={...existing};
      const updated=await change(current,next);
      if(next.state!==existing.state){
        const today=localDay();
        next.summary=await api("ledger/summary?day="+today,summaryState(next.state,today.slice(0,7),sample));
      }
      if(profile)next.assistantChat=updated;
      if(profile||next.state!==existing.state||next.overview!==existing.overview||next.splits!==existing.splits||
         next.savingsGoals!==existing.savingsGoals||next.proposals!==existing.proposals)await persist(next);
      if(!profile)setGuestChat(updated);
      setData(next);
    });
  }
  async function appendTurn(turn){
    return writeChat((current,next)=>{
      if(turn.proposal)next.proposals=[turn.proposal,...(next.proposals||[])];
      return {...current,items:[...(current.items||[]),{...turn,created:Date.now()}]};
    });
  }
  function switchChat(id){
    setChatFiles("");
    return writeChat(current=>{
      const threads={...current.threads};
      if(current.items?.length)threads[current.active||"first"]=current.items;
      const items=id?threads[id]:[];
      if(!items)throw Error("Conversation unavailable.");
      if(id)delete threads[id];
      return {active:id||crypto.randomUUID(),items,threads};
    });
  }
  async function decideTurn(id,status,edited){
    let preferenceChange;
    await writeChat(async(current,next)=>{
      const original=current.items.find(item=>item.id===id);
      const visible=conversation.find(item=>item.id===id);
      if(!original||original.status||JSON.stringify(original)!==JSON.stringify(visible))
        throw Error("That request has changed or was already reviewed.");
      const turn={...original,status};
      if(turn.proposal){
        const saved=next.proposals?.find(p=>p.id===id);
        if(!saved||JSON.stringify(saved)!==JSON.stringify(turn.proposal))throw Error("Budget request already resolved.");
        if(status==="approved"){
          const today=localDay(),month=today.slice(0,7);
          const state=monthlyState(next.state,month);
          const {limits}=await api("assistant/apply?day="+today,{ledger_snapshot:summaryState(state,month,sample),
            action:saved.proposed_action,month:saved.month,expected_limits:saved.expected_limits});
          next.state={...state,budgets:{...state.budgets,[month]:limits}};
        }
        next.proposals=next.proposals.filter(p=>p.id!==id);
      }else if(status==="approved"){
        if(turn.answer.ui_action)preferenceChange=turn.answer.ui_action;
        else {
          if(edited&&turn.answer.action?.kind==="batch")
            turn.answer={...turn.answer,action:{kind:"batch",entries:edited}};
          Object.assign(next,await applyTask(next,turn,profile));
        }
      }
      return {...current,items:current.items.map(item=>item.id===id?turn:item)};
    });
    if(preferenceChange)assistantAction(preferenceChange);
  }
  function attachment(kind,sampleInvoice){
    const connect=()=>{closePanel();openAccess();};
    if(kind==="import")return <LedgerImport expenses={ledger.entries} income={overview.income} save={saveMovements} t={t}/>;
    if(kind==="buy-smart"||kind==="sample-shop")return <BuySmart initialSample={kind==="sample-shop"} initialLink={kind==="buy-smart"?conversation.at(-1)?.question.match(/https?:\/\/\S+/)?.[0]:undefined} t={t} mode={mode} openAccess={connect}/>;
    if(kind==="receipt"||kind==="xray"||kind==="sample-invoice")return <Xray initialDraft={{intent:kind==="xray"?"bill":"invoice",file:kind==="sample-invoice"?sampleInvoice:null}} openAccess={connect}
      locale={hi?"hi-IN":"en-IN"} target={contentLanguage} t={t} saveHistory={sample?null:entry=>updateSavingsHistory(records=>recordSavingsCase(records,entry))}
      record={(id,value)=>mutate(st=>({...st,savings:{...st.savings,[id]:value}}))}
      onReviewedReceipt={async draft=>{
        await appendTurn({id:crypto.randomUUID(),question:"Receipt · "+draft.merchant,language:hi?"hi-IN":"en-IN",
          answer:{mode:"local",reply_text:"Check the receipt total before saving.",action:{kind:"batch",entries:[{...draft,kind:"expense",date:draft.date||localDay(),amount_paise:draft.receipt.total_paise}]}}});
        setChatFiles("");
      }}/>;
    return null;
  }
  function routeIntake(choice,draft) {
    if (choice==="expense" || choice==="sms") {
      closePanel();
      setLog({...draft,method:choice==="sms"?"sms":"manual"});
      return;
    }
    if (choice==="split" || choice==="tracked") {
      launchTool("split",{draft:{...draft,tracked:choice==="tracked"}});
    } else if (choice==="link") {
      launchTool("buy-smart",{link:draft.link});
    } else if (choice==="assistant" || choice==="budget") {
      const question=choice==="budget" ? t("What can I afford to spend on this purchase?", "इस खरीद पर मैं कितना खर्च कर सकता हूँ?") : draft.text;
      launchTool("assistant",{subject:{question}});
    } else {
      launchTool("xray",{draft:{...draft,intent:choice}});
    }
  }
  function splitFromExpense(id) {
    launchTool("split",{id});
  }
  function askAboutExpense(expense) {
    launchTool("assistant",{subject:{expense,label:`${expense.merchant} · ${money(expense.amount_paise)}`,
      question:t("How does this fit my budget?","यह खर्च मेरे बजट में कैसे बैठता है?")}});
  }
  function askAboutCategory(category) {
    launchTool("assistant",{subject:{category,label:hi?hiCategories[categories.indexOf(category)]:category,
      question:t("Am I on budget here?","क्या यह खर्च बजट के अंदर है?")}});
  }
  function dismissProposal(proposal) {
    resolveProposal(proposal,"dismissed").catch(err=>setError(err.message));
  }
  const day=localDay();
  const dueBills=overview.bills.filter(row=>!row.paid&&!row.resolution&&row.date<=day).sort((a,b)=>a.date.localeCompare(b.date));
  const pendingCount=proposals.length+dueBills.length;
  const catalog=overview.catalog||initialCatalog;
  const queueProps={proposals,bills:dueBills,busy,t,onReview:proposal=>setPanel({kind:"review",proposal}),onDismiss:dismissProposal,
    onBills:id=>setPanel({kind:"occurrence",id}),today:day,locale:hi?"hi-IN":"en-IN"};
  function navLink([id,en,hindi,icon],extraClass) {
    return <a key={id} className={extraClass} href={"#"+id} aria-label={t(en,hindi)} title={t(en,hindi)} onClick={tab===id?()=>setPanel(null):undefined} aria-current={tab===id?"page":undefined}>
      <Icon name={icon}/><span>{t(en,hindi)}</span>{id==="inbox"&&pendingCount>0&&<span className="phase-count" aria-label={t(`${pendingCount} pending`,`${pendingCount} बाकी`)}>{pendingCount}</span>}
    </a>;
  }
  const panelTitle=panel && ({occurrence:t("Review payment","भुगतान जाँचें"),help:t("Workspace help","कार्यक्षेत्र सहायता"),add:t("Add entry","एंट्री जोड़ें"),search:t("Search workspace","कार्यक्षेत्र खोजें"),intake:t("Universal input","सभी तरह के इनपुट"),"buy-smart":t("Buy Smart","स्मार्ट खरीद"),assistant:t("Ask Sarvam","Sarvam से पूछें"),expense:t("Expense details","खर्च का विवरण"),
    category:t("Category details","श्रेणी का विवरण"),review:t("Review budget change","बजट बदलाव की समीक्षा"),
    income:t("Income records","आय के रिकॉर्ड"),bills:t("Bill calendar","बिल कैलेंडर"),tools:t("Explore workspace","कार्यक्षेत्र देखें"),
    split:t("Split a bill","बिल बाँटें"),savings:t("Savings history","बचत का इतिहास"),goals:t("Savings goals","बचत के लक्ष्य"),"keep-sync":t("Sync to Keep Notes","Keep Notes में सिंक"),xray:t("Bill Check","बिल जाँच")})[panel.kind];
  return <div className="workspace-shell phase-workspace" data-page={tab} data-rail={compact?"compact":undefined}>
    <a className="phase-skip" href="#workspace-content" onClick={event=>{event.preventDefault();document.getElementById("workspace-content")?.focus();}}>{t("Skip to content","मुख्य सामग्री पर जाएँ")}</a>
    <aside className="workspace-sidebar">
    <header className="workspace-header">
      <a href="#dashboard" className="brand" aria-label={t("BachatCopilot Home","BachatCopilot होम")}><BrandMark/><span className="brand-text">Bachat<span>Copilot</span></span></a>
      <button type="button" className="primary global-log" onClick={openAdd} aria-haspopup="dialog" aria-label={t("Add entry","एंट्री जोड़ें")}><Icon name="plus" size={17}/><span>{t("Add entry","एंट्री जोड़ें")}</span></button>
      <details className="workspace-settings" onKeyDown={event=>{
        if(event.key==="Escape"&&event.currentTarget.open){
          event.preventDefault();
          event.currentTarget.open=false;
          event.currentTarget.querySelector("summary").focus();
        }
      }}><summary aria-label={t("Account menu","खाता मेनू")}>
        <span className="workspace-avatar"><Icon name="user" size={17}/></span>
        <span className="workspace-profile"><strong>{profile?.name||(sample?t("Sample workspace","नमूना कार्यक्षेत्र"):t("Personal workspace","निजी कार्यक्षेत्र"))}</strong><small>{t("Settings","सेटिंग्स")}</small></span>
        <span className="workspace-settings-icon"><Icon name="chevron" size={16}/></span>
      </summary>
        <div className="workspace-settings-menu" onClick={event=>{if(event.target.closest("a,button"))event.currentTarget.parentElement.open=false;}}>
          <small>{profile?.email||(sample?"BachatCopilot Demo":"Local workspace")}</small>
          <a href="#settings"><Icon name="preferences"/>{t("Workspace settings","कार्यक्षेत्र सेटिंग्स")}</a>
          <button onClick={openAccess}><Icon name="spark"/>{t("Sarvam access","Sarvam एक्सेस")} · {({demo:profile?t("Off","बंद"):"Demo",live:"Live",byok:"BYOK"})[mode]}</button>
          <button onClick={toggleTheme}><Icon name={theme==="dark"?"sun":"moon"}/>{theme==="dark"?t("Switch to Light (PULSE)","लाइट मोड (PULSE)"):t("Switch to Dark (Liquid Glass)","डार्क मोड (Liquid Glass)")}</button>
          <button onClick={()=>preference(!hi,personality)}><Icon name="chat"/>{t("Language · English","भाषा · हिन्दी")}</button>
          <a href="#import"><Icon name="upload"/>{t("Import data","डेटा आयात करें")}</a>
          <a href="#help"><Icon name="info"/>{t("Keyboard shortcuts","कीबोर्ड शॉर्टकट")}</a>
          {!profile&&<a href="/app?account=signin"><Icon name="user"/>{t("Sign in","प्रवेश करें")}</a>}
          {!profile&&<a href="/app?account=register"><Icon name="user"/>{t("Create account","खाता बनाएँ")}</a>}
          {!profile&&mode==="demo"&&!sample&&<button onClick={()=>switchView(true)}><Icon name="home"/>{t("View sample data","नमूना डेटा देखें")}</button>}
          {profile&&<a href="/app?account=signin"><Icon name="user"/>{t("Switch account","खाता बदलें")}</a>}
          <button className="profile-sign-out" onClick={logout}><Icon name="logout"/>{profile?t("Sign out","साइन आउट"):t("Exit workspace","कार्यक्षेत्र छोड़ें")}</button>
        </div>
      </details>
    </header>
    <nav className="workspace-nav" aria-label={t("Main navigation","मुख्य मेनू")}>
      {tabs.slice(0,2).map(item=>navLink(item))}
      <button type="button" className="tool-nav-button phase-mobile-add" onClick={openAdd} aria-haspopup="dialog"><Icon name="plus"/>{t("Add","जोड़ें")}</button>
      {navLink(tabs[2])}
      {navLink(tabs[3],"phase-desktop-nav")}
      {navLink(tabs[4],"phase-desktop-nav")}
      <div className="phase-nav-manage phase-nav-secondary">
        <p className="phase-nav-heading">{t("Manage","प्रबंधित करें")}</p>
        {tabs.slice(5,10).map(item=>navLink(item))}
        <p className="phase-nav-heading">{t("Money tools","पैसे के टूल")}</p>
        {tabs.slice(10).map(item=>navLink(item))}
        <button type="button" className="tool-nav-button" aria-label={t("Splits","बँटवारे")} title={t("Splits","बँटवारे")} aria-haspopup="dialog" onClick={()=>launchTool("split")}><Icon name="split"/><span>{t("Splits","बँटवारे")}</span></button>
      </div>
      <div className="rail-actions">
        <button className="tool-nav-button phase-rail-toggle" type="button" aria-expanded={!compact} aria-label={compact?t("Expand navigation","मेनू खोलें"):t("Collapse navigation","मेनू छोटा करें")} onClick={()=>setCompact(value=>!value)}><Icon name="rail"/>{!compact&&t("Collapse","छोटा करें")}</button>
        <button className="tool-nav-button" type="button" title={t("Help","सहायता")} aria-label={t("Help","सहायता")} onClick={()=>launchTool("help")}><Icon name="info"/>{!compact&&t("Help","सहायता")}</button>
      </div>
      <button type="button" className="tool-nav-button tools-trigger" aria-haspopup="dialog" onClick={()=>launchTool("tools")}><Icon name="dashboard"/>{t("More","और")}</button>
    </nav>
    </aside>
    <main className="workspace-main" id="workspace-content" tabIndex={-1}>
    <div className="phase-toolbar">
      {sample&&<div className="phase-sample"><strong>{t("Sample data","नमूना डेटा")}</strong><a href="/app?account=register">{t("Create my account","अपना खाता बनाएँ")}</a></div>}
      <div className="phase-toolbar-actions">
            <div className="home-quick-capture">
          {[
            ["voice","mic",t("Voice","आवाज़"),"V"],
            ["receipt","scan",t("Receipt","रसीद"),"R"],
            ["manual","plus",t("Manual","मैन्युअल"),"N"],
          ].map(([method,icon,label,shortcut])=><button key={method} type="button" data-shortcut={"capture-"+method} aria-keyshortcuts={shortcut}
            aria-haspopup={method==="manual"?"dialog":undefined} onClick={()=>method==="manual"?openCapture(method):location.hash=method}><Icon name={icon} size={16}/>{label}</button>)}
        </div>
        <button type="button" id="workspace-search" onClick={()=>launchTool("search")} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"><Icon name="search"/>{t("Search","खोजें")}<kbd aria-hidden="true">Ctrl K</kbd></button>
        <button type="button" className="assistant-launcher" onClick={openAssistant} aria-haspopup="dialog"><Icon name="spark"/>{t("Ask Sarvam","Sarvam से पूछें")}</button>
        {tab!=="voice"&&<FeatureHelp key={tab} feature={tab} t={t}/>}
      </div>
    </div>
    {error&&<div className="error" role="alert">{error}<button aria-label="Dismiss message" onClick={()=>setError("")}>×</button></div>}
    {tab==="dashboard"&&<Home data={{...spending,overview}} t={t} hi={hi} hasBudget={hasBudget} openBudget={openBudget} onExpense={openExpense} onIncome={openIncome} splits={data?.splits||[]} savingsHistory={data?.savingsHistory||[]} queue={<ReviewQueue {...queueProps} preview/>}/>}
    {tab==="voice"&&<QuickLog catalog={catalog} inline initialDraft={{method:"voice"}} entries={ledger.entries} openReceipt={()=>{location.hash="receipt";}}
      openSplit={splitFromExpense} t={t} hi={hi} close={()=>{location.hash="activity";}} save={saveMovements} mode={mode} openAccess={openAccess}/>}
    {tab==="receipt"&&<div className="phase-stack"><div className="workspace-heading"><h1>{t("Receipt","रसीद")}</h1><a href="#voice">{t("Use voice","आवाज़ का इस्तेमाल करें")}</a></div>
      <UniversalInput initialMode="file" t={t} mode={mode} onRoute={routeIntake} openAccess={openAccess}/></div>}
    {tab==="activity"&&<Activity data={{...spending,overview}} t={t} hi={hi} openLog={openLog} onExpense={openExpense} onIncome={openIncome} filter={filter}/>}
    {tab==="inbox"&&<><div className="workspace-heading"><h1>{t("Inbox","इनबॉक्स")}</h1></div><InboxView queue={queueProps} bills={overview.bills} entries={ledger.entries} openExpense={openExpense} t={t}/></>}
    {tab==="insights"&&<Insights data={{...spending,overview}} t={t} hi={hi} hasBudget={hasBudget} openBudget={openBudget} openLog={openLog} onIncome={openIncome} openBriefing={openBriefing}/>}
    {tab==="budgets"&&<Budgets summary={spending.summary} bills={overview.bills} t={t} hi={hi} hasBudget={hasBudget} openBudget={openBudget} openGoals={()=>launchTool("goals")} onCategory={openCategory} onBills={openBills}/>}
    {tab==="recurring"&&<><div className="workspace-heading"><h1>{t("Recurring","नियमित भुगतान")}</h1><button onClick={()=>openBills()}>{t("Manage bills","बिल प्रबंधित करें")}</button></div>
      <RecurringList {...queueProps} bills={overview.bills}/></>}
    {tab==="sharing"&&<div className="phase-stack">{profile||!sample?<SharedLedger workspaceUser={profile} t={t}/>:<a href="/app?account=signin">{t("Sign in to share bills","बिल साझा करने के लिए प्रवेश करें")}</a>}<details><summary>{t("Device-only groups and personal splits","इस डिवाइस के समूह और निजी बँटवारे")}</summary><SharingGroups groups={overview.groups||[]} saveGroups={update=>updateOverview("groups",items=>update(items||[]))} entries={ledger.entries} splits={data.splits||[]} updateSplits={updateSplits} mode={mode} locale={queueProps.locale} t={t}/></details></div>}
    {tab==="categories"&&<CategoryManager catalog={catalog} expenses={spending.state.entries} income={overview.income} save={update=>updateOverview("catalog",items=>update(items||initialCatalog))} t={t}/>}
    {tab==="merchants"&&<LedgerDirectory type={tab} entries={spending.state.entries} month={month} t={t} hi={hi}/>}
    {tab==="import"&&<div className="phase-stack"><h1>{t("Import","आयात")}</h1><LedgerImport expenses={spending.state.entries} income={overview.income} save={saveMovements} t={t}/><section className="card"><p>{t("Review a bank message, receipt or payment screenshot.","बैंक संदेश, रसीद या भुगतान की तस्वीर जाँचें।")}</p><button onClick={()=>launchTool("intake")}>{t("Open Universal input","सभी इनपुट खोलें")}</button></section></div>}
    {tab==="settings"&&<WorkspaceSettings data={data} section={settingsSection} openShortcuts={()=>launchTool("help")} profile={profile} logout={logout} t={t} mode={mode} sample={sample} theme={theme} toggleTheme={toggleTheme} openAccess={openAccess} hi={hi} toggleLanguage={()=>preference(!hi,personality)} switchView={switchView}/>}
    {tab==="checks"&&<><div className="workspace-heading"><h1>{t("Purchase checks","खरीद की जाँच")}</h1></div><ToolsLauncher items={["xray","buy-smart","savings","goals"].map(id=>tools.find(tool=>tool.id===id))} openPanel={launchTool} t={t}/></>}
    {panel&&!budget&&<WorkspacePanel title={panelTitle} description={tools.find(tool=>tool.id===panel.kind)?.description} view={panel.kind} close={closePanel} openTools={isTool(panel.kind) ? ()=>launchTool("tools") : undefined} t={t}>
      {["tools","search"].includes(panel.kind)&&<WorkspaceDirectory key={panel.kind} t={t} searchable={panel.kind==="search"} rows={[...ledger.entries,...overview.income.map(row=>({...row,income:true}))]}
        openTool={launchTool} openCapture={openCapture} cases={data.savingsHistory||[]} goTo={id=>{if(tab===id)closePanel();else {setPanel(null);location.replace("#"+id);}}}
        openRecord={row=>setPanel({...panel,kind:row.income?"income":"expense",id:row.id})}/>}
      {panel.kind==="occurrence"&&<BillOccurrence key={panel.id} bill={overview.bills.find(row=>row.id===panel.id)} bills={overview.bills} entries={ledger.entries} t={t} locale={queueProps.locale} resolve={(action,entry)=>resolveBill(panel.id,action,entry)}/>}
      {panel.kind==="help"&&<div className="home-shell-links"><p>{t("Ctrl or ⌘ K opens search. V opens voice, R opens receipt and N opens manual entry.","Ctrl या ⌘ K से खोज, V से आवाज़, R से रसीद और N से मैन्युअल एंट्री खुलती है।")}</p><a href="#settings">{t("Account and local data","खाता और स्थानीय डेटा")}</a><a href="#dashboard">{t("Open this workspace on the web","वेब पर कार्यक्षेत्र खोलें")}</a></div>}
      {panel.kind==="add"&&<div className="capture-choices">
        <p>{t("Choose how to start. Check the entry before it goes into Activity.","शुरू करने का तरीका चुनें। लेनदेन में जोड़ने से पहले एंट्री जाँचें।")}</p>
        {[
          ["mic",t("Voice expense","आवाज़ से खर्च"),t("Speak a purchase in your own words","अपने शब्दों में खर्च बताएँ"),()=>openCapture("voice")],
          ["spark",t("Describe an expense","खर्च के बारे में लिखें"),t("Turn a short description into a draft","छोटे विवरण से ड्राफ़्ट बनाएँ"),()=>{closePanel();setLog({method:"text"});}],
          ["scan",t("Receipt or bill","रसीद या बिल"),t("Choose an image or PDF to review","जाँचने के लिए तस्वीर या PDF चुनें"),()=>openCapture("receipt")],
          ["chat",t("Paste bank SMS","बैंक SMS पेस्ट करें"),t("Review details from a UPI or bank alert","UPI या बैंक संदेश की जानकारी जाँचें"),()=>{closePanel();setLog({method:"sms"});}],
          ["plus",t("Manual expense","खर्च खुद दर्ज करें"),t("Enter the merchant, amount and category","व्यापारी, राशि और श्रेणी दर्ज करें"),()=>openCapture("manual")],
          ["wallet",t("Log income","आय जोड़ें"),t("Record money you received","मिली हुई राशि दर्ज करें"),()=>setPanel({...panel,kind:"income"})],
          ["adjust",t("Universal input","सभी तरह के इनपुट"),t("Start with a link, payment screenshot or request","लिंक, भुगतान की तस्वीर या अनुरोध से शुरू करें"),()=>launchTool("intake")],
        ].map(([icon,label,description,action])=><button key={icon} type="button" onClick={action}>
          <span className="capture-choice-icon"><Icon name={icon}/></span><span><strong>{label}</strong><small>{description}</small></span><Icon name="arrow" size={15}/>
        </button>)}
      </div>}
      {panel.kind==="buy-smart"&&<BuySmart initialLink={panel.link} t={t} mode={mode} openAccess={()=>{closePanel();openAccess();}}/>}
      {panel.kind==="intake"&&<UniversalInput initialMode={panel.inputMode} t={t} mode={mode} onRoute={routeIntake} openAccess={()=>{closePanel();openAccess();}}/>}
      {panel.kind==="split"&&<Split initialDraft={panel.draft} key={panel.id||"split"} entries={data.state.entries} initialExpense={panel.id} splits={data.splits||[]} updateSplits={updateSplits} mode={mode} locale={hi?"hi-IN":"en-IN"} t={t}/>}
      {panel.kind==="xray"&&<Xray initialDraft={panel.draft} openAccess={()=>{closePanel();openAccess();}} key={String(Boolean(panel.replay))} initialReplay={panel.replay} locale={hi?"hi-IN":"en-IN"} target={contentLanguage} t={t} saveHistory={sample ? null : entry=>updateSavingsHistory(records=>recordSavingsCase(records,entry))} record={(id,value)=>mutate(st=>({...st,savings:{...st.savings,[id]:value}}))}
        onReviewedReceipt={draft=>{closePanel();setLog({...draft,method:"manual",source:"receipt"});}}/>}
      {panel.kind==="savings"&&<SavingsHistory records={data.savingsHistory||[]} t={t} openGoals={()=>launchTool("goals")}
        remove={id=>updateSavingsHistory(records=>records.filter(row=>row.id!==id))}/>}
      {panel.kind==="goals"&&<SavingsGoals state={data.savingsGoals} records={data.savingsHistory||[]} update={updateSavingsGoals}
        openHistory={()=>launchTool("savings")} t={t}/>}
      {panel.kind==="keep-sync"&&<KeepSyncPanel data={data} t={t} openAssistant={()=>openAssistant()}/>}
      {panel.kind==="assistant"&&<Assistant items={conversation} appendTurn={appendTurn} decideTurn={decideTurn} switchChat={switchChat} threads={chat.threads} data={data} profile={profile} chatFiles={chatFiles} setChatFiles={setChatFiles} attachment={attachment} pending={proposals} personality={personality} language={hi?"hi-IN":"en-IN"} target={contentLanguage} snapshot={assistantSnapshot} summary={spending.summary} hasBudget={hasBudget} autoBrief={panel.autoBrief} subject={panel.subject}
        onPersonality={next=>preference(hi,next)} mode={mode} openAccess={()=>{closePanel();openAccess();}} t={t}
        />}
      {selectedExpense&&<ExpenseDetail catalog={catalog} key={selectedExpense.id} row={selectedExpense} hi={hi} t={t} save={saveExpense} openAssistant={askAboutExpense} openSplit={splitFromExpense}/>}
      {(panel.kind==="income"||panel.kind==="bills")&&<OverviewRecords key={panel.kind} kind={panel.kind} initialAmount={panel.draft?.amount} records={overview[panel.kind]} initialId={panel.id} t={t} locale={hi?"hi-IN":"en-IN"} save={update=>updateOverview(panel.kind,update)}/>}
      {selectedCategory&&<div className="expense-overview"><h3>{hi?hiCategories[categories.indexOf(selectedCategory.name)]:selectedCategory.name}</h3>
        <p>{money(selectedCategory.spent)} {t("spent of","खर्च, कुल")} {money(selectedCategory.budget)} {t("budgeted","बजट में")}</p>
        <button onClick={()=>askAboutCategory(selectedCategory.name)}><Icon name="spark"/>{t("Ask about this category","इस श्रेणी के बारे में पूछें")}</button>
      </div>}
      {panel.kind==="review"&&<BudgetReview proposal={panel.proposal} resolve={async (proposal,status)=>{
        await resolveProposal(proposal,status);
        setPanel(currentPanel=>currentPanel===panel?null:currentPanel);
      }} t={t}/>}
    </WorkspacePanel>}
    {log&&<QuickLog catalog={catalog} initialDraft={log} entries={ledger.entries} openReceipt={()=>{setLog(false);launchTool("intake",{inputMode:"file"});}}
      openSplit={splitFromExpense} hi={hi} t={t} close={()=>setLog(false)}
      save={saveMovements} mode={mode} openAccess={openAccess}/>}
    {budget&&<BudgetSetup limits={budget.limits} hi={hi} t={t} save={saveBudget} close={()=>setBudget(null)} skip={budget.onboarding?deferBudget:null}/>}
    </main></div>;
}

function InboxView({queue,bills,entries,openExpense,t}){
  const [view,setView]=useState("review");
  const updates=[
    ...bills.filter(row=>row.paid||row.resolution).map(row=>({id:row.id,label:row.name,detail:row.resolution||"paid",date:row.date,open:()=>queue.onBills(row.id)})),
    ...entries.filter(row=>row.captureSource||row.source==="csv").map(row=>({id:row.id,label:row.merchant,detail:row.captureSource||"CSV",date:row.date,open:()=>openExpense(row.id)})),
  ].sort((a,b)=>b.date.localeCompare(a.date));
  return <div className="phase-stack"><div className="management-controls"><div className="segments">{[["review",t("To review","जाँचें")],["updates",t("Updates","अपडेट")]].map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</div></div>
    {view==="review"?<ReviewQueue {...queue}/>:<section className="card"><h2>{t("Recorded activity","दर्ज गतिविधि")}</h2>{updates.map(row=><button className="group-row" key={row.id} onClick={row.open}><span>{row.label}<small>{row.date} · {row.detail}</small></span><Icon name="arrow"/></button>)}{!updates.length&&<p>{t("Reviewed payments and saved captures will appear here.","जाँचे हुए भुगतान और सहेजी एंट्री यहाँ दिखेंगी।")}</p>}</section>}</div>;
}

function RecurringList({bills,t,today,...actions}) {
  const [kind,setKind]=useState("all");
  const groups=new Map();
  const titles=[t("Due now","अभी देय"),t("Next seven days","अगले सात दिन"),t("Later","बाद में"),t("Reviewed","जाँचे गए")];
  for(const bill of [...bills].sort((a,b)=>a.date.localeCompare(b.date))){
    if(kind!=="all"&&(bill.kind||"bill")!==kind)continue;
    const title=titles[bill.paid||bill.resolution?3:bill.date<=today?0:bill.date<=addDays(today,7)?1:2];
    if(!groups.has(title)) groups.set(title,[]);
    groups.get(title).push(bill);
  }
  if(!bills.length) return <p>{t("Add your first bill in Manage bills.","बिल प्रबंधित करें में पहला बिल जोड़ें।")}</p>;
  return <div className="phase-stack"><div className="management-controls"><div className="segments">{[["all",t("All","सभी")],["bill",t("Bills","बिल")],["trial",t("Trials","ट्रायल")]].map(([id,label])=><button key={id} aria-pressed={kind===id} onClick={()=>setKind(id)}>{label}</button>)}</div></div>{!groups.size&&<p>{t("No matching payments.","कोई भुगतान नहीं मिला।")}</p>}{titles.filter(title=>groups.has(title)).map((title,index)=><ReviewQueue {...actions} t={t} today={today} key={title} title={title} headingId={"recurring-group-"+index} proposals={[]} bills={groups.get(title)}/>)}</div>;
}

function WorkspaceDirectory({t,searchable,rows,openTool,openCapture,cases,goTo,openRecord}) {
  const [query,setQuery]=useState("");
  const normalize=value=>value.normalize("NFKD").replace(/\p{Diacritic}/gu,"").toLocaleLowerCase().trim();
  const needle=normalize(query);
  const matches=(...labels)=>labels.some(label=>normalize(label||"").includes(needle));
  const pages=tabs.filter(([,en,hindi])=>matches(en,hindi));
  const directoryTools=[...tools,{id:"briefing",icon:"play",label:["Daily briefing","दैनिक सार"]}]
    .filter(({label})=>matches(...label));
  const records=needle?rows.filter(row=>matches(row.merchant,row.name,row.note,row.category,row.categoryLabel)).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12):[];
  const captureActions=[["voice","mic","Voice","आवाज़"],["receipt","scan","Receipt","रसीद"],["manual","plus","Manual","मैन्युअल"]].filter(([, ,en,hindi])=>matches(en,hindi));
  const caseMatches=needle?cases.filter(row=>matches(row.merchant,row.title,row.label)).slice(0,5):[];
  function move(event) {
    if(!searchable||!["ArrowDown","ArrowUp","Enter"].includes(event.key)) return;
    const results=[...event.currentTarget.querySelectorAll("section a, section button")];
    const index=results.indexOf(document.activeElement);
    if(!results.length) return;
    if(event.key==="Enter") {
      if(index===-1) {event.preventDefault();results[0].click();}
      return;
    }
    event.preventDefault();
    if(index===0&&event.key==="ArrowUp") event.currentTarget.querySelector("input")?.focus();
    else results[index<0?(event.key==="ArrowDown"?0:results.length-1):Math.min(results.length-1,index+(event.key==="ArrowDown"?1:-1))]?.focus();
  }
  return <div className="phase-directory" onKeyDown={move}>
    {searchable&&<label>{t("Find a page, tool or transaction","पेज, टूल या लेनदेन खोजें")}<input name="workspace-query" type="search" value={query} autoComplete="off" onChange={event=>setQuery(event.target.value)}/></label>}
    {!pages.length&&!directoryTools.length&&!records.length&&!captureActions.length&&!caseMatches.length&&<p role="status">{t("No matches. Try another search.","कुछ नहीं मिला। दूसरा शब्द खोजें।")}</p>}
    {searchable&&!!captureActions.length&&<section><h3>{t("Capture","इनपुट")}</h3><div className="phase-entry-grid">{captureActions.map(([method,icon,en,hindi])=><button key={method} type="button" onClick={()=>openCapture(method)}><Icon name={icon}/>{t(en,hindi)}</button>)}</div></section>}
    {!!caseMatches.length&&<section><h3>{t("Purchase cases","खरीद के मामले")}</h3><div className="phase-entry-grid">{caseMatches.map((row,index)=><button key={row.id||index} type="button" onClick={()=>openTool("savings")}>{row.merchant||row.title||row.label}</button>)}</div></section>}
    {!!pages.length&&<section><h3>{t("Pages","पेज")}</h3><div className="phase-entry-grid">{pages.map(([id,en,hindi,icon])=><a key={id} href={"#"+id} onClick={event=>{if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();goTo(id);}}}><Icon name={icon}/>{t(en,hindi)}</a>)}</div></section>}
    {!!directoryTools.length&&<section><h3>{t("Tools","टूल्स")}</h3><div className="phase-entry-grid">{directoryTools.map(({id,icon,label})=><button key={id} type="button" onClick={()=>openTool(id)}><Icon name={icon}/>{t(...label)}</button>)}</div></section>}
    {!!records.length&&<section><h3>{t("Transactions","लेनदेन")}</h3><div className="phase-entry-grid">{records.map(row=><button key={row.id} type="button" onClick={()=>openRecord(row)}><span>{row.merchant||row.name} <small><time dateTime={row.date}>{row.date}</time></small></span><b>{money(row.amount_paise)}</b></button>)}</div></section>}
  </div>;
}
