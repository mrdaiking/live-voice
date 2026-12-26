export type ModelId = 'gemini-3.5-flash-lite' | 'gemini-helium' | 'gemini-4-hydrogen';

export type TopicPreset = 'childcare' | 'health' | 'general';

export type ActiveTab = 'live' | 'vocab' | 'history';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

export interface VocabTerm {
  id: string;
  jp: string;
  reading: string;
  vi: string;
  sessionId: string;
  sessionTitle: string;
  createdAt: number;
}

export interface TranscriptEntry {
  id: string;
  timestamp: string;
  createdAt: number;
  ja: string;
  vi: string;
  keyTerms: Array<{
    jp: string;
    reading: string;
    vi: string;
  }>;
  source: 'mic' | 'upload';
  isError?: boolean;
}

export interface LectureSummary {
  overview: string;
  keyPoints: string[];
  actionItems: string[];
  vocabulary: Array<{
    jp: string;
    reading: string;
    vi: string;
  }>;
  generatedAt: number;
}

export interface LectureSession {
  id: string;
  title: string;
  topic: TopicPreset;
  createdAt: number;
  updatedAt: number;
  entries: TranscriptEntry[];
  summary?: LectureSummary;
}

export interface TranslationSettings {
  model: ModelId;
  chunkSeconds: 6 | 8 | 12 | 15;
  topic: TopicPreset;
  glossary: string;
  showJapanese: boolean;
  autoScroll: boolean;
  keepScreenAwake: boolean;
  fontScale: FontScale;
}

export const MODEL_OPTIONS: Array<{
  id: ModelId;
  label: string;
  description: string;
}> = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Flash-Lite (Khuyên dùng)',
    description: 'Nhanh nhất, độ trễ thấp, phù hợp nghe giảng liên tục.',
  },
  {
    id: 'gemini-helium',
    label: 'Gemini Helium',
    description: 'Cân bằng tốt giữa tốc độ và độ mượt câu văn tiếng Việt.',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    description: 'Hiểu ngữ cảnh sâu cho bài giảng chuyên môn khó.',
  },
];

export const TOPIC_LABELS: Record<TopicPreset, string> = {
  childcare: 'Chăm sóc trẻ & Mầm non',
  health: 'Y tế & Sức khỏe trẻ',
  general: 'Bài giảng chung',
};

export const FONT_SCALE_CLASS: Record<FontScale, string> = {
  sm: 'text-[15px] leading-relaxed',
  md: 'text-[17px] leading-relaxed',
  lg: 'text-[19px] leading-relaxed',
  xl: 'text-[22px] leading-relaxed',
};
