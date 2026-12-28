/**
 * Pure-JS RFC 4180 CSV parser (handles quoted fields, escaped quotes, CRLF/LF, blank lines).
 * Zero external dependencies.
 */
export interface ParsedCsv {
  headers: string[];
  rows: Array<{ rowNumber: number; values: Record<string, string> }>;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsv(csvText: string): ParsedCsv {
  const cleaned = csvText.replace(/^\uFEFF/, '');
  const rawLines = cleaned.split(/\r?\n/);

  let headerIndex = -1;
  for (let i = 0; i < rawLines.length; i += 1) {
    if ((rawLines[i] ?? '').trim().length > 0) {
      headerIndex = i;
      break;
    }
  }
  if (headerIndex === -1) {
    return { headers: [], rows: [] };
  }

  const headers = parseCsvLine(rawLines[headerIndex] ?? '').map((h) => h.trim());
  const rows: ParsedCsv['rows'] = [];

  for (let i = headerIndex + 1; i < rawLines.length; i += 1) {
    const line = rawLines[i] ?? '';
    if (!line.trim()) continue;
    const cells = parseCsvLine(line);
    const values: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (header) {
        values[header] = cells[idx] ?? '';
      }
    });
    rows.push({ rowNumber: i + 1, values });
  }

  return { headers, rows };
}
