/** Escape a single CSV cell (RFC 4180 quoting). */
function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/**
 * Build a CSV document from an ordered column definition.
 * A UTF-8 BOM is prepended so Excel opens Arabic / accented names correctly.
 */
export function toCsv<T>(rows: T[], columns: { header: string; value: (row: T) => unknown }[]): string {
  const lines = [columns.map((c) => cell(c.header)).join(',')];
  for (const row of rows) {
    lines.push(columns.map((c) => cell(c.value(row))).join(','));
  }
  return '﻿' + lines.join('\r\n') + '\r\n';
}
