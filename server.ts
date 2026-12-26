import express from "express";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_MODELS = new Set([
  "gemini-3.5-flash-lite",
  "gemini-helium",
  "gemini-4-hydrogen",
]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/aac",
  "audio/x-m4a",
  "audio/m4a",
  "audio/flac",
]);

const TOPIC_CONTEXT: Record<string, string> = {
  childcare:
    "lớp học chăm sóc trẻ em và mầm non (hoiku / 保育) tại Nhật Bản. Hãy ưu tiên thuật ngữ chuẩn ngành mầm non như: 保育士 (cô nuôi dạy trẻ / giáo viên mầm non), 保護者 (phụ huynh), 連絡帳 (sổ liên lạc), おむつ (tã), 離乳食 (ăn dặm), 検温 (đo nhiệt độ), 午睡 (giấc ngủ trưa), 登園/降園 (đến lớp/tan học), アレルギー (dị ứng).",
  health:
    "buổi học về y tế, dinh dưỡng, vệ sinh và sức khỏe trẻ nhỏ tại Nhật Bản. Hãy dịch chính xác các triệu chứng, thuốc men, phòng dịch và hướng dẫn an toàn.",
  general:
    "bài giảng hoặc buổi trao đổi tiếng Nhật tổng quát. Hãy dịch tự nhiên, dễ hiểu, gãy gọn sang tiếng Việt.",
};

interface TranslateRequestBody {
  audioBase64?: string;
  mimeType?: string;
  model?: string;
  topic?: string;
  glossary?: string;
  recentContext?: Array<{ ja?: string; vi?: string }>;
}

interface SummarizeRequestBody {
  entries?: Array<{ timestamp?: string; ja?: string; vi?: string }>;
  topic?: string;
  title?: string;
}

function normalizeMimeType(raw?: string): string {
  const base = (raw || "").split(";")[0].trim().toLowerCase();
  if (base === "audio/x-m4a" || base === "audio/m4a") return "audio/mp4";
  if (base === "audio/mp3") return "audio/mpeg";
  return base;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Lỗi không xác định";
  const lower = rawMessage.toLowerCase();

  if (lower.includes("429") || lower.includes("resource_exhausted") || lower.includes("quota")) {
    return {
      status: 429,
      message:
        "Đã chạm giới hạn lượt gọi API tạm thời. Vui lòng đợi vài giây rồi tiếp tục hoặc chuyển sang model Nhanh.",
    };
  }
  if (lower.includes("403") || lower.includes("permission_denied") || lower.includes("api_key_invalid")) {
    return {
      status: 403,
      message:
        "Không thể xác thực API Key trên máy chủ. Vui lòng kiểm tra cấu hình trong mục Settings > Secrets.",
    };
  }
  if (lower.includes("404") || lower.includes("not_found")) {
    return {
      status: 404,
      message: "Model AI đã chọn hiện không khả dụng. Vui lòng chọn model khác trong Cài đặt.",
    };
  }
  return {
    status: 500,
    message: `Lỗi xử lý từ máy chủ dịch thuật: ${rawMessage.slice(0, 180)}`,
  };
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      const retryable = msg.includes("503") || msg.includes("500") || msg.includes("timeout") || msg.includes("overloaded");
      if (!retryable || attempt === maxRetries) break;
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

const app = express();
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.post("/api/translate-chunk", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "Chưa có GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra Settings > Secrets.",
      });
      return;
    }

    const body = (req.body || {}) as TranslateRequestBody;
    const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
    if (!audioBase64) {
      res.status(400).json({ error: "Thiếu dữ liệu âm thanh." });
      return;
    }
    if (audioBase64.length > 24 * 1024 * 1024) {
      res.status(413).json({ error: "Đoạn âm thanh quá lớn (tối đa khoảng 18MB)." });
      return;
    }

    const rawMime = typeof body.mimeType === "string" ? body.mimeType : "audio/webm";
    const mimeType = normalizeMimeType(rawMime);
    if (!ALLOWED_AUDIO_MIMES.has(mimeType) && !ALLOWED_AUDIO_MIMES.has(rawMime.split(";")[0].trim().toLowerCase())) {
      res.status(400).json({ error: `Định dạng âm thanh không được hỗ trợ: ${rawMime}` });
      return;
    }

    const model =
      typeof body.model === "string" && ALLOWED_MODELS.has(body.model)
        ? body.model
        : "gemini-3.5-flash-lite";

    const topicKey = typeof body.topic === "string" && body.topic in TOPIC_CONTEXT ? body.topic : "childcare";
    const topicDescription = TOPIC_CONTEXT[topicKey];

    const glossary =
      typeof body.glossary === "string" ? body.glossary.trim().slice(0, 1200) : "";

    const recentContext = Array.isArray(body.recentContext)
      ? body.recentContext
          .slice(-3)
          .map((item) => {
            const parts: string[] = [];
            if (typeof item?.ja === "string" && item.ja.trim()) parts.push(`JA: ${item.ja.trim()}`);
            if (typeof item?.vi === "string" && item.vi.trim()) parts.push(`VI: ${item.vi.trim()}`);
            return parts.join(" | ");
          })
          .filter(Boolean)
      : [];

    const systemInstruction = [
      `Bạn là phiên dịch viên trực tiếp tiếng Nhật sang tiếng Việt chuyên về ${topicDescription}`,
      "Nhiệm vụ: nghe đoạn âm thanh ngắn từ giảng viên/người nói tiếng Nhật, chép lại câu tiếng Nhật và dịch sang tiếng Việt tự nhiên, rõ nghĩa, đúng sắc thái sư phạm.",
      "Quy tắc quan trọng:",
      "- Nếu đoạn âm thanh chỉ là khoảng lặng, tiếng sột soạt, tiếng ồn lớp học hoặc không có lời nói tiếng Nhật rõ ràng: đặt isSilence = true, để ja và vi là chuỗi rỗng, keyTerms là mảng rỗng.",
      "- Ngữ cảnh các câu ngay trước đó chỉ dùng để nối ý (đặc biệt vì động từ/phủ định tiếng Nhật nằm cuối câu). TUYỆT ĐỐI KHÔNG dịch lại nội dung câu trước.",
      "- Trích xuất tối đa 2 từ vựng chuyên môn đáng chú ý nhất (nếu thực sự có xuất hiện trong đoạn âm thanh này) vào keyTerms gồm: jp (kanji/kana), reading (hiragana/romaji dễ đọc), vi (nghĩa tiếng Việt ngắn gọn).",
      "- Chỉ trả về đúng JSON theo cấu trúc yêu cầu.",
      glossary ? `Bảng thuật ngữ / tên riêng bổ sung từ người học:\n${glossary}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const promptText =
      recentContext.length > 0
        ? `Ngữ cảnh câu trước (không dịch lại):\n${recentContext.join("\n")}\n\nHãy nghe đoạn âm thanh mới và dịch phần tiếng Nhật mới nói.`
        : "Hãy nghe đoạn âm thanh này và dịch phần tiếng Nhật sang tiếng Việt.";

    const generationConfig =
      model === "gemini-helium"
        ? { thinking_level: "minimal" as const }
        : model === "gemini-4-hydrogen"
          ? { thinking_level: "low" as const }
          : undefined;

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        ...(generationConfig ? { generation_config: generationConfig } : {}),
        input: [
          {
            type: "audio",
            mime_type: mimeType,
            data: audioBase64,
          },
          {
            type: "text",
            text: promptText,
          },
        ],
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              isSilence: {
                type: "boolean",
                description: "True if audio is silence, noise, or has no clear Japanese speech.",
              },
              ja: {
                type: "string",
                description: "Concise Japanese transcript heard in this audio clip.",
              },
              vi: {
                type: "string",
                description: "Clear, natural Vietnamese translation of the Japanese speech.",
              },
              keyTerms: {
                type: "array",
                description: "Up to 2 notable domain vocabulary words heard in this clip.",
                items: {
                  type: "object",
                  properties: {
                    jp: { type: "string" },
                    reading: { type: "string" },
                    vi: { type: "string" },
                  },
                  required: ["jp", "reading", "vi"],
                },
              },
            },
            required: ["isSilence", "ja", "vi", "keyTerms"],
          },
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim() || "";
    if (!rawText) {
      res.json({ isSilence: true, ja: "", vi: "", keyTerms: [] });
      return;
    }

    let parsed: {
      isSilence?: boolean;
      ja?: string;
      vi?: string;
      keyTerms?: Array<{ jp?: string; reading?: string; vi?: string }>;
    };

    try {
      parsed = JSON.parse(rawText);
    } catch {
      res.json({
        isSilence: rawText.includes("[Nghỉ]"),
        ja: "",
        vi: rawText.replace(/\[Nghỉ\]/g, "").trim(),
        keyTerms: [],
      });
      return;
    }

    const vi = typeof parsed.vi === "string" ? parsed.vi.trim() : "";
    const ja = typeof parsed.ja === "string" ? parsed.ja.trim() : "";
    const isSilence = Boolean(parsed.isSilence) || (!vi && !ja) || vi === "[Nghỉ]";

    const keyTerms = Array.isArray(parsed.keyTerms)
      ? parsed.keyTerms
          .slice(0, 2)
          .filter((t) => t && typeof t.jp === "string" && t.jp.trim() && typeof t.vi === "string" && t.vi.trim())
          .map((t) => ({
            jp: t.jp!.trim(),
            reading: typeof t.reading === "string" ? t.reading.trim() : "",
            vi: t.vi!.trim(),
          }))
      : [];

    res.json({
      isSilence,
      ja: isSilence ? "" : ja,
      vi: isSilence ? "" : vi,
      keyTerms: isSilence ? [] : keyTerms,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    console.error("Translate chunk error:", err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post("/api/summarize", async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "Chưa có GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra Settings > Secrets.",
      });
      return;
    }

    const body = (req.body || {}) as SummarizeRequestBody;
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (entries.length === 0) {
      res.status(400).json({ error: "Chưa có nội dung bản dịch để tóm tắt." });
      return;
    }

    const transcriptText = entries
      .slice(-180)
      .map((e) => {
        const line: string[] = [];
        if (e.timestamp) line.push(`[${e.timestamp}]`);
        if (e.ja) line.push(`JP: ${e.ja}`);
        if (e.vi) line.push(`VI: ${e.vi}`);
        return line.join(" ");
      })
      .join("\n")
      .slice(0, 24000);

    const topicKey = typeof body.topic === "string" && body.topic in TOPIC_CONTEXT ? body.topic : "childcare";

    const interaction = await runWithRetry(() =>
      ai.interactions.create({
        model: "gemini-helium",
        generation_config: { thinking_level: "low" },
        system_instruction: `Bạn là trợ lý ghi chép học tập cho người Việt học ${TOPIC_CONTEXT[topicKey]}. Hãy tóm tắt buổi học ngắn gọn, mạch lạc, dễ ôn tập bằng tiếng Việt. Chỉ trả về đúng JSON.`,
        input: `Tên buổi học: ${body.title || "Buổi học tiếng Nhật"}\n\nNội dung đã dịch:\n${transcriptText}\n\nHãy tạo bản tóm tắt gồm overview (2-3 câu ngắn), keyPoints (3-6 ý chính), actionItems (việc cần làm / dặn dò / bài tập nếu có, nếu không có thì trả mảng rỗng), và vocabulary (3-8 từ vựng quan trọng nên ôn tập).`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              overview: { type: "string" },
              keyPoints: {
                type: "array",
                items: { type: "string" },
              },
              actionItems: {
                type: "array",
                items: { type: "string" },
              },
              vocabulary: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    jp: { type: "string" },
                    reading: { type: "string" },
                    vi: { type: "string" },
                  },
                  required: ["jp", "reading", "vi"],
                },
              },
            },
            required: ["overview", "keyPoints", "actionItems", "vocabulary"],
          },
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim() || "";
    const parsed = JSON.parse(rawText);
    res.json({
      overview: typeof parsed.overview === "string" ? parsed.overview.trim() : "",
      keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.filter(Boolean) : [],
      actionItems: Array.isArray(parsed.actionItems) ? parsed.actionItems.filter(Boolean) : [],
      vocabulary: Array.isArray(parsed.vocabulary) ? parsed.vocabulary.slice(0, 12) : [],
      generatedAt: Date.now(),
    });
  } catch (err) {
    const formatted = formatApiError(err);
    console.error("Summarize error:", err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  const distPath = path.resolve(__dirname, "dist");

  if (!isProd || !fs.existsSync(distPath)) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
