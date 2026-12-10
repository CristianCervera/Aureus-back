export interface ParsedTransaction {
  /** ISO date YYYY-MM-DD */
  date: string;
  description: string;
  /** Signed amount in cents: negative = expense, positive = income. */
  amountCents: number;
}

export class ParseError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

export const MAX_ROWS = 20_000;
