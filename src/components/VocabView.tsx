import { useMemo, useState } from 'react';
import { Download, Search, Trash2, Copy, Check } from 'lucide-react';
import type { VocabTerm } from '../types';
import { exportVocabCsv, formatDateShort } from '../lib/audio';

interface VocabViewProps {
  terms: VocabTerm[];
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function VocabView({ terms, onDelete, onClearAll }: VocabViewProps) {
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return terms;
    return terms.filter(
      (t) =>
        t.jp.toLowerCase().includes(q) ||
        t.reading.toLowerCase().includes(q) ||
        t.vi.toLowerCase().includes(q) ||
        t.sessionTitle.toLowerCase().includes(q)
    );
  }, [terms, query]);

  const handleCopy = async (term: VocabTerm) => {
    const text = term.reading ? `${term.jp} (${term.reading}) — ${term.vi}` : `${term.jp} — ${term.vi}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(term.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard may be unavailable
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 pb-28 lg:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Sổ từ vựng chuyên ngành
          </h1>
          <p className="text-sm text-slate-500 mt-1 tabular-nums">
            {terms.length} từ đã lưu tự động từ các buổi học tiếng Nhật
          </p>
        </div>

        <div className="flex items-center gap-2">
          {terms.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => exportVocabCsv(filtered)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-sm font-medium inline-flex items-center gap-2 hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Xuất CSV</span>
              </button>
              {!confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-medium hover:text-red-600 hover:border-red-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Xóa hết
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Xác nhận xóa
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-medium cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo Kanji, cách đọc, nghĩa tiếng Việt..."
          className="w-full min-h-[46px] pl-11 pr-4 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 px-6 py-16 text-center">
          <p className="text-base font-medium text-slate-700">
            {terms.length === 0 ? 'Chưa có từ vựng nào được lưu' : 'Không tìm thấy từ vựng phù hợp'}
          </p>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            {terms.length === 0
              ? 'Khi bắt đầu dịch trực tiếp bài giảng, các thuật ngữ mầm non quan trọng sẽ tự động xuất hiện tại đây.'
              : 'Thử gõ từ khóa khác hoặc xóa bộ lọc tìm kiếm.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden divide-y divide-slate-100">
          {filtered.map((term) => (
            <div
              key={term.id}
              className="px-5 py-4 flex items-start sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-4 items-baseline">
                <div className="sm:col-span-4 flex flex-wrap items-baseline gap-2">
                  <span className="font-jp text-lg font-semibold text-slate-900">
                    {term.jp}
                  </span>
                  {term.reading && (
                    <span className="font-jp text-xs text-slate-500">{term.reading}</span>
                  )}
                </div>
                <div className="sm:col-span-5 text-[15px] font-medium text-slate-800">
                  {term.vi}
                </div>
                <div className="sm:col-span-3 text-xs text-slate-500 sm:text-right truncate tabular-nums">
                  <span>{formatDateShort(term.createdAt)}</span>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className="truncate">{term.sessionTitle}</span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy(term)}
                  className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-[#1D4ED8] hover:bg-[#1D4ED8]/5 transition-colors cursor-pointer"
                  aria-label="Sao chép từ vựng"
                  title="Sao chép"
                >
                  {copiedId === term.id ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(term.id)}
                  className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  aria-label="Xóa từ vựng"
                  title="Xóa"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
