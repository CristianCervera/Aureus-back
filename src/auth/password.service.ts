import { Inject, Injectable } from '@nestjs/common';
import argon2 from 'argon2';
import { ENV, type AppEnv } from '../config/env.js';

/** Argon2id (OWASP 2024+ parameters) with a server-side pepper. */
@Injectable()
export class PasswordService {
  private dummyHash?: Promise<string>;

  constructor(@Inject(ENV) private readonly env: AppEnv) {}

  hash(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
      secret: this.env.PASSWORD_PEPPER,
    });
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password, { secret: this.env.PASSWORD_PEPPER });
    } catch {
      return false;
    }
  }

  /** Burns the same CPU as a real check so unknown e-mails cannot be detected by timing. */
  async fakeVerify(password: string): Promise<void> {
    this.dummyHash ??= this.hash('dummy-password-for-timing');
    await this.verify(await this.dummyHash, password);
  }
}
