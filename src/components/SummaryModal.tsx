import { X, RefreshCw, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import type { LectureSummary } from '../types';

interface SummaryModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  summary?: LectureSummary;
  loading: boolean;
  error: string | null;
  onRegenerate: () => void;
}

export function SummaryModal({
  open,
  onClose,
  title,
  summary,
  loading,
  error,
  onRegenerate,
}: SummaryModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    if (!summary) return;
    const text = [
      `TÓM TẮT: ${title}`,
      '',
      summary.overview,
      '',
      summary.keyPoints.length > 0
        ? ['Ý chính:', ...summary.keyPoints.map((p, i) => `${i + 1}. ${p}`)].join('\n')
        : '',
      '',
      summary.actionItems.length > 0
        ? ['Dặn dò / Việc cần làm:', ...summary.actionItems.map((a) => `- ${a}`)].join('\n')
        : '',
      '',
      summary.vocabulary.length > 0
        ? [
            'Từ vựng cần nhớ:',
            ...summary.vocabulary.map((v) => `- ${v.jp} (${v.reading}): ${v.vi}`),
          ].join('\n')
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 backdrop-blur-[2px] sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Tóm tắt buổi học"
      >
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-slate-300 rounded-full" />
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900 truncate">Tóm tắt buổi học</h2>
            <p className="text-xs text-slate-500 truncate mt-0.5">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 pb-safe">
          {loading ? (
            <div className="py-12 text-center space-y-3">
              <div className="w-7 h-7 border-2 border-[#1D4ED8] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-sm text-slate-600">Đang tổng hợp nội dung buổi học...</p>
            </div>
          ) : error ? (
            <div className="rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-700">
              {error}
            </div>
          ) : summary ? (
            <>
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900">Tổng quan</h3>
                <p className="text-[15px] leading-relaxed text-slate-700">{summary.overview}</p>
              </section>

              {summary.keyPoints.length > 0 && (
                <section className="space-y-2.5 pt-4 border-t border-slate-100">
                  <h3 className="text-sm font-semibold text-slate-900">Ý chính cần nhớ</h3>
                  <ol className="space-y-2">
                    {summary.keyPoints.map((point, idx) => (
                      <li key={idx} className="flex gap-3 text-[15px] leading-relaxed text-slate-700">
                        <span className="font-mono text-xs text-slate-400 pt-1 tabular-nums shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {summary.actionItems.length > 0 && (
                <section className="space-y-2.5 pt-4 border-t border-slate-100">
                  <h3 className="text-sm font-semibold text-slate-900">Dặn dò & Việc cần làm</h3>
                  <ul className="space-y-2">
                    {summary.actionItems.map((item, idx) => (
                      <li key={idx} className="flex gap-3 text-[15px] leading-relaxed text-slate-700">
                        <span className="text-[#1D4ED8] font-bold shrink-0">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {summary.vocabulary.length > 0 && (
                <section className="space-y-3 pt-4 border-t border-slate-100">
                  <h3 className="text-sm font-semibold text-slate-900">Từ vựng trọng tâm</h3>
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
                    {summary.vocabulary.map((word, idx) => (
                      <div key={idx} className="px-4 py-3 flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="font-jp font-semibold text-slate-900">{word.jp}</span>
                          {word.reading && (
                            <span className="font-jp text-xs text-slate-500">{word.reading}</span>
                          )}
                        </div>
                        <span className="text-sm text-slate-700">{word.vi}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <div className="py-10 text-center text-sm text-slate-500">
              Chưa có bản tóm tắt cho buổi học này.
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onRegenerate}
            disabled={loading}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Tạo lại</span>
          </button>

          {summary && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1D4ED8] text-white text-sm font-medium hover:bg-[#1E40AF] inline-flex items-center gap-2 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Đã sao chép' : 'Sao chép'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
