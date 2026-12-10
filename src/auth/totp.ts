import { generateSecret, generateURI, verify } from 'otplib';

export function newTotpSecret(): string {
  return generateSecret();
}

export function totpUri(secret: string, label: string): string {
  return generateURI({ issuer: 'Aureus', label, secret });
}

/** Returns the accepted time step or null. One step of clock drift tolerated. */
export async function checkTotp(secret: string, token: string, lastStep: number | null): Promise<number | null> {
  const res = await verify({ secret, token, epochTolerance: 30 });
  if (!res.valid) return null;
  const step = Math.floor(Date.now() / 30_000) + (res.delta ?? 0);
  if (lastStep !== null && step <= lastStep) return null; // replay
  return step;
}
