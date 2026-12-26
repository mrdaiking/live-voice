import { X, Download, Smartphone, Check } from 'lucide-react';
import {
  MODEL_OPTIONS,
  TOPIC_LABELS,
  type FontScale,
  type ModelId,
  type TopicPreset,
  type TranslationSettings,
} from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
  settings: TranslationSettings;
  onChange: (next: Partial<TranslationSettings>) => void;
}

const CHUNK_OPTIONS: Array<TranslationSettings['chunkSeconds']> = [6, 8, 12, 15];
const FONT_OPTIONS: Array<{ value: FontScale; label: string }> = [
  { value: 'sm', label: 'Nhỏ' },
  { value: 'md', label: 'Vừa' },
  { value: 'lg', label: 'Lớn' },
  { value: 'xl', label: 'Rất lớn' },
];

export function SettingsDrawer({ open, onClose, settings, onChange }: SettingsDrawerProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end bg-slate-900/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md sm:h-full max-h-[88dvh] bg-white rounded-t-3xl sm:rounded-none shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Cài đặt dịch thuật"
      >
        {/* Drag handle on mobile */}
        <div className="sm:hidden flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-slate-300 rounded-full" />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">Cài đặt phiên dịch</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Đóng cài đặt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-7 pb-safe">
          {/* Subject preset */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Chủ đề bài giảng</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Giúp AI dịch sát thuật ngữ chuyên ngành hơn.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {(Object.keys(TOPIC_LABELS) as TopicPreset[]).map((topic) => {
                const active = settings.topic === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => onChange({ topic })}
                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border text-left text-sm font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 text-[#1D4ED8]'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span>{TOPIC_LABELS[topic]}</span>
                    {active && <Check className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Chunk duration */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Chu kỳ gửi âm thanh</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Giáo viên nói câu dài nên chọn 12 giây để hạn chế ngắt giữa câu.
              </p>
            </div>
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {CHUNK_OPTIONS.map((sec) => {
                const active = settings.chunkSeconds === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onChange({ chunkSeconds: sec })}
                    className={`min-h-[40px] rounded-lg text-sm font-medium tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
          </section>

          {/* AI Model */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Mô hình AI dịch</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Chọn tốc độ phản hồi hoặc độ sâu ngữ cảnh.
              </p>
            </div>
            <div className="space-y-2">
              {MODEL_OPTIONS.map((opt) => {
                const active = settings.model === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChange({ model: opt.id as ModelId })}
                    className={`w-full px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/5'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm font-medium ${
                          active ? 'text-[#1D4ED8]' : 'text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </span>
                      {active && <Check className="w-4 h-4 text-[#1D4ED8] shrink-0" />}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Display options */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Hiển thị & Điện thoại</h3>

            <div className="space-y-2">
              <span className="text-xs text-slate-600 block">Cỡ chữ bản dịch</span>
              <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {FONT_OPTIONS.map((opt) => {
                  const active = settings.fontScale === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChange({ fontScale: opt.value })}
                      className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
              <ToggleRow
                label="Hiện kèm câu tiếng Nhật gốc"
                description="Tiện đối chiếu Kanji/Kana với bản dịch."
                checked={settings.showJapanese}
                onToggle={() => onChange({ showJapanese: !settings.showJapanese })}
              />
              <ToggleRow
                label="Tự cuộn xuống câu mới nhất"
                description="Luôn giữ dòng vừa dịch trong tầm mắt."
                checked={settings.autoScroll}
                onToggle={() => onChange({ autoScroll: !settings.autoScroll })}
              />
              <ToggleRow
                label="Giữ màn hình luôn sáng khi thu"
                description="Ngăn điện thoại tự khóa làm ngắt micro."
                checked={settings.keepScreenAwake}
                onToggle={() => onChange({ keepScreenAwake: !settings.keepScreenAwake })}
              />
            </div>
          </section>

          {/* Custom Glossary */}
          <section className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Ghi chú tên riêng & Thuật ngữ</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mỗi dòng một từ (ví dụ: tên cô giáo, tên trường, từ chuyên ngành ít gặp).
              </p>
            </div>
            <textarea
              value={settings.glossary}
              onChange={(e) => onChange({ glossary: e.target.value })}
              rows={3}
              placeholder="Ví dụ:&#10;田中先生: Cô Tanaka&#10;連絡帳: Sổ liên lạc"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] resize-none"
            />
          </section>

          {/* Mobile Install Guide */}
          {!isInstalled && (
            <section className="pt-2 border-t border-slate-200 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Smartphone className="w-4 h-4 text-[#1D4ED8]" />
                <span>Cài lên màn hình chính</span>
              </div>
              {isInstallable ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-medium flex items-center justify-center gap-2 hover:bg-[#1E40AF] transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Thêm ứng dụng vào điện thoại</span>
                </button>
              ) : isIOS ? (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Trên Safari (iPhone/iPad), bấm nút <strong>Chia sẻ</strong> ở thanh dưới cùng rồi
                  chọn <strong>Thêm vào Màn hình chính</strong> để mở nhanh như ứng dụng riêng.
                </p>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Mở bằng Chrome hoặc Safari (tránh mở trong trình duyệt phụ của Zalo), sau đó chọn{' '}
                  <strong>Thêm vào Màn hình chính</strong> trong menu trình duyệt.
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full py-3.5 flex items-center justify-between gap-4 text-left cursor-pointer"
      role="switch"
      aria-checked={checked}
    >
      <div>
        <div className="text-sm font-medium text-slate-900">{label}</div>
        <div className="text-xs text-slate-500 mt-0.5">{description}</div>
      </div>
      <div
        className={`w-11 h-6 rounded-full p-0.5 shrink-0 transition-colors duration-200 ${
          checked ? 'bg-[#1D4ED8]' : 'bg-slate-200'
        }`}
      >
        <div
          className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </div>
    </button>
  );
}
