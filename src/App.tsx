import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Download,
  Copy,
  Check,
  FileAudio,
  SlidersHorizontal,
  FileText,
  Plus,
  BookOpen,
  History,
  Radio,
  Minus,
  WifiOff,
  Trash2,
} from 'lucide-react';
import {
  FONT_SCALE_CLASS,
  MODEL_OPTIONS,
  TOPIC_LABELS,
  type ActiveTab,
  type FontScale,
  type LectureSession,
  type LectureSummary,
  type TranscriptEntry,
  type TranslationSettings,
  type VocabTerm,
} from './types';
import {
  blobToBase64,
  buildSessionTxt,
  exportSessionTxt,
  formatClockTime,
  formatDateShort,
  formatDuration,
  getSupportedMimeType,
  stripMimeParams,
} from './lib/audio';
import {
  createNewSession,
  loadSessions,
  loadSettings,
  loadVocab,
  saveSessions,
  saveSettings,
  saveVocab,
} from './lib/storage';
import { AudioMeter } from './components/AudioMeter';
import { SettingsDrawer } from './components/SettingsDrawer';
import { VocabView } from './components/VocabView';
import { HistoryView } from './components/HistoryView';
import { SummaryModal } from './components/SummaryModal';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

const FONT_SCALE_ORDER: FontScale[] = ['sm', 'md', 'lg', 'xl'];

export default function App() {
  const [settings, setSettings] = useState<TranslationSettings>(() => loadSettings());
  const [sessions, setSessions] = useState<LectureSession[]>(() => {
    const existing = loadSessions();
    if (existing.length > 0) return existing;
    return [createNewSession(loadSettings().topic)];
  });
  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    const existing = loadSessions();
    return existing[0]?.id ?? '';
  });
  const [vocab, setVocab] = useState<VocabTerm[]>(() => loadVocab());

  const [activeTab, setActiveTab] = useState<ActiveTab>('live');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [pendingChunks, setPendingChunks] = useState(0);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  const isRecordingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const chunkTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const settingsRef = useRef(settings);
  const activeSessionRef = useRef<LectureSession | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Resolve active session safely
  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) ?? sessions[0];
  }, [sessions, activeSessionId]);

  // Keep refs synchronized
  useEffect(() => {
    settingsRef.current = settings;
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (activeSession && activeSession.id !== activeSessionId) {
      setActiveSessionId(activeSession.id);
    }
    activeSessionRef.current = activeSession ?? null;
  }, [activeSession, activeSessionId]);

  useEffect(() => {
    saveSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    saveVocab(vocab);
  }, [vocab]);

  // Online / offline status tracking
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Auto-scroll to latest translation
  useEffect(() => {
    if (settings.autoScroll && activeTab === 'live' && activeSession?.entries.length) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeSession?.entries.length, settings.autoScroll, activeTab]);

  // Release Wake Lock & mic stream on unmount
  useEffect(() => {
    return () => {
      isRecordingRef.current = false;
      if (chunkTimerRef.current !== null) window.clearTimeout(chunkTimerRef.current);
      if (elapsedTimerRef.current !== null) window.clearInterval(elapsedTimerRef.current);
      if (activeRecorderRef.current && activeRecorderRef.current.state === 'recording') {
        activeRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (!settingsRef.current.keepScreenAwake) return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (nav.wakeLock) {
        wakeLockRef.current = await nav.wakeLock.request('screen');
      }
    } catch {
      // Wake lock not supported or blocked
    }
  }, []);

  // Re-acquire wake lock when returning to foreground while recording
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && isRecordingRef.current) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [requestWakeLock]);

  const appendEntryToSession = useCallback(
    (sessionId: string, entry: TranscriptEntry, sessionTitleForVocab: string) => {
      setSessions((prev) =>
        prev.map((sess) => {
          if (sess.id !== sessionId) return sess;
          return {
            ...sess,
            updatedAt: Date.now(),
            entries: [...sess.entries, entry],
          };
        })
      );

      if (!entry.isError && entry.keyTerms.length > 0) {
        setVocab((prev) => {
          const existingKeys = new Set(prev.map((item) => item.jp.trim().toLowerCase()));
          const additions: VocabTerm[] = [];
          for (const term of entry.keyTerms) {
            const key = term.jp.trim().toLowerCase();
            if (!key || existingKeys.has(key)) continue;
            existingKeys.add(key);
            additions.push({
              id: `voc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              jp: term.jp,
              reading: term.reading,
              vi: term.vi,
              sessionId,
              sessionTitle: sessionTitleForVocab,
              createdAt: Date.now(),
            });
          }
          return additions.length > 0 ? [...additions, ...prev] : prev;
        });
      }
    },
    []
  );

  const sendAudioBlob = useCallback(
    async (blob: Blob, rawMime: string, source: 'mic' | 'upload') => {
      const currentSession = activeSessionRef.current;
      if (!currentSession) return;

      const sessionId = currentSession.id;
      const sessionTitle = currentSession.title;
      const currentSettings = settingsRef.current;
      const cleanMime = stripMimeParams(rawMime || blob.type || 'audio/webm');

      const recentContext = currentSession.entries
        .filter((e) => !e.isError)
        .slice(-3)
        .map((e) => ({ ja: e.ja, vi: e.vi }));

      setPendingChunks((c) => c + 1);

      try {
        const audioBase64 = await blobToBase64(blob);
        const response = await fetch('/api/translate-chunk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64,
            mimeType: cleanMime,
            model: currentSettings.model,
            topic: currentSettings.topic,
            glossary: currentSettings.glossary,
            recentContext,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          isSilence?: boolean;
          ja?: string;
          vi?: string;
          keyTerms?: Array<{ jp: string; reading: string; vi: string }>;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error || `Không thể dịch đoạn âm thanh (mã ${response.status}).`);
        }

        if (data.isSilence) {
          if (source === 'upload') {
            setGlobalError('Không nghe thấy lời nói tiếng Nhật rõ ràng trong file âm thanh vừa chọn.');
          }
          return;
        }

        const viText = (data.vi || '').trim();
        const jaText = (data.ja || '').trim();
        if (!viText && !jaText) return;

        setGlobalError(null);
        appendEntryToSession(
          sessionId,
          {
            id: `ent_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: formatClockTime(),
            createdAt: Date.now(),
            ja: jaText,
            vi: viText,
            keyTerms: Array.isArray(data.keyTerms) ? data.keyTerms : [],
            source,
          },
          sessionTitle
        );
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Có lỗi mạng khi gửi đoạn âm thanh.';
        setGlobalError(message);
        appendEntryToSession(
          sessionId,
          {
            id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: formatClockTime(),
            createdAt: Date.now(),
            ja: '',
            vi: message,
            keyTerms: [],
            source,
            isError: true,
          },
          sessionTitle
        );
      } finally {
        setPendingChunks((c) => Math.max(0, c - 1));
      }
    },
    [appendEntryToSession]
  );

  const recordNextChunk = useCallback(() => {
    if (!isRecordingRef.current || !streamRef.current) return;

    const preferredMime = getSupportedMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(streamRef.current, { mimeType: preferredMime })
        : new MediaRecorder(streamRef.current);
    } catch {
      recorder = new MediaRecorder(streamRef.current);
    }

    activeRecorderRef.current = recorder;
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      if (chunkTimerRef.current !== null) {
        window.clearTimeout(chunkTimerRef.current);
        chunkTimerRef.current = null;
      }

      const actualMime = recorder.mimeType || preferredMime || 'audio/webm';
      const blob = new Blob(chunks, { type: actualMime });

      // Start next chunk immediately to avoid missing speech between segments
      if (isRecordingRef.current && streamRef.current) {
        recordNextChunk();
      }

      if (blob.size > 2000) {
        void sendAudioBlob(blob, actualMime, 'mic');
      }
    };

    recorder.start();
    const durationMs = (settingsRef.current.chunkSeconds || 8) * 1000;
    chunkTimerRef.current = window.setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.stop();
      }
    }, durationMs);
  }, [sendAudioBlob]);

  const stopRecording = useCallback(() => {
    isRecordingRef.current = false;
    setIsRecording(false);

    if (chunkTimerRef.current !== null) {
      window.clearTimeout(chunkTimerRef.current);
      chunkTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (activeRecorderRef.current && activeRecorderRef.current.state === 'recording') {
      activeRecorderRef.current.stop();
    }
    activeRecorderRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setActiveStream(null);

    if (wakeLockRef.current) {
      wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const startRecording = useCallback(async () => {
    setGlobalError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setGlobalError(
        'Trình duyệt này chưa hỗ trợ thu âm Micro. Hãy mở bằng Safari (iPhone) hoặc Chrome (Android) trên kết nối HTTPS.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      setActiveStream(stream);
      isRecordingRef.current = true;
      setIsRecording(true);
      setElapsedSeconds(0);
      setActiveTab('live');

      elapsedTimerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);

      await requestWakeLock();
      recordNextChunk();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Vui lòng cấp quyền truy cập Micro cho trình duyệt.';
      setGlobalError(`Không thể mở Micro: ${msg}`);
    }
  }, [recordNextChunk, requestWakeLock]);

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setGlobalError(null);
    if (file.size > 16 * 1024 * 1024) {
      setGlobalError('File âm thanh quá lớn. Vui lòng chọn đoạn ghi âm ngắn hơn (dưới 16MB).');
      return;
    }
    setActiveTab('live');
    await sendAudioBlob(file, file.type || 'audio/mp4', 'upload');
  };

  const handleUpdateSettings = (patch: Partial<TranslationSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleAdjustFont = (delta: number) => {
    const idx = FONT_SCALE_ORDER.indexOf(settings.fontScale);
    const nextIdx = Math.max(0, Math.min(FONT_SCALE_ORDER.length - 1, idx + delta));
    handleUpdateSettings({ fontScale: FONT_SCALE_ORDER[nextIdx] });
  };

  const handleNewSession = () => {
    if (isRecording) stopRecording();
    const fresh = createNewSession(settings.topic);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setElapsedSeconds(0);
    setGlobalError(null);
    setActiveTab('live');
  };

  const handleRenameSession = (id: string, title: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title, updatedAt: Date.now() } : s))
    );
    setVocab((prev) =>
      prev.map((v) => (v.sessionId === id ? { ...v, sessionTitle: title } : v))
    );
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createNewSession(settings.topic);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleDeleteEntry = (entryId: string) => {
    if (!activeSession) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? { ...s, entries: s.entries.filter((e) => e.id !== entryId) }
          : s
      )
    );
  };

  const handleCopyAll = async () => {
    if (!activeSession) return;
    const text = buildSessionTxt(activeSession, settings.showJapanese);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      setGlobalError('Không thể sao chép vào bộ nhớ tạm trên trình duyệt này.');
    }
  };

  const generateSummary = async () => {
    if (!activeSession) return;
    const validEntries = activeSession.entries.filter((e) => !e.isError);
    if (validEntries.length === 0) {
      setSummaryError('Chưa có nội dung bản dịch để tóm tắt.');
      setSummaryOpen(true);
      return;
    }

    setSummaryOpen(true);
    setSummaryLoading(true);
    setSummaryError(null);

    try {
      const response = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activeSession.title,
          topic: activeSession.topic,
          entries: validEntries.map((e) => ({
            timestamp: e.timestamp,
            ja: e.ja,
            vi: e.vi,
          })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as LectureSummary & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error || 'Không thể tạo bản tóm tắt lúc này.');
      }

      const summary: LectureSummary = {
        overview: data.overview || '',
        keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
        actionItems: Array.isArray(data.actionItems) ? data.actionItems : [],
        vocabulary: Array.isArray(data.vocabulary) ? data.vocabulary : [],
        generatedAt: data.generatedAt || Date.now(),
      };

      setSessions((prev) =>
        prev.map((s) => (s.id === activeSession.id ? { ...s, summary, updatedAt: Date.now() } : s))
      );
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Lỗi kết nối khi tóm tắt bài giảng.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleOpenSummary = () => {
    if (activeSession?.summary) {
      setSummaryError(null);
      setSummaryOpen(true);
      return;
    }
    void generateSummary();
  };

  const validEntriesCount = activeSession
    ? activeSession.entries.filter((e) => !e.isError).length
    : 0;

  const sessionVocab = useMemo(() => {
    if (!activeSession) return [];
    return vocab.filter((v) => v.sessionId === activeSession.id);
  }, [vocab, activeSession]);

  const activeModelLabel =
    MODEL_OPTIONS.find((m) => m.id === settings.model)?.label ?? 'Flash-Lite';

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[#F6F7F8] text-[#111827]">
      {/* Hidden audio file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg"
        onChange={(e) => void handleAudioFileUpload(e)}
        className="hidden"
      />

      {/* Top Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-30 h-[56px] bg-white/95 backdrop-blur-md border-b border-slate-200/80 pt-safe">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dịch Live
          </button>

          {/* Zone 2: Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'live'
                  ? 'border-[#1D4ED8] text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Trực tiếp
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vocab')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'vocab'
                  ? 'border-[#1D4ED8] text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Từ vựng ({vocab.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history'
                  ? 'border-[#1D4ED8] text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Lịch sử ({sessions.length})
            </button>
          </nav>

          {/* Zone 3: Single primary header action */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Cài đặt</span>
          </button>
        </div>
      </header>

      {/* Offline warning bar */}
      {!isOnline && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs font-medium text-amber-800 flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Mất kết nối mạng — bản dịch mới sẽ tạm dừng cho đến khi có mạng trở lại.</span>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1">
        {activeTab === 'live' && activeSession && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-6 pb-36 lg:pb-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 8 columns: Lecture transcript workspace */}
              <div className="lg:col-span-8 flex flex-col bg-white rounded-2xl border border-slate-200/80 overflow-hidden min-h-[calc(100dvh-13rem)] lg:min-h-[calc(100dvh-8.5rem)]">
                {/* Session Header */}
                <div className="px-5 sm:px-6 py-4 border-b border-slate-100 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {editingTitle ? (
                        <div className="flex items-center gap-2 max-w-md">
                          <input
                            type="text"
                            value={titleDraft}
                            onChange={(e) => setTitleDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && titleDraft.trim()) {
                                handleRenameSession(activeSession.id, titleDraft.trim());
                                setEditingTitle(false);
                              }
                              if (e.key === 'Escape') setEditingTitle(false);
                            }}
                            autoFocus
                            className="flex-1 px-3 py-1 rounded-lg border border-[#1D4ED8] text-base font-semibold text-slate-900 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (titleDraft.trim()) {
                                handleRenameSession(activeSession.id, titleDraft.trim());
                              }
                              setEditingTitle(false);
                            }}
                            className="min-w-[34px] min-h-[34px] rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
                            aria-label="Lưu tên buổi học"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setTitleDraft(activeSession.title);
                            setEditingTitle(true);
                          }}
                          className="text-left group cursor-pointer max-w-full"
                          title="Bấm để đổi tên buổi học"
                        >
                          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 group-hover:text-[#1D4ED8] transition-colors truncate">
                            {activeSession.title}
                          </h1>
                        </button>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                        <span>{formatDateShort(activeSession.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{TOPIC_LABELS[activeSession.topic]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{validEntriesCount} đoạn</span>
                        {pendingChunks > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1D4ED8] font-medium">
                              Đang dịch {pendingChunks} đoạn...
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleNewSession}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      title="Tạo buổi học mới"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Buổi mới</span>
                    </button>
                  </div>

                  {/* Toolbar actions */}
                  <div className="flex items-center justify-between gap-2 pt-1 overflow-x-auto">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleOpenSummary}
                        disabled={validEntriesCount === 0}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{activeSession.summary ? 'Xem tóm tắt' : 'Tóm tắt'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyAll()}
                        disabled={validEntriesCount === 0}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        {copiedAll ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedAll ? 'Đã chép' : 'Sao chép'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => exportSessionTxt(activeSession, settings.showJapanese)}
                        disabled={validEntriesCount === 0}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải .txt</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAdjustFont(-1)}
                        disabled={settings.fontScale === 'sm'}
                        className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        aria-label="Giảm cỡ chữ"
                        title="Giảm cỡ chữ"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs text-slate-500 px-1 select-none">A</span>
                      <button
                        type="button"
                        onClick={() => handleAdjustFont(1)}
                        disabled={settings.fontScale === 'xl'}
                        className="min-w-[34px] min-h-[34px] rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                        aria-label="Tăng cỡ chữ"
                        title="Tăng cỡ chữ"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline Error Banner */}
                {globalError && (
                  <div className="mx-5 sm:mx-6 mt-4 px-4 py-3 rounded-xl bg-red-50 border border-red-100 flex items-start justify-between gap-3 text-sm text-red-700">
                    <span>{globalError}</span>
                    <button
                      type="button"
                      onClick={() => setGlobalError(null)}
                      className="text-xs font-semibold text-red-700 underline shrink-0 cursor-pointer"
                    >
                      Ẩn
                    </button>
                  </div>
                )}

                {/* Transcript Stream */}
                <div className="flex-1 px-5 sm:px-6 py-4 overflow-y-auto">
                  {activeSession.entries.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
                      <h2 className="text-xl font-semibold text-slate-900">
                        Sẵn sàng nghe giảng
                      </h2>
                      <p className="text-sm text-slate-500 mt-2 max-w-md leading-relaxed">
                        Bấm <strong>Bắt đầu thu âm</strong> để dịch liên tục lời cô giáo tiếng Nhật
                        sang tiếng Việt, hoặc tải một đoạn âm thanh có sẵn để nghe thử ngay.
                      </p>

                      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={handleToggleRecording}
                          className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#1E40AF] active:scale-[0.98] transition-all cursor-pointer"
                        >
                          <Mic className="w-4 h-4" />
                          <span>Bắt đầu thu âm</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          <FileAudio className="w-4 h-4" />
                          <span>Thử file âm thanh</span>
                        </button>
                      </div>

                      <div className="mt-10 pt-6 border-t border-slate-100 w-full max-w-lg text-left grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-500 leading-relaxed">
                        <div>
                          <div className="font-semibold text-slate-700 mb-1">Nối mạch tự nhiên</div>
                          Tự gửi kèm 3 câu trước để tiếng Nhật không bị đứt nghĩa cuối câu.
                        </div>
                        <div>
                          <div className="font-semibold text-slate-700 mb-1">Tự lưu từ vựng</div>
                          Ghi lại thuật ngữ mầm non quan trọng để ôn tập sau buổi học.
                        </div>
                        <div>
                          <div className="font-semibold text-slate-700 mb-1">Màn hình luôn sáng</div>
                          Giữ điện thoại không tự khóa khi đang bật micro trên lớp.
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {activeSession.entries.map((entry) => (
                        <article
                          key={entry.id}
                          className="py-4 first:pt-2 last:pb-4 group"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                              <span>{entry.timestamp}</span>
                              {entry.source === 'upload' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-sans text-slate-500">File âm thanh</span>
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 min-w-[28px] min-h-[28px] rounded-md flex items-center justify-center text-slate-400 hover:text-red-600 transition-opacity cursor-pointer"
                              aria-label="Xóa đoạn này"
                              title="Xóa đoạn này"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {entry.isError ? (
                            <p className="text-sm text-red-600 leading-relaxed">{entry.vi}</p>
                          ) : (
                            <>
                              <p
                                className={`${FONT_SCALE_CLASS[settings.fontScale]} font-medium text-slate-900`}
                              >
                                {entry.vi}
                              </p>

                              {settings.showJapanese && entry.ja && (
                                <p className="font-jp text-[13.5px] leading-relaxed text-slate-500 mt-1.5">
                                  {entry.ja}
                                </p>
                              )}

                              {entry.keyTerms.length > 0 && (
                                <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                                  <span className="text-slate-400 mr-1.5">Từ mới:</span>
                                  {entry.keyTerms.map((term, idx) => (
                                    <span key={`${entry.id}_${idx}`}>
                                      {idx > 0 && (
                                        <span aria-hidden="true" className="mx-2 text-slate-300">
                                          ·
                                        </span>
                                      )}
                                      <span className="font-jp font-semibold text-[#1D4ED8]">
                                        {term.jp}
                                      </span>
                                      {term.reading && (
                                        <span className="font-jp text-slate-500">
                                          {' '}
                                          ({term.reading})
                                        </span>
                                      )}
                                      <span className="text-slate-700"> — {term.vi}</span>
                                    </span>
                                  ))}
                                </p>
                              )}
                            </>
                          )}
                        </article>
                      ))}
                      <div ref={transcriptEndRef} />
                    </div>
                  )}
                </div>
              </div>

              {/* Right 4 columns: Desktop Live Controls & Session Vocabulary */}
              <aside className="hidden lg:flex lg:col-span-4 flex-col gap-5 sticky top-[80px]">
                {/* Recorder control surface */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {isRecording ? 'Đang nghe bài giảng' : 'Micro đang chờ'}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {activeModelLabel} · mỗi {settings.chunkSeconds} giây
                      </div>
                    </div>
                    <div className="font-mono text-lg font-medium text-slate-900 tabular-nums">
                      {formatDuration(elapsedSeconds)}
                    </div>
                  </div>

                  <div className="py-3 px-4 rounded-xl bg-slate-50 flex items-center justify-between gap-4">
                    <AudioMeter stream={activeStream} active={isRecording} barCount={20} className="flex-1" />
                    <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                      {pendingChunks > 0 ? `Dịch (${pendingChunks})` : isRecording ? 'Thu âm' : 'Chờ'}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={handleToggleRecording}
                      className={`w-full min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.99] cursor-pointer ${
                        isRecording
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <Square className="w-4 h-4 fill-current" />
                          <span>Dừng thu âm</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" />
                          <span>Bắt đầu thu âm</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <FileAudio className="w-4 h-4" />
                      <span>Dịch từ file âm thanh</span>
                    </button>
                  </div>

                  {/* Quick chunk selector */}
                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Chu kỳ cắt âm thanh</span>
                      <span className="tabular-nums font-medium text-slate-700">
                        {settings.chunkSeconds} giây
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                      {([6, 8, 12, 15] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => handleUpdateSettings({ chunkSeconds: sec })}
                          className={`min-h-[32px] rounded-md text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                            settings.chunkSeconds === sec
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Session vocabulary card */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Từ vựng trong buổi này
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('vocab')}
                      className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      Xem tất cả
                    </button>
                  </div>

                  {sessionVocab.length === 0 ? (
                    <p className="text-xs text-slate-500 leading-relaxed py-2">
                      Từ chuyên ngành mầm non sẽ tự động hiện tại đây khi cô giáo nhắc tới.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto pr-1">
                      {sessionVocab.slice(0, 12).map((term) => (
                        <div key={term.id} className="py-2.5 first:pt-1 last:pb-0">
                          <div className="flex items-baseline gap-2">
                            <span className="font-jp text-sm font-semibold text-slate-900">
                              {term.jp}
                            </span>
                            {term.reading && (
                              <span className="font-jp text-[11px] text-slate-500">
                                {term.reading}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">{term.vi}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {activeTab === 'vocab' && (
          <VocabView
            terms={vocab}
            onDelete={(id) => setVocab((prev) => prev.filter((t) => t.id !== id))}
            onClearAll={() => setVocab([])}
          />
        )}

        {activeTab === 'history' && activeSession && (
          <HistoryView
            sessions={sessions}
            activeSessionId={activeSession.id}
            includeJapaneseOnExport={settings.showJapanese}
            onSelectSession={(id) => {
              setActiveSessionId(id);
              setActiveTab('live');
            }}
            onNewSession={handleNewSession}
            onRenameSession={handleRenameSession}
            onDeleteSession={handleDeleteSession}
          />
        )}
      </main>

      {/* Mobile & Tablet Fixed Bottom Thumb-Zone Bar */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 pb-safe">
        {activeTab === 'live' && (
          <div className="max-w-3xl mx-auto px-4 pt-2.5 pb-2 flex items-center gap-2.5 md:border-b-0 border-b border-slate-100">
            <button
              type="button"
              onClick={handleToggleRecording}
              className={`flex-1 min-h-[46px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] cursor-pointer ${
                isRecording
                  ? 'bg-red-600 text-white'
                  : 'bg-[#1D4ED8] text-white'
              }`}
            >
              {isRecording ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span className="tabular-nums">Dừng · {formatDuration(elapsedSeconds)}</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>Bắt đầu thu âm</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-w-[46px] min-h-[46px] rounded-xl border border-slate-200 bg-white text-slate-700 flex items-center justify-center cursor-pointer"
              aria-label="Chọn file âm thanh"
              title="Dịch file âm thanh"
            >
              <FileAudio className="w-5 h-5" />
            </button>
          </div>
        )}

        <nav className="md:hidden grid grid-cols-3 h-14">
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'live' ? 'text-[#1D4ED8]' : 'text-slate-500'
            }`}
          >
            <Radio className="w-5 h-5" />
            <span>Trực tiếp</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('vocab')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'vocab' ? 'text-[#1D4ED8]' : 'text-slate-500'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span>Từ vựng</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              activeTab === 'history' ? 'text-[#1D4ED8]' : 'text-slate-500'
            }`}
          >
            <History className="w-5 h-5" />
            <span>Lịch sử</span>
          </button>
        </nav>
      </div>

      {/* Drawers / Modals */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={handleUpdateSettings}
      />

      {activeSession && (
        <SummaryModal
          open={summaryOpen}
          onClose={() => setSummaryOpen(false)}
          title={activeSession.title}
          summary={activeSession.summary}
          loading={summaryLoading}
          error={summaryError}
          onRegenerate={() => void generateSummary()}
        />
      )}
    </div>
  );
}
