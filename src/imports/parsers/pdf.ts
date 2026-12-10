import { getDocumentProxy } from 'unpdf';
import { cleanDescription, detectDayOrder, normalizeText, parseAmount, parseDate } from './normalize.js';
import { MAX_ROWS, ParseError, type ParsedTransaction } from './types.js';

const MAX_PAGES = 60;
const DATE_RE = /^(\d{1,2}[-/.]\d{1,2}(?:[-/.]\d{2,4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[A-Za-zÁÉÍÓÚáéíóú]{3,10}\.?\s+\d{2,4})\b/;
// "1.850,00", "1 850,00" and also "1850,00" (many banks print no thousands separator).
const AMOUNT = String.raw`[-−+]?\(?(?:\d{1,3}(?:[.,\s]\d{3})+|\d+)[.,]\d{2}\)?-?(?:\s?(?:€|EUR))?`;
const TRAILING_AMOUNTS = new RegExp(`(?:\\s+(${AMOUNT}))(?:\\s+(${AMOUNT}))?\\s*$`);
const INCOME_HINTS = [
  'nomina', 'salario', 'abono', 'ingreso', 'transferencia recibida', 'transf. recibida', 'devolucion', 'reembolso',
  'bizum recibido', 'bizum de', 'payroll', 'salary', 'refund', 'deposit', 'received', 'intereses a su favor',
];

/** Rebuilds visual lines from the positioned text items of every page. */
export async function extractPdfLines(buffer: Buffer): Promise<string[]> {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer), { isEvalSupported: false, disableFontFace: true } as never);
  } catch (e) {
    const msg = (e as Error)?.name ?? '';
    throw new ParseError(msg === 'PasswordException' ? 'PDF_ENCRYPTED' : 'FILE_UNREADABLE');
  }
  const lines: string[] = [];
  try {
    const pages = Math.min(pdf.numPages, MAX_PAGES);
    for (let p = 1; p <= pages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      // Group text items into visual rows. Items of one row can differ by a point or two in y,
      // so cluster with a tolerance instead of rounding (rounding splits rows at bucket edges).
      const items = (content.items as { str?: string; transform?: number[]; width?: number }[])
        .filter((it) => it.str?.trim() && it.transform)
        .map((it) => ({ x: it.transform![4], y: it.transform![5], str: it.str!, w: it.width ?? 0 }))
        .sort((a, b) => b.y - a.y || a.x - b.x);
      const rows: { y: number; items: typeof items }[] = [];
      for (const it of items) {
        const row = rows.at(-1); // items are sorted top to bottom, so only the last row can match
        if (row && row.y - it.y <= 3) {
          row.items.push(it);
          row.y += (it.y - row.y) / row.items.length; // running mean of the row's baseline
        } else rows.push({ y: it.y, items: [it] });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) {
        const items = row.items.sort((a, b) => a.x - b.x);
        let line = '';
        let lastEnd = -Infinity;
        for (const it of items) {
          line += line && it.x - lastEnd > 1 ? ' ' + it.str : it.str;
          lastEnd = it.x + it.w;
        }
        lines.push(line.replace(/\s+/g, ' ').trim());
      }
    }
  } finally {
    await pdf.cleanup().catch(() => undefined);
    pdf.loadingTask?.destroy?.();
  }
  return lines;
}

function guessYear(lines: string[]): number | undefined {
  const counts = new Map<number, number>();
  for (const l of lines.slice(0, 80)) {
    for (const m of l.matchAll(/\b(20\d{2})\b/g)) counts.set(+m[1], (counts.get(+m[1]) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** Heuristic parser for bank statements: "date [value date] description amount [balance]". */
export function parsePdfLines(lines: string[], now = new Date()): ParsedTransaction[] {
  const year = guessYear(lines) ?? now.getUTCFullYear();
  const order = detectDayOrder(lines.map((l) => l.match(DATE_RE)?.[1]));
  const out: (ParsedTransaction & { balance: number | null; signed: boolean })[] = [];
  let last = null as (typeof out)[number] | null; // also set inside addRow
  let openingBalance: number | null = null;

  const yearless = (text: string) => /^\d{1,2}[-/.]\d{1,2}$/.test(text.trim());
  const today = now.toISOString().slice(0, 10);
  // A date line whose amounts are printed on a following line (wrapped concepts).
  let pending: { date: string; text: string; lines: number } | null = null;

  const addRow = (date: string, rest: string): boolean => {
    const am = rest.match(TRAILING_AMOUNTS);
    if (!am) return false;
    const description = cleanDescription(rest.slice(0, am.index).trim());
    if (/^(saldo|balance)/i.test(normalizeText(description)) && !out.length) {
      openingBalance = parseAmount(am[2] ?? am[1]);
      return true;
    }
    if (!description || /^(saldo|balance|total)/i.test(normalizeText(description))) return true;
    const amountText = am[1];
    const cents = parseAmount(amountText);
    const balance = am[2] ? parseAmount(am[2]) : null;
    if (!cents) return true;
    const signed = /^[-−+(]|-$/.test(amountText.trim().replace(/(€|EUR)$/i, '').trim());
    last = { date, description, amountCents: cents, balance, signed };
    out.push(last);
    if (out.length > MAX_ROWS) throw new ParseError('TOO_MANY_ROWS');
    return true;
  };

  for (const raw of lines) {
    const line = raw.trim();
    const dm = line.match(DATE_RE);
    if (!dm) {
      if (pending) {
        // Amounts on a later line: "28/11 TRANSFERENCIA NOMINA" + "ACME SL 1.850,00 2.850,00".
        if (addRow(pending.date, `${pending.text} ${line}`)) pending = null;
        else if (++pending.lines > 3 || /saldo|balance|total|pagina|page/i.test(line)) pending = null;
        else pending.text = `${pending.text} ${line}`;
        continue;
      }
      // Continuation of the previous description (multi-line concepts).
      if (last && line && line.length < 80 && !TRAILING_AMOUNTS.test(` ${line}`) && !/saldo|balance|total|pagina|page/i.test(line)) {
        last.description = cleanDescription(`${last.description} ${line}`);
      }
      last = null;
      continue;
    }
    pending = null;
    let date = parseDate(dm[1], order, year);
    if (!date) continue;
    // "28/12" on a statement printed in January belongs to the previous year.
    if (yearless(dm[1]) && date > today) date = parseDate(dm[1], order, year - 1) ?? date;
    let rest = line.slice(dm[0].length).trim();
    const second = rest.match(DATE_RE);
    if (second) rest = rest.slice(second[0].length).trim();
    if (!addRow(date, rest) && rest) pending = { date, text: rest, lines: 0 };
  }

  // Resolve the sign of unsigned amounts using the running balance, then keywords.
  for (let i = 0; i < out.length; i++) {
    const t = out[i];
    if (t.signed) continue;
    const abs = Math.abs(t.amountCents);
    const prev = i === 0 ? openingBalance : (out[i - 1]?.balance ?? null);
    const next = out[i + 1];
    if (prev !== null && t.balance !== null) {
      if (Math.abs(prev + abs - t.balance) <= 1) { t.amountCents = abs; continue; }
      if (Math.abs(prev - abs - t.balance) <= 1) { t.amountCents = -abs; continue; }
    }
    if (t.balance !== null && next && !next.signed && next.balance !== null) {
      // Statements sorted newest first.
      if (Math.abs(next.balance + abs - t.balance) <= 1) { t.amountCents = abs; continue; }
      if (Math.abs(next.balance - abs - t.balance) <= 1) { t.amountCents = -abs; continue; }
    }
    const d = normalizeText(t.description);
    t.amountCents = INCOME_HINTS.some((h) => d.includes(h)) ? abs : -abs;
  }
  if (!out.length) throw new ParseError('NO_TRANSACTIONS');
  return out.map(({ date, description, amountCents }) => ({ date, description, amountCents }));
}

export async function parsePdf(buffer: Buffer): Promise<ParsedTransaction[]> {
  const lines = await extractPdfLines(buffer);
  // A scan or a photo saved as PDF has no text layer: say so instead of "no transactions".
  if (lines.join('').replace(/\s/g, '').length < 20) throw new ParseError('PDF_NO_TEXT');
  return parsePdfLines(lines);
}
