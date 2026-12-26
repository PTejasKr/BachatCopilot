function sameDocument(first, second) {
  return first.scan_id === second.scan_id ||
    Boolean(first.fingerprint && first.fingerprint === second.fingerprint);
}

export function recordSavingsCase(records, entry) {
  if (records.some(row => row.id === entry.id ||
    [row.original, row.revised].some(document =>
      sameDocument(document, entry.original) || sameDocument(document, entry.revised)))) {
    return records;
  }
  return [entry, ...records];
}

export function savingsSummary(records) {
  let reductions = 0;
  let increases = 0;
  for (const row of records) {
    if (row.delta_paise < 0) reductions -= row.delta_paise;
    else increases += row.delta_paise;
  }
  return { reductions, increases, net: reductions - increases };
}
