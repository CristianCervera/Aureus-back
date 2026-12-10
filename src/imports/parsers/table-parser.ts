import { cleanDescription, detectDayOrder, normalizeText, parseAmount, parseDate } from './normalize.js';
import { MAX_ROWS, ParseError, type ParsedTransaction } from './types.js';

type Role = 'date' | 'valueDate' | 'description' | 'amount' | 'debit' | 'credit' | 'balance' | 'sign';

/** Header synonyms (normalised: lower case, no accents). Order = preference. */
const HEADERS: Record<Role, RegExp[]> = {
  date: [/^f(echa)?\.? ?(de )?operacion$/, /^fecha( contable)?$/, /^(transaction|booking|posting) date$/, /^date$/, /^fecha mov(imiento)?$/, /^f\. ?(op|oper)\.?$/, /^dia$/],
  valueDate: [/^f(echa)?\.? ?valor$/, /^value date$/],
  description: [
    /^concepto/, /^descripcion/, /^description/, /^detalle/, /^movimiento$/, /^details?$/, /^payee/, /^beneficiario/,
    /^comercio/, /^merchant/, /^memo$/, /^narrative$/, /^mas datos$/, /^observaciones$/, /^informacion adicional$/, /^reference$/,
  ],
  amount: [/^importe/, /^amount/, /^cantidad$/, /^monto$/, /^valor$/, /^total$/, /^importe \(?eur\)?$/],
  debit: [/^cargos?$/, /^debe$/, /^gastos?$/, /^debit/, /^withdrawals?$/, /^salidas?$/, /^paid out$/, /^money out$/],
  credit: [/^abonos?$/, /^haber$/, /^ingresos?$/, /^credit/, /^deposits?$/, /^entradas?$/, /^paid in$/, /^money in$/],
  balance: [/^saldo/, /^balance/, /^disponible$/],
  sign: [/^(d\/h|debe\/haber|tipo|type|cr\/dr|dr\/cr)$/],
};

function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

interface ColumnMap {
  headerRow: number;
  date: number;
  description: number[];
  amount?: number;
  debit?: number;
  credit?: number;
  balance?: number;
  sign?: number;
}

function matchRole(header: string): Role | null {
  const h = normalizeText(header).replace(/[:*]/g, '').trim();
  if (!h || h.length > 60) return null;
  for (const role of Object.keys(HEADERS) as Role[]) {
    if (HEADERS[role].some((re) => re.test(h))) return role;
  }
  return null;
}

export function findColumns(rows: unknown[][]): ColumnMap {
  const limit = Math.min(rows.length, 40);
  for (let r = 0; r < limit; r++) {
    const row = rows[r] ?? [];
    const roles = new Map<Role, number[]>();
    row.forEach((cell, idx) => {
      const role = matchRole(cellText(cell));
      if (role) roles.set(role, [...(roles.get(role) ?? []), idx]);
    });
    const date = roles.get('date')?.[0] ?? roles.get('valueDate')?.[0];
    const description = roles.get('description') ?? [];
    const hasAmount = roles.has('amount') || roles.has('debit') || roles.has('credit');
    if (date !== undefined && description.length && hasAmount) {
      return {
        headerRow: r,
        date,
        description,
        amount: roles.get('amount')?.[0],
        debit: roles.get('debit')?.[0],
        credit: roles.get('credit')?.[0],
        balance: roles.get('balance')?.[0],
        sign: roles.get('sign')?.[0],
      };
    }
  }
  throw new ParseError('COLUMNS_NOT_FOUND');
}

/** Converts a matrix of cells (from Excel/CSV) into transactions. */
export function parseTable(rows: unknown[][]): ParsedTransaction[] {
  if (rows.length > MAX_ROWS) throw new ParseError('TOO_MANY_ROWS');
  const cols = findColumns(rows);
  const body = rows.slice(cols.headerRow + 1);
  const order = detectDayOrder(body.map((r) => r?.[cols.date]));
  const out: ParsedTransaction[] = [];

  for (const row of body) {
    if (!row) continue;
    const date = parseDate(row[cols.date], order);
    if (!date) continue;
    const description = cleanDescription(
      cols.description.map((i) => cellText(row[i]).trim()).filter(Boolean).join(' · '),
    );
    let cents: number | null = null;
    if (cols.amount !== undefined) {
      cents = parseAmount(row[cols.amount]);
    }
    if ((cents === null || cents === 0) && (cols.debit !== undefined || cols.credit !== undefined)) {
      const debit = cols.debit !== undefined ? parseAmount(row[cols.debit]) : null;
      const credit = cols.credit !== undefined ? parseAmount(row[cols.credit]) : null;
      if (debit) cents = -Math.abs(debit);
      else if (credit) cents = Math.abs(credit);
    }
    if (cents === null || cents === 0) continue;
    if (cols.sign !== undefined) {
      const s = normalizeText(cellText(row[cols.sign]));
      if (['d', 'debe', 'cargo', 'debit', 'dr'].includes(s)) cents = -Math.abs(cents);
      if (['h', 'haber', 'abono', 'credit', 'cr'].includes(s)) cents = Math.abs(cents);
    }
    out.push({ date, description: description || '—', amountCents: cents });
  }
  if (!out.length) throw new ParseError('NO_TRANSACTIONS');
  return out;
}
