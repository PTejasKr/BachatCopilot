"use client";

import {useEffect,useRef,useState} from "react";
import {Icon,money,decimal,colors,categories,categoryIcons,hiCategories} from "./ui";
import {BudgetChange} from "./budget-review";
import BudgetOverview from "../components/ui/budget-overview";
import {BudgetCards,MoneyFlow,UpcomingBills} from "../components/ui/sixpence-panels";
import MoneyRiver from "../components/ui/money-river";
import {addDays,cashFlow} from "./overview-data";

import {categoryOf} from "./workspace-catalog";
import {homeFigures} from "./home-state.mjs";

export {Trend} from "../components/ui/budget-overview";

const overviewColors=["#f6d653","#2c6be7","#a9eb46","#afa2e4","#fb6c2b","#fa9fa4","#a4a4a4"];

function ExpenseRows({rows,hi,onExpense,onIncome,grouped=false,selection,onSelect}) {
  return rows.map(row=>{
    const index=categories.indexOf(row.category);
    const detail=<button type="button" className={`transaction expense-row${row.income?" income-row":""}`} key={row.id} onClick={()=>row.income?onIncome(row.id):onExpense(row.id)} aria-haspopup="dialog">
      <span className="txicon" style={{"--transaction-color":row.income?"#a9eb46":overviewColors[index]}}><Icon name={row.income?"user":categoryIcons[index]}/></span>
      <span><strong>{row.merchant||row.name}</strong><small>{row.categoryLabel||(row.income?(hi?"आय":"Income"):hi?hiCategories[index]:row.category)}{row.gross_paise!==undefined&&(hi?" · अपना हिस्सा":" · Your share")}{row.note&&" · "+row.note}</small></span>
      {!grouped&&<time dateTime={row.date}>{new Date(row.date+"T12:00:00").toLocaleDateString(hi?"hi-IN":"en-IN",{day:"numeric",month:"short"})}</time>}
      <b>{row.income?"+":"−"}{money(row.amount_paise)}</b>
      <Icon name="arrow" size={14}/>
    </button>;
    if(!selection) return detail;
    return <div className="activity-select-row" key={row.id}><input type="checkbox" checked={selection.has(row.id)}
      aria-label={`${hi?"चुनें":"Select"} ${row.merchant||row.name}, ${money(row.amount_paise)}`} onChange={()=>onSelect(row.id)}/>{detail}</div>;
  });
}

function CategoryRows({rows,hi,t,onCategory,overview=false,hasBudget=true}) {
  return rows.map(row=>{
    const index=categories.indexOf(row.name);
    const label=hi ? hiCategories[index] : row.name;
    return <button type="button" className="budget-row category-row" key={row.name} onClick={()=>onCategory(row.name)} aria-haspopup="dialog">
      {overview ? <span className="category-dot" style={{background:overviewColors[index]}} aria-hidden="true"/> : <span className="txicon" style={{color:colors[index]}}><Icon name={categoryIcons[index]}/></span>}
      <span className="budget-row-name"><strong>{label}</strong>
        {!overview&&<span className="budget-track" aria-hidden="true"><span style={{width:Math.min(100,row.percent)+"%",background:colors[index]}}/></span>}
      </span>
      <span className="budget-row-amount"><strong>{money(row.spent)}</strong>{hasBudget&&<small>{t("of","/")} {money(row.budget)}</small>}</span>
      <Icon name="arrow" size={14}/>
    </button>;
  });
}

export function ReviewQueue({proposals,bills,busy,t,onReview,onDismiss,onBills,today,locale,preview=false,title,headingId="home-review-title"}) {
  const shownBills=preview?bills.slice(0,3):bills;
  const shownProposals=preview?proposals.slice(0,Math.max(0,3-shownBills.length)):proposals;
  const count=bills.length+proposals.length;
  return <section className="card needs-review" aria-labelledby={headingId}>
    <div className="section-title"><h2 id={headingId}>{title||t("Needs attention","ध्यान दें")}{count>0&&<small className="home-attention-count"> {count}</small>}</h2>{preview&&<a href="#inbox">{t("Open Inbox","इनबॉक्स खोलें")}</a>}</div>
    {!count&&<p>{t("You’re all caught up.","अभी कोई काम बाकी नहीं है।")}</p>}
    {shownBills.map(bill=>{
      const date=new Date(bill.date+"T12:00:00").toLocaleDateString(locale,{day:"numeric",month:"short"});
      const reason=bill.resolution||bill.paid?t("Reviewed","जाँचा गया"):bill.kind==="trial"?t("Trial ends","ट्रायल समाप्ति"):bill.date===today?t("Due today","आज देय"):bill.date<today?t("Overdue","समय निकल गया"):t("Upcoming","आगामी");
      return <div key={bill.id} className="home-bill-row">
        <button type="button" className="attention-bill" onClick={()=>onBills(bill.id)} aria-haspopup="dialog">
          <Icon name="calendar"/><span><strong>{bill.name}</strong><small>{reason} · {date}</small></span>
          <b>{money(bill.amount_paise)}</b><Icon name="arrow" size={15}/>
        </button>
      </div>;
    })}
    {shownProposals.map(proposal=><article className="review-item" key={proposal.id}>
      <div><h3>{proposal.sample?t("Sample budget suggestion","नमूना बजट सुझाव"):t("Assistant budget proposal","सहायक का बजट प्रस्ताव")}</h3><BudgetChange proposal={proposal} t={t}/></div>
      <div className="review-actions"><button disabled={busy} onClick={()=>onReview(proposal)} aria-haspopup="dialog">{t("Review","जाँचें")}</button><button disabled={busy} onClick={()=>onDismiss(proposal)}>{t("Dismiss","हटाएँ")}</button></div>
    </article>)}
  </section>;
}

function latest(rows) {
  return rows.slice().reverse().sort((a,b)=>b.date.localeCompare(a.date));
}

function DailySpending({summary,locale,t}) {
  const [selected,setSelected]=useState(null);
  const day=Math.min(selected||summary.day,summary.day);
  const values=Array.from({length:summary.day},(_,index)=>summary.daily[index+1]-summary.daily[index]);
  const peak=Math.max(1,...values);
  const dateFor=value=>summary.month+"-"+String(value).padStart(2,"0");
  const dateLabel=value=>new Date(dateFor(value)+"T12:00:00").toLocaleDateString(locale,{month:"short",day:"numeric"});
  return <div className="daily-spending">
    <div className="daily-spending-bars" aria-hidden="true">{values.map((amount,index)=><i key={index} data-selected={index+1===day||undefined} style={{height:Math.max(4,amount/peak*100)+"%"}}/>)}</div>
    <footer><select aria-label={t("Daily spending","दैनिक खर्च")} value={day} onChange={event=>setSelected(Number(event.target.value))}>
      {values.map((_,index)=><option key={index} value={index+1}>{dateLabel(index+1)}</option>)}
    </select><a href={`#activity?day=${dateFor(day)}&type=expense`} aria-label={dateLabel(day)+" · "+money(values[day-1])+" · "+t("View expenses","खर्च देखें")}>{money(values[day-1])} <Icon name="arrow" size={14}/></a></footer>
  </div>;
}

export default function Home({data,t,hi,hasBudget,openBudget,onExpense,onIncome,queue}) {
  const {state,summary:s,overview}=data;
  const today=`${s.month}-${String(s.day).padStart(2,"0")}`;
  const date=new Date(today+"T12:00:00");
  const locale=hi?"hi-IN":"en-IN";
  const figures=homeFigures(state.entries,overview.income,today,s.days);
  const hour=Number(new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"numeric",hourCycle:"h23"}).format(new Date()));
  const greeting=hour<12?t("Good morning","सुप्रभात"):hour<17?t("Good afternoon","नमस्कार"):t("Good evening","शुभ संध्या");
  const recent=latest([...state.entries,...overview.income.map(row=>({...row,income:true}))].filter(row=>row.date<=today)).slice(0,6);
  const sorted=s.categories.filter(row=>row.spent>0).sort((a,b)=>b.spent-a.spent);
  const categoryRows=sorted.slice(0,5).map(row=>{
    const index=categories.indexOf(row.name);
    return {...row,label:hi?hiCategories[index]:row.name,color:overviewColors[index],icon:categoryIcons[index],keys:[row.name]};
  });
  if(sorted.length>5) categoryRows.push({name:"other",label:t("Other","अन्य"),color:"#9eaaa2",icon:"dashboard",keys:sorted.slice(5).map(row=>row.name),spent:sorted.slice(5).reduce((sum,row)=>sum+row.spent,0)});
  const categoryLink=row=>"#activity?"+new URLSearchParams({category:row.keys.join("|"),month:s.month});
  const ratio=figures.income?Math.round(s.spent/figures.income*100):0;
  const delta=figures.usual===null?null:s.spent-figures.usual;
  let rotation=0;
  return <div className="phase-home">
    <header className="workspace-heading phase-page-heading">
      <div><h1>{greeting}</h1><time dateTime={today}>{date.toLocaleDateString(locale,{weekday:"long",day:"numeric",month:"long"})}</time></div>
    </header>
    <div className="phase-home-grid">
      <section className="phase-summary" aria-labelledby="month-spending">
        <div className="phase-summary-head">
          <h2 id="month-spending">{t("Spent this month","इस महीने का खर्च")}</h2>
          <a className="home-today" href={`#activity?day=${today}`}>{t("Today","आज")} <b>{money(figures.todaySpent)}</b> · {figures.todayCount} {t(figures.todayCount===1?"entry":"entries","एंट्री")}</a>
        </div>
        <a className="phase-total" aria-label={t(`${money(s.spent)} spent this month, open Activity`,`इस महीने ${money(s.spent)} खर्च, लेनदेन खोलें`)} href={`#activity?month=${s.month}&type=expense`}>{money(s.spent)}</a>
        <DailySpending summary={s} locale={locale} t={t}/>
        {delta!==null&&<p className="home-comparison">{delta===0?t("In line with usual spending by now","अब तक का खर्च सामान्य है"):<><strong>{money(Math.abs(delta))}</strong> {delta>0?t("more than usual by now","सामान्य से अधिक"):t("less than usual by now","सामान्य से कम")}</>}<small>{t("Same point in the previous three months","पिछले तीन महीनों में इसी दिन तक")}</small></p>}
        {figures.income>0&&<div className="home-income">
          <div className="home-income-label"><strong>{money(figures.income)} {t("received","आय")}</strong><span>{ratio}% {t("spent","खर्च")}</span></div>
          <div className="phase-budget-meter" aria-hidden="true"><span style={{width:Math.min(100,ratio)+"%"}}/>{figures.usual!==null&&<i style={{left:`clamp(2px,${Math.min(100,figures.usual/figures.income*100)}%,calc(100% - 2px))`}}/>}</div>
          <p><strong>{money(Math.abs(figures.income-s.spent))}</strong> {s.spent>figures.income?t("above income","आय से अधिक"):t("income left","शेष आय")}{s.spent<=figures.income&&` · ${money(Math.floor((figures.income-s.spent)/figures.daysIncludingToday))} ${t("per day","प्रतिदिन")}`}</p>
        </div>}
        <div className="phase-summary-foot">
          {hasBudget?<a href="#budgets"><strong data-over={s.left<0||undefined}>{money(Math.abs(s.left))} {s.left<0?t("over budget","बजट से अधिक"):t("left in budget","बजट में शेष")}</strong><small>{t("Monthly budget","मासिक बजट")} · {money(s.budget)}</small></a>
            :<button onClick={openBudget}>{t("Set a monthly budget","मासिक बजट तय करें")}</button>}
          <span>{figures.daysIncludingToday===1?t("Last day of the month","महीने का अंतिम दिन"):t(`${figures.daysIncludingToday-1} days after today`,`आज के बाद ${figures.daysIncludingToday-1} दिन`)}</span>
        </div>
      </section>
      <div className="phase-attention">{queue}</div>
      <section className="card phase-categories">
        <div className="section-title"><h2>{t("Spending by category","श्रेणी के अनुसार खर्च")}</h2><a href="#insights">{t("Insights","विश्लेषण")}</a></div>
        {!!categoryRows.length&&<div className="home-ring">
          <svg viewBox="0 0 120 120" aria-label={t("Category spending chart","श्रेणी खर्च चार्ट")}>
            {categoryRows.map(row=>{
              const start=rotation;
              const size=row.spent/s.spent*100;
              rotation+=size;
              return <a key={row.name} href={categoryLink(row)} aria-label={row.label+" "+money(row.spent)}><circle cx="60" cy="60" r="50" pathLength="100" fill="none" stroke={row.color} strokeWidth="9"
                strokeDasharray={`${Math.max(.05,size-.8)} ${100-Math.max(.05,size-.8)}`} strokeDashoffset={-start} transform="rotate(-90 60 60)"/></a>;
            })}
          </svg>
          <div aria-hidden="true"><small>{t("Spent","खर्च")}</small><strong>{money(s.spent)}</strong></div>
        </div>}
        {categoryRows.length?<ul>{categoryRows.map(row=><li key={row.name}><a href={categoryLink(row)}>
            <span className="phase-category-icon" style={{"--category-color":row.color}}><Icon name={row.icon}/></span>
            <span className="phase-category-label"><strong>{row.label}</strong><span className="phase-category-bar" aria-hidden="true"><i style={{width:row.spent/s.spent*100+"%",background:row.color}}/></span></span>
            <b>{money(row.spent)}</b>
          </a></li>)}</ul>:<p>{t("Category spending appears after you log an expense.","खर्च दर्ज करने पर श्रेणी का खर्च यहाँ दिखेगा।")}</p>}
        {state.entries.some(row=>row.gross_paise!==undefined)&&<p>{t("Linked splits count your share. Settling a share leaves spending unchanged.","जुड़े बँटवारे में अपना हिस्सा गिना जाता है। हिस्सा चुकाने पर खर्च नहीं बदलता।")}</p>}
      </section>
      <section className="card overview-recent phase-recent">
        <div className="section-title"><h2>{t("Recent activity","हाल के लेनदेन")}</h2><a href="#activity">{t("View activity","लेनदेन देखें")}</a></div>
        {recent.length?[...groupRows(recent,row=>row.date)].map(([day,rows])=><section className="activity-day" key={day}><h3>{day===today?t("Today","आज"):day===addDays(today,-1)?t("Yesterday","कल"):new Date(day+"T12:00:00").toLocaleDateString(locale,{day:"numeric",month:"short"})}</h3><ExpenseRows rows={rows} hi={hi} onExpense={onExpense} onIncome={onIncome} grouped/></section>):<p>{t("Your logged income and expenses will appear here.","दर्ज आय और खर्च यहाँ दिखेंगे।")}</p>}
      </section>
    </div>
  </div>;
}

export function Insights({data,t,hi,hasBudget,openBudget,openLog,onIncome,openBriefing}) {
  const [riverOpen,setRiverOpen]=useState(false);
  const riverTrigger=useRef(null);
  const riverTitle=useRef(null);
  useEffect(()=>{
    if(riverOpen) riverTitle.current?.focus();
  },[riverOpen]);
  const {state,summary,overview}=data;
  const today=`${summary.month}-${String(summary.day).padStart(2,"0")}`;
  const locale=hi?"hi-IN":"en-IN";
  const month=new Date(today+"T12:00:00").toLocaleDateString(locale,{month:"long"});
  const merchants=new Map();
  for(const row of state.entries.filter(row=>row.date.startsWith(summary.month)&&row.date<=today)) merchants.set(row.merchant,(merchants.get(row.merchant)||0)+row.amount_paise);
  const flow=cashFlow({entries:state.entries,...overview,today,locale});
  return <div className="phase-stack">
    <div className="workspace-heading"><h1>{t("Insights","विश्लेषण")}</h1><button onClick={openBriefing} aria-haspopup="dialog"><Icon name="play"/>{t("Play daily briefing","दैनिक सार सुनें")}</button></div>
    <BudgetOverview summary={summary} hasBudget={hasBudget} month={month} t={t} openBudget={openBudget} openLog={openLog}/>
    <MoneyFlow months={flow} t={t} onIncome={onIncome} riverOpen={riverOpen} riverTrigger={riverTrigger} onRiver={()=>setRiverOpen(value=>!value)}/>
    {!!merchants.size&&<section className="card"><h2>{t("Top merchants this month","इस महीने के प्रमुख व्यापारी")}</h2>{[...merchants].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([name,amount])=><a key={name} className="group-row" href={"#activity?"+new URLSearchParams({merchant:name,month:summary.month})}><span>{name}</span><b>{money(amount)}</b><Icon name="arrow"/></a>)}</section>}
    <div id="overview-money-river" hidden={!riverOpen}>
      {riverOpen&&<MoneyRiver entries={state.entries} income={overview.income} history={overview.history} today={today} t={t} locale={locale}
        close={()=>{setRiverOpen(false);riverTrigger.current?.focus();}} titleRef={riverTitle} onLogIncome={onIncome} onLogExpense={openLog}/>}
    </div>
  </div>;
}

function groupRows(rows,keyFor) {
  const groups=new Map();
  for(const row of rows) {
    const key=keyFor(row);
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return groups;
}

function exportActivity(rows) {
  function quote(value) {
    const text=String(value??"");
    return '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(text)?"'":"")+text.replaceAll('"','""')+'"';
  }
  const csv=[["Date","Type","Merchant or source","Category","Amount (INR)","Note"],
    ...rows.map(row=>[row.date,row.income?"Income":"Expense",row.merchant||row.name,row.category,decimal(row.amount_paise),row.note])]
    .map(row=>row.map(quote).join(",")).join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");
  link.href=url;
  link.download="bachatcopilot-activity.csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function Activity({data,hi,t,openLog,onExpense,onIncome,filter}) {
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const [kind,setKind]=useState("all");
  const [period,setPeriod]=useState("all");
  const [startDate,setStartDate]=useState("");
  const [endDate,setEndDate]=useState("");
  const [order,setOrder]=useState("newest");
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [selection,setSelection]=useState(null);
  const [limit,setLimit]=useState(50);
  const {state,summary}=data;
  const recurring=summary.recurring?.items||[];
  const locale=hi?"hi-IN":"en-IN";
  const today=`${summary.month}-${String(summary.day).padStart(2,"0")}`;
  const linkedCategories=filter?.categories||[];
  const selectedCategory=linkedCategories[0]||category;
  const selectedPeriod=filter?.month||period;
  const weekStart=addDays(today,-((new Date(today+"T12:00:00").getDay()+6)%7));
  function inPeriod(date){
    if(selectedPeriod==="all") return true;
    if(selectedPeriod==="week") return date>=weekStart&&date<=today;
    if(selectedPeriod==="custom") return (!startDate||date>=startDate)&&(!endDate||date<=endDate);
    return date.startsWith(selectedPeriod+"-");
  }
  const normalize=value=>String(value||"").normalize("NFC").toLocaleLowerCase(locale);
  const needle=normalize(query.trim());
  const amountQuery=/^(>=|<=|>|<|=)\s*₹?\s*(\d+(?:\.\d{1,2})?)$/.exec(needle);
  const amountRange=/^₹?(\d+(?:\.\d{1,2})?)\s*[-–]\s*₹?(\d+(?:\.\d{1,2})?)$/.exec(needle);
  function matchesQuery(row){
    if(amountQuery){
      const [,op,value]=amountQuery;
      const target=Math.round(Number(value)*100);
      return ({">":row.amount_paise>target,"<":row.amount_paise<target,">=":row.amount_paise>=target,"<=":row.amount_paise<=target,"=":row.amount_paise===target})[op];
    }
    if(amountRange) return row.amount_paise>=Math.round(Number(amountRange[1])*100)&&row.amount_paise<=Math.round(Number(amountRange[2])*100);
    return [row.merchant,row.name,row.note,row.category,row.categoryLabel,...(Array.isArray(row.tags)?row.tags:[]),hiCategories[categories.indexOf(row.category)]].some(value=>normalize(value).includes(needle));
  }
  const source=[...state.entries,...data.overview.income.map(row=>({...row,income:true}))];
  const months=[...new Set([summary.month,...source.map(row=>row.date.slice(0,7))])].sort().reverse();
  const rows=latest(source).filter(row=>
    (!filter||row.date<=today)&&(!filter?.day||row.date===filter.day)&&(!filter?.expensesOnly||!row.income)&&
    (!filter?.catalog||categoryOf(row,row.income)===filter.catalog||!row.income&&row.category===filter.catalog)&&
    (!filter?.merchant||!row.income&&row.merchant===filter.merchant)&&
    inPeriod(row.date)&&
    (!selectedCategory||!row.income&&(linkedCategories.length?linkedCategories.includes(row.category):row.category===selectedCategory))&&
    (kind==="all"||Boolean(row.income)===(kind==="income"))&&
    (!needle||matchesQuery(row))
  );
  if(order==="oldest") rows.reverse();
  const amountSorted=order==="largest"||order==="smallest";
  if(amountSorted) rows.sort((a,b)=>order==="largest"?b.amount_paise-a.amount_paise:a.amount_paise-b.amount_paise);
  const shown=rows.slice(0,limit);
  const days=groupRows(shown,row=>row.date);
  const spent=rows.reduce((total,row)=>total+(row.income?0:row.amount_paise),0);
  const received=rows.reduce((total,row)=>total+(row.income?row.amount_paise:0),0);
  const top=[...groupRows(rows.filter(row=>!row.income),row=>row.category)]
    .map(([name,entries])=>({name,spent:entries.reduce((sum,row)=>sum+row.amount_paise,0)})).sort((a,b)=>b.spent-a.spent);
  const exportRows=selection?rows.filter(row=>selection.has(row.id)):rows;
  const activeFilter=Boolean(filter||category||query||kind!=="all"||period!=="all");
  const title=linkedCategories.length>1?t("Other categories","अन्य श्रेणियाँ"):linkedCategories.length===1?(hi?hiCategories[categories.indexOf(selectedCategory)]:selectedCategory):t("Transactions","लेनदेन");

  function change(setter,value) {
    setter(value);
    setLimit(50);
    setSelection(current=>current?new Set():null);
  }
  function clearFilters(){
    setQuery("");setCategory("");setStartDate("");setEndDate("");setKind("all");setPeriod("all");setLimit(50);setSelection(null);
  }
  function toggle(id){
    setSelection(previous=>{
      const next=new Set(previous);
      if(next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return <div className="activity-ledger">
    <div className="workspace-heading phase-page-heading">
      <div><h1>{t("Activity","लेनदेन")}</h1><p role="status">{t(`${rows.length} entries`,`${rows.length} एंट्री`)} · {money(spent)} {t("spent","खर्च")}</p></div>
      <button type="button" onClick={()=>onIncome()} aria-haspopup="dialog"><Icon name="plus"/>{t("Log income","आय जोड़ें")}</button>
    </div>
    <div className="activity-layout">
      <section className="card activity-screen" aria-labelledby="activity-ledger-title">
        <div className="activity-controls">
          <label className="activity-search"><span>{t("Search transactions","लेनदेन खोजें")}</span>
            <span><Icon name="search"/><input name="activity-search" type="search" autoComplete="off" value={query} placeholder={t("Merchant, note, >500 or 20–50…","व्यापारी, नोट, >500 या 20–50…")} onChange={event=>change(setQuery,event.target.value)}/></span>
          </label>
          <button type="button" className="activity-filter-toggle" aria-expanded={filtersOpen} aria-controls="activity-filters"
            onClick={()=>setFiltersOpen(open=>!open)}><Icon name="adjust" size={16}/>{t("Filters & sort","फ़िल्टर और क्रम")}</button>
          <div className="activity-filters" id="activity-filters" data-expanded={filtersOpen}>
            <label>{t("Period","अवधि")}<select value={selectedPeriod} disabled={Boolean(filter)} onChange={event=>change(setPeriod,event.target.value)}>
              <option value="all">{t("All time","सभी समय")}</option><option value="week">{t("This week","इस सप्ताह")}</option><option value="custom">{t("Date range","तारीख सीमा")}</option>{months.map(month=><option key={month} value={month}>{new Date(month+"-01T12:00:00").toLocaleDateString(locale,{month:"short",year:"numeric"})}</option>)}
            </select></label>
            {selectedPeriod==="custom"&&<>
              <label>{t("From","शुरू")}<input type="date" value={startDate} max={endDate||undefined} onChange={event=>change(setStartDate,event.target.value)}/></label>
              <label>{t("Through","अंत")}<input type="date" value={endDate} min={startDate||undefined} onChange={event=>change(setEndDate,event.target.value)}/></label>
              {startDate&&endDate&&startDate>endDate&&<p role="alert">{t("Choose an end date on or after the start date.","अंतिम तारीख आरंभ की तारीख के बाद चुनें।")}</p>}
            </>}
            <label>{t("Type","प्रकार")}<select value={kind} disabled={Boolean(selectedCategory)} onChange={event=>change(setKind,event.target.value)}>
              <option value="all">{t("All entries","सभी एंट्री")}</option><option value="expense">{t("Expense","खर्च")}</option><option value="income">{t("Income","आय")}</option>
            </select></label>
            <label>{t("Category","श्रेणी")}<select value={selectedCategory} disabled={Boolean(filter)||kind==="income"} onChange={event=>change(setCategory,event.target.value)}>
              <option value="">{t("All categories","सभी श्रेणियाँ")}</option>{categories.map((name,index)=><option key={name} value={name}>{hi?hiCategories[index]:name}</option>)}
            </select></label>
            <label>{t("Sort","क्रम")}<select value={order} onChange={event=>setOrder(event.target.value)}>
              <option value="newest">{t("Newest first","नए पहले")}</option><option value="oldest">{t("Oldest first","पुराने पहले")}</option><option value="largest">{t("Highest amount","अधिक राशि")}</option><option value="smallest">{t("Lowest amount","कम राशि")}</option>
            </select></label>
          </div>
          <div className="activity-actions">
            <button type="button" aria-pressed={Boolean(selection)} onClick={()=>setSelection(selection?null:new Set())}>{selection?t("Done selecting","चयन पूरा"):t("Select entries","एंट्री चुनें")}</button>
            {selection&&rows.length>0&&<button type="button" onClick={()=>setSelection(exportRows.length===rows.length?new Set():new Set(rows.map(row=>row.id)))}>{exportRows.length===rows.length?t("Deselect all","सभी हटाएँ"):t("Select all matches","सभी परिणाम चुनें")}</button>}
            <button type="button" onClick={()=>exportActivity(exportRows)} disabled={!exportRows.length}>{selection?t(`Export selected (${exportRows.length})`,`चुनी हुई एंट्री (${exportRows.length})`):t("Export CSV","CSV निकालें")}</button>
            {!filter&&activeFilter&&<button type="button" onClick={clearFilters}>{t("Clear filters","फ़िल्टर हटाएँ")}</button>}
          </div>
        </div>
        <div className="section-title activity-list-title">
          <h2 id="activity-ledger-title">{title}</h2>{filter&&<a href="#activity" onClick={clearFilters}>{linkedCategories.length?t("Clear category filter","श्रेणी फ़िल्टर हटाएँ"):t("Clear period filter","अवधि फ़िल्टर हटाएँ")}</a>}
        </div>
        {filter?.month&&<p className="activity-filter-total">{new Date((filter.day||filter.month+"-01")+"T12:00:00").toLocaleDateString(locale,filter.day?{dateStyle:"medium"}:{month:"long",year:"numeric"})} · <strong>{money(spent)}</strong></p>}
        {!rows.length&&<div className="activity-empty">
          <p>{source.length?t("No transactions match these filters.","इन फ़िल्टर से कोई लेनदेन नहीं मिला।"):t("Your logged income and expenses will appear here.","दर्ज आय और खर्च यहाँ दिखेंगे।")}</p>
          {!source.length&&<button type="button" onClick={openLog}>{t("Log your first expense","पहला खर्च दर्ज करें")}</button>}
        </div>}
        {amountSorted?<div className="activity-day"><ExpenseRows rows={shown} hi={hi} onExpense={onExpense} onIncome={onIncome} selection={selection} onSelect={toggle}/></div>:[...days].map(([date,entries])=><section key={date} className="activity-day">
          <h3><time dateTime={date}>{date===today?t("Today","आज"):date===addDays(today,-1)?t("Yesterday","कल"):new Date(date+"T12:00:00").toLocaleDateString(locale,{weekday:"long",day:"numeric",month:"short",...(date.slice(0,4)!==today.slice(0,4)?{year:"numeric"}:{})})}</time></h3>
          <ExpenseRows rows={entries} hi={hi} onExpense={onExpense} onIncome={onIncome} grouped selection={selection} onSelect={toggle}/>
        </section>)}
        {shown.length<rows.length&&<button type="button" className="activity-more" onClick={()=>setLimit(limit+50)}>{t("Show more transactions","और लेनदेन देखें")}</button>}
      </section>
      <aside className="activity-aside" aria-label={t("Activity summary","लेनदेन सारांश")}>
        <section className="card activity-totals">
          <h2>{t("Totals for these entries","इन एंट्री का कुल")}</h2>
          <dl><div><dt>{t("Spent","खर्च")}</dt><dd>{money(spent)}</dd></div>
            <div><dt>{t("Received","आय")}</dt><dd>{money(received)}</dd></div>
            <div><dt>{t("Net cash flow","शुद्ध नकदी प्रवाह")}</dt><dd>{money(received-spent)}</dd></div></dl>
        </section>
        {!!top.length&&<section className="card activity-breakdown"><h2>{t("Top categories","मुख्य श्रेणियाँ")}</h2><ul>{top.slice(0,5).map(row=>{
          const index=categories.indexOf(row.name);
          return <li key={row.name}><span className="category-dot" style={{background:overviewColors[index]}} aria-hidden="true"/><span>{hi?hiCategories[index]:row.name}</span><strong>{money(row.spent)}</strong></li>;
        })}</ul></section>}
        {!filter&&recurring.length>0&&<section className="card activity-breakdown"><h2>{t("Recurring expenses","नियमित खर्च")}</h2>
          <p>{t("Detected in expenses logged this month.","इस महीने दर्ज खर्चों में मिले नियमित भुगतान।")}</p>
          <ul>{recurring.map(row=><li key={row.kind+row.merchant}><span>{row.merchant}</span><strong>{money(row.amount_paise)}</strong></li>)}</ul>
        </section>}
      </aside>
    </div>
  </div>;
}

export function Budgets({summary,bills,hi,t,hasBudget,openBudget,openGoals,onCategory,onBills}) {
  const today=`${summary.month}-${String(summary.day).padStart(2,"0")}`;
  return <>
    <div className="workspace-heading"><h1>{t("Bills & budgets","बिल और बजट")}</h1><div className="heading-actions"><button type="button" onClick={openGoals}><Icon name="leaf" size={16}/>{t("Savings goals","बचत के लक्ष्य")}</button><button className="primary" onClick={openBudget}>{hasBudget ? t("Edit budget","बजट बदलें") : t("Set monthly budget","मासिक बजट तय करें")}</button></div></div>
    <div className="phase-planning">
    <div>
    {hasBudget ? <section className="card budget-screen">
      <h2>{t("Monthly budget","मासिक बजट")}</h2><p className="home-amount">{money(summary.budget)}</p><p>{money(summary.spent)} {t("spent this month","इस महीने खर्च")}</p>
      <CategoryRows rows={summary.categories} hi={hi} t={t} onCategory={onCategory}/>
    </section> : <p>{t("Set a monthly limit to track how much you have left in each category.","हर श्रेणी में बची राशि देखने के लिए मासिक सीमा तय करें।")}</p>}
    <BudgetCards rows={summary.categories} hasBudget={hasBudget} hi={hi} t={t} openBudget={openBudget} onCategory={onCategory}/>
    </div>
    <UpcomingBills bills={bills} today={today} locale={hi?"hi-IN":"en-IN"} t={t} onBills={onBills}/>
    </div>
  </>;
}
