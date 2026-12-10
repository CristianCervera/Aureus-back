import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, Logger } from '@nestjs/common';
import { UnhandledErrorFilter, libraryCode } from './unhandled.filter.js';

function host(res: Record<string, unknown>) {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ method: 'POST', path: '/api/imports' }), getResponse: () => res }),
  } as never;
}

describe('UnhandledErrorFilter', () => {
  it('answers 500 with a reference that also appears in the log', () => {
    const logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const json = vi.fn();
    const res = { headersSent: false, status: vi.fn(() => ({ json })) };
    new UnhandledErrorFilter().catch(new Error('boom'), host(res));
    expect(res.status).toHaveBeenCalledWith(500);
    const body = json.mock.calls[0][0];
    expect(body).toMatchObject({ statusCode: 500, message: 'INTERNAL_ERROR' });
    expect(body.ref).toMatch(/^[0-9A-F]{8}$/);
    expect(String(logged.mock.calls[0][0])).toContain(`ref=${body.ref}`);
    expect(String(logged.mock.calls[0][0])).toContain('boom');
    logged.mockRestore();
  });

  it('turns a broken multipart upload into UPLOAD_INCOMPLETE with the original text as detail', () => {
    const warned = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const json = vi.fn();
    const res = { headersSent: false, status: vi.fn(() => ({ json })) };
    new UnhandledErrorFilter().catch(new BadRequestException('Unexpected end of form'), host(res));
    expect(res.status).toHaveBeenCalledWith(400);
    expect(json.mock.calls[0][0]).toMatchObject({ message: 'UPLOAD_INCOMPLETE', detail: 'Unexpected end of form' });
    expect(String(warned.mock.calls[0][0])).toContain('Unexpected end of form');
    warned.mockRestore();
  });

  it('maps library messages to codes', () => {
    expect(libraryCode('Multipart: Boundary not found', 400)).toBe('UPLOAD_INCOMPLETE');
    expect(libraryCode('Too many parts', 400)).toBe('UPLOAD_INVALID');
    expect(libraryCode('File too large', 413)).toBe('FILE_TOO_LARGE');
    expect(libraryCode('Something odd', 400)).toBe('BAD_REQUEST');
  });
});
