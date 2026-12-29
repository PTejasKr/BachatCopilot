"use client";
import BrandMark from "../brand-mark";
import {useRef,useState} from "react";
import cases from "../../generated/judge.json";
import {recordSavingsCase,savingsSummary} from "../savings-history-state.mjs";
import {changeSavingsGoals,savingsGoalView} from "../savings-goals-state.mjs";
import "./judge.css";
import VisualBillXray from "../visual-bill-xray";
import {SampleScreenshot} from "../sample-documents";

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
  const stageTitle = useRef(null);
  function goToStep(index) {
    setStep(index);
    setMessage("");
    requestAnimationFrame(() => stageTitle.current?.focus());
  }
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
    <header><a className="brand" href="/"><BrandMark/>BachatCopilot</a><a href="/app#xray">Check your own bill ↗</a></header>
    <div className="judge-intro">
      <h1>Bill Check demo</h1>
      <p>Try a sample bill, question a charge, and see what changed.</p>
    </div>
    <div className="judge-cases">
      <label>Sample bill<select value={selected} onChange={event=>select(Number(event.target.value))}>
        {cases.map((item,i)=><option key={item.id} value={i}>{item.name}</option>)}
      </select></label>
      <button type="button" onClick={reset}>Reset walkthrough</button>
    </div>
    <section className="judge-stage" aria-labelledby="judge-step-title">
      <div className="judge-step-heading">
        <div><p className="judge-step-count">Step {step+1} of {steps.length}</p>
          <h2 id="judge-step-title" ref={stageTitle} tabIndex={-1}>{steps[step]}</h2></div>
        <label>Jump to step<select value={step} onChange={event=>goToStep(Number(event.target.value))}>
          {steps.map((label,i)=><option key={label} value={i}>{i+1}. {label}</option>)}
        </select></label>
      </div>
      <progress className="judge-progress" aria-label="Walkthrough progress" max={steps.length} value={step+1}/>
      {step===0&&<>
        <div className="judge-stat"><span>Quoted total</span><strong>{money(c.original.printed_total_paise)}</strong><small>{c.original.merchant}</small></div>
        <p>Start with the quoted total, then see which charges are worth asking about.</p>
        <details><summary>See estimate breakdown</summary><Document doc={c.original}/>
          <a href={asset+".pdf"} target="_blank" rel="noreferrer">Open original sample PDF</a></details>
      </>}
      {step===1&&<><VisualBillXray key={c.id} scan={c.xray}/>
        <details><summary>See sample message to the merchant</summary>
          <blockquote>Please explain the quoted charges before I approve the work. {c.note} Please send an itemised revised invoice with any agreed changes.</blockquote>
        </details></>}
      {step===2&&<>
        <div className="judge-stat"><span>{c.comparison.delta_paise<0?"Invoice reduction":"Invoice increase"}</span><strong>{money(Math.abs(c.comparison.delta_paise))}</strong>
          <small>{money(c.original.printed_total_paise)} original · {money(c.revised.printed_total_paise)} revised</small></div>
        <details><summary>See what changed</summary>
          <ul>{c.comparison.lines.filter(l=>l.status!=="unchanged").map((l,i)=><li key={i}>{l.original_id?c.original.lines.find(r=>r.id===l.original_id)?.description:"Added item"} · {l.status.replaceAll("_"," ")} · {money(l.delta_paise)}</li>)}</ul>
          <p>Taxes, fees, and discounts are included in the totals.</p></details>
        <details><summary>Compare both documents</summary><div className="judge-documents"><Document doc={c.original}/><Document doc={c.revised}/></div>
          <a href={asset+"-revised.pdf"} target="_blank" rel="noreferrer">Open revised sample PDF</a></details>
      </>}
      {step===3&&<>
        <p>Review how the sample payment matches the revised invoice before confirming.</p>
        <details><summary>See sample payment and checks</summary><pre>{c.sms}</pre>
          <SampleScreenshot src={asset+"-payment.png"} label={c.name+" sample UPI payment"}/>
          <a href={asset+"-payment.png"} target="_blank" rel="noreferrer">Open sample UPI screenshot</a>
          <ul>{Object.entries(c.checks).map(([key,ok])=><li key={key}>{key.replaceAll("_"," ")} · {ok?"Matches":"Needs review"}</li>)}</ul>
        </details>
        <button className="judge-action" onClick={()=>{setMatched(m=>({...m,[c.id]:true}));setMessage("Sample payment match confirmed.");}} disabled={matched[c.id]}>Confirm sample payment match</button>
        {matched[c.id]&&!message&&<p>Payment match confirmed for this sample.</p>}
      </>}
      {step===4&&<><p>Add this comparison to your demo history.</p><button className="judge-action" disabled={!matched[c.id]} onClick={save}>{saved?"Save again":"Save to demo history"}</button>
        {!matched[c.id]&&<p>Confirm the sample payment first.</p>}
        <p data-testid="history-count">{records.length} cases in demo history</p>
        <p data-testid="history-totals">Reductions {money(summary.reductions)} · Increases {money(summary.increases)} · Net {money(summary.net)}</p></>}
      {step===5&&<><h3>Emergency fund · Target {money(goal.target_paise)}</h3><progress max={goal.target_paise} value={goal.progress}/><p data-testid="goal-progress">{money(goal.progress)} allocated · {money(goal.remaining)} remaining</p>
        <button className="judge-action" disabled={!saved||c.comparison.delta_paise>=0||Boolean(goals.allocations[entry(c).id])} onClick={()=>{setGoals(g=>changeSavingsGoals(g,records,{type:"assign",caseId:entry(c).id,goalId:"judge-goal"}));setMessage("Reduction allocated once to the demo goal.");}}>Allocate this reduction</button>
        {!saved&&<p>Save this comparison to demo history first.</p>}
        {c.comparison.delta_paise>=0&&<p>This invoice increased. It cannot contribute savings to a goal.</p>}
        {goals.allocations[entry(c).id]&&<p>This case is already allocated.</p>}</>}
      {step===6&&<><p>Download a redacted PDF showing the bill changes and payment match.</p>
        <a download href={asset+"-report.pdf"} aria-disabled={!matched[c.id]} onClick={e=>{if(!matched[c.id])e.preventDefault();}}>Download sample report</a>
        {!matched[c.id]&&<p>Confirm the sample payment match in step 4 to download the matched report.</p>}
</>}
      <p role="status" aria-live="polite">{message}</p>
      <footer>{step>0&&<button onClick={()=>goToStep(step-1)}>Back</button>}
        {step<steps.length-1&&<button className="judge-next" onClick={()=>goToStep(step+1)}>{steps[step+1]} →</button>}</footer>
    </section>
    <p className="judge-note">Sample data · No account or API key needed</p>
  </main>;
}
