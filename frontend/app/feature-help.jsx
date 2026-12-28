"use client";

import {Icon} from "./ui";
import "./feature-help.css";

const guides = {
  dashboard: ["See this month’s spending and budget.", "Select a day or category to see the entries behind the total.", "इस महीने का खर्च और बजट देखें।", "कुल के पीछे की एंट्री देखने के लिए दिन या श्रेणी चुनें।"],
  activity: ["Find, review, and export your income and expenses.", "Search by merchant or amount, then open an entry to see or edit its details.", "अपनी आय और खर्च खोजें और निर्यात करें।", "व्यापारी या राशि खोजें, फिर विवरण देखने या बदलने के लिए एंट्री खोलें।"],
  inbox: ["Review reminders and budget suggestions.", "Open a pending item to check its details before acting.", "रिमाइंडर और बजट सुझाव देखें।", "कार्रवाई से पहले बाकी आइटम का विवरण खोलें।"],
  insights: ["See spending patterns and top merchants.", "Open a merchant to see its transactions, or use Money River to explore cash flow.", "खर्च के रुझान और मुख्य व्यापारी देखें।", "व्यापारी के लेनदेन खोलें या मनी रिवर में नकदी प्रवाह देखें।"],
  recurring: ["Track due bills and free trials.", "Open Manage bills to add one. Select a due item to record, link, or skip its payment.", "देय बिल और मुफ़्त ट्रायल ट्रैक करें।", "बिल जोड़ने के लिए बिल प्रबंधित करें खोलें। भुगतान दर्ज करने, जोड़ने या छोड़ने के लिए देय आइटम चुनें।"],
  sharing: ["Keep a common record of bills and settlements with a group.", "Create a group or join by code, then review a bill before sharing it.", "समूह के बिल और भुगतान का साझा रिकॉर्ड रखें।", "समूह बनाएँ या कोड से जुड़ें, फिर साझा करने से पहले बिल की समीक्षा करें।"],
  categories: ["Organize expenses and income with categories.", "Expand a group to see subcategories, or switch one off to hide it from new entries.", "खर्च और आय को श्रेणियों में रखें।", "उपश्रेणियाँ देखने के लिए समूह खोलें या नई एंट्री से कोई श्रेणी छिपाएँ।"],
  merchants: ["See spending and entries for each merchant.", "Search by name, choose a merchant, then open its Activity entries.", "हर व्यापारी का खर्च और एंट्री देखें।", "नाम खोजें, व्यापारी चुनें, फिर उसके लेनदेन खोलें।"],
  import: ["Bring multiple entries into your ledger from a CSV.", "Upload the file, check flagged rows, and choose which entries to save.", "CSV से एक साथ कई एंट्री जोड़ें।", "फ़ाइल अपलोड करें, चिह्नित पंक्तियाँ जाँचें और सहेजने वाली एंट्री चुनें।"],
  settings: ["Manage your workspace, Sarvam access, and exports.", "Choose AI and privacy to change access, or Your data to download a copy.", "कार्यक्षेत्र, Sarvam एक्सेस और निर्यात प्रबंधित करें।", "एक्सेस के लिए AI और गोपनीयता, या कॉपी डाउनलोड करने के लिए आपका डेटा चुनें।"],
  budgets: ["Set monthly limits and see what you have left.", "Set or edit your budget, then open a category for details.", "मासिक सीमा तय करें और बची राशि देखें।", "बजट तय करें या बदलें, फिर विवरण के लिए श्रेणी खोलें।"],
  checks: ["Review quotes, compare offers, and track savings.", "Start with Bill Check for a quote or Buy Smart for a product link.", "कोटेशन और ऑफ़र जाँचें तथा बचत देखें।", "कोटेशन के लिए बिल जाँच या प्रोडक्ट लिंक के लिए स्मार्ट खरीद खोलें।"],
  voice: ["Turn a spoken purchase into an editable entry.", "Record the amount and merchant, or try the sample. Check the draft before saving.", "बोले हुए खर्च से बदलने योग्य एंट्री बनाएँ।", "राशि और व्यापारी बोलें या नमूना आज़माएँ। सहेजने से पहले ड्राफ़्ट जाँचें।"],
  receipt: ["Read a receipt or bill from a photo or PDF.", "Choose a file, then check whether it is a paid purchase or a quote before continuing.", "तस्वीर या PDF से रसीद या बिल पढ़ें।", "फ़ाइल चुनें, फिर जाँचें कि यह भुगतान की रसीद है या कोटेशन।"],
  manual: ["Record an expense or income directly.", "Choose the direction and enter the amount, merchant, and date. Review the fields before saving.", "खर्च या आय सीधे दर्ज करें।", "प्रकार चुनें और राशि, व्यापारी और तारीख भरें। सहेजने से पहले जाँचें।"],
  text: ["Turn a written purchase into a draft.", "Describe the merchant and amount, then review the resulting entry.", "लिखे हुए खर्च से ड्राफ़्ट बनाएँ।", "व्यापारी और राशि लिखें, फिर एंट्री की समीक्षा करें।"],
  sms: ["Extract details from a bank or UPI message.", "Paste the alert, then check the amount and merchant before saving.", "बैंक या UPI संदेश से जानकारी लें।", "संदेश पेस्ट करें और सहेजने से पहले राशि और व्यापारी जाँचें।"],
  add: ["Choose how to record money in or out.", "Start with Voice, Receipt, or Manual, then review your entry before saving.", "आय या खर्च दर्ज करने का तरीका चुनें।", "आवाज़, रसीद या मैन्युअल से शुरू करें और सहेजने से पहले जाँचें।"],
  intake: ["Open the right tool from what you already have.", "Paste a message or product link, or upload a document. Review the suggested next step.", "अपने इनपुट से सही टूल खोलें।", "संदेश या लिंक पेस्ट करें, या दस्तावेज़ अपलोड करके सुझाया गया अगला कदम देखें।"],
  xray: ["Review the charges on an estimate or invoice.", "Upload a file or try the sample. Open a flagged line to see its evidence and what to ask.", "अनुमान या बिल के शुल्क जाँचें।", "फ़ाइल अपलोड करें या नमूना आज़माएँ। प्रमाण और सवाल के लिए चिह्नित पंक्ति खोलें।"],
  "buy-smart": ["Compare a product listing with other offers.", "Paste a listing URL and review the matches, delivery costs, and availability.", "प्रोडक्ट के ऑफ़र की तुलना करें।", "लिस्टिंग का लिंक पेस्ट करके मिलते ऑफ़र, डिलीवरी खर्च और उपलब्धता देखें।"],
  split: ["Calculate shares and track who owes you.", "Choose an expense or enter a total, add people, then review their shares before tracking.", "हिस्से निकालें और बकाया देखें।", "खर्च या कुल राशि चुनें, लोग जोड़ें और ट्रैक करने से पहले हिस्से जाँचें।"],
  assistant: ["Ask Sarvam about spending and budgets.", "Type or speak a question. Review any proposed change before applying it.", "Sarvam से खर्च और बजट के बारे में पूछें।", "सवाल लिखें या बोलें। किसी बदलाव को लागू करने से पहले उसकी समीक्षा करें।"],
  bills: ["Track bills, trials, and payment dates.", "Add a bill and due date, or open a saved bill to update it.", "बिल, ट्रायल और देय तारीखें देखें।", "बिल और तारीख जोड़ें या बदलाव के लिए सहेजा बिल खोलें।"],
  savings: ["Review savings from recorded invoice comparisons.", "Open a saved case to check the original quote, payment, and recorded difference.", "दर्ज बिल तुलना से बचत देखें।", "मूल अनुमान, भुगतान और अंतर देखने के लिए मामला खोलें।"],
  goals: ["Put confirmed savings toward a target.", "Create a goal, then assign eligible savings from a matched payment.", "पुष्ट बचत को लक्ष्य के लिए रखें।", "लक्ष्य बनाएँ और मिलान किए गए भुगतान से योग्य बचत जोड़ें।"],
  income: ["Record money you received.", "Enter the source, amount, and date before saving.", "मिली हुई रकम दर्ज करें।", "सहेजने से पहले स्रोत, राशि और तारीख भरें।"],
  search: ["Find pages, tools, or saved entries from one place.", "Type a name or merchant and select a match. Ctrl or ⌘ K opens search.", "एक जगह से पेज, टूल या एंट्री खोजें।", "नाम या व्यापारी लिखें और परिणाम चुनें। Ctrl या ⌘ K से खोज खोलें।"],
};

export default function FeatureHelp({feature,t,placement="toolbar"}){
  const guide=guides[feature];
  if(!guide)return null;
  const [what,how,whatHi,howHi]=guide;
  return <details className="feature-help" data-placement={placement} onKeyDown={event=>{
    if(event.key==="Escape"&&event.currentTarget.open){
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.open=false;
      event.currentTarget.querySelector("summary").focus();
    }
  }}>
    <summary aria-label={t("About this feature","इस सुविधा के बारे में")}><Icon name="info" size={18}/></summary>
    <div className="feature-help-copy">
      <p><strong>{t("What it does","यह क्या करता है")}</strong> {t(what,whatHi)}</p>
      <p><strong>{t("How to use it","कैसे इस्तेमाल करें")}</strong> {t(how,howHi)}</p>
    </div>
  </details>;
}