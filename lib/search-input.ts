/** "0712 345 678", "254712345678", "+254 712 345678" → "+254712345678". null if not a Kenyan mobile. */
export function normalisePhone(q: string): string | null {
  const digits = q.replace(/[\s\-()]/g, "");
  const m = /^(?:\+?254|0)([17]\d{8})$/.exec(digits);
  return m ? `+254${m[1]}` : null;
}

/** "nmk 7q4x 29tb", "NMK7Q4X29TB" → "NMK-7Q4X-29TB". null if it isn't shaped like a patient code. */
export function normaliseCode(q: string): string | null {
  const c = q.replace(/[\s-]/g, "").toUpperCase();
  const m = /^NMK([0-9A-Z]{4})([0-9A-Z]{4})$/.exec(c);
  return m ? `NMK-${m[1]}-${m[2]}` : null;
}

/** A scanned QR opens a patient only if it holds a Nimmi patient code (bare, or inside a link). */
export function codeFromQr(raw: string): string | null {
  const m = /NMK-?[0-9A-Z]{4}-?[0-9A-Z]{4}(?![0-9A-Z])/i.exec(raw);
  return m ? normaliseCode(m[0]) : null;
}
