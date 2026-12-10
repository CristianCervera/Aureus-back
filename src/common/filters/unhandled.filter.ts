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
    if (exception instanceof HttpException || host.getType() !== 'http') return super.catch(exception, host);
    const ref = randomBytes(4).toString('hex').toUpperCase();
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    const err = exception as Error;
    this.logger.error(`ref=${ref} ${req.method} ${req.path} ${err?.name ?? 'Error'}: ${err?.message ?? String(exception)}`, err?.stack);
    if (res.headersSent) return;
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ statusCode: 500, message: 'INTERNAL_ERROR', ref });
  }
}
