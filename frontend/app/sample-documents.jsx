import {money} from "./ui";
import styles from "./sample-preview.module.css";

export const sampleBankSMS = "INR 245.50 debited from A/c XX4821 to Lakeview Cafe on 19-08-2026 via UPI. UPI Ref 624100000042.";
export const samplePaymentImage = "/judge-assets/scooter-estimate-payment.png";
export const sampleShopQuote = "Tech Corner pickup quote · Samsung 25W USB-C adapter (EP-T2510NBNGIN), black, adapter only, new. INR 749 including tax, in stock for pickup in Bengaluru. No pickup fee. Six-month warranty.";

export async function loadSampleInvoice(){
  const response=await fetch("/sample-invoice.pdf");
  if(!response.ok) throw new Error("Couldn’t load the sample invoice.");
  const pdf=await response.blob();
  if(await pdf.slice(0,5).text()!=="%PDF-") throw new Error("Couldn’t load the sample invoice.");
  return new File([pdf],"sample-invoice.pdf",{type:"application/pdf"});
}

export async function loadSamplePayment(){
  const response=await fetch(samplePaymentImage);
  if(!response.ok) throw new Error("Couldn’t load the sample screenshot.");
  const image=await response.blob();
  if(image.type!=="image/png"||!image.size) throw new Error("Couldn’t load the sample screenshot.");
  return new File([image],"sample-upi-payment.png",{type:"image/png"});
}

export function SampleText({title,text,action,onUse,disabled}){
  return <details className={styles.sheet}>
    <summary>{title}</summary>
    <p className={styles.message}>{text}</p>
    <button type="button" onClick={onUse} disabled={disabled}>{action}</button>
  </details>;
}

export function SampleDocument({doc,t,children}){
  return <div className={styles.case}>
    <details className={styles.sheet}>
      <summary>{t("Preview","देखें")} · {doc.title}</summary>
      <small>{doc.issuer} · {doc.date}</small>
      {doc.lines?.map(line=><div className={styles.row} key={line.id}>
        <span>{line.description}</span><b>{money(line.line_paise)}</b>
      </div>)}
      {doc.clauses?.map(row=><div className={styles.row} key={row.id}>{row.text}</div>)}
      {doc.printed_total_paise!=null&&<div className={styles.total}>
        <span>{t("Printed total","कुल राशि")}</span><b>{money(doc.printed_total_paise)}</b>
      </div>}
      {doc.notes.map(note=><p className={styles.message} key={note}>{note}</p>)}
      {doc.id==="activa-service"&&<div className={styles.tools}><a href="/api/scans/sample" download="activa-service.pdf">{t("Download original PDF","मूल PDF डाउनलोड करें")}</a></div>}
    </details>
    <div className={styles.buttons}>{children}</div>
  </div>;
}

export function SampleScreenshot({src,label}){
  return <a className={styles.proof} href={src} target="_blank" rel="noreferrer">
    <img alt={label} src={src} loading="lazy"/>
  </a>;
}
