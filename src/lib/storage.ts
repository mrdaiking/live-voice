import type { LectureSession, TranslationSettings, VocabTerm } from '../types';

const SESSIONS_KEY = 'dichlive_sessions_v1';
const VOCAB_KEY = 'dichlive_vocab_v1';
const SETTINGS_KEY = 'dichlive_settings_v1';

export const DEFAULT_SETTINGS: TranslationSettings = {
  model: 'gemini-3.5-flash-lite',
  chunkSeconds: 8,
  topic: 'childcare',
  glossary: '',
  showJapanese: true,
  autoScroll: true,
  keepScreenAwake: true,
  fontScale: 'md',
};

export function createNewSession(topic: TranslationSettings['topic']): LectureSession {
  const now = Date.now();
  const dateLabel = new Date(now).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
  });
  const timeLabel = new Date(now).toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return {
    id: `sess_${now}_${Math.random().toString(36).slice(2, 7)}`,
    title: `Buổi học ${dateLabel} · ${timeLabel}`,
    topic,
    createdAt: now,
    updatedAt: now,
    entries: [],
  };
}

export function loadSettings(): TranslationSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: TranslationSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessions(): LectureSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: LectureSession[]) {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadVocab(): VocabTerm[] {
  try {
    const raw = localStorage.getItem(VOCAB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVocab(vocab: VocabTerm[]) {
  try {
    localStorage.setItem(VOCAB_KEY, JSON.stringify(vocab.slice(0, 500)));
  } catch {
    // Ignore storage quota errors
  }
}
