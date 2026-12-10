import { ArgumentsHost, Catch, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';

/**
 * Unexpected errors get a short reference that is returned to the client and written to the log
 * with the stack trace, so a user's report ("ref 7F3A9C21") leads straight to the cause.
 * Neither the request body nor any user data is logged.
 */
@Catch()
export class UnhandledErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger('Unhandled');

  override catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') return super.catch(exception, host);
    if (exception instanceof HttpException) return this.httpError(exception, host);
    const ref = randomBytes(4).toString('hex').toUpperCase();
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    const err = exception as Error;
    this.logger.error(`ref=${ref} ${req.method} ${req.path} ${err?.name ?? 'Error'}: ${err?.message ?? String(exception)}`, err?.stack);
    if (res.headersSent) return;
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: 500, message: 'INTERNAL_ERROR', ref });
  }

  /**
   * Our own errors carry an UPPER_CASE code and pass through. Errors raised by libraries
   * (the multipart parser above all) carry English prose the UI cannot explain: give them a
   * code, keep the text as `detail`, and log it with a reference.
   */
  private httpError(exception: HttpException, host: ArgumentsHost) {
    const body = exception.getResponse();
    const message = typeof body === 'string' ? body : (body as { message?: unknown }).message;
    if (typeof message !== 'string' || CODE.test(message)) return super.catch(exception, host);
    const status = exception.getStatus();
    const code = libraryCode(message, status);
    const ref = randomBytes(4).toString('hex').toUpperCase();
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    this.logger.warn(`ref=${ref} ${req.method} ${req.path} ${status} ${code}: ${message}`);
    if (res.headersSent) return;
    res.status(status).json({ statusCode: status, message: code, detail: message.slice(0, 200), ref });
  }
}

const CODE = /^[A-Z][A-Z0-9_]+$/;

/** Codes for the messages multer and busboy produce when an upload arrives broken or odd. */
export function libraryCode(message: string, status: number): string {
  const m = message.toLowerCase();
  if (status === 413 || m.includes('too large')) return 'FILE_TOO_LARGE';
  if (/unexpected end|boundary not found|malformed|multipart|aborted/.test(m)) return 'UPLOAD_INCOMPLETE';
  if (/too many|unexpected file field|field name|field value/.test(m)) return 'UPLOAD_INVALID';
  if (status === 415) return 'FILE_TYPE_NOT_SUPPORTED';
  return status === 400 ? 'BAD_REQUEST' : `HTTP_${status}`;
}
