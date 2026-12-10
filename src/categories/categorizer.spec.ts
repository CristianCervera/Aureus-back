import { buildCategorizer } from './categorizer.service.js';

describe('buildCategorizer', () => {
  const c = buildCategorizer(
    [
      { pattern: 'repsol', categoryId: 'fuel', type: 'expense', user: false, priority: 100 },
      { pattern: 'repsol luz', categoryId: 'utilities', type: 'expense', user: false, priority: 100 },
      { pattern: 'bizum', categoryId: 'tin', type: 'income', user: false, priority: 100 },
      { pattern: 'bizum', categoryId: 'tout', type: 'expense', user: false, priority: 100 },
      { pattern: 'mama', categoryId: 'family', type: 'expense', user: true, priority: 100 },
    ],
    { income: 'oi', expense: 'oe' },
  );

  it('prefers the most specific rule', () => {
    expect(c.categorize('RECIBO REPSOL LUZ Y GAS', -3000)).toBe('utilities');
    expect(c.categorize('REPSOL E.S. 1234', -3000)).toBe('fuel');
  });
  it('uses the sign to pick income or expense', () => {
    expect(c.categorize('Bizum de Ana', 1000)).toBe('tin');
    expect(c.categorize('Bizum a Ana', -1000)).toBe('tout');
  });
  it('gives priority to user rules', () => {
    expect(c.categorize('BIZUM A MAMÁ', -1000)).toBe('family');
  });
  it('falls back', () => {
    expect(c.categorize('???', -1)).toBe('oe');
    expect(c.categorize('???', 1)).toBe('oi');
  });
});
