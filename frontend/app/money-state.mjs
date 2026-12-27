export function priceInPaise(value, allowZero = false) {
  const text = value.trim();
  if (!/^(?:\d{1,11}|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
  const [rupees, fraction = ""] = text.replaceAll(",", "").split(".");
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  return paise <= 10 ** 12 && (allowZero || paise > 0) ? paise : null;
}
