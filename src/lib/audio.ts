import type { LectureSession, VocabTerm } from '../types';

export function getSupportedMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  if (typeof MediaRecorder === 'undefined') {
    return '';
  }
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export function stripMimeParams(mime: string): string {
  return (mime || 'audio/webm').split(';')[0].trim().toLowerCase();
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Không thể đọc dữ liệu âm thanh.'));
        return;
      }
      const parts = reader.result.split(',');
      if (parts.length < 2 || !parts[1]) {
        reject(new Error('Dữ liệu âm thanh không hợp lệ.'));
        return;
      }
      resolve(parts[1]);
    };
    reader.onerror = () => reject(new Error('Lỗi đọc file âm thanh.'));
    reader.readAsDataURL(blob);
  });
}

export function formatClockTime(date = new Date()): string {
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatDateShort(ts: number): string {
  return new Date(ts).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildSessionTxt(session: LectureSession, includeJapanese: boolean): string {
  const header = [
    session.title.toUpperCase(),
    `Ngày: ${formatDateShort(session.createdAt)}`,
    `Số đoạn: ${session.entries.filter((e) => !e.isError).length}`,
    '',
  ];

  if (session.summary) {
    header.push('--- TÓM TẮT BÀI GIẢNG ---');
    header.push(session.summary.overview);
    if (session.summary.keyPoints.length > 0) {
      header.push('', 'Ý chính:');
      session.summary.keyPoints.forEach((p, idx) => header.push(`${idx + 1}. ${p}`));
    }
    if (session.summary.actionItems.length > 0) {
      header.push('', 'Cần lưu ý / Bài tập:');
      session.summary.actionItems.forEach((a) => header.push(`- ${a}`));
    }
    header.push('', '--- BẢN DỊCH CHI TIẾT ---', '');
  }

  const lines = session.entries
    .filter((entry) => !entry.isError)
    .map((entry) => {
      const blocks = [`[${entry.timestamp}] ${entry.vi}`];
      if (includeJapanese && entry.ja) {
        blocks.push(`  (${entry.ja})`);
      }
      return blocks.join('\n');
    });

  return [...header, ...lines].join('\n\n');
}

export function exportSessionTxt(session: LectureSession, includeJapanese: boolean) {
  const datePart = new Date(session.createdAt).toISOString().slice(0, 10);
  const safeName = session.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  triggerDownload(
    `${safeName || 'nhat-ky-bai-giang'}-${datePart}.txt`,
    buildSessionTxt(session, includeJapanese)
  );
}

export function exportVocabCsv(terms: VocabTerm[]) {
  const escape = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
  const header = ['Tiếng Nhật', 'Cách đọc', 'Nghĩa tiếng Việt', 'Buổi học', 'Ngày lưu']
    .map(escape)
    .join(',');
  const rows = terms.map((t) =>
    [t.jp, t.reading, t.vi, t.sessionTitle, formatDateShort(t.createdAt)]
      .map(escape)
      .join(',')
  );
  // Prepend UTF-8 BOM so Excel opens Vietnamese & Japanese cleanly
  triggerDownload(
    `tu-vung-lop-hoc-${new Date().toISOString().slice(0, 10)}.csv`,
    `\uFEFF${[header, ...rows].join('\r\n')}`,
    'text/csv;charset=utf-8'
  );
}
