import * as XLSX from '@e965/xlsx';
import { parseTable } from './table-parser.js';
import { MAX_ROWS, ParseError, type ParsedTransaction } from './types.js';

/** Parses .xlsx / .xls / .csv exports. Every sheet is tried, the first valid one wins. */
export function parseSpreadsheet(buffer: Buffer, isCsv: boolean): ParsedTransaction[] {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buffer, {
      type: 'buffer',
      cellDates: true,
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      bookVBA: false,
      sheetRows: MAX_ROWS + 50,
      ...(isCsv ? { raw: true, codepage: 65001 } : {}),
    });
  } catch {
    throw new ParseError('FILE_UNREADABLE');
  }
  let lastError: unknown = new ParseError('NO_TRANSACTIONS');
  for (const name of wb.SheetNames.slice(0, 10)) {
    const sheet = wb.Sheets[name];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: null, blankrows: false });
    try {
      return parseTable(rows);
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}
