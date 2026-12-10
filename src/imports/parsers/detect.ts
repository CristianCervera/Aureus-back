export type FileKind = 'pdf' | 'xlsx' | 'xls' | 'csv';

/** Detects the real file type from its magic bytes; the extension/MIME sent by the client is never trusted. */
export function detectFileKind(buf: Buffer): FileKind | null {
  if (buf.length < 8) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return 'xlsx';
  if (buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return 'xls';
  // CSV / TSV: must be valid-looking text without NUL bytes.
  const head = buf.subarray(0, Math.min(buf.length, 4096));
  if (head.includes(0)) return null;
  const text = head.toString('utf8');
  // Many banks export an HTML table with a .xls extension.
  if (/^\s*(<\?xml|<!doctype html|<html|<table)/i.test(text) && /<table/i.test(buf.toString('utf8'))) return 'xls';
  if (/[;,\t]/.test(text) && /\r?\n/.test(text)) return 'csv';
  return null;
}
