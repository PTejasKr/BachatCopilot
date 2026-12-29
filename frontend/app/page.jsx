"use client";

import {useEffect, useRef, useState} from "react";
import dynamic from "next/dynamic";
import AccessGate from "./access";
import BrandMark from "./brand-mark";
import SarvamShowcase from "./sarvam-showcase";
import {Icon, money} from "./ui";
import {BalanceTrend} from "../components/ui/budget-overview";
import {initialOverview} from "./overview-data";
import ledger from "../generated/ledger.json";
import preview from "../generated/demos.json";
import "./entry.css";
import "./landing.css";

const MoneyRiver = dynamic(() => import("../components/ui/money-river"));
const bill = preview.demos.find(({document}) => document.id === "activa-service");
const honda = preview.corpus.find(({id}) => id === "honda-grip-type2");
const replay = "/app?demo=1#xray-replay";
const lunch = {id:"landing-lunch", date:`${ledger.summary.month}-${String(ledger.summary.day).padStart(2,"0")}`, merchant:"Lunch", category:"Food", amount_paise:36000};
const overview = initialOverview(true, lunch.date);
const sameText = value => value;
const tools = [
  ["assistant","Ask a question","briefing"],
  ["budget","Check a category","budgets"],
  ["money-flow","Follow the money",null],
  ["bills","See what’s due","bills"],
];
const inputs = {
  Voice: "“Paid three sixty for lunch.”",
  "Bank SMS": "₹360 debited via UPI at the lunch counter.",
  Manual: "Lunch · Food · ₹360",
};
const faqs = [
  ["How does Bill Check compare prices?", "It looks for a published reference that matches the item on your estimate. Open the source to check the part and price for yourself."],
  ["Is the ₹350 a guaranteed saving?", "₹350 is the potential difference in the sample, based on a matching part price and skipping an elective polish. Record what you actually paid to track the outcome."],
  ["Can I try this without a key?", "Instant Demo includes the recorded bill check and a sample ledger. Live quote scans, voice transcription and other Sarvam features require an invitation code or your own Sarvam key."],
  ["Where does my data go?", "The demo and device-only workspaces use separate browser storage. An account can restore your private ledger on another device using the same host. Live Sarvam features send the inputs needed to process your request."],
];

function Brand() {
  return <a href="/" className="story-brand"><BrandMark/>BachatCopilot</a>;
}

function ReplayButton() {
  return <a className="story-button" href={replay}>Try the ₹1,154 example <span aria-hidden="true">↗</span></a>;
}

function VideoTour() {
  const [playing, setPlaying] = useState(false);
  const youtubeId = process.env.NEXT_PUBLIC_TOUR_YOUTUBE_ID;
  return <section className="story-wrap film" data-chapter="Tour" id="tour">
    <div className="story-copy story-centered">
      <p className="story-time">Take the tour</p>
      <h2>One bill to check. <em>One split to settle.</em></h2>
    </div>
    <div className="film-frame story-reveal">
      {playing ? youtubeId && /^[a-zA-Z0-9_-]{11}$/.test(youtubeId)
        ? <iframe title="BachatCopilot product tour" src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>
        : <video aria-label="BachatCopilot product tour" src="/landing/tour.mp4" controls playsInline autoPlay/>
        : <button className="film-cover" onClick={() => setPlaying(true)} aria-label="Play product tour">
          <span className="film-title">From the quote<br/>to the <em>last rupee.</em></span>
          <span className="film-play"><Icon name="play" size={17}/> Watch the tour</span>
          <span className="film-device" aria-hidden="true">
            <span><BrandMark/> BachatCopilot</span>
            <small>Available to spend</small>
            <strong>{money(ledger.summary.left)}</strong>
            <BalanceTrend summary={ledger.summary} hasBudget t={sameText}/>
            {ledger.summary.categories.slice(0,3).map(row => <span key={row.name}>{row.name}<b>{money(row.spent)}</b></span>)}
          </span>
        </button>}
    </div>
  </section>;
}

function ChapterRail() {
  const rail = useRef(null);
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll("#story-main > section"));
    let frame = 0;
    function update() {
      frame = 0;
      const current = sections.findLast(section => section.getBoundingClientRect().top <= innerHeight * .44);
      rail.current.textContent = current?.dataset.chapter || current?.querySelector("h2")?.textContent || "Overview";
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    update();
    window.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);
  return <div className="chapter-rail" aria-hidden="true"><span ref={rail}/><i/></div>;
}

function Receipt() {
  return <div className="story-receipt">
    <div className="receipt-heading"><span>WORKSHOP COPY</span><span>EST. 001</span></div>
    <strong>Service estimate</strong>
    <p>Activa · Sample</p>
    <dl>{bill.document.lines.map(row => <div key={row.id}>
      <dt>{row.description.split(" - ")[0]}</dt><dd>{money(row.line_paise)}</dd>
    </div>)}</dl>
    <div className="receipt-total"><span>Estimated total</span><b>₹1,154</b></div>
    <div className="receipt-tear" aria-hidden="true"/>
  </div>;
}

function Art({kind, className = ""}) {
  return <img className={"story-art " + className} src={"/landing/" + kind + ".webp"} alt="" width="720" height={kind === "thali" ? 540 : 480} loading="lazy"/>;
}

function Phone({children, stage, title, icon}) {
  return <div className={"log-phone " + stage}>
    <div className="phone-glass">
      <div className="phone-status" aria-hidden="true">
        <b>9:41</b><i/><div><span className="cell-bars"/><span className="wifi"/><span className="battery"/></div>
      </div>
      <div className="phone-title"><Icon name={icon}/>{title}<BrandMark/></div>
      {children}
    </div>
  </div>;
}

function QuickLog({saved, onSave, budget}) {
  const [method, setMethod] = useState("Voice");
  const voice = method === "Voice";
  const manual = method === "Manual";
  return <section className="story-wrap log-story" id="quick-log" data-chapter="Quick Log">
    <div className="story-intro">
      <div className="story-copy">
        <p className="story-time"><span/> 1:20 pm · How Sarvam voice entry works</p>
        <h2>Lunch is over. <em>Log it on the walk.</em></h2>
      </div>
      <div>
        <p>One ₹360 lunch, three ways to log it. Try the sample and see what changes in your budget.</p>
        <div className="story-options" role="group" aria-label="Logging method">
          {Object.keys(inputs).map(option => <button key={option} type="button" aria-pressed={option === method} onClick={() => setMethod(option)}>{option}</button>)}
        </div>
      </div>
    </div>
    <ol className="log-steps" key={method}>
      <li>
        <Phone stage="log-listen" icon={voice ? "mic" : manual ? "plus" : "chat"} title={voice ? "Voice entry" : method}>
          <div className="phone-transcript">
            <small>{voice ? "Saaras · Sample transcript" : manual ? "Expense details" : "Pasted message"}</small>
            <strong>{inputs[method]}</strong>
          </div>
          {voice ? <div className="recording">
            <div className="sound-bars" aria-hidden="true">
              {[8,15,9,22,12,30,48,19,34,15,41,56,26,35,14,23,9,18,10,21,32,43,25,12,18,9,15,7].map((height, i) =>
                <i key={i} style={{height:height / 3 + "cqw",animationDelay:i * -.13 + "s"}}/>)}
            </div>
            <div className="mic-orb"><Icon name="mic" size={32}/></div>
            <small>English + हिन्दी</small>
          </div> : <Art kind="thali" className="lunch-art"/>}
        </Phone>
        <h3>{voice ? "Say what you spent" : manual ? "Type in the details" : "Paste the bank message"}</h3>
        <p>{voice ? "Saaras transcribes your words, even when you mix Hindi and English." : manual ? "Enter the amount, merchant and category yourself." : "Copy the debit alert into BachatCopilot to start an entry."}</p>
      </li>
      <li>
        <Phone stage="log-extract" title={voice ? "Sarvam 105B" : "Entry details"} icon="spark">
          <div className="phone-transcript">
            <small>{voice ? "From your transcript" : "Expense details"}</small>
            <strong>{voice ? <>Paid <mark>₹360</mark> for <mark>lunch</mark>.</> : manual ? <>Lunch · <mark>Food</mark><br/><mark>₹360</mark></> : <><mark>₹360</mark> debited via UPI at the <mark>lunch counter</mark>.</>}</strong>
          </div>
          <div className="phone-sheet">
            <b>Draft expense</b>
            <div><Icon name="wallet"/>Amount <b>₹360</b></div>
            <div><Icon name="food"/>Category <b>Food</b></div>
            <div><Icon name="calendar"/>Date <b>Today</b></div>
          </div>
        </Phone>
        <h3>{voice ? "From speech to a draft" : "Check the details"}</h3>
        <p>{voice ? "Sarvam 105B picks out the amount and suggests a category from the transcript." : "Review the amount and choose Food for this lunch."}</p>
      </li>
      <li>
        <Phone stage="log-review" icon={saved ? "check" : "wallet"} title={saved ? "Expense saved" : "Review expense"}>
          <div className="phone-budget">
            <small>Available to spend</small>
            <strong>{money(budget.left)}</strong>
            <small>{saved ? "After lunch" : "Before lunch"}</small>
            <BalanceTrend summary={budget} hasBudget t={sameText}/>
          </div>
          <div className="phone-sheet">
            <div className="phone-expense"><Icon name="food"/>Lunch <b>₹360</b></div>
            <div>Category <b>Food</b></div>
            <div>Food budget left <b>{money(ledger.summary.categories[0].remaining_paise - (saved ? lunch.amount_paise : 0))}</b></div>
            <button className="story-control" type="button" onClick={() => onSave(!saved)}>{saved ? "Undo sample expense" : "Save sample expense"}</button>
          </div>
        </Phone>
        <h3>You decide when it counts</h3>
        <p role="status">{saved ? "Lunch is in the sample ledger. Your available budget is ₹360 lower." : "Check the draft, then save it to update the sample budget below."}</p>
      </li>
    </ol>
    <a href="/app?demo=1#voice" className="source-link">Try the voice sample in the app ↗</a>
  </section>;
}

const screens = [
  ["voice","Voice entry","Say the amount.","Check the draft."],
  ["receipt","Receipt","Pick a receipt.","Review the bill."],
  ["intake","Bank SMS","Paste the alert.","Find the debit."],
  ["activity","Activity","Find a payment.","See the details."],
  ["split","UPI split","One table.","Everyone’s share."],
  ["assistant","Ask Sarvam","Ask a question.","Talk it through."],
  ["budgets","Budgets","Set a limit.","See what’s left."],
  ["recurring","Recurring","Rent and bills.","See what’s due."],
  ["insights","Insights","Zoom out.","Follow the money."],
  ["dashboard","Home","End the day.","Check the month."],
];

function ScreenTour() {
  const tour = useRef(null);
  const strip = useRef(null);
  const track = useRef({distance:0, offset:0, left:0});
  const [edges, setEdges] = useState({start:true, end:false});

  useEffect(() => {
    const section = tour.current;
    const gallery = strip.current;
    const header = document.querySelector(".story-header");
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const state = track.current;

    function sync() {
      if (!state.distance) return;
      const progress = state.offset - section.getBoundingClientRect().top;
      const left = Math.max(0, Math.min(progress, state.distance));
      if (Math.abs(gallery.scrollLeft - left) > .5) gallery.scrollLeft = left;
      state.left = gallery.scrollLeft;
    }

    function measure() {
      state.offset = header.offsetHeight;
      const height = window.innerHeight - state.offset;
      const pinned = !motion.matches && height >= 490;
      section.toggleAttribute("data-pinned", pinned);
      section.style.setProperty("--tour-top", state.offset + "px");
      section.style.setProperty("--tour-height", height + "px");
      state.distance = pinned ? gallery.scrollWidth - gallery.clientWidth : 0;
      section.style.setProperty("--tour-travel", state.distance + "px");
      sync();
      updateEdges();
    }

    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(gallery);
    motion.addEventListener("change", measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", sync, {passive:true});
    measure();
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", measure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", sync);
    };
  }, []);

  function updateEdges() {
    const {scrollLeft, scrollWidth, clientWidth} = strip.current;
    const start = scrollLeft < 2;
    const end = scrollLeft + clientWidth >= scrollWidth - 2;
    setEdges(previous => previous.start === start && previous.end === end ? previous : {start,end});
  }

  function moveTo(left, behavior) {
    const {distance, offset} = track.current;
    if (!distance) {
      strip.current.scrollTo({left});
      return;
    }
    const start = window.scrollY + tour.current.getBoundingClientRect().top - offset;
    window.scrollTo({top:start + Math.max(0, Math.min(left, distance)), behavior});
  }

  function handleSwipe() {
    updateEdges();
    const {distance, left} = track.current;
    const current = strip.current.scrollLeft;
    if (distance && Math.abs(current - left) > 1) {
      track.current.left = current;
      moveTo(current, "instant");
    }
  }

  function advance(direction) {
    const [first, second] = strip.current.children;
    const step = second.offsetLeft - first.offsetLeft;
    moveTo(strip.current.scrollLeft + direction * step, "smooth");
  }

  return <section className="story-wrap screen-tour" id="screens" data-chapter="App tour" ref={tour}>
    <div className="screen-stage">
      <div className="story-intro">
        <div className="story-copy"><p className="story-time">Inside BachatCopilot</p><h2>Ten screens. <em>One money diary.</em></h2></div>
        <div><p>Scroll or swipe through the app. Select a screen to open it in the demo.</p>
          <div className="screen-arrows">
            <button aria-label="Previous screen" disabled={edges.start} onClick={() => advance(-1)}>←</button>
            <button aria-label="Next screen" disabled={edges.end} onClick={() => advance(1)}>→</button>
          </div>
        </div>
      </div>
      <div className="screen-strip" ref={strip} onScroll={handleSwipe} role="region" aria-label="App screenshots">
        {screens.map(([id,label,title,payoff]) => (
          <div className="screen-slot" key={id}>
            <a href={"/app?demo=1#" + id}>
              <small>{label} ↗</small>
              <h3>{title}<em>{payoff}</em></h3>
              <img src={`/landing/screen-${id}.webp`} alt={label + " in the sample workspace"} width="390" height="810" loading="lazy"/>
            </a>
          </div>
        ))}
      </div>
    </div>
  </section>;
}

function Split() {
  const [language, setLanguage] = useState("en-IN");
  const [settled, setSettled] = useState(false);
  return <div className="story-panel story-split">
    <div className="story-panel-title"><Icon name="split" size={18}/>Lunch for two <small>₹360 paid</small></div>
    <div className="story-shares"><div>You<strong>₹180</strong></div><div>Ananya<strong>₹180</strong></div></div>
    <div className="story-options" role="group" aria-label="Reminder language">
      <button type="button" aria-pressed={language === "en-IN"} onClick={() => setLanguage("en-IN")}>English</button>
      <button type="button" aria-pressed={language === "hi-IN"} onClick={() => setLanguage("hi-IN")}>हिन्दी</button>
    </div>
    <blockquote lang={language} aria-live="polite">{language === "en-IN"
      ? "Hi Ananya, could you send your share of ₹180 when you get a chance? Thanks!"
      : "नमस्ते Ananya, समय मिले तो कृपया अपना ₹180 का हिस्सा भेज दें। धन्यवाद!"}</blockquote>
    <div className="story-item"><span role="status">{settled ? "Settled" : "₹180 pending"}<small>Reminder preview</small></span>
      <button type="button" className="story-control" onClick={() => setSettled(!settled)}>{settled ? "Undo" : "Mark settled"}</button></div>
  </div>;
}

function Tour({entries}) {
  const [selected, select] = useState("money-flow");
  const active = tools.find(([id]) => id === selected);
  function choose(id) { select(selected === id ? null : id); }
  return <div className="story-tour">
    <div className="story-tour-controls" role="group" aria-label="Product previews">
      {tools.map(([id, label]) => <button key={id} id={id} type="button" aria-expanded={selected === id} aria-controls="story-tour-preview" onClick={() => choose(id)}>{label} <span aria-hidden="true">{selected === id ? "−" : "+"}</span></button>)}
    </div>
    <div id="story-tour-preview" hidden={!active}>
      {active && <div className="story-panel" role="region" aria-labelledby={selected}>
        {selected === "assistant" && <><div className="story-panel-title">Voiced Assistant</div><blockquote>“How much can I still spend on food?”</blockquote><p>You have {money(ledger.summary.categories[0].remaining_paise)} left in your sample Food budget before lunch.</p></>}
        {selected === "budget" && <><div className="story-panel-title">Monthly budget</div>{ledger.summary.categories.slice(0,3).map(category => <div className="story-item" key={category.name}><span>{category.name}</span><strong>{money(category.spent)} / {money(category.budget)}</strong></div>)}</>}
        {selected === "money-flow" && <MoneyRiver entries={entries} income={overview.income} history={overview.history} today={lunch.date} locale="en-IN" t={sameText}/>}
        {selected === "bills" && <><div className="story-panel-title">Upcoming bills</div>{overview.bills.map(item => <div className="story-item" key={item.id}><span>{item.name}</span><strong>{money(item.amount_paise)}</strong></div>)}</>}
        {active[2] && <a href={`/app?demo=1#${active[2]}`}>Open in the demo ↗</a>}
      </div>}
    </div>
  </div>;
}

export default function Landing() {
  const [saved, setSaved] = useState(false);
  const summary = ledger.summary;
  const budget = saved ? {
    ...summary,
    left: summary.left - lunch.amount_paise,
    spent: summary.spent + lunch.amount_paise,
    daily: summary.daily.map((amount, index) => index >= summary.day - 1 ? amount + lunch.amount_paise : amount),
  } : summary;
  const entries = saved ? [...ledger.state.entries, lunch] : ledger.state.entries;
  return <AccessGate>{({start}) => <div className="bachat-story" id="top">
    <a className="story-skip" href="#story-main">Skip to content</a>
    <header className="story-header">
      <Brand/>
      <nav aria-label="Page sections"><a href="#tour">Watch tour</a><a href="#bill-check">Bill Check</a><a href="#sarvam">How Sarvam works</a><a href="#screens">App tour</a><a href="#privacy">FAQ</a></nav>
      <div className="header-actions"><a href="/app?account=signin">Sign in</a><a className="story-button" href="/app?demo=1">Try demo ↗</a></div>
    </header>
    <ChapterRail/>
    <main id="story-main">
      <section className="story-wrap story-hero" data-chapter="Overview">
        <div className="story-copy">
          <a className="tour-link" href="#tour"><Icon name="play" size={16}/> Preview the app</a>
          <h1>What you spend.<em>What you keep.</em></h1>
          <p>Check a quote before you pay, log expenses by voice and split bills with friends. See what’s left for the month.</p>
          <div className="story-actions"><a className="story-button" href="/app?demo=1">Explore the app ↗</a><a className="bill-link" href="#bill-check">Check a sample bill ↓</a></div>
          <small>Instant demo · No sign-up needed</small>
        </div>
        <div className="coin-stage">
          <img className="coin" src="/landing/rupee.webp" alt="" width="960" height="960" fetchPriority="high"/>
          <div className="coin-note"><Icon name="wallet" size={18}/><span><b>{money(summary.left)} left</b>Sample budget</span></div>
        </div>
      </section>
      <VideoTour/>
      <SarvamShowcase/>
      <section className="story-wrap garage" id="bill-check" data-chapter="Bill Check">
        <div className="garage-art">
          <Receipt/>
          <Art kind="scooter-key" className="story-key"/>
          <div className="price-tag">Honda MRP <b>₹54</b></div>
        </div>
        <div className="garage-steps">
          <div className="story-copy story-reveal">
            <p className="story-time"><span/> Saturday · 10:15 am · At the garage</p>
            <h2>₹1,154 for service. <em>What’s in there?</em></h2>
            <p>Start with a handwritten Activa estimate. Sarvam Document AI reads the line items. Prism classifies the charges, and Bill Check looks for matching published prices.</p>
            <a className="source-link" href={replay}>Open the recorded scan ↗</a>
          </div>
          <div className="story-copy story-reveal">
            <p className="story-time"><span/> 10:16 am · The grip cover</p>
            <h2>Quoted at ₹154. <em>Listed at ₹54.</em></h2>
            <p>Same Type 2 grip cover, part {honda.part_number}. That’s ₹100 worth asking about.</p>
            <img className="bill-crop" src="/evidence/activa-grip-crop.png" alt="Handwritten grip cover line in the estimate" loading="lazy"/>
            <a className="source-link" href={honda.source} target="_blank" rel="noreferrer">See Honda’s price ↗</a>
          </div>
          <div className="story-copy story-reveal">
            <p className="story-time"><span/> 10:17 am · Back at the counter</p>
            <h2>Know the price. <em>Find the words.</em></h2>
            <blockquote>“{bill.document.scripts["en-IN"]}”</blockquote>
            <div className="spoken-offer">Sarvam 105B helps draft the reply. Hear Bulbul read the recorded offer.
              <audio controls preload="none" aria-label="Recorded Bulbul counter-offer" src="/api/activa-replay/speech"/>
            </div>
            <p>Correcting the ₹100 difference and skipping the ₹250 polish could save you ₹350. Record the final price when you pay.</p>
            <div className="story-actions"><ReplayButton/></div>
          </div>
        </div>
      </section>

      <QuickLog saved={saved} onSave={setSaved} budget={budget}/>
      <section className="story-wrap story-scene story-reverse" id="upi" data-chapter="UPI Split">
        <div className="story-copy"><p className="story-time"><span/> 1:25 pm · You picked up the bill</p><h2>You paid ₹360. <em>Who owes what?</em></h2><p>Draft a reminder for Ananya’s ₹180 share. Try the English and Hindi templates here. In live mode, Mayura translates the wording and Bulbul reads it aloud.</p></div>
        <div className="story-stage story-reveal"><div className="story-token" aria-hidden="true">LUNCH<br/><b>TABLE 02</b><br/>₹360</div><Split/></div>
      </section>
      <section className="story-evening" data-chapter="Budget">
        <div className="story-wrap story-scene">
          <div className="story-copy"><p className="story-time"><span/> 8:40 pm · Back home</p><h2>The day’s done. <em>What’s left this month?</em></h2><p>See what you can still spend and where the rest went.</p></div>
          <div className="story-panel story-balance story-reveal">
            <div className="story-panel-title"><Icon name="wallet" size={18}/>Overview <small>Sample budget</small></div>
            <span>Available to spend</span><strong aria-live="polite">{money(budget.left)}</strong>
            <p>{saved ? "Includes the ₹360 lunch." : "Before logging the ₹360 lunch."}</p>
            <BalanceTrend summary={budget} hasBudget t={sameText}/>
            <button className="story-control" type="button" onClick={() => setSaved(!saved)}>{saved ? "Undo sample expense" : "Add sample lunch"}</button>
          </div>
        </div>
      </section>
      <ScreenTour/>
      <section className="story-wrap story-extra" id="features" data-chapter="Features">
        <div className="story-copy"><h2>Four ways to see <em>where it went.</em></h2></div>
        <Tour entries={entries}/>
      </section>
      <section className="story-wrap story-extra story-faq" id="privacy" data-chapter="FAQ">
        <div className="story-copy"><h2>Good to know.</h2></div>
        <div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}
          <details id="stack"><summary>What powers the live features?</summary><p>Sarvam Document AI reads estimates, Sarvam 105B drafts replies, Prism flags optional charges, Saaras transcribes voice entries, Dictate prepares multiple expense drafts from one note, Mayura translates, Bulbul reads responses aloud, and Token Factory suggests merchant matches.</p></details>
        </div>
      </section>
      <section className="story-wrap story-close" id="access" data-chapter="Get started">
        <div className="story-copy"><h2>Got a bill in hand? <em>Start with ours.</em></h2><div className="story-actions"><ReplayButton/><button type="button" className="story-text-button" onClick={start}>Set up live access</button></div></div>
        <Art kind="scooter-key" className="story-close-key"/>
      </section>
    </main>
    <footer className="story-wrap story-footer"><Brand/><nav aria-label="Footer navigation"><a href="/judge">Guided walkthrough</a><a href="/app?account=register">Create account</a><a href="#top">Back to top ↑</a></nav></footer>
  </div>}</AccessGate>;
}
