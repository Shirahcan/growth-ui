/** A list as growth-service hands it out for keeping (`GET audience/lists/{uuid}/export`). */
export interface ListExport {
  name: string;
  rows: Array<Record<string, string | null>>;
  total: number;
  complete: boolean;
}

const COLS = ['email', 'status', 'consent_basis', 'consent_date', 'added_to_list'];

/** A cell that begins with one of these is read as a formula by a spreadsheet: it is kept as words. */
const cell = (v: string | null | undefined): string => {
  const words = String(v ?? '');

  return `"${(/^[=+\-@\t\r]/.test(words) ? `'${words}` : words).replace(/"/g, '""')}"`;
};

export const listCsv = (list: ListExport): string => [COLS.join(','), ...list.rows.map((r) => COLS.map((c) => cell(r[c])).join(','))].join('\r\n');

/** Hands the list to the browser as a file. */
export function saveListFile(list: ListExport): void {
  const url = URL.createObjectURL(new Blob([listCsv(list)], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${list.name.replace(/[^A-Za-z0-9_-]+/g, '-') || 'list'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
