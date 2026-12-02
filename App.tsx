import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, Sparkles } from 'lucide-react';
import { SnakeStage } from './components/SnakeStage';
import { ParticipantPanel } from './components/ParticipantPanel';
import { ImportModal } from './components/ImportModal';
import { DrawPhase, DrawResult, DrawSettings, Participant } from './types';
import { createId, exportResultsToExcel } from './utils/parser';

const STORAGE_KEY_PARTICIPANTS = 'ufo_lucky_draw_participants_v1';
const STORAGE_KEY_RESULTS = 'ufo_lucky_draw_results_v1';
const STORAGE_KEY_SETTINGS = 'ufo_lucky_draw_settings_v1';

const DEFAULT_PARTICIPANTS: Participant[] = [
  { id: 'p-1', number: '01', name: 'Nguyễn Minh Anh', note: 'Nhóm Sao Hỏa' },
  { id: 'p-2', number: '02', name: 'Trần Quốc Bảo', note: 'Nhóm Sao Kim' },
  { id: 'p-3', number: '03', name: 'Lê Thảo Chi', note: 'Nhóm Ngân Hà' },
  { id: 'p-4', number: '04', name: 'Phạm Đức Dũng', note: 'Nhóm Thiên Vương' },
  { id: 'p-5', number: '05', name: 'Hoàng Ngọc Hân', note: 'Nhóm Sao Thổ' },
  { id: 'p-6', number: '06', name: 'Vũ Hải Đăng', note: 'Nhóm Sao Mộc' },
  { id: 'p-7', number: '07', name: 'Đỗ Lan Hương', note: 'Nhóm Mặt Trăng' },
  { id: 'p-8', number: '08', name: 'Bùi Quang Huy', note: 'Nhóm Sao Thủy' },
  { id: 'p-9', number: '09', name: 'Ngô Thu Trang', note: 'Nhóm Tinh Vân' },
  { id: 'p-10', number: '10', name: 'Đặng Gia Khánh', note: 'Nhóm Hải Vương' },
  { id: 'p-11', number: '11', name: 'Tạ Phương Linh', note: 'Nhóm Sao Bắc Đẩu' },
  { id: 'p-12', number: '12', name: 'Lý Tuấn Kiệt', note: 'Nhóm Mặt Trời' },
];

function getSecureRandomIndex(length: number): number {
  if (length <= 1) return 0;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const maxValid = Math.floor(0xffffffff / length) * length;
    let rand: number;
    do {
      crypto.getRandomValues(arr);
      rand = arr[0];
    } while (rand >= maxValid);
    return rand % length;
  }
  return Math.floor(Math.random() * length);
}

export default function App() {
  const [participants, setParticipants] = useState<Participant[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PARTICIPANTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return DEFAULT_PARTICIPANTS;
  });

  const [results, setResults] = useState<DrawResult[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_RESULTS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage error
    }
    return [];
  });

  const [settings, setSettings] = useState<DrawSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (saved) {
        return { allowRepeat: false, soundEnabled: true, ...JSON.parse(saved) };
      }
    } catch {
      // Ignore storage error
    }
    return { allowRepeat: false, soundEnabled: true };
  });

  const [phase, setPhase] = useState<DrawPhase>('IDLE');
  const [activeWinner, setActiveWinner] = useState<Participant | null>(null);
  const [latestResult, setLatestResult] = useState<DrawResult | null>(null);
  const [panelTab, setPanelTab] = useState<'list' | 'results'>('list');
  const [isImportOpen, setIsImportOpen] = useState(false);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PARTICIPANTS, JSON.stringify(participants));
    } catch {
      // Ignore storage quota errors
    }
  }, [participants]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_RESULTS, JSON.stringify(results));
    } catch {
      // Ignore
    }
  }, [results]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [settings]);

  const wonParticipantIds = useMemo(
    () => new Set(results.map((r) => r.participantId)),
    [results]
  );

  const eligibleParticipants = useMemo(() => {
    if (settings.allowRepeat) return participants;
    return participants.filter((p) => !wonParticipantIds.has(p.id));
  }, [participants, results, settings.allowRepeat, wonParticipantIds]);

  const handleStartDraw = useCallback(() => {
    if (phase === 'SCANNING') return;
    if (eligibleParticipants.length === 0) return;

    const chosenIndex = getSecureRandomIndex(eligibleParticipants.length);
    const chosen = eligibleParticipants[chosenIndex];

    setActiveWinner(chosen);
    setLatestResult(null);
    setPhase('SCANNING');
  }, [phase, eligibleParticipants]);

  const handleCompleteDraw = useCallback(() => {
    if (!activeWinner) return;

    const nextRound =
      results.length > 0 ? Math.max(...results.map((r) => r.round)) + 1 : 1;

    const newResult: DrawResult = {
      id: createId(),
      round: nextRound,
      participantId: activeWinner.id,
      number: activeWinner.number,
      name: activeWinner.name,
      note: activeWinner.note,
      drawnAt: new Date().toISOString(),
    };

    setResults((prev) => [...prev, newResult]);
    setLatestResult(newResult);
    setPhase('REVEALED');
  }, [activeWinner, results]);

  const handleDismissReveal = useCallback(() => {
    setPhase('IDLE');
    setActiveWinner(null);
  }, []);

  const handleToggleSetting = useCallback((key: keyof DrawSettings) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleResetSession = useCallback(() => {
    if (phase === 'SCANNING') return;
    setResults([]);
    setActiveWinner(null);
    setLatestResult(null);
    setPhase('IDLE');
  }, [phase]);

  const handleImport = useCallback(
    (items: Omit<Participant, 'id'>[], mode: 'replace' | 'append') => {
      const mapped: Participant[] = items.map((item) => ({
        ...item,
        id: createId(),
      }));

      if (mode === 'replace') {
        setParticipants(mapped);
        setResults([]);
        setActiveWinner(null);
        setLatestResult(null);
        setPhase('IDLE');
      } else {
        setParticipants((prev) => [...prev, ...mapped]);
      }
      setPanelTab('list');
    },
    []
  );

  const handleAddParticipant = useCallback(
    (number: string, name: string, note?: string) => {
      setParticipants((prev) => [
        ...prev,
        { id: createId(), number, name, note },
      ]);
    },
    []
  );

  const handleUpdateParticipant = useCallback(
    (id: string, number: string, name: string, note?: string) => {
      setParticipants((prev) =>
        prev.map((p) => (p.id === id ? { ...p, number, name, note } : p))
      );
    },
    []
  );

  const handleDeleteParticipant = useCallback((id: string) => {
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleClearParticipants = useCallback(() => {
    setParticipants([]);
    setResults([]);
    setActiveWinner(null);
    setLatestResult(null);
    setPhase('IDLE');
  }, []);

  const handleRemoveResult = useCallback((resultId: string) => {
    setResults((prev) => prev.filter((r) => r.id !== resultId));
  }, []);

  const handleExportExcel = useCallback(() => {
    if (results.length === 0 && participants.length === 0) return;
    exportResultsToExcel(results, participants);
  }, [results, participants]);

  // Spacebar shortcut to start draw when idle/revealed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isImportOpen) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && phase !== 'SCANNING' && eligibleParticipants.length > 0) {
        e.preventDefault();
        handleStartDraw();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isImportOpen, phase, eligibleParticipants.length, handleStartDraw]);

  const isDrawing = phase === 'SCANNING';

  return (
    <div className="min-h-screen flex flex-col bg-[#0B1120] text-slate-100">
      {/* 3-Zone Top Navigation Bar */}
      <header className="border-b border-white/10 bg-[#0B1120]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#stage-section"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Ánh Sáng Hóa Rắn
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a
              href="#stage-section"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sân khấu
            </a>
            <button
              type="button"
              onClick={() => {
                setPanelTab('list');
                document.getElementById('management-panel')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Danh sách
            </button>
            <button
              type="button"
              disabled={isDrawing}
              onClick={() => setIsImportOpen(true)}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
            >
              Nhập đa định dạng
            </button>
            <button
              type="button"
              onClick={() => {
                setPanelTab('results');
                document.getElementById('management-panel')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kết quả
            </button>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={results.length === 0 && participants.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Xuất Excel</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Compact Title & Context Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              Chọn số ngẫu nhiên — Ánh Sáng Hóa Rắn
            </h1>
            <p className="mt-1 text-sm text-slate-400 max-w-2xl">
              Mỗi lượt quay kéo dài 10 giây — ánh đèn sân khấu quét qua mọi người trên sân khấu trình diễn, người được chọn sẽ biến thành con rắn. Nhấn phím Space để bắt đầu nhanh.
            </p>
          </div>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            <SnakeStage
              participants={participants}
              eligibleParticipants={eligibleParticipants}
              results={results}
              settings={settings}
              phase={phase}
              activeWinner={activeWinner}
              latestResult={latestResult}
              onStartDraw={handleStartDraw}
              onCompleteDraw={handleCompleteDraw}
              onDismissReveal={handleDismissReveal}
              onToggleSetting={handleToggleSetting}
              onResetSession={handleResetSession}
            />
          </div>

          <div className="lg:col-span-4">
            <ParticipantPanel
              participants={participants}
              results={results}
              activeTab={panelTab}
              isDrawing={isDrawing}
              onTabChange={setPanelTab}
              onOpenImportModal={() => setIsImportOpen(true)}
              onAddParticipant={handleAddParticipant}
              onUpdateParticipant={handleUpdateParticipant}
              onDeleteParticipant={handleDeleteParticipant}
              onClearParticipants={handleClearParticipants}
              onRemoveResult={handleRemoveResult}
              onExportExcel={handleExportExcel}
            />
          </div>
        </div>

        {/* Highlighted Winners Strip below stage */}
        {results.length > 0 && (
          <section className="rounded-2xl border border-white/10 bg-[#11192E] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <h2 className="font-display text-base font-bold text-white">
                  Các số vừa được chọn nổi bật
                </h2>
              </div>
              <span className="text-xs text-slate-400 tabular-nums">
                Tổng {results.length} lượt quay
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {[...results].reverse().map((res, index) => {
                const isLatest = index === 0;
                return (
                  <div
                    key={res.id}
                    className={`rounded-xl border p-3.5 transition-all ${
                      isLatest
                        ? 'border-amber-400/60 bg-gradient-to-b from-amber-400/15 to-emerald-500/10 shadow-[0_0_24px_rgba(245,158,11,0.16)]'
                        : 'border-white/10 bg-[#0D1528]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                      <span className="font-mono tabular-nums">Lần #{res.round}</span>
                      {isLatest && (
                        <span className="text-amber-300 font-semibold">Mới nhất</span>
                      )}
                    </div>
                    <div
                      className={`font-display text-2xl font-extrabold tabular-nums ${
                        isLatest ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {res.number}
                    </div>
                    <p className="text-xs font-medium text-slate-200 truncate mt-0.5">
                      {res.name || `Số ${res.number}`}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Multi-Format Import Modal */}
      <ImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImport}
      />
    </div>
  );
}
