export type Cell = string | number | null | undefined;

/** Spreadsheet-safe CSV: quotes every field, and stops a cell being read as a formula. BOM so Excel reads UTF-8. */
export function csv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
