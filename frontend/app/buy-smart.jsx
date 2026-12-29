"use client";

import { useEffect, useRef, useState } from "react";
import Voice from "./voice";
import { api, decimal, money } from "./ui";
import { compareOffers, purchaseLink } from "./buy-smart-state.mjs";
import { priceInPaise } from "./money-state.mjs";
import {SampleText,sampleShopQuote} from "./sample-documents";

const blankOffer = {
  seller: "", kind: "online", url: "", model: "", variant: "", condition: "",
  price: "", delivery: "", stock: "unknown", warranty: "", retail: null,
};
const sampleTarget = {model:"EP-T2510NBNGIN",variant:"Black, adapter only",condition:"new",location:"Bengaluru",budget:"1000"};
const sampleOffer = {...blankOffer,kind:"local",seller:"Sample Tech Corner",model:sampleTarget.model,variant:sampleTarget.variant,
  condition:"new",price:"749",delivery:"0",stock:"confirmed",warranty:"6 months"};

export default function BuySmart({ t, mode, initialLink, initialSample, openAccess }) {
  const offerHeading = useRef(null);
  const quoteBox = useRef(null);
  const [link, setLink] = useState(initialLink || "");
  const [target, setTarget] = useState(initialSample?sampleTarget:{ model: "", variant: "", condition: "new", location: "", budget: "" });
  const [draft, setDraft] = useState(initialSample?sampleOffer:{ ...blankOffer, url: initialLink || "" });
  const [offers, setOffers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [quote, setQuote] = useState(initialSample?sampleShopQuote:"");
  const [excerpts, setExcerpts] = useState(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const previousLink = useRef(initialLink);
  useEffect(() => {
    // A second link can arrive from chat while the comparison stays open.
    if (busy || previousLink.current === initialLink) return;
    previousLink.current = initialLink;
    if (!initialLink) return;
    setLink(initialLink);
    setEditing(null);
    setDraft({...blankOffer, url: purchaseLink(initialLink) || ""});
    setNotice("");
    setQuote("");
    setExcerpts(null);
    setError("");
  }, [initialLink, busy]);
  const budget = priceInPaise(target.budget);
  const result = compareOffers(target, offers);
  const safeLink = purchaseLink(link);
  const locale = t("en-IN", "hi-IN");
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const conditions = {
    new: t("New", "नया"), refurbished: t("Refurbished", "रीफर्बिश्ड"), used: t("Used", "इस्तेमाल किया हुआ"),
  };
  const reasons = {
    identity: t("Confirm exact model, variant and condition", "मॉडल, वेरिएंट और स्थिति की पुष्टि करें"),
    variant: t("Different model, variant, or condition", "अलग मॉडल, वेरिएंट या स्थिति"),
    out: t("Unavailable", "उपलब्ध नहीं"),
    availability: t("Confirm availability for your location", "अपने क्षेत्र में उपलब्धता जाँचें"),
    delivery: t("Delivery or pickup cost unknown", "डिलीवरी या पिकअप शुल्क मालूम नहीं"),
  };

  function targetField(field, value) {
    setTarget(previous => ({ ...previous, [field]: value }));
  }

  function updateDraft(field, value) {
    setDraft(previous => ({ ...previous, [field]: value,
      ...(field === "kind" && value === "local" ? {url: ""} : {}),
      retail: ["seller", "price", "url", "kind"].includes(field) ? null : previous.retail }));
  }

  async function lookup(event) {
    event.preventDefault();
    setNotice("");
    setError("");
    if (!safeLink) {
      setError(t("Paste a full HTTPS product link.", "पूरा HTTPS प्रोडक्ट लिंक पेस्ट करें।"));
      return;
    }
    if (safeLink !== draft.url) {
      setEditing(null);
      setDraft({ ...blankOffer, url: safeLink });
      setQuote("");
      setExcerpts(null);
    }
    setBusy("lookup");
    try {
      const response = await api("buy-smart/listing", { url: safeLink });
      if (response.status === "found") {
        const offer = response.offer;
        setDraft({ ...blankOffer, seller: "Flipkart", url: offer.url, price: decimal(offer.price_paise),
          stock: offer.stock, retail: offer });
        setNotice(t("Flipkart price loaded. Confirm the variant, availability and delivery before comparing.",
          "Flipkart की कीमत मिल गई। तुलना से पहले वेरिएंट, उपलब्धता और डिलीवरी की पुष्टि करें।"));
      } else if (response.status === "unconfigured") {
        setNotice(t("Flipkart price lookup isn’t connected. Open the listing and copy the price.",
          "Flipkart की कीमत सेवा कनेक्ट नहीं है। लिस्टिंग खोलकर कीमत कॉपी करें।"));
      } else if (response.status === "unsupported") {
        setNotice(t("Automatic lookup needs a Flipkart product link with a pid. You can still compare this listing manually.",
          "ऑटोमैटिक जाँच के लिए pid वाला Flipkart प्रोडक्ट लिंक चाहिए। आप इस लिस्टिंग की कीमत खुद दर्ज कर सकते हैं।"));
      } else setNotice(t("Couldn’t verify this price. Open the listing to check it.",
        "कीमत की पुष्टि नहीं हो पाई। लिस्टिंग खोलकर जाँचें।"));
    } catch {
      setNotice(t("The price service is unavailable. You can still enter offers below.", "कीमत सेवा उपलब्ध नहीं है। आप नीचे ऑफ़र दर्ज कर सकते हैं।"));
    } finally {
      setBusy("");
    }
  }

  async function suggest() {
    setBusy("suggest");
    setExcerpts(null);
    setError("");
    try {
      const item = await api("buy-smart/suggest", { transcript: quote.trim() });
      setExcerpts(item.excerpts);
      setDraft(previous => ({
        ...previous,
        price: !previous.price && item.price_paise !== null ? decimal(item.price_paise) : previous.price,
        delivery: !previous.delivery && item.delivery_paise !== null ? decimal(item.delivery_paise) : previous.delivery,
        model: previous.model || item.excerpts.model,
        warranty: previous.warranty || item.excerpts.warranty,
      }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  function addOffer(event) {
    event.preventDefault();
    setError("");
    const url = purchaseLink(draft.url);
    if ((draft.url.trim() || draft.kind === "online") && !url) {
      setError(t("Enter a valid HTTPS listing link for the online offer.", "ऑनलाइन ऑफ़र के लिए मान्य HTTPS लिंक दें।"));
      return;
    }
    if (!draft.seller.trim() || priceInPaise(draft.price) === null ||
        (draft.delivery.trim() && priceInPaise(draft.delivery, true) === null)) {
      setError(t("Enter a seller and valid rupee amounts. Use 0 for free delivery or pickup.", "विक्रेता और सही राशि दें। मुफ्त डिलीवरी या पिकअप के लिए 0 डालें।"));
      return;
    }
    if (draft.stock === "confirmed" && !target.location.trim()) {
      setError(t("Enter the pincode or area where you confirmed delivery or pickup.", "जहाँ डिलीवरी या पिकअप की पुष्टि की है, वहाँ का पिनकोड या इलाका डालें।"));
      return;
    }
    const seller = draft.seller.trim();
    if (offers.some(item => item.id !== editing && item.seller.toLowerCase() === seller.toLowerCase() && item.kind === draft.kind && item.url === url)) {
      setError(t("This offer is already listed. Remove it before adding a replacement.", "यह ऑफ़र पहले से है। नया ऑफ़र जोड़ने से पहले इसे हटाएँ।"));
      return;
    }
    const offer = { ...draft, seller, url, location: target.location.trim(),
      id: editing || crypto.randomUUID(), recordedAt: new Date().toISOString() };
    setOffers(previous => editing ? previous.map(item => item.id === editing ? offer : item) : [...previous, offer]);
    resetOffer();
  }

  function resetOffer() {
    setNotice("");
    setEditing(null);
    setDraft(blankOffer);
    setQuote("");
    setExcerpts(null);
    setError("");
  }

  function editOffer(id) {
    setNotice("");
    const offer = offers.find(item => item.id === id);
    setEditing(offer.id);
    setQuote("");
    setExcerpts(null);
    setError("");
    const sameLocation = offer.location.toLowerCase() === target.location.trim().toLowerCase();
    setDraft(sameLocation ? offer : { ...offer, stock: "unknown", delivery: "" });
    offerHeading.current.scrollIntoView({block: "start"});
    offerHeading.current.focus({preventScroll: true});
  }

  const conditionField = (value, onChange, unknown = false) => <select value={value} onChange={event => onChange(event.target.value)}>
    {unknown && <option value="">{t("Unconfirmed", "पुष्टि नहीं हुई")}</option>}
    {Object.entries(conditions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select>;
  const field = (label, value, onChange, options = {}) => <label>{label}
    <input value={value} onChange={event => onChange(event.target.value)} {...options} />
  </label>;

  return <div className="buy-smart">
    <section className="panel">
      <form onSubmit={lookup}>
        {field(t("Product link", "प्रोडक्ट लिंक"), link, value=>{setLink(value);setNotice("");setError("")}, { type: "url", maxLength: 2048, disabled: Boolean(busy) })}
        <div className="actions">
          <button className="primary" disabled={Boolean(busy) || !link.trim()}>{busy === "lookup" ? t("Checking…", "जाँच जारी है…") : t("Check listing", "लिस्टिंग जाँचें")}</button>
          {safeLink && <a href={safeLink} target="_blank" rel="noopener noreferrer">{t("Open listing", "लिस्टिंग खोलें")}</a>}
        </div>
      </form>
      {notice && <p role="status">{notice}</p>}
      {notice && !draft.retail && <div className="actions">
        {mode !== "demo" && <button type="button" onClick={()=>{
          quoteBox.current.open=true;
          quoteBox.current.querySelector("textarea").focus();
        }}>{t("Paste price for Sarvam","Sarvam के लिए कीमत पेस्ट करें")}</button>}
        <button type="button" onClick={()=>offerHeading.current.focus()}>{t("Enter offer manually","ऑफ़र खुद भरें")}</button>
      </div>}
      <div className="pair">
        {field(t("Target model or SKU", "मॉडल या SKU"), target.model, value => targetField("model", value), {maxLength: 100})}
        {field(t("Target variant and bundle", "वेरिएंट और बंडल"), target.variant, value => targetField("variant", value), {maxLength: 120, placeholder: t("e.g. Black, adapter only", "जैसे काला, केवल अडैप्टर")})}
      </div>
      <div className="pair">
        <label>{t("Target condition", "प्रोडक्ट की स्थिति")}{conditionField(target.condition, value => targetField("condition", value))}</label>
        {field(t("Delivery pincode or pickup area", "डिलीवरी पिनकोड या पिकअप इलाका"), target.location, value => targetField("location", value), {maxLength: 80})}
      </div>
      {field(t("Purchase budget (₹, optional)", "खरीद बजट (₹, वैकल्पिक)"), target.budget, value => targetField("budget", value), {inputMode: "decimal", maxLength: 20})}
      {target.budget.trim() && budget === null && <p role="status">{t("Enter a valid budget in rupees.", "बजट रुपये में दर्ज करें।")}</p>}
    </section>

    <section className="panel">
      <h3 ref={offerHeading} tabIndex={-1}>{editing ? t("Edit offer", "ऑफ़र बदलें") : t("Add an offer", "ऑफ़र जोड़ें")}</h3>
      <p>{t("Use the payable item price after tax. Leave out cashback, exchange and card-only deals. Use 0 for free delivery or pickup.", "टैक्स सहित देय कीमत डालें। कैशबैक, एक्सचेंज और कार्ड ऑफ़र छोड़ दें। मुफ्त डिलीवरी या पिकअप के लिए 0 डालें।")}</p>
      <SampleText title={t("Preview sample shop quote","नमूना दुकान कोट देखें")} text={sampleShopQuote}
        action={t("Use sample quote","नमूना कोट इस्तेमाल करें")} disabled={Boolean(busy)} onUse={()=>{
          if(!offers.length) setTarget(sampleTarget);
          setLink("");
          setDraft({...sampleOffer,stock:offers.length?"unknown":"confirmed"});
          setEditing(null);
          setQuote(sampleShopQuote);
          setExcerpts(null);
          setError("");
          setNotice(t("Sample offer ready to review.","नमूना ऑफ़र जाँच के लिए तैयार है।"));
        }}/>
      <details ref={quoteBox}>
        <summary>{t("Paste or record a shop quote", "दुकान का कोट पेस्ट करें या रिकॉर्ड करें")}</summary>
        <label>{t("Redacted quote text", "निजी जानकारी हटाकर कोट लिखें")}
          <textarea rows={3} maxLength={2000} value={quote} disabled={Boolean(busy)} onChange={event => { setQuote(event.target.value); setExcerpts(null); }} />
        </label>
        {mode !== "demo" && <label className="buy-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
          {t("I have permission to send this recording to Sarvam", "मुझे यह रिकॉर्डिंग Sarvam को भेजने की अनुमति है")}
        </label>}
        <Voice purpose="shopping" mode={mode} t={t} canRecord={consent} openAccess={openAccess} disabled={Boolean(busy)}
          onResult={item => { setQuote(item.transcript.slice(0, 2000)); setExcerpts(null); }} />
        <button type="button" disabled={Boolean(busy) || !quote.trim() || mode === "demo"} onClick={suggest}>
          {busy === "suggest" ? t("Reading quote…", "कोट पढ़ रहे हैं…") : t("Suggest fields with Sarvam", "Sarvam से विवरण सुझाएँ")}
        </button>
        {mode === "demo" && <p>{t("Live suggestions need Sarvam access. Manual quotes work in demo.", "लाइव सुझावों के लिए Sarvam एक्सेस चाहिए। डेमो में कोट खुद भर सकते हैं।")}</p>}
        {excerpts && <p role="status">{t("Review suggested fields against the quote before adding.", "जोड़ने से पहले सुझाए गए विवरण कोट से मिलाएँ।")} {Object.values(excerpts).filter(Boolean).join(" · ")}</p>}
      </details>
      <form onSubmit={addOffer}>
        <fieldset disabled={Boolean(busy) || (offers.length >= 10 && !editing)}>
          {draft.retail && <p>{draft.retail.title} · {t("Flipkart Affiliate API", "Flipkart Affiliate API")}</p>}
          <div className="pair">
            <label>{t("Offer type", "ऑफ़र का प्रकार")}<select value={draft.kind} onChange={event => updateDraft("kind", event.target.value)}>
              <option value="online">{t("Online listing", "ऑनलाइन लिस्टिंग")}</option>
              <option value="local">{t("Local shop quote", "स्थानीय दुकान का कोट")}</option>
            </select></label>
            {field(t("Seller", "विक्रेता"), draft.seller, value => updateDraft("seller", value), {required: true, maxLength: 100})}
          </div>
          {field(t("Offer source link", "ऑफ़र का लिंक"), draft.url, value => updateDraft("url", value), {type: "url", required: draft.kind === "online", maxLength: 2048})}
          <div className="pair">
            {field(t("Offer model or SKU", "ऑफ़र मॉडल या SKU"), draft.model, value => updateDraft("model", value), {maxLength: 100})}
            {field(t("Offer variant and bundle", "ऑफ़र वेरिएंट और बंडल"), draft.variant, value => updateDraft("variant", value), {maxLength: 120})}
          </div>
          <div className="pair">
            <label>{t("Offer condition", "ऑफ़र की स्थिति")}{conditionField(draft.condition, value => updateDraft("condition", value), true)}</label>
            <label>{t("Availability", "उपलब्धता")}<select value={draft.stock} onChange={event => updateDraft("stock", event.target.value)}>
              <option value="unknown">{t("Unconfirmed", "पुष्टि नहीं हुई")}</option>
              {draft.retail && <option value="listed">{t("Listed in stock · location unconfirmed", "स्टॉक में · क्षेत्र की पुष्टि बाकी")}</option>}
              <option value="confirmed">{t("Confirmed at my location", "मेरे क्षेत्र में उपलब्ध")}</option>
              <option value="out">{t("Unavailable", "उपलब्ध नहीं")}</option>
            </select></label>
          </div>
          <div className="pair">
            {field(t("Item price (₹)", "प्रोडक्ट की कीमत (₹)"), draft.price, value => updateDraft("price", value), {required: true, inputMode: "decimal", maxLength: 20})}
            {field(t("Delivery or pickup cost (₹)", "डिलीवरी या पिकअप शुल्क (₹)"), draft.delivery, value => updateDraft("delivery", value), {inputMode: "decimal", maxLength: 20})}
          </div>
          {field(t("Warranty terms", "वारंटी की शर्तें"), draft.warranty, value => updateDraft("warranty", value), {maxLength: 120})}
          <div className="actions">
            <button className="primary">{editing ? t("Save reviewed offer", "जाँचा गया ऑफ़र सहेजें") : t("Add reviewed offer", "जाँचा गया ऑफ़र जोड़ें")}</button>
            {editing && <button type="button" onClick={resetOffer}>{t("Cancel", "रद्द करें")}</button>}
          </div>
        </fieldset>
      </form>
      {offers.length >= 10 && <p>{t("Remove an offer to add another.", "नया ऑफ़र जोड़ने के लिए एक हटाएँ।")}</p>}
      {error && <p role="alert">{error}</p>}
    </section>

    {offers.length > 0 && <section className="panel" aria-label={t("Price comparison", "कीमत की तुलना")}>
      <h3>{t("Price comparison", "कीमत की तुलना")}</h3>
      {target.location.trim() && <p>{t("Delivery or pickup area", "डिलीवरी या पिकअप इलाका")} · {target.location.trim()}</p>}
      <p role="status">{result.best === null
        ? t("Compare at least two exact, available offers with confirmed costs to see the lowest total.", "सबसे कम कुल राशि के लिए कम से कम दो समान और उपलब्ध ऑफ़र की पूरी लागत जाँचें।")
        : <>{t("Lowest confirmed total", "सबसे कम पुष्ट कुल राशि")} · <strong>{money(result.best)}</strong></>}</p>
      {[...result.eligible, ...result.rows.filter(offer => offer.reason)].map(offer => <article key={offer.id} className="voice-confirm">
        <strong>{offer.seller}</strong>
        <p>{offer.retail ? t("Flipkart Affiliate API", "Flipkart Affiliate API") :
          offer.kind === "local" ? t("Local quote entered by you", "आपका दर्ज किया गया स्थानीय कोट") :
            t("Listing price entered by you", "आपकी दर्ज की हुई लिस्टिंग कीमत")} · {dateFormat.format(new Date(offer.retail?.observed_at || offer.recordedAt))}</p>
        <p>{[offer.model, offer.variant, conditions[offer.condition], offer.location].filter(Boolean).join(" · ")}</p>
        <p>{t("Item", "प्रोडक्ट")} {money(offer.pricePaise)} · {t("Delivery or pickup", "डिलीवरी या पिकअप")} {offer.total === null ? "—" : money(offer.total - offer.pricePaise)} · {t("Total", "कुल")} {offer.total === null ? t("Unconfirmed", "पुष्टि नहीं हुई") : money(offer.total)}</p>
        <p>{t("Warranty", "वारंटी")} · {offer.warranty || t("Unconfirmed", "पुष्टि नहीं हुई")}</p>
        {offer.reason ? <p>{reasons[offer.reason]}</p> : budget !== null && <p>
          {offer.total <= budget ? t("Within purchase budget", "खरीद बजट में") : t("Over purchase budget", "खरीद बजट से अधिक")}
        </p>}
        <div className="actions">
          {offer.url && <a href={offer.url} target="_blank" rel="noopener noreferrer">{t("View source", "स्रोत देखें")}</a>}
          <button type="button" aria-label={t("Edit offer from ", "ऑफ़र बदलें ") + offer.seller}
            onClick={() => editOffer(offer.id)}>{t("Edit", "बदलें")}</button>
          <button type="button" aria-label={t("Remove offer from ", "ऑफ़र हटाएँ ") + offer.seller}
            onClick={() => {
              setOffers(previous => previous.filter(item => item.id !== offer.id));
              if (editing === offer.id) resetOffer();
            }}>{t("Remove", "हटाएँ")}</button>
        </div>
      </article>)}
    </section>}
  </div>;
}
