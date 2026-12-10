import { describe, expect, it } from 'vitest';
import { passwordPolicyGaps } from './seed.service.js';

describe('passwordPolicyGaps', () => {
  it('accepts a password that meets every rule', () => {
    expect(passwordPolicyGaps('Admin!Aureus2026')).toEqual([]);
  });

  it('names each missing rule without echoing the value', () => {
    const gaps = passwordPolicyGaps('aureus2026');
    expect(gaps).toEqual(['needs 12+ characters, has 10', 'needs an uppercase letter', 'needs a symbol such as ! or #']);
    expect(gaps.join(' ')).not.toContain('aureus2026');
  });
});
