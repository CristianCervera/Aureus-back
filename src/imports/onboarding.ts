export const REQUIRED_DAYS = 90;
const START_TOLERANCE_DAYS = 10;
const END_TOLERANCE_DAYS = 45;

export interface OnboardingStatus {
  completed: boolean;
  requiredDays: number;
  coveredDays: number;
  earliest: string | null;
  latest: string | null;
  transactions: number;
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/**
 * The first time a user signs in they must import the last three months.
 * Considered complete when the movements span ~90 days and reach a recent date
 * (bank exports usually lag a few days).
 */
export function evaluateOnboarding(
  coverage: { earliest: string | null; latest: string | null; count: number },
  today = new Date(),
): OnboardingStatus {
  const todayIso = today.toISOString().slice(0, 10);
  const { earliest, latest, count } = coverage;
  const coveredDays = earliest && latest ? daysBetween(earliest, latest) + 1 : 0;
  const completed =
    !!earliest &&
    !!latest &&
    coveredDays >= REQUIRED_DAYS - START_TOLERANCE_DAYS &&
    daysBetween(latest, todayIso) <= END_TOLERANCE_DAYS;
  return { completed, requiredDays: REQUIRED_DAYS, coveredDays: Math.min(coveredDays, REQUIRED_DAYS), earliest, latest, transactions: count };
}
