import * as XLSX from 'xlsx';
import { DrawResult, ParsedImportResult, Participant } from '../types';

export function createId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function generateNumberRange(
  start: number,
  end: number,
  padLength = 0,
  prefix = ''
): Omit<Participant, 'id'>[] {
  const min = Math.min(start, end);
  const max = Math.max(start, end);
  const cappedMax = Math.min(max, min + 1999); // Cap at 2000 entries for browser smoothness
  const items: Omit<Participant, 'id'>[] = [];

  for (let n = min; n <= cappedMax; n++) {
    const rawNum = padLength > 0 ? String(n).padStart(padLength, '0') : String(n);
    items.push({
      number: `${prefix}${rawNum}`,
      name: '',
    });
  }
  return items;
}

function isNumericOrCodeToken(value: string): boolean {
  const trimmed = value.trim();
  return /^(?:#?\d{1,6}|[A-Za-z]{1,4}[-_]?\d{1,6})$/.test(trimmed);
}

export function parseMultiFormatText(rawText: string): ParsedImportResult {
  const text = rawText.trim();
  if (!text) {
    return { items: [], detectedFormat: 'Trống', warnings: [] };
  }

  const warnings: string[] = [];

  // 1. Try JSON format
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const items: Omit<Participant, 'id'>[] = [];
      arr.forEach((entry, idx) => {
        if (typeof entry === 'string' || typeof entry === 'number') {
          const val = String(entry).trim();
          if (!val) return;
          if (isNumericOrCodeToken(val)) {
            items.push({ number: val, name: '' });
          } else {
            items.push({ number: String(idx + 1), name: val });
          }
        } else if (entry && typeof entry === 'object') {
          const rec = entry as Record<string, unknown>;
          const numVal =
            rec.number ?? rec.so ?? rec.code ?? rec.ma ?? rec.stt ?? rec.id ?? idx + 1;
          const nameVal =
            rec.name ?? rec.ten ?? rec.fullName ?? rec.hoTen ?? rec.label ?? '';
          const noteVal = rec.note ?? rec.ghiChu ?? rec.department ?? rec.donVi ?? '';
          items.push({
            number: String(numVal).trim(),
            name: String(nameVal).trim(),
            note: String(noteVal).trim() || undefined,
          });
        }
      });
      if (items.length > 0) {
        return {
          items,
          detectedFormat: 'JSON (Mảng / Đối tượng)',
          warnings,
        };
      }
    } catch {
      // Fallback to line-based parsing
    }
  }

  // 2. Try Number Range syntax on single line: e.g. "1-50", "001..030", "10 đến 40"
  const rangeMatch = text.match(
    /^\s*(\d{1,5})\s*(?:-|–|\.\.|~|đến|to)\s*(\d{1,5})\s*$/i
  );
  if (rangeMatch) {
    const startRaw = rangeMatch[1];
    const endRaw = rangeMatch[2];
    const start = parseInt(startRaw, 10);
    const end = parseInt(endRaw, 10);
    const padLen =
      startRaw.length > 1 && startRaw.startsWith('0') ? startRaw.length : 0;

    if (Math.abs(end - start) > 1999) {
      warnings.push('Dải số quá lớn, hệ thống giới hạn tối đa 2.000 số mỗi lần nhập.');
    }

    return {
      items: generateNumberRange(start, end, padLen),
      detectedFormat: `Dải số liên tiếp (${startRaw} → ${endRaw})`,
      warnings,
    };
  }

  // 3. Split lines
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // 4. Single-line inline list separated by comma or semicolon: e.g. "An, Bình, Chi, Dũng"
  if (rawLines.length === 1 && /[,;]/.test(rawLines[0])) {
    const separator = rawLines[0].includes(';') ? ';' : ',';
    const tokens = rawLines[0]
      .split(separator)
      .map((t) => t.trim())
      .filter(Boolean);

    if (tokens.length > 1) {
      const items: Omit<Participant, 'id'>[] = tokens.map((tok, idx) => {
        if (isNumericOrCodeToken(tok)) {
          return { number: tok, name: '' };
        }
        return { number: String(idx + 1), name: tok };
      });
      return {
        items,
        detectedFormat: `Danh sách ngăn cách bằng dấu "${separator}"`,
        warnings,
      };
    }
  }

  // 5. Multi-line structured or unstructured parsing
  const items: Omit<Participant, 'id'>[] = [];
  let structuredHits = 0;
  let pureNumberHits = 0;

  // Check if first line looks like a CSV header
  const firstLineLower = rawLines[0]?.toLowerCase() ?? '';
  const looksLikeHeader =
    rawLines.length > 1 &&
    /(stt|số|mã|họ tên|họ và tên|tên|name|number|id|ghi chú)/i.test(firstLineLower) &&
    /[,\t;|]/.test(rawLines[0]);

  const dataLines = looksLikeHeader ? rawLines.slice(1) : rawLines;

  dataLines.forEach((line, idx) => {
    // Try explicit delimiters in priority order: Tab, Pipe, Semicolon, Comma, Dash/Colon after code
    let parts: string[] = [];

    if (line.includes('\t')) {
      parts = line.split('\t').map((p) => p.trim());
    } else if (line.includes('|')) {
      parts = line.split('|').map((p) => p.trim());
    } else if (line.includes(';')) {
      parts = line.split(';').map((p) => p.trim());
    } else if (line.includes(',')) {
      parts = line.split(',').map((p) => p.trim());
    } else {
      // Match "01 - Nguyễn Văn A", "01. Nguyễn Văn A", "01: Nguyễn Văn A", "MS01 Nguyễn Văn A"
      const prefixMatch = line.match(
        /^(#?\d{1,6}|[A-Za-z]{1,4}[-_]?\d{1,6})\s*(?:[-–:.]\s*|\s+)(.+)$/
      );
      if (prefixMatch) {
        parts = [prefixMatch[1].trim(), prefixMatch[2].trim()];
      }
    }

    if (parts.length >= 2) {
      structuredHits++;
      const col1 = parts[0];
      const col2 = parts[1];
      const col3 = parts.slice(2).join(' - ').trim();

      // Handle case where name comes first and number second: "Nguyễn Văn A, 01"
      if (!isNumericOrCodeToken(col1) && isNumericOrCodeToken(col2)) {
        items.push({
          number: col2,
          name: col1,
          note: col3 || undefined,
        });
      } else {
        items.push({
          number: col1 || String(idx + 1),
          name: col2,
          note: col3 || undefined,
        });
      }
    } else {
      if (isNumericOrCodeToken(line)) {
        pureNumberHits++;
        items.push({
          number: line.replace(/^#/, ''),
          name: '',
        });
      } else {
        items.push({
          number: String(idx + 1),
          name: line,
        });
      }
    }
  });

  let detectedFormat = 'Danh sách từng dòng';
  if (structuredHits > 0 && structuredHits >= dataLines.length / 2) {
    detectedFormat = looksLikeHeader
      ? 'Bảng có tiêu đề (Số + Tên)'
      : 'Cặp Số & Tên theo từng dòng';
  } else if (pureNumberHits === dataLines.length) {
    detectedFormat = 'Danh sách số / mã theo từng dòng';
  } else if (pureNumberHits === 0) {
    detectedFormat = 'Danh sách tên (tự đánh số thứ tự)';
  } else {
    detectedFormat = 'Danh sách hỗn hợp';
  }

  return { items, detectedFormat, warnings };
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedImportResult> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.txt')) {
    const text = await file.text();
    const res = parseMultiFormatText(text);
    return {
      ...res,
      detectedFormat: `Tệp TXT (${res.detectedFormat})`,
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return {
      items: [],
      detectedFormat: 'Excel trống',
      warnings: ['Không tìm thấy trang tính hợp lệ trong tệp.'],
    };
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rows.length === 0) {
    return {
      items: [],
      detectedFormat: 'Excel trống',
      warnings: ['Trang tính không có dữ liệu.'],
    };
  }

  // Detect header row & column indices
  const firstRow = rows[0].map((cell) => String(cell ?? '').trim());
  const headerIdx = {
    number: -1,
    name: -1,
    note: -1,
  };

  let hasHeader = false;
  firstRow.forEach((col, i) => {
    const l = col.toLowerCase();
    if (/(^stt$|^số$|số báo danh|mã số|mã|code|number|no\.?|^id$)/i.test(l)) {
      headerIdx.number = i;
      hasHeader = true;
    } else if (/(họ và tên|họ tên|^tên$|name|người chơi|thí sinh|nhân viên)/i.test(l)) {
      headerIdx.name = i;
      hasHeader = true;
    } else if (/(ghi chú|đơn vị|phòng|lớp|nhóm|note|dept|class)/i.test(l)) {
      headerIdx.note = i;
      hasHeader = true;
    }
  });

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const items: Omit<Participant, 'id'>[] = [];

  dataRows.forEach((row, idx) => {
    const cells = row.map((c) => String(c ?? '').trim());
    if (cells.every((c) => !c)) return;

    if (hasHeader) {
      const numVal =
        headerIdx.number >= 0 ? cells[headerIdx.number] : String(idx + 1);
      const nameVal =
        headerIdx.name >= 0
          ? cells[headerIdx.name]
          : cells.find((_, i) => i !== headerIdx.number && i !== headerIdx.note) ?? '';
      const noteVal = headerIdx.note >= 0 ? cells[headerIdx.note] : '';

      if (!numVal && !nameVal) return;
      items.push({
        number: numVal || String(idx + 1),
        name: nameVal,
        note: noteVal || undefined,
      });
    } else {
      // No header: infer from column count
      if (cells.length === 1) {
        const val = cells[0];
        if (isNumericOrCodeToken(val)) {
          items.push({ number: val, name: '' });
        } else {
          items.push({ number: String(idx + 1), name: val });
        }
      } else {
        const c0 = cells[0];
        const c1 = cells[1];
        const c2 = cells.slice(2).filter(Boolean).join(' - ');
        if (!isNumericOrCodeToken(c0) && isNumericOrCodeToken(c1)) {
          items.push({
            number: c1,
            name: c0,
            note: c2 || undefined,
          });
        } else {
          items.push({
            number: c0 || String(idx + 1),
            name: c1,
            note: c2 || undefined,
          });
        }
      }
    }
  });

  return {
    items,
    detectedFormat: `Tệp ${lowerName.endsWith('.csv') ? 'CSV' : 'Excel'} (${items.length} dòng)`,
    warnings: [],
  };
}

export function formatDrawTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function exportResultsToExcel(
  results: DrawResult[],
  participants: Participant[]
) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Kết quả quay số
  const resultRows = results.map((r) => ({
    'Lần quay': r.round,
    'Số / Mã trúng': r.number,
    'Họ và tên': r.name || '—',
    'Ghi chú': r.note || '',
    'Thời gian quay': formatDrawTime(r.drawnAt),
  }));

  const wsResults = XLSX.utils.json_to_sheet(
    resultRows.length > 0
      ? resultRows
      : [
          {
            'Lần quay': 'Chưa có lượt quay nào',
            'Số / Mã trúng': '',
            'Họ và tên': '',
            'Ghi chú': '',
            'Thời gian quay': '',
          },
        ]
  );

  wsResults['!cols'] = [
    { wch: 12 },
    { wch: 18 },
    { wch: 28 },
    { wch: 24 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsResults, 'Ket_Qua_Quay_So');

  // Sheet 2: Danh sách tham gia
  const winnerMap = new Map<string, DrawResult[]>();
  results.forEach((r) => {
    const existing = winnerMap.get(r.participantId) ?? [];
    existing.push(r);
    winnerMap.set(r.participantId, existing);
  });

  const participantRows = participants.map((p, index) => {
    const wins = winnerMap.get(p.id) ?? [];
    return {
      STT: index + 1,
      'Số / Mã': p.number,
      'Họ và tên': p.name || '—',
      'Ghi chú': p.note || '',
      'Trạng thái':
        wins.length > 0
          ? `Đã trúng (Lần ${wins.map((w) => `#${w.round}`).join(', ')})`
          : 'Chưa quay',
    };
  });

  const wsParticipants = XLSX.utils.json_to_sheet(participantRows);
  wsParticipants['!cols'] = [
    { wch: 8 },
    { wch: 16 },
    { wch: 28 },
    { wch: 24 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsParticipants, 'Danh_Sach_Tham_Gia');

  const now = new Date();
  const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(
    2,
    '0'
  )}${String(now.getMinutes()).padStart(2, '0')}`;

  XLSX.writeFile(wb, `Ket_Qua_Bay_Ran_${dateStamp}.xlsx`);
}

export function downloadSampleExcel() {
  const wb = XLSX.utils.book_new();
  const sampleData = [
    { 'Mã số': '001', 'Họ và tên': 'Nguyễn Minh Anh', 'Ghi chú': 'Phòng Thiết kế' },
    { 'Mã số': '002', 'Họ và tên': 'Trần Quốc Bảo', 'Ghi chú': 'Phòng Kỹ thuật' },
    { 'Mã số': '003', 'Họ và tên': 'Lê Thảo Chi', 'Ghi chú': 'Phòng Marketing' },
    { 'Mã số': '004', 'Họ và tên': 'Phạm Đức Dũng', 'Ghi chú': 'Phòng Kinh doanh' },
    { 'Mã số': '005', 'Họ và tên': 'Hoàng Ngọc Hân', 'Ghi chú': 'Phòng Nhân sự' },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleData);
  ws['!cols'] = [{ wch: 12 }, { wch: 26 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Danh_Sach_Mau');
  XLSX.writeFile(wb, 'Mau_Danh_Sach_Bay_Ran.xlsx');
}
