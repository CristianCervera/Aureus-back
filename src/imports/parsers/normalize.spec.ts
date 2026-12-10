import { parseAmount, parseDate, detectDayOrder } from './normalize.js';

describe('parseAmount', () => {
  it.each([
    ['1.234,56', 123456],
    ['-1.234,56', -123456],
    ['1,234.56', 123456],
    ['-45,10 €', -4510],
    ['(12.00)', -1200],
    ['12,00-', -1200],
    ['+3.000,00 EUR', 300000],
    ['1.234', 123400],
    ['12,5', 1250],
    ['abc', null],
    ['', null],
  ])('%s -> %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it('handles numbers', () => {
    expect(parseAmount(-23.456)).toBe(-2346);
  });
});

describe('parseDate', () => {
  it('parses day-first dates', () => {
    expect(parseDate('03/04/2026')).toBe('2026-04-03');
    expect(parseDate('3-4-26')).toBe('2026-04-03');
    expect(parseDate('2026-11-30')).toBe('2026-11-30');
    expect(parseDate('12 ene 2026')).toBe('2026-01-12');
    expect(parseDate('Jan 12, 2026')).toBe('2026-01-12');
  });
  it('parses month-first dates when asked', () => {
    expect(parseDate('04/03/2026', 'mdy')).toBe('2026-04-03');
  });
  it('rejects impossible dates', () => {
    expect(parseDate('31/02/2026')).toBeNull();
  });
  it('uses the fallback year', () => {
    expect(parseDate('15/09', 'dmy', 2026)).toBe('2026-09-15');
  });
  it('detects month-first exports', () => {
    expect(detectDayOrder(['12/25/2026', '01/02/2026'])).toBe('mdy');
    expect(detectDayOrder(['25/12/2026'])).toBe('dmy');
  });
});
