import { parseTable } from './table-parser.js';
import { parsePdfLines } from './pdf.js';

describe('parseTable', () => {
  it('parses a Spanish export with title rows and a single amount column', () => {
    const rows = [
      ['Movimientos de la cuenta ES12 **** 1234'],
      [],
      ['F. Operación', 'F. Valor', 'Concepto', 'Importe', 'Saldo'],
      ['01/10/2026', '01/10/2026', 'MERCADONA VALENCIA', '-54,30', '1.200,00'],
      ['30/09/2026', '30/09/2026', 'NOMINA ACME SL', '2.100,00', '1.254,30'],
    ];
    expect(parseTable(rows)).toEqual([
      { date: '2026-10-01', description: 'MERCADONA VALENCIA', amountCents: -5430 },
      { date: '2026-09-30', description: 'NOMINA ACME SL', amountCents: 210000 },
    ]);
  });

  it('parses debit/credit columns', () => {
    const rows = [
      ['Date', 'Description', 'Paid out', 'Paid in', 'Balance'],
      ['2026-10-02', 'Spotify', '9.99', '', '100'],
      ['2026-10-03', 'Salary', '', '1500', '1600'],
    ];
    expect(parseTable(rows).map((t) => t.amountCents)).toEqual([-999, 150000]);
  });

  it('fails when no columns are recognised', () => {
    expect(() => parseTable([['a', 'b'], [1, 2]])).toThrow('COLUMNS_NOT_FOUND');
  });
});

describe('parsePdfLines', () => {
  it('infers the sign from the running balance', () => {
    const lines = [
      'Extracto de cuenta octubre 2026',
      'Fecha Concepto Importe Saldo',
      '01/10 SALDO ANTERIOR 1.000,00',
      '02/10 03/10 COMPRA MERCADONA 50,00 950,00',
      '05/10 NOMINA EMPRESA SA 2.000,00 2.950,00',
      'TRANSFERENCIA REF 1234',
      '06/10 BIZUM A JUAN -20,00 2.930,00',
    ];
    const res = parsePdfLines(lines);
    expect(res).toEqual([
      { date: '2026-10-02', description: 'COMPRA MERCADONA', amountCents: -5000 },
      { date: '2026-10-05', description: 'NOMINA EMPRESA SA TRANSFERENCIA REF 1234', amountCents: 200000 },
      { date: '2026-10-06', description: 'BIZUM A JUAN', amountCents: -2000 },
    ]);
  });

  const now = new Date('2026-12-10');

  it('reads amounts over 1,000 written without a thousands separator (payrolls)', () => {
    const res = parsePdfLines(
      ['Saldo anterior 1.000,00', '28/11/2026 28/11/2026 NOMINA ACME SL 1850,00 2850,00', '29/11/2026 MERCADONA 50,00 2800,00'],
      now,
    );
    expect(res).toEqual([
      { date: '2026-11-28', description: 'NOMINA ACME SL', amountCents: 185000 },
      { date: '2026-11-29', description: 'MERCADONA', amountCents: -5000 },
    ]);
  });

  it('joins a concept whose amounts are printed on the next line', () => {
    const res = parsePdfLines(['28/11/2026 TRANSFERENCIA NOMINA', 'ACME SL 1.850,00 2.850,00', '29/11/2026 MERCADONA -50,00 2.800,00'], now);
    expect(res[0]).toEqual({ date: '2026-11-28', description: 'TRANSFERENCIA NOMINA ACME SL', amountCents: 185000 });
    expect(res).toHaveLength(2);
  });

  it('puts yearless dates that would fall in the future into the previous year', () => {
    const res = parsePdfLines(['Extracto 2026', '28/12 NOMINA ACME 1.850,00', '05/01 MERCADONA -50,00'], new Date('2026-01-10'));
    expect(res.map((r) => r.date)).toEqual(['2025-12-28', '2026-01-05']);
  });

  it('reports a PDF with no text layer (a scan or photo) as PDF_NO_TEXT', async () => {
    const { readFileSync } = await import('node:fs');
    const { parsePdf } = await import('./pdf.js');
    const pdf = readFileSync(new URL('./__fixtures__/no-text.pdf', import.meta.url));
    await expect(parsePdf(pdf)).rejects.toMatchObject({ code: 'PDF_NO_TEXT' });
  });
});
