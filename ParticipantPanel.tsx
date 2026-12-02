import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Pencil,
  Check,
  X,
  Upload,
  Trophy,
  Clock,
} from 'lucide-react';
import { DrawResult, Participant } from '../types';
import { formatDrawTime } from '../utils/parser';

interface ParticipantPanelProps {
  participants: Participant[];
  results: DrawResult[];
  activeTab: 'list' | 'results';
  isDrawing: boolean;
  onTabChange: (tab: 'list' | 'results') => void;
  onOpenImportModal: () => void;
  onAddParticipant: (number: string, name: string, note?: string) => void;
  onUpdateParticipant: (id: string, number: string, name: string, note?: string) => void;
  onDeleteParticipant: (id: string) => void;
  onClearParticipants: () => void;
  onRemoveResult: (resultId: string) => void;
  onExportExcel: () => void;
}

export const ParticipantPanel: React.FC<ParticipantPanelProps> = ({
  participants,
  results,
  activeTab,
  isDrawing,
  onTabChange,
  onOpenImportModal,
  onAddParticipant,
  onUpdateParticipant,
  onDeleteParticipant,
  onClearParticipants,
  onRemoveResult,
  onExportExcel,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [newNumber, setNewNumber] = useState('');
  const [newName, setNewName] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNumber, setEditNumber] = useState('');
  const [editName, setEditName] = useState('');
  const [editNote, setEditNote] = useState('');

  const winnerRoundsByParticipant = useMemo(() => {
    const map = new Map<string, number[]>();
    results.forEach((r) => {
      const list = map.get(r.participantId) ?? [];
      list.push(r.round);
      map.set(r.participantId, list);
    });
    return map;
  }, [results]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return participants;
    return participants.filter(
      (p) =>
        p.number.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.note && p.note.toLowerCase().includes(q))
    );
  }, [participants, searchQuery]);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const num = newNumber.trim();
    const name = newName.trim();
    if (!num && !name) return;

    const finalNum = num || String(participants.length + 1);
    onAddParticipant(finalNum, name);
    setNewNumber('');
    setNewName('');
  };

  const startEdit = (p: Participant) => {
    setEditingId(p.id);
    setEditNumber(p.number);
    setEditName(p.name);
    setEditNote(p.note ?? '');
  };

  const saveEdit = () => {
    if (!editingId) return;
    onUpdateParticipant(
      editingId,
      editNumber.trim() || '—',
      editName.trim(),
      editNote.trim() || undefined
    );
    setEditingId(null);
  };

  return (
    <aside
      id="management-panel"
      className="flex flex-col rounded-2xl border border-white/10 bg-[#11192E] overflow-hidden lg:h-[628px]"
    >
      {/* Segmented Tab Switcher */}
      <div className="p-3 border-b border-white/10 bg-[#0E1629]">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#070B16]">
          <button
            type="button"
            onClick={() => onTabChange('list')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'list'
                ? 'bg-[#1A2642] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Danh sách ({participants.length})
          </button>
          <button
            type="button"
            onClick={() => onTabChange('results')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'results'
                ? 'bg-[#1A2642] text-amber-300 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Kết quả trúng ({results.length})
          </button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <>
          {/* Quick Actions & Add Form */}
          <div className="p-4 border-b border-white/10 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm số hoặc tên..."
                  className="w-full rounded-lg border border-white/10 bg-[#090F1D] pl-8 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>
              <button
                type="button"
                disabled={isDrawing}
                onClick={onOpenImportModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-emerald-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Nhập nhiều</span>
              </button>
            </div>

            <form onSubmit={handleQuickAdd} className="flex items-center gap-2">
              <input
                type="text"
                value={newNumber}
                onChange={(e) => setNewNumber(e.target.value)}
                placeholder="Số"
                disabled={isDrawing}
                className="w-20 rounded-lg border border-white/10 bg-[#090F1D] px-2.5 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Tên người tham gia (tùy chọn)"
                disabled={isDrawing}
                className="flex-1 min-w-0 rounded-lg border border-white/10 bg-[#090F1D] px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
              <button
                type="submit"
                disabled={isDrawing || (!newNumber.trim() && !newName.trim())}
                aria-label="Thêm vào danh sách"
                className="inline-flex items-center justify-center p-2 rounded-lg bg-white/10 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 text-white transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Scrollable Participant Roster */}
          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {filteredParticipants.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                {participants.length === 0
                  ? 'Chưa có người tham gia. Nhấn "Nhập nhiều" hoặc thêm nhanh ở trên.'
                  : 'Không tìm thấy kết quả phù hợp.'}
              </div>
            ) : (
              filteredParticipants.map((p) => {
                const wonRounds = winnerRoundsByParticipant.get(p.id) ?? [];
                const isWinner = wonRounds.length > 0;
                const isEditing = editingId === p.id;

                if (isEditing) {
                  return (
                    <div key={p.id} className="p-3 bg-[#17223B] space-y-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editNumber}
                          onChange={(e) => setEditNumber(e.target.value)}
                          placeholder="Số"
                          className="w-20 rounded border border-white/20 bg-[#090F1D] px-2 py-1 text-xs font-mono text-white"
                        />
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Tên"
                          className="flex-1 rounded border border-white/20 bg-[#090F1D] px-2 py-1 text-xs text-white"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="Ghi chú (tùy chọn)"
                          className="flex-1 rounded border border-white/20 bg-[#090F1D] px-2 py-1 text-xs text-slate-300"
                        />
                        <button
                          type="button"
                          onClick={saveEdit}
                          aria-label="Lưu chỉnh sửa"
                          className="p-1.5 rounded bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Hủy chỉnh sửa"
                          className="p-1.5 rounded bg-white/10 text-slate-300 hover:bg-white/20 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
                      isWinner ? 'bg-amber-500/[0.06]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums shrink-0 min-w-[2.5rem] ${
                          isWinner ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {p.number}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-100 truncate">
                          {p.name || <span className="text-slate-400">Số #{p.number}</span>}
                        </p>
                        {(p.note || isWinner) && (
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate mt-0.5">
                            {isWinner && (
                              <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                                <Trophy className="w-3 h-3" />
                                <span>Trúng lần #{wonRounds.join(', #')}</span>
                              </span>
                            )}
                            {isWinner && p.note && <span aria-hidden="true">·</span>}
                            {p.note && <span className="truncate">{p.note}</span>}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isDrawing}
                        onClick={() => startEdit(p)}
                        aria-label={`Sửa ${p.number}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isDrawing}
                        onClick={() => onDeleteParticipant(p.id)}
                        aria-label={`Xóa ${p.number}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Roster Footer */}
          {participants.length > 0 && (
            <div className="px-4 py-3 border-t border-white/10 bg-[#0E1629] flex items-center justify-between gap-2 text-xs">
              {!confirmClear ? (
                <button
                  type="button"
                  disabled={isDrawing}
                  onClick={() => setConfirmClear(true)}
                  className="text-slate-400 hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-40"
                >
                  Xóa toàn bộ danh sách
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-rose-300">Xác nhận xóa hết?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearParticipants();
                      setConfirmClear(false);
                    }}
                    className="px-2 py-1 rounded bg-rose-500 text-white font-semibold cursor-pointer"
                  >
                    Xóa
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-1 rounded bg-white/10 text-slate-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              )}

              <span className="text-slate-400 tabular-nums">
                {filteredParticipants.length} mục
              </span>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Results History View */}
          <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-300">
              Đã chọn <strong className="text-amber-300 tabular-nums">{results.length}</strong> kết quả
            </span>
            <button
              type="button"
              onClick={onExportExcel}
              disabled={results.length === 0 && participants.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Xuất Excel (.xlsx)</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {results.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-2">
                <Trophy className="w-7 h-7 text-slate-600 mx-auto" />
                <p>Chưa có kết quả quay nào. Nhấn "Bắt đầu quay (10 giây)" để chọn người đầu tiên.</p>
              </div>
            ) : (
              [...results].reverse().map((res) => (
                <div
                  key={res.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.03]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0 w-7">
                      #{res.round}
                    </span>
                    <span className="px-2 py-1 rounded-md bg-amber-400/15 border border-amber-400/35 font-mono text-sm font-bold tabular-nums text-amber-300 shrink-0">
                      {res.number}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {res.name || `Số ${res.number}`}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{formatDrawTime(res.drawnAt)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isDrawing}
                    onClick={() => onRemoveResult(res.id)}
                    aria-label={`Xóa kết quả lần ${res.round}`}
                    title="Hoàn tác lượt quay này"
                    className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </aside>
  );
};
