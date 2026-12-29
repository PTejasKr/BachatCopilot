import {useState} from "react";
import {priceInPaise} from "./money-state.mjs";
import {money,categories,categoryIcons,localDay,Icon} from "./ui";

export function PurchaseOptions({purchase,summary,hasBudget,send,busy,t}){
  const [selecting,setSelecting]=useState(false);
  const shopping=summary.categories.find(c=>c.name==="Shopping");
  const gap=purchase.price-(shopping?.remaining_paise||0);
  const sources=summary.categories.filter(c=>c.name!=="Shopping"&&c.remaining_paise>0).sort((a,b)=>b.remaining_paise-a.remaining_paise);
  const full=sources[0]?.remaining_paise>=gap;
  const canShift=hasBudget&&gap>0&&summary.left>=purchase.price&&sources.length>0;
  if(!purchase.price)return null;
  return <div className="sarvam-actions">
    {canShift&&<button type="button" disabled={busy} aria-expanded={selecting} onClick={()=>setSelecting(!selecting)}>
      {full?t("Move "+money(gap)+" to Shopping","Shopping में "+money(gap)+" डालें"):t("Rebalance Shopping","Shopping बजट बदलें")}
    </button>}
    {gap>0&&<button type="button" disabled={busy} onClick={()=>send("Set Shopping budget to "+money(Math.max(purchase.price,shopping.spent+purchase.price)))}>{t("Review Shopping limit","Shopping सीमा जाँचें")}</button>}
    <button type="button" disabled={busy} onClick={()=>send("Log it")}>{t("Draft expense","खर्च का ड्राफ़्ट")}</button>
    {selecting&&canShift&&<div className="source-options">
      <p>{t("Choose where to take it from. Review the new limits before approving.","राशि कहाँ से लें? मंज़ूरी से पहले नई सीमाएँ जाँचें।")}</p>
      {!full&&<p>{t("No single category covers the gap. Move part now, then review the rest.","एक श्रेणी पर्याप्त नहीं है। पहले कुछ राशि बदलें, फिर शेष जाँचें।")}</p>}
      {sources.filter(row=>!full||row.remaining_paise>=gap).map(row=><button disabled={busy} key={row.name} type="button"
        onClick={()=>send("Shift "+money(Math.min(gap,row.remaining_paise))+" from "+row.name+" to Shopping")}>
        {row.name} · {money(Math.min(gap,row.remaining_paise))}
      </button>)}
    </div>}
  </div>;
}
export function ReviewEntries({entries,done,busy,decide,t,data}){
  const [rows,setRows]=useState(entries);
  const [edit,setEdit]=useState(-1);
  const update=(index,patch)=>setRows(all=>all.map((row,i)=>i===index?{...row,...patch}:row));
  const expenses=rows.filter(r=>r.kind==="expense").reduce((sum,r)=>sum+r.amount_paise,0);
  const income=rows.filter(r=>r.kind==="income").reduce((sum,r)=>sum+r.amount_paise,0);
  return <div className="chat-batch">
    {rows.map((row,i)=>{
      const duplicate=!done&&(row.kind==="income"?data.overview.income:data.state.entries).some(r=>r.amount_paise===row.amount_paise&&r.date===row.date&&(r.name||r.merchant)?.toLowerCase()===row.merchant.toLowerCase());
      return <div className="chat-line" key={i}>
        <button type="button" disabled={busy||done} aria-expanded={edit===i} onClick={()=>setEdit(edit===i?-1:i)}>
          <span className="entry-symbol"><Icon name={row.kind==="income"?"wallet":categoryIcons[categories.indexOf(row.category)]||"bills"}/></span>
          <span><strong>{row.merchant}</strong><small>{row.kind==="income"?"Income":row.category} · {row.date}{duplicate?" · Possible duplicate":""}</small></span>
          <b>{row.kind==="income"?"+":""}{money(row.amount_paise||0)}</b>{!done&&<Icon name="chevron" size={14}/>}
        </button>
        {!done&&edit===i&&<fieldset disabled={busy}>
          <label>Name<input maxLength={100} value={row.merchant} onChange={e=>update(i,{merchant:e.target.value})}/></label>
          <label>Amount (₹)<input inputMode="decimal" readOnly={!!row.receipt} defaultValue={row.amount_paise/100} onChange={e=>update(i,{amount_paise:priceInPaise(e.target.value)})}/></label>
          <label>Category<select value={row.kind==="income"?"Income":row.category} onChange={e=>update(i,e.target.value==="Income"?{kind:"income",category:"Transfers"}:{kind:"expense",category:e.target.value})}>
            {[...categories,"Income"].map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Date<input type="date" max={localDay()} value={row.date} onChange={e=>update(i,{date:e.target.value})}/></label>
          {rows.length>1&&<button type="button" onClick={()=>{setRows(rows.filter((_,index)=>index!==i));setEdit(-1)}}>Remove</button>}
          <button type="button" onClick={()=>setEdit(-1)}>Done</button>
        </fieldset>}
        {row.receipt&&<details><summary>Receipt items</summary>{[...row.receipt.lines,...row.receipt.adjustments].map((item,n)=><p key={n}>{item.description} · {money(item.line_paise??item.amount_paise)}</p>)}</details>}
      </div>;
    })}
    <div className="chat-totals">{expenses>0&&<strong>Spent {money(expenses)}</strong>}{income>0&&<strong>Income {money(income)}</strong>}</div>
    {!done&&<div className="review-actions"><button type="button" className="primary" disabled={busy||rows.some(r=>!r.amount_paise||!r.date||!r.merchant.trim())} onClick={()=>decide("approved",rows)}>{t("Approve & save","मंज़ूर करके सहेजें")} · {rows.length}</button>
      <button type="button" disabled={busy} onClick={()=>decide("dismissed")}>{t("Dismiss","हटाएँ")}</button></div>}
  </div>;
}
