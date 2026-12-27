function normalizeIdentity(value) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function priceInPaise(value, allowZero = false) {
  const text = value.trim();
  if (!/^(?:\d{1,11}|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
  const [rupees, fraction = ""] = text.replaceAll(",", "").split(".");
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  return paise <= 10 ** 12 && (allowZero || paise > 0) ? paise : null;
}

export function purchaseLink(value) {
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" && !url.username && !url.password && !url.port && url.href.length <= 2048) {
      url.hash = "";
      return url.href;
    }
  } catch {}
  return "";
}

export function compareOffers(target, offers) {
  const sku = normalizeIdentity(target.model);
  const variant = normalizeIdentity(target.variant);
  const location = normalizeIdentity(target.location);
  const rows = offers.map(offer => {
    const price = priceInPaise(offer.price);
    const delivery = priceInPaise(offer.delivery, true);
    const total = price === null || delivery === null ? null : price + delivery;
    let reason = null;
    if (offer.stock === "out" && (!offer.location || normalizeIdentity(offer.location) === location)) reason = "out";
    else if (!sku || !variant || !offer.model.trim() || !offer.variant.trim() || !offer.condition) reason = "identity";
    else if (normalizeIdentity(offer.model) !== sku || normalizeIdentity(offer.variant) !== variant || offer.condition !== target.condition) reason = "variant";
    else if (!location || offer.stock !== "confirmed" || normalizeIdentity(offer.location) !== location) reason = "availability";
    else if (total === null) reason = "delivery";
    return { ...offer, pricePaise: price, total, reason };
  });
  const eligible = rows.filter(row => !row.reason).sort((a, b) => a.total - b.total);
  const incomplete = rows.some(row => ["identity", "availability", "delivery"].includes(row.reason));
  return { rows, eligible, best: eligible.length >= 2 && !incomplete ? eligible[0].total : null };
}
