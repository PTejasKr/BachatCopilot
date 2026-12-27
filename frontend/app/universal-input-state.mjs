const amountPattern = String.raw`(\d+(?:,\d+)*(?:\.\d{1,2})?)(?!\d|[,.]\d)`;

function amountFrom(text, split) {
  const currency = new RegExp(String.raw`(?:₹\s*|\b(?:rs\.?|inr)\s*)` + amountPattern, "gi");
  const matches = [...text.matchAll(currency)];
  if (matches.length > 1 || /\d\s*(?:[-–]|\bto\b|\bse\b)\s*(?:₹\s*)?\d/iu.test(text)) return "";
  const value = matches[0]?.[1] || (split && text.match(new RegExp(String.raw`\bsplit\s+` + amountPattern, "i"))?.[1]);
  if (!value || !/^(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value)) return "";
  const digits = value.replaceAll(",", "");
  return Number(digits) > 0 ? digits : "";
}

export function inspectInput(raw) {
  const text = raw.trim();
  const urls = [...text.matchAll(/https?:\/\/[^\s<>]+/gi)];
  const input = text.replace(/https?:\/\/[^\s<>]+/gi, " ");
  const split = /\b(split|divide|baant(?:o|na)?)\b|बाँट|बांट|विभाजित/iu.test(input);
  const tracked = /\b(owes? me|unpaid shares?|tracked shares?|pending shares?)\b|किसने पैसे नहीं दिए/iu.test(input);
  const sms = /\b(debited|credited|txn|utr|rrn|upi\s*(?:ref|txn)|bank sms)\b|डेबिट/iu.test(input);
  const outgoing = /\bdebited\b|डेबिट/iu.test(input) && !/\b(credited|reversed|failed|declined|pending|refund(?:ed)?)\b/iu.test(input);
  const payment = /\b(match (?:my |the )?payment|payment (?:evidence|proof)|upi screenshot)\b|भुगतान का प्रमाण/iu.test(input);
  const spoken = /\b(spoken|verbal|said|told me|bola(?: tha)?)\b|बोला|बताया/iu.test(input);
  const bill = /\b(invoice|estimate|quote|bill)\b|अनुमान|बिल/iu.test(input);
  const expense = /\b(spent|bought|paid|kharch|log (?:an? )?expense)\b|खर्च|चुकाए/iu.test(input);
  const question = /^(?:can|could|should|how|what|where|why|is|am|kya|kitna)\b|[?？]\s*$|क्या|कितना/iu.test(input.trim());
  const people = Number(input.match(/\b(?:between|among|for)\s+(\d{1,2})\s+(?:people|friends|persons)\b/i)?.[1]);
  let link = "";
  if (urls.length === 1) {
    try {
      const url = new URL(urls[0][0].replace(/[),.!?]+$/, ""));
      if (!url.username && !url.password) link = url.href;
    } catch {}
  }

  const choices = [];
  if (link) choices.push("link");
  if (tracked) choices.push("tracked");
  if (split && !tracked) choices.push("split");
  if (sms || payment) {
    if (outgoing && !payment && !split && !tracked) choices.push("sms");
    choices.push("payment");
  }
  if (spoken) choices.push("spoken");
  if (bill && !spoken && !split && !sms && !payment) choices.push(expense ? "invoice" : "bill");
  if (expense && !question && !sms && !payment && !spoken && !bill && !split) choices.push("expense");
  if (question || choices.length === 0) choices.push("assistant");
  return { text, choices, link, amount: amountFrom(input, split), people: people >= 2 && people <= 50 ? people : undefined };
}
