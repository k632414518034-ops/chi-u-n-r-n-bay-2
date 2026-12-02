import React, { useMemo, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  X,
  Check,
  AlertCircle,
  Download,
  Hash,
  FileText,
} from 'lucide-react';
import { Participant } from '../types';
import {
  downloadSampleExcel,
  generateNumberRange,
  parseMultiFormatText,
  parseSpreadsheetFile,
} from '../utils/parser';

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (items: Omit<Participant, 'id'>[], mode: 'replace' | 'append') => void;
}

type ImportTab = 'text' | 'file' | 'range';

const FORMAT_SAMPLES: { label: string; sample: string }[] = [
  {
    label: 'Số - Tên',
    sample:
      '001 - Nguyễn Minh Anh\n002 - Trần Quốc Bảo\n003 - Lê Thảo Chi\n004 - Phạm Đức Dũng\n005 - Hoàng Ngọc Hân',
  },
  {
    label: 'CSV / Dấu phẩy',
    sample:
      'Số, Họ tên, Đơn vị\n101, Vũ Hải Đăng, Kỹ thuật\n102, Đỗ Lan Hương, Thiết kế\n103, Bùi Quang Huy, Kinh doanh\n104, Ngô Thu Trang, Nhân sự',
  },
  {
    label: 'Chỉ danh sách tên',
    sample: 'Minh Anh\nQuốc Bảo\nThảo Chi\nĐức Dũng\nNgọc Hân\nGia Huy',
  },
  {
    label: 'Dải số (1-30)',
    sample: '1-30',
  },
  {
    label: 'JSON',
    sample:
      '[\n  { "number": "A01", "name": "Nguyễn An" },\n  { "number": "A02", "name": "Trần Bình" },\n  { "number": "A03", "name": "Lê Chi" }\n]',
  },
];

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [activeTab, setActiveTab] = useState<ImportTab>('text');
  const [rawText, setRawText] = useState(FORMAT_SAMPLES[0].sample);

  // File upload state
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileParsed, setFileParsed] = useState<{
    items: Omit<Participant, 'id'>[];
    detectedFormat: string;
    warnings: string[];
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Range state
  const [rangeStart, setRangeStart] = useState(1);
  const [rangeEnd, setRangeEnd] = useState(50);
  const [padLength, setPadLength] = useState(2);
  const [prefix, setPrefix] = useState('');

  const textParsed = useMemo(() => parseMultiFormatText(rawText), [rawText]);

  const rangeParsed = useMemo(() => {
    const items = generateNumberRange(rangeStart, rangeEnd, padLength, prefix);
    return {
      items,
      detectedFormat: `Dải số (${items.length} mục)`,
      warnings:
        Math.abs(rangeEnd - rangeStart) > 1999
          ? ['Giới hạn tối đa 2.000 số mỗi lần tạo.']
          : [],
    };
  }, [rangeStart, rangeEnd, padLength, prefix]);

  if (!isOpen) return null;

  const currentResult =
    activeTab === 'text'
      ? textParsed
      : activeTab === 'file'
      ? fileParsed ?? { items: [], detectedFormat: 'Chưa chọn tệp', warnings: [] }
      : rangeParsed;

  const handleFileProcess = async (file: File) => {
    setFileError(null);
    setFileName(file.name);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.items.length === 0) {
        setFileError('Không tìm thấy dữ liệu hợp lệ trong tệp này.');
        setFileParsed(null);
      } else {
        setFileParsed(parsed);
      }
    } catch {
      setFileError(
        'Không thể đọc tệp. Vui lòng kiểm tra định dạng .xlsx, .xls, .csv hoặc .txt.'
      );
      setFileParsed(null);
    }
  };

  const handleConfirm = (mode: 'replace' | 'append') => {
    if (currentResult.items.length === 0) return;
    onImport(currentResult.items, mode);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 bg-[#11192E] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10 bg-[#0E1629]">
          <div>
            <h2 id="import-modal-title" className="font-display text-lg font-bold text-white">
              Nhập danh sách quay số đa định dạng
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Hỗ trợ dán văn bản tự do, tệp Excel (.xlsx/.csv/.txt), hoặc tạo dải số tự động.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ nhập danh sách"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center gap-1.5 px-6 pt-4 border-b border-white/10 bg-[#0E1629]">
          <button
            type="button"
            onClick={() => setActiveTab('text')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'text'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Dán văn bản</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('file')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'file'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Tải tệp Excel / CSV / TXT</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('range')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'range'
                ? 'border-emerald-400 text-emerald-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Hash className="w-4 h-4" />
            <span>Tạo dải số nhanh</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'text' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  Thử nhanh các định dạng phổ biến:
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {FORMAT_SAMPLES.map((fmt) => (
                    <button
                      key={fmt.label}
                      type="button"
                      onClick={() => setRawText(fmt.sample)}
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {fmt.label}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={7}
                placeholder="Dán danh sách vào đây... Ví dụ:&#10;01 - Nguyễn Văn A&#10;02, Trần Thị B, Phòng Kế toán&#10;hoặc An, Bình, Chi, Dũng&#10;hoặc 1-100"
                className="w-full rounded-xl border border-white/15 bg-[#090F1D] p-3.5 text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
          )}

          {activeTab === 'file' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-slate-300">
                  Hỗ trợ bảng tính Excel (<code className="text-emerald-300">.xlsx</code>,{' '}
                  <code className="text-emerald-300">.xls</code>),{' '}
                  <code className="text-emerald-300">.csv</code> hoặc{' '}
                  <code className="text-emerald-300">.txt</code>.
                </p>
                <button
                  type="button"
                  onClick={downloadSampleExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-white/15 bg-white/5 hover:bg-white/10 text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Tải file mẫu (.xlsx)</span>
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleFileProcess(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? 'border-emerald-400 bg-emerald-500/10'
                    : 'border-white/15 bg-[#090F1D] hover:border-emerald-400/60'
                }`}
              >
                <Upload className="w-8 h-8 text-emerald-400 mb-2.5" />
                <p className="text-sm font-medium text-slate-100">
                  {fileName ? `Đã chọn: ${fileName}` : 'Kéo thả tệp vào đây hoặc nhấn để chọn tệp'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Tự động nhận diện cột Mã số, Họ tên và Ghi chú
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileProcess(file);
                  }}
                />
              </div>

              {fileError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{fileError}</span>
                </div>
              )}
            </div>
          )}

          {activeTab === 'range' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Từ số
                </label>
                <input
                  type="number"
                  min={0}
                  max={99999}
                  value={rangeStart}
                  onChange={(e) => setRangeStart(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-white/15 bg-[#090F1D] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Đến số
                </label>
                <input
                  type="number"
                  min={0}
                  max={99999}
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-white/15 bg-[#090F1D] px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Độ dài số đệm 0 (ví dụ: 3 → 001)
                </label>
                <select
                  value={padLength}
                  onChange={(e) => setPadLength(Number(e.target.value))}
                  className="w-full rounded-lg border border-white/15 bg-[#090F1D] px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
                >
                  <option value={0}>Không đệm (1, 2, 3...)</option>
                  <option value={2}>2 chữ số (01, 02...)</option>
                  <option value={3}>3 chữ số (001, 002...)</option>
                  <option value={4}>4 chữ số (0001, 0002...)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Tiền tố (tùy chọn, ví dụ: MS-)
                </label>
                <input
                  type="text"
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value)}
                  placeholder="Ví dụ: MS- hoặc VIP-"
                  className="w-full rounded-lg border border-white/15 bg-[#090F1D] px-3 py-2 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>
            </div>
          )}

          {/* Live Preview Section */}
          <div className="rounded-xl border border-white/10 bg-[#0B1222] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <span>Định dạng nhận diện:</span>
                <strong className="text-emerald-300 font-semibold">
                  {currentResult.detectedFormat}
                </strong>
              </div>
              <span className="font-mono tabular-nums text-slate-300">
                Tổng cộng: <strong className="text-white">{currentResult.items.length}</strong> mục
              </span>
            </div>

            {currentResult.warnings.length > 0 && (
              <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-200">
                {currentResult.warnings.join(' ')}
              </div>
            )}

            {currentResult.items.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                Chưa có mục nào để xem trước.
              </div>
            ) : (
              <div className="max-h-44 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/5 text-slate-400 sticky top-0">
                    <tr>
                      <th className="py-2 px-4 font-medium w-28">Số / Mã</th>
                      <th className="py-2 px-4 font-medium">Họ và tên</th>
                      <th className="py-2 px-4 font-medium">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {currentResult.items.slice(0, 50).map((item, idx) => (
                      <tr key={idx} className="hover:bg-white/[0.03]">
                        <td className="py-1.5 px-4 font-mono font-semibold tabular-nums text-emerald-300">
                          {item.number}
                        </td>
                        <td className="py-1.5 px-4 text-slate-200">
                          {item.name || <span className="text-slate-500">—</span>}
                        </td>
                        <td className="py-1.5 px-4 text-slate-400">
                          {item.note || ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {currentResult.items.length > 50 && (
                  <div className="px-4 py-2 text-center text-[11px] text-slate-400 border-t border-white/5">
                    ... và {currentResult.items.length - 50} mục khác
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 px-6 py-4 border-t border-white/10 bg-[#0E1629]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-white/15 text-xs font-medium text-slate-300 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={currentResult.items.length === 0}
            onClick={() => handleConfirm('append')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 text-xs font-semibold text-emerald-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Thêm vào danh sách ({currentResult.items.length})</span>
          </button>
          <button
            type="button"
            disabled={currentResult.items.length === 0}
            onClick={() => handleConfirm('replace')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-xs font-bold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4" />
            <span>Thay thế danh sách ({currentResult.items.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
