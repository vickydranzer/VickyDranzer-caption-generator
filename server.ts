import express from 'express';
import type { Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

const MAX_EXPORT_BYTES = 400 * 1024 * 1024; // 400 MB safety ceiling for 350 MB source videos
const TMP_ROOT = path.resolve(os.tmpdir());

const HAS_FFMPEG = (() => {
  try {
    const check = spawnSync('ffmpeg', ['-version'], { shell: false, timeout: 4000 });
    return check.status === 0;
  } catch {
    return false;
  }
})();

function safeTempPath(ext: string): string {
  const cleanExt = ext.replace(/[^a-z0-9]/gi, '').slice(0, 8) || 'bin';
  const candidate = path.resolve(TMP_ROOT, `vc-${crypto.randomUUID()}.${cleanExt}`);
  if (!candidate.startsWith(TMP_ROOT + path.sep)) {
    throw new Error('Invalid temporary file path.');
  }
  return candidate;
}

function safeUnlink(filePath: string) {
  try {
    if (filePath.startsWith(TMP_ROOT + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

// Stream raw video capture directly to disk and transcode to high-quality H.264/AAC MP4
app.post('/api/export-mp4', (req, res) => {
  if (!HAS_FFMPEG) {
    res.status(503).json({ error: 'Server MP4 encoder (FFmpeg) is unavailable.' });
    return;
  }

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  const inputExt = contentType.includes('mp4') ? 'mp4' : 'webm';
  const inputPath = safeTempPath(inputExt);
  const outputPath = safeTempPath('mp4');

  let finished = false;
  let totalBytes = 0;
  let ffmpegProc: ReturnType<typeof spawn> | null = null;
  let killTimer: NodeJS.Timeout | null = null;

  const cleanup = () => {
    if (killTimer) {
      clearTimeout(killTimer);
      killTimer = null;
    }
    safeUnlink(inputPath);
    safeUnlink(outputPath);
  };

  const fail = (status: number, message: string) => {
    if (finished) return;
    finished = true;
    if (ffmpegProc && !ffmpegProc.killed) {
      ffmpegProc.kill('SIGKILL');
    }
    cleanup();
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else {
      res.end();
    }
  };

  const writeStream = fs.createWriteStream(inputPath);

  req.on('data', (chunk: Buffer) => {
    totalBytes += chunk.length;
    if (totalBytes > MAX_EXPORT_BYTES) {
      writeStream.destroy();
      req.destroy();
      fail(413, 'Video exceeds the maximum 400 MB export limit.');
    }
  });

  req.on('error', () => {
    writeStream.destroy();
    fail(400, 'Upload stream was interrupted.');
  });

  writeStream.on('error', () => {
    fail(500, 'Could not write temporary video file.');
  });

  req.pipe(writeStream);

  writeStream.on('finish', () => {
    if (finished) return;
    if (totalBytes < 256) {
      fail(400, 'Received an empty or invalid video stream.');
      return;
    }

    const args = [
      '-y',
      '-i', inputPath,
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ar', '48000',
      '-map', '0:v:0',
      '-map', '0:a:0?',
      outputPath,
    ];

    ffmpegProc = spawn('ffmpeg', args, { shell: false });

    killTimer = setTimeout(() => {
      fail(504, 'MP4 conversion timed out. Try exporting a shorter clip.');
    }, 5 * 60 * 1000);

    let stderrTail = '';
    ffmpegProc.stderr?.on('data', (buf: Buffer) => {
      stderrTail = (stderrTail + buf.toString()).slice(-1500);
    });

    ffmpegProc.on('error', () => {
      fail(500, 'Failed to launch MP4 encoder.');
    });

    ffmpegProc.on('close', (code) => {
      if (finished) return;
      if (killTimer) {
        clearTimeout(killTimer);
        killTimer = null;
      }
      if (code !== 0 || !fs.existsSync(outputPath)) {
        console.error('FFmpeg MP4 conversion failed:', stderrTail);
        fail(500, 'Could not encode MP4 file from recorded video.');
        return;
      }

      const stat = fs.statSync(outputPath);
      finished = true;
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Content-Disposition', 'attachment; filename="tanglish-captions.mp4"');

      const readStream = fs.createReadStream(outputPath);
      readStream.on('error', () => {
        cleanup();
        if (!res.writableEnded) res.end();
      });
      res.on('close', cleanup);
      readStream.pipe(res);
    });
  });
});

app.use(express.json({ limit: '40mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const DIALECT_LABELS: Record<string, string> = {
  tanglish: 'Tanglish (spoken Tamil written in Roman/Latin letters naturally mixed with English words)',
  hinglish: 'Hinglish (spoken Hindi written in Roman/Latin letters naturally mixed with English words)',
  tenglish: 'Tenglish (spoken Telugu written in Roman/Latin letters naturally mixed with English words)',
  manglish: 'Manglish (spoken Malayalam written in Roman/Latin letters naturally mixed with English words)',
  kanglish: 'Kanglish (spoken Kannada written in Roman/Latin letters naturally mixed with English words)',
  roman_urdu: 'Roman Urdu (spoken Urdu written in Roman/Latin letters naturally mixed with English words)',
  banglish: 'Banglish (spoken Bengali written in Roman/Latin letters naturally mixed with English words)',
  english: 'English (clean conversational captions)',
};

const CAPTION_SCHEMA = {
  type: 'object',
  properties: {
    detectedLanguage: { type: 'string' },
    durationSeconds: { type: 'number' },
    segments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          start: { type: 'number' },
          end: { type: 'number' },
          tanglish: { type: 'string', description: 'Romanized colloquial hybrid caption text (e.g. Macha intha filter coffee semma taste da)' },
          native: { type: 'string', description: 'Native script caption text (e.g. Tamil script for Tanglish, Devanagari for Hinglish, etc.)' },
          english: { type: 'string', description: 'Natural English translation of this caption line' },
          words: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                start: { type: 'number' },
                end: { type: 'number' },
              },
              required: ['text', 'start', 'end'],
            },
          },
        },
        required: ['id', 'start', 'end', 'tanglish', 'native', 'english', 'words'],
      },
    },
  },
  required: ['detectedLanguage', 'durationSeconds', 'segments'],
};

interface RawWord {
  text?: unknown;
  start?: unknown;
  end?: unknown;
}

interface RawSegment {
  id?: unknown;
  start?: unknown;
  end?: unknown;
  tanglish?: unknown;
  text?: unknown;
  native?: unknown;
  english?: unknown;
  words?: RawWord[];
}

interface RawCaptionPayload {
  detectedLanguage?: unknown;
  durationSeconds?: unknown;
  segments?: RawSegment[];
}

function normalizeSegments(raw: RawCaptionPayload, fallbackDuration = 12) {
  const segments = Array.isArray(raw?.segments) ? raw.segments : [];
  let cursor = 0;
  const cleaned = segments.map((seg: RawSegment, idx: number) => {
    const startRaw = Number(seg?.start);
    const endRaw = Number(seg?.end);
    const start = Number.isFinite(startRaw) && startRaw >= 0 ? Number(startRaw.toFixed(2)) : Number(cursor.toFixed(2));
    const end = Number.isFinite(endRaw) && endRaw > start ? Number(endRaw.toFixed(2)) : Number((start + 2.4).toFixed(2));
    cursor = end;

    const tanglish = String(seg?.tanglish || seg?.text || '').trim();
    const native = String(seg?.native || tanglish).trim();
    const english = String(seg?.english || tanglish).trim();
    const tokens = tanglish.split(/\s+/).filter(Boolean);

    let words: { text: string; start: number; end: number }[] = [];
    if (Array.isArray(seg?.words) && seg.words.length > 0) {
      let wCursor = start;
      const rawWords = seg.words;
      words = rawWords
        .filter((w: RawWord) => w && String(w.text || '').trim())
        .map((w: RawWord) => {
          const ws = Number(w.start);
          const we = Number(w.end);
          const safeStart = Number.isFinite(ws) && ws >= start - 0.1 && ws < end ? Number(ws.toFixed(2)) : Number(wCursor.toFixed(2));
          const step = Math.max(0.18, (end - start) / Math.max(1, rawWords.length));
          const safeEnd = Number.isFinite(we) && we > safeStart ? Number(Math.min(end, we).toFixed(2)) : Number(Math.min(end, safeStart + step).toFixed(2));
          wCursor = safeEnd;
          return { text: String(w.text).trim(), start: safeStart, end: safeEnd };
        });
    } else if (tokens.length > 0) {
      const span = Math.max(0.5, end - start);
      const perWord = span / tokens.length;
      words = tokens.map((token: string, wIdx: number) => ({
        text: token,
        start: Number((start + wIdx * perWord).toFixed(2)),
        end: Number((start + (wIdx + 1) * perWord).toFixed(2)),
      }));
    }

    return {
      id: String(seg?.id || `seg-${idx + 1}`),
      start,
      end,
      tanglish,
      native,
      english,
      words,
    };
  });

  const maxEnd = cleaned.length > 0 ? cleaned[cleaned.length - 1].end : fallbackDuration;
  return {
    detectedLanguage: String(raw?.detectedLanguage || 'Tamil + English'),
    durationSeconds: Number(Math.max(Number(raw?.durationSeconds) || 0, maxEnd, 1).toFixed(2)),
    segments: cleaned,
  };
}

function getApiErrorPayload(err: unknown) {
  const message = err instanceof Error ? err.message : 'Unexpected transcription error.';
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
    return {
      status: 403,
      error: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return {
      status: 429,
      error: 'Rate limit reached. Please wait a moment or check your API quota in Settings > Secrets.',
    };
  }
  return { status: 500, error: message };
}

function ensureApiKey(res: Response) {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured yet. Please add it in Settings > Secrets to enable AI transcription.',
    });
    return false;
  }
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    hasFfmpeg: HAS_FFMPEG,
  });
});

app.post('/api/transcribe', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const { mediaBase64, mimeType, dialect = 'tanglish', durationSeconds = 15 } = req.body ?? {};
    if (!mediaBase64 || typeof mediaBase64 !== 'string') {
      res.status(400).json({ error: 'Missing media audio/video data.' });
      return;
    }

    const cleanMime = typeof mimeType === 'string' && mimeType.includes('/') ? mimeType.split(';')[0].trim() : 'audio/webm';
    const isVideo = cleanMime.startsWith('video/');
    const targetLabel = DIALECT_LABELS[dialect] || DIALECT_LABELS.tanglish;
    const safeDuration = Math.max(1, Math.min(600, Number(durationSeconds) || 15));

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are a specialist short-form video captioning engine for South Asian creators.
Transcribe the provided ${isVideo ? 'video' : 'audio'} speech accurately with word-level timestamps between 0 and ${safeDuration.toFixed(1)} seconds.
Output style for "tanglish": ${targetLabel}.
Rules:
- Keep English words as English (e.g., "review", "camera", "budget", "subscribe", "weekend").
- Transliterate spoken regional words cleanly into readable Roman letters matching how creators type on Instagram Reels (e.g., "Macha", "semma", "vera level", "solren", "paathukkonga", "romba", "epdi", "bro", "da").
- Break captions into punchy short-form lines of 4 to 7 words each.
- Populate "native" with accurate native script (Tamil script for Tanglish, Hindi Devanagari for Hinglish, etc.) and "english" with natural English meaning.
- Populate "words" for every segment with exact word-by-word start and end timestamps matching the Romanized "tanglish" field.
- If the audio has silence or background music with no speech, return an empty segments array.`,
      input: [
        {
          type: isVideo ? 'video' : 'audio',
          mime_type: cleanMime,
          data: mediaBase64,
        },
        {
          type: 'text',
          text: `Transcribe this clip (approximate duration: ${safeDuration.toFixed(1)} seconds) into word-level timed ${targetLabel} captions, native script, and English translation.`,
        },
      ],
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAPTION_SCHEMA,
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const result = normalizeSegments(parsed, safeDuration);
    res.json(result);
  } catch (err) {
    console.error('Transcription error:', err);
    const { status, error } = getApiErrorPayload(err);
    res.status(status).json({ error });
  }
});

app.post('/api/convert-tanglish', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const { scriptText, dialect = 'tanglish', readingSpeedWps = 2.6 } = req.body ?? {};
    if (!scriptText || typeof scriptText !== 'string' || !scriptText.trim()) {
      res.status(400).json({ error: 'Please enter a script or transcript to convert.' });
      return;
    }

    const trimmed = scriptText.trim().slice(0, 6000);
    const targetLabel = DIALECT_LABELS[dialect] || DIALECT_LABELS.tanglish;
    const wps = Math.max(1.5, Math.min(4.5, Number(readingSpeedWps) || 2.6));

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You convert pasted scripts (Tamil script, Tanglish, or rough English notes) into creator-ready short-form video captions with natural pacing (~${wps} words/second).
Target Romanized field ("tanglish"): ${targetLabel}.
Rules:
- Split the script into punchy Reel/Shorts caption lines of 4 to 7 words each.
- Keep natural code-switched English words intact and write Tamil/regional words in clean, phonetic Roman script creators actually use on Reels.
- Provide accurate native script in "native" and clean English translation in "english".
- Assign smooth sequential word-level start and end timestamps across every line starting at 0.0 seconds.`,
      input: trimmed,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAPTION_SCHEMA,
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const result = normalizeSegments(parsed, 12);
    res.json(result);
  } catch (err) {
    console.error('Convert Tanglish error:', err);
    const { status, error } = getApiErrorPayload(err);
    res.status(status).json({ error });
  }
});

app.post('/api/polish-tanglish', async (req, res) => {
  if (!ensureApiKey(res)) return;

  try {
    const { segments, dialect = 'tanglish' } = req.body ?? {};
    if (!Array.isArray(segments) || segments.length === 0) {
      res.status(400).json({ error: 'No caption segments provided to polish.' });
      return;
    }

    const targetLabel = DIALECT_LABELS[dialect] || DIALECT_LABELS.tanglish;
    const compact = segments.map((s) => ({
      id: String(s.id),
      start: Number(s.start),
      end: Number(s.end),
      tanglish: String(s.tanglish || ''),
      native: String(s.native || ''),
      english: String(s.english || ''),
    }));

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You polish short-form video captions for ${targetLabel}.
Preserve exact segment count, ids, start times, and end times.
Improve readability, natural Romanized Tanglish spelling consistency, punctuation, and capitalization while preserving creator slang (like macha, semma, vera level, bro, da, boss).
Keep "native" and "english" accurately aligned and rebuild "words" timestamps proportionally within each segment's [start, end] range.`,
      input: JSON.stringify({ segments: compact }),
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAPTION_SCHEMA,
      },
      store: false,
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    const result = normalizeSegments(parsed, compact[compact.length - 1]?.end || 10);
    res.json(result);
  } catch (err) {
    console.error('Polish error:', err);
    const { status, error } = getApiErrorPayload(err);
    res.status(status).json({ error });
  }
});

const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VideoCaptions.ai server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
