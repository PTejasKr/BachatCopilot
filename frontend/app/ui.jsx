"use client";
import {request} from "./session";

const paths = {
  rail:<><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m7-11-3 3 3 3"/></>,
  people:<><circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 7 0 0 1 14 0v1m0-15a3.5 3.5 0 0 1 0 6.5m3 3a6 6 0 0 1 3 5"/></>,
  store:<><path d="M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0M5 14v6h14v-6m-9 6v-5h4v5"/></>,
  upload:<path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>,
  preferences:<><path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></>,
  repeat:<path d="M4 11V9a3 3 0 0 1 3-3h13l-3-3m0 6 3-3m0 7v2a3 3 0 0 1-3 3H4l3 3m0-6-3 3"/>,
  info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  chevron:<path d="m6 9 6 6 6-6"/>,
  logout:<><path d="M10 4H4v16h6m4-12 4 4-4 4m-5-4h9"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/></>,
  inbox: <><path d="M3 13l3-8h12l3 8v6H3z"/><path d="M3 13h5l2 3h4l2-3h5"/></>,
  chart: <><path d="M4 4v16h16M8 15l4-5 4 2 4-6"/></>,
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
  scan: <><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M2 12h20"/><path d="M8 8h8m-8 8h8"/></>,
  split: <path d="M12 21v-6c0-5-7-4-7-10m-3 3 3-4 4 3m3 8c0-5 7-4 7-10m-4 2 4-3 3 4"/>,
  spark: <><path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4Z"/><path d="m20 2 .6 1.4L22 4l-1.4.6L20 6l-.6-1.4L18 4l1.4-.6Z"/></>,
  plus:<path d="M12 5v14M5 12h14"/>, calendar:<><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/></>,
  wallet:<><path d="M20 8H5a2 2 0 0 1-1-4l13-2v5M3 6v13a2 2 0 0 0 2 2h15V8"/><path d="M20 12h-5v5h5"/></>,
  food:<><path d="M4 3v6a3 3 0 0 0 6 0V3M7 3v18m12 0V3c-4 2-5 9 0 10"/></>,
  travel:<><rect x="5" y="3" width="14" height="16" rx="4"/><path d="M5 11h14M8 7h8M7 22l2-3m8 3-2-3M8 15h1m6 0h1"/></>,
  bills:<><path d="M5 3l3 1.5L11 3l3 1.5L18 3v18l-3-1.5-3 1.5-3-1.5L5 21Z"/><path d="M8 8h7m-7 4h6"/></>,
  home:<><path d="m3 11 9-8 9 8m-16-1v11h14V10m-9 11v-7h4v7"/></>,
  rent:<><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h1m4 0h1m-6 4h1m4 0h1m-5 10v-5h4v5"/></>,
  arrow:<path d="M5 12h14m-5-5 5 5-5 5"/>, down:<path d="m5 8 5 5 4-4 5 6m-5 0h5v-5"/>,
  adjust:<><path d="M3 8h17l-5-5m6 13H4l5 5"/></>, check:<path d="m4 12 5 5L20 6"/>,
  mic:<><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/></>,
  chat:<path d="M21 12a9 9 0 0 1-13 8l-5 1 1-5a9 9 0 1 1 17-4Z"/>, close:<path d="m5 5 14 14M19 5 5 19"/>,
  play:<path d="m7 3 14 9-14 9Z"/>, user:<><circle cx="12" cy="8" r="3"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></>,
  leaf:<><path d="M4 17c-2-10 6-13 16-13 0 10-5 17-13 14m-3 3L15 10"/></>,
  moon:<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/>,
  sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4"/></>,
  share:<><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="m8.2 10.8 7.6-4.6m-7.6 7 7.6 4.6"/></>,
  widget:<><rect x="3" y="3" width="8" height="10" rx="2.5"/><rect x="13" y="3" width="8" height="6" rx="2"/><rect x="13" y="11" width="8" height="10" rx="2.5"/><rect x="3" y="15" width="8" height="6" rx="2"/></>,
  assistant:<><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 5 0c0 1.5-2.5 2-2.5 3.5m0 3.5h.01"/></>,
  phone:<><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/></>,
};
export function Icon({name,size=18}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.wallet}</svg>;
}
export const categories = ["Food","Travel","Bills","Auto & Home","Rent","Shopping","Transfers"];
export const categoryIcons = ["food","travel","bills","home","rent","wallet","split"];
export const colors = ["#ef8850","#478df2","#aa79da","#3cab9b","#e7ac40","#d579ab","#7296a6"];
export const hiCategories = ["खाना","सफ़र","बिल","गाड़ी और घर","किराया","खरीदारी","ट्रांसफ़र"];
export function decimal(paise) {
  const digits = String(Math.abs(paise)).padStart(3,"0");
  return (paise < 0 ? "-" : "") + digits.slice(0,-2) + "." + digits.slice(-2);
}
export function money(paise) {
  const [whole,part] = decimal(paise).split(".");
  return (paise < 0 ? "−" : "") + "₹" + Math.abs(Number(whole)).toLocaleString("en-IN") + (part === "00" ? "" : "." + part);
}
export async function api(path, body) {
  const res = await request("/api/" + path, body === undefined ? {cache:"no-store"} : {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
  });
  if (!res.headers.get("content-type")?.includes("application/json")) throw Error("Connect to the BachatCopilot API and try again.");
  const data = await res.json();
  if (!res.ok) throw Error(typeof data.detail === "string" ? data.detail : "Check the fields and try again.");
  return data;
}
export function localDay() {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kolkata"}).format(new Date());
}
