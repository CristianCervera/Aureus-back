import type { CryptoService } from '../common/crypto/crypto.service.js';
import type { User } from '../database/entities/index.js';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: User['role'];
  status: User['status'];
  language: User['language'];
  totpEnabled: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export function emailAad(userId: string) {
  return `email:${userId}`;
}

export function nameAad(userId: string) {
  return `name:${userId}`;
}

export function toProfile(user: User, crypto: CryptoService): UserProfile {
  return {
    id: user.id,
    email: crypto.decryptSystem(user.emailEnc, emailAad(user.id)),
    name: crypto.decryptSystem(user.nameEnc, nameAad(user.id)),
    role: user.role,
    status: user.status,
    language: user.language,
    totpEnabled: user.totpEnabled,
    onboardingCompleted: user.onboardingCompleted,
    createdAt: user.createdAt.toISOString(),
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
  };
}
