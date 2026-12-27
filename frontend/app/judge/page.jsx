"use client";
import {useState} from "react";
import cases from "../../generated/judge.json";
import {recordSavingsCase,savingsSummary} from "../savings-history-state.mjs";
import {changeSavingsGoals,savingsGoalView} from "../savings-goals-state.mjs";
import "./judge.css";
import VisualBillXray from "../visual-bill-xray";

const money=p=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(p/100);
const steps=["Review estimate","Question charges","Compare revision","Match payment","Record savings","Savings goal","Evidence report"];
const initialGoals={goals:[{id:"judge-goal",name:"Emergency fund",target_paise:100000}],allocations:{}};
function entry(c) {
  return {id:"judge-"+c.id,delta_paise:c.comparison.delta_paise,payment:c.payment,
    original:{scan_id:c.id+"-original",total_paise:c.original.printed_total_paise},
    revised:{scan_id:c.id+"-revised",total_paise:c.revised.printed_total_paise}};
}
function Document({doc}) {
  return <div className="judge-document"><h3>{doc.document_kind==="invoice"?"Revised invoice":"Original estimate"}</h3>
    <p>{doc.merchant}</p><ul>{doc.lines.map(row=><li key={row.id}><span>{row.description}</span><strong>{money(row.line_paise)}</strong></li>)}
    {doc.adjustments.map((a,i)=><li key={"a"+i}><span>{a.description}</span><strong>{money(a.kind.includes("discount")?-a.paise:a.paise)}</strong></li>)}</ul>
    <p className="judge-total">Printed total <strong>{money(doc.printed_total_paise)}</strong></p></div>;
}
export default function Judge() {
  const [selected,setSelected]=useState(0),[step,setStep]=useState(0);
  const [matched,setMatched]=useState({}),[records,setRecords]=useState([]),[goals,setGoals]=useState(initialGoals);
  const [message,setMessage]=useState("");
  const c=cases[selected], asset="/judge-assets/"+c.id;
  const summary=savingsSummary(records), goal=savingsGoalView(goals,records).goals[0];
  const saved=records.some(r=>r.id===entry(c).id);
  function select(i){setSelected(i);setStep(0);setMessage("");}
  function reset(){setSelected(0);setStep(0);setMatched({});setRecords([]);setGoals(initialGoals);setMessage("Walkthrough reset.");}
  function save(){
    if(!matched[c.id]) return;
    setRecords(rows=>recordSavingsCase(rows,entry(c)));
    setMessage(saved?"Already in demo history. Totals unchanged.":"Comparison added to demo history.");
  }
  return <main className="judge-page">
    <header><a href="/">BachatCopilot</a><a href="/app#xray">Use your own bill</a></header>
    <p className="judge-badge">Interactive judge mode · Synthetic sample documents</p>
    <h1>Follow a bill all the way to savings.</h1>
    <p>Explore three cases without an account, access code or API key. This walkthrough runs locally with reviewed fixture extracts and the same financial engines as the app. No live Sarvam request is made.</p>
    <p>Live uploads use Sarvam Document AI. These samples demonstrate the review and verification workflow with prepared data. Nothing here is added to your personal ledger.</p>
    <div className="judge-cases" aria-label="Choose bill case">{cases.map((item,i)=><button key={item.id} aria-pressed={i===selected} onClick={()=>select(i)}>{item.name}</button>)}<button onClick={reset}>Reset walkthrough</button></div>
    <nav aria-label="Walkthrough steps" className="judge-steps">{steps.map((label,i)=><button key={label} aria-current={i===step?"step":undefined} onClick={()=>{setStep(i);setMessage("");}}>{i+1}. {label}</button>)}</nav>
    <section className="judge-stage" aria-label={steps[step]}>
      <h2>{steps[step]}</h2>
      {step===0&&<><Document doc={c.original}/><a href={asset+".pdf"} target="_blank" rel="noreferrer">Open original sample PDF</a><p>Check every line and the printed total before accepting an extraction.</p></>}
      {step===1&&<><VisualBillXray key={c.id} scan={c.xray}/><p>{c.note}</p><h3>Prepared negotiation message</h3><blockquote>Please explain the quoted charges before I approve the work. {c.note} Please send an itemised revised invoice with any agreed changes.</blockquote><p>This is a prepared sample message. A suspected issue needs merchant clarification.</p></>}
      {step===2&&<><div className="judge-documents"><Document doc={c.original}/><Document doc={c.revised}/></div>
        <p className="judge-total">{c.comparison.delta_paise<0?"Invoice reduction":"Invoice increase"} <strong>{money(Math.abs(c.comparison.delta_paise))}</strong></p>
        <ul>{c.comparison.lines.filter(l=>l.status!=="unchanged").map((l,i)=><li key={i}>{l.original_id?c.original.lines.find(r=>r.id===l.original_id)?.description:"Added item"} — {l.status.replaceAll("_"," ")} — {money(l.delta_paise)}</li>)}</ul>
        <p>Renamed scooter labour and the repeated retail tape row use explicit fixture pairings. Adjustments are included in the total comparison.</p>
        <a href={asset+"-revised.pdf"} target="_blank" rel="noreferrer">Open revised sample PDF</a></>}
      {step===3&&<><p>The sample bank SMS was parsed and checked against the revised invoice using the production matching rules. Dates are evaluated as of 27 December 2026.</p><pre>{c.sms}</pre>
        <a href={asset+"-payment.png"} target="_blank" rel="noreferrer">Open synthetic UPI screenshot</a>
        <ul>{Object.entries(c.checks).map(([key,ok])=><li key={key}>{key} — {ok?"Matches":"Needs review"}</li>)}</ul>
        <p>Matching evidence is subject to user confirmation and does not verify a bank transaction.</p>
        <button onClick={()=>{setMatched(m=>({...m,[c.id]:true}));setMessage("Sample payment match confirmed.");}}>Confirm sample payment match</button>
        {matched[c.id]&&<p>Payment match confirmed for this sample.</p>}</>}
      {step===4&&<><p>Save the original, revision and confirmed sample payment as a single case.</p><button disabled={!matched[c.id]} onClick={save}>{saved?"Save again to test duplicate protection":"Save to demo history"}</button>
        {!matched[c.id]&&<p>Confirm the payment in step 4 first.</p>}
        <p data-testid="history-count">{records.length} cases in demo history</p>
        <p data-testid="history-totals">Reductions {money(summary.reductions)} · Increases {money(summary.increases)} · Net {money(summary.net)}</p></>}
      {step===5&&<><h3>Emergency fund · Target {money(goal.target_paise)}</h3><progress max={goal.target_paise} value={goal.progress}/><p data-testid="goal-progress">{money(goal.progress)} allocated · {money(goal.remaining)} remaining</p>
        <button disabled={!saved||c.comparison.delta_paise>=0||Boolean(goals.allocations[entry(c).id])} onClick={()=>{setGoals(g=>changeSavingsGoals(g,records,{type:"assign",caseId:entry(c).id,goalId:"judge-goal"}));setMessage("Reduction allocated once to the demo goal.");}}>Allocate this reduction</button>
        {!saved&&<p>Save this payment-matched case in step 5 first.</p>}
        {c.comparison.delta_paise>=0&&<p>This invoice increased. It cannot contribute savings to a goal.</p>}
        {goals.allocations[entry(c).id]&&<p>This case is already allocated.</p>}</>}
      {step===6&&<><p>Download the sample report with both financial extracts, highlighted changes and payment match status. The export omits merchant identity, dates, references and source images.</p>
        <a download href={asset+"-report.pdf"} aria-disabled={!matched[c.id]} onClick={e=>{if(!matched[c.id])e.preventDefault();}}>Download synthetic redacted evidence PDF</a>
        {!matched[c.id]&&<p>Confirm the sample payment match in step 4 to download the matched report.</p>}
        <p>All documents in this walkthrough are synthetic. Try another case to see combined savings and duplicate protection.</p></>}
      <p role="status" aria-live="polite">{message}</p>
      <footer><button disabled={step===0} onClick={()=>{setStep(s=>s-1);setMessage("");}}>Back</button><button disabled={step===6} onClick={()=>{setStep(s=>s+1);setMessage("");}}>Next step</button></footer>
    </section>
  </main>;
}
