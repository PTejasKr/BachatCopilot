"use client";

import {createRef, useRef, useState} from "react";
import {AudioLines, FileScan, Languages, ListChecks, NotebookPen, Store, Sparkles, Volume2} from "lucide-react";
import AnimatedBeam from "../components/ui/animated-beam";

const products = [
  {
    name: "Document AI", icon: FileScan, task: "Read a handwritten bill",
    title: "A ₹1,154 estimate, line by line.",
    detail: "Document AI extracts the charges and their positions on the page. Bill Check uses those positions to show the exact row behind the ₹154 grip cover.",
    link: "/app?demo=1#xray-replay", action: "Replay the scan",
  },
  {
    name: "Saaras", icon: AudioLines, task: "Transcribe a voice note",
    title: "“Paid three sixty for lunch.”",
    detail: "Saaras transcribes up to 30 seconds of speech, even when you switch between Hindi and English. Quick Log passes the transcript to Sarvam 105B.",
    link: "#quick-log", action: "Follow the voice note",
  },
  {
    name: "Sarvam Prism", icon: ListChecks, task: "Classify each charge",
    title: "Is the ₹250 polish optional?",
    detail: "Prism classifies each charge and returns a confidence score. Bill Check applies its own rules before suggesting which extras you can skip.",
    link: "#bill-check", action: "See the breakdown",
  },
  {
    name: "Sarvam 105B", icon: Sparkles, task: "Draft a counter-offer",
    title: "“Could we settle at ₹804?”",
    detail: "Bill Check compares the grip price and sets aside the optional polish. Sarvam 105B helps put the offer into words. It also structures voice entries and answers budget questions.",
    link: "/app?demo=1#assistant", action: "Open Ask Sarvam",
  },
  {
    name: "Mayura", icon: Languages, task: "Translate a reminder",
    title: "“कृपया अपना ₹180 का हिस्सा भेज दें।”",
    detail: "Mayura translates reminder wording into five Indian languages. BachatCopilot inserts the name, amount and UPI link after translation so the payment details stay exact.",
    link: "#upi", action: "Try the reminder templates",
  },
  {
    name: "Bulbul", icon: Volume2, task: "Hear the reply",
    title: "Listen before you ask.",
    detail: "Hear Bulbul read the recorded Activa counter-offer. In the live app, it can also read your budget briefing and payment reminders.",
    audio: "/api/activa-replay/speech",
  },
  {
    name: "Dictate", icon: NotebookPen, task: "Log several expenses",
    title: "One note. Three expenses.",
    detail: "₹80 for chai, ₹240 for lunch, ₹160 for an auto. Dictate turns your note into separate drafts. Check each amount and category before saving them together.",
    link: "/app?demo=1&capture=dictate#voice", action: "Try the three-expense note",
  },
  {
    name: "Token Factory", icon: Store, task: "Match merchant names",
    title: "“Swiggy order” → “Swiggy”",
    detail: "Token Factory compares the draft merchant name with recent names from your ledger. Review the suggestion, then choose which name to save.",
    link: "/app?demo=1&capture=merchant-match#voice", action: "Try merchant matching",
  },
];

export default function SarvamShowcase() {
  const container = useRef(null);
  const hub = useRef(null);
  const [nodes] = useState(() => products.map(() => createRef()));
  const [selected, select] = useState(0);
  const active = products[selected];

  return <section className="story-wrap sarvam-showcase" id="sarvam" data-chapter="Sarvam" aria-labelledby="sarvam-title">
    <div className="story-copy story-centered">
      <p className="story-time">Built with Sarvam AI</p>
      <h2 id="sarvam-title">Eight Sarvam products. <em>One copilot.</em></h2>
      <p>Choose a product to see how it helps you check a bill, log an expense or ask for your share.</p>
    </div>
    <div className="beam-map" ref={container} role="group" aria-label="Sarvam products">
      <div className="beam-hub" ref={hub}><img src="/landing/rupee.webp" alt="BachatCopilot" width="100" height="100"/><span>BachatCopilot</span></div>
      {products.map(({name, icon: Icon, task}, index) => (
        <button key={name} ref={nodes[index]} type="button" className="beam-node"
          aria-controls="sarvam-example" aria-pressed={selected === index}
          onClick={() => select(index)}>
          <Icon aria-hidden="true" strokeWidth={1.6}/>
          <span>{name}<small>{task}</small></span>
        </button>
      ))}
      {nodes.map((node, index) => (
        <AnimatedBeam key={products[index].name} className="sarvam-beam"
          containerRef={container} fromRef={node} toRef={hub}
          curvature={[-38, 0, 38][index % 3]} reverse={index >= 3}
          duration={2.6} delay={index * .32} repeatDelay={.35}
          pathOpacity={index === selected ? .59 : .19}
          pathWidth={index === selected ? 2.2 : 1.3}
          gradientStartColor="#9e9c97" gradientStopColor="#ffffff"/>
      ))}
    </div>
    <div className="beam-result" id="sarvam-example" aria-live="polite">
      <div key={active.name}>
        <small>{active.name}</small>
        <h3>{active.title}</h3>
        <p>{active.detail}</p>
      </div>
      {active.audio
        ? <audio controls preload="none" aria-label="Bulbul sample from Bill Check" src={active.audio}/>
        : <a className="story-button" href={active.link}>{active.action} ↗</a>}
    </div>
  </section>;
}
