import { useState } from 'react';
import { ChevronRight, Download, Plus, Search, Trash2, Pencil, Check, X } from 'lucide-react';
import { TOPIC_LABELS, type LectureSession } from '../types';
import { exportSessionTxt, formatDateShort } from '../lib/audio';

interface HistoryViewProps {
  sessions: LectureSession[];
  activeSessionId: string;
  includeJapaneseOnExport: boolean;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
}

export function HistoryView({
  sessions,
  activeSessionId,
  includeJapaneseOnExport,
  onSelectSession,
  onNewSession,
  onRenameSession,
  onDeleteSession,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filtered = sessions.filter((s) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      s.entries.some((e) => e.vi.toLowerCase().includes(q) || e.ja.toLowerCase().includes(q))
    );
  });

  const startEdit = (session: LectureSession) => {
    setEditingId(session.id);
    setDraftTitle(session.title);
  };

  const commitEdit = () => {
    if (editingId && draftTitle.trim()) {
      onRenameSession(editingId, draftTitle.trim());
    }
    setEditingId(null);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-28 lg:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Lịch sử buổi học
          </h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {sessions.length} buổi học lưu trên thiết bị này
          </p>
        </div>

        <button
          type="button"
          onClick={onNewSession}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Buổi học mới</span>
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm buổi học hoặc nội dung đã dịch..."
          className="w-full min-h-[46px] pl-11 pr-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 px-6 py-16 text-center">
          <p className="text-base font-medium text-slate-700">Chưa tìm thấy buổi học phù hợp</p>
          <p className="text-sm text-slate-500 mt-1.5">
            Bắt đầu thu âm hoặc tạo một buổi học mới để lưu nhật ký bài giảng.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden divide-y divide-slate-100">
          {filtered.map((session) => {
            const validCount = session.entries.filter((e) => !e.isError).length;
            const isCurrent = session.id === activeSessionId;
            const isEditing = editingId === session.id;
            const preview = session.entries.find((e) => !e.isError)?.vi;

            return (
              <div
                key={session.id}
                className={`px-5 py-4 transition-colors ${
                  isCurrent ? 'bg-[#1D4ED8]/[0.03]' : 'hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    {isEditing ? (
                      <div className="flex items-center gap-2 max-w-md">
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 px-3 py-1.5 rounded-lg border border-[#1D4ED8] text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                        />
                        <button
                          type="button"
                          onClick={commitEdit}
                          className="min-w-[34px] min-h-[34px] rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
                          aria-label="Lưu tên"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
                          aria-label="Hủy sửa"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectSession(session.id)}
                        className="text-left w-full group cursor-pointer"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-base font-semibold text-slate-900 group-hover:text-[#1D4ED8] transition-colors">
                            {session.title}
                          </span>
                          {isCurrent && (
                            <span className="text-xs font-medium text-[#1D4ED8]">
                              · Đang mở
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                          <span>{formatDateShort(session.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{validCount} đoạn dịch</span>
                          <span aria-hidden="true">·</span>
                          <span>{TOPIC_LABELS[session.topic]}</span>
                          {session.summary && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 font-medium">Đã tóm tắt</span>
                            </>
                          )}
                        </div>
                        {preview && (
                          <p className="mt-2 text-sm text-slate-600 line-clamp-1">{preview}</p>
                        )}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(session)}
                        className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                        aria-label="Đổi tên buổi học"
                        title="Đổi tên"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {validCount > 0 && (
                      <button
                        type="button"
                        onClick={() => exportSessionTxt(session, includeJapaneseOnExport)}
                        className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-[#1D4ED8] hover:bg-[#1D4ED8]/5 transition-colors cursor-pointer"
                        aria-label="Tải file txt"
                        title="Tải .txt"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      aria-label="Xóa buổi học"
                      title="Xóa"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectSession(session.id)}
                      className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                      aria-label="Mở buổi học"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
