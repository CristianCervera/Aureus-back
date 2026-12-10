import { describe, expect, it, vi } from 'vitest';
import { Logger } from '@nestjs/common';
import { UnhandledErrorFilter } from './unhandled.filter.js';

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
});
