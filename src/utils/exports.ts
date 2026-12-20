import type {
  CaptionProject,
  CaptionSegment,
  CaptionStyleConfig,
  ScriptMode,
  WordStyleOverride,
} from '../types/captions';

export function formatTimeShort(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(Math.min(999, ms)).padStart(3, '0')}`;
}

export function formatVttTime(seconds: number): string {
  return formatSrtTime(seconds).replace(',', '.');
}

export function getSegmentText(segment: CaptionSegment, mode: ScriptMode): string {
  if (mode === 'native') return segment.native || segment.tanglish;
  if (mode === 'english') return segment.english || segment.tanglish;
  return segment.tanglish;
}

export function rebuildSegmentWords(segment: CaptionSegment, nextText: string): CaptionSegment {
  const tokens = nextText.split(/\s+/).filter(Boolean);
  const span = Math.max(0.4, segment.end - segment.start);
  const step = span / Math.max(1, tokens.length);
  return {
    ...segment,
    tanglish: nextText,
    words: tokens.map((text, idx) => {
      const prevAtIdx = segment.words[idx];
      const preservedStyle =
        prevAtIdx && prevAtIdx.text.toLowerCase() === text.toLowerCase()
          ? prevAtIdx.style
          : prevAtIdx?.style;
      return {
        text,
        start: Number((segment.start + idx * step).toFixed(2)),
        end: Number((segment.start + (idx + 1) * step).toFixed(2)),
        ...(preservedStyle ? { style: preservedStyle } : {}),
      };
    }),
  };
}

export function generateSRT(segments: CaptionSegment[], mode: ScriptMode): string {
  return segments
    .map((seg, idx) => {
      const text = getSegmentText(seg, mode).trim();
      return `${idx + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${text}`;
    })
    .join('\n\n');
}

export function generateVTT(segments: CaptionSegment[], mode: ScriptMode): string {
  const body = segments
    .map((seg) => {
      const text = getSegmentText(seg, mode).trim();
      return `${formatVttTime(seg.start)} --> ${formatVttTime(seg.end)}\n${text}`;
    })
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export function generateTXT(segments: CaptionSegment[], mode: ScriptMode): string {
  return segments.map((seg) => getSegmentText(seg, mode).trim()).join('\n');
}

export function downloadTextFile(content: string, filename: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'tanglish-captions'
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  words: string[],
  maxWidth: number,
  maxWordsPerLine: number,
): string[][] {
  const lines: string[][] = [];
  let current: string[] = [];

  for (const word of words) {
    const candidate = [...current, word].join(' ');
    const width = ctx.measureText(candidate).width;
    if (current.length > 0 && (width > maxWidth || current.length >= maxWordsPerLine)) {
      lines.push(current);
      current = [word];
    } else {
      current.push(word);
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function evenDim(value: number): number {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

function resolveExportSize(
  style: CaptionStyleConfig,
  sourceWidth?: number,
  sourceHeight?: number,
): { width: number; height: number } {
  const bgMode = style.backgroundMode || 'media';
  const maxLongEdge = 1920;

  if (bgMode === 'media' && sourceWidth && sourceHeight && sourceWidth > 0 && sourceHeight > 0) {
    const srcIsPortrait = sourceHeight > sourceWidth;
    const srcIsSquare = Math.abs(sourceWidth - sourceHeight) < 8;
    const wantsPortrait = style.aspectRatio === '9:16';
    const wantsSquare = style.aspectRatio === '1:1';
    const orientationMatches =
      (wantsSquare && srcIsSquare) ||
      (!wantsSquare && wantsPortrait === srcIsPortrait);

    if (orientationMatches) {
      const longEdge = Math.max(sourceWidth, sourceHeight);
      const scale = longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
      return {
        width: evenDim(sourceWidth * scale),
        height: evenDim(sourceHeight * scale),
      };
    }
  }

  // Crisp 1080p default for black/green screen, images, or reframed aspect ratios
  if (style.aspectRatio === '16:9') return { width: 1920, height: 1080 };
  if (style.aspectRatio === '1:1') return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

function pickRecorderMime(preferMp4: boolean): string {
  const candidates = preferMp4
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp9',
        'video/webm',
      ]
    : ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9', 'video/webm'];

  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return 'video/webm';
}

async function captureBurnedInStream(
  project: CaptionProject,
  style: CaptionStyleConfig,
  preferMp4Mime: boolean,
  onProgress: (percent: number, stage?: string) => void,
): Promise<{ blob: Blob; mimeType: string; width: number; height: number }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser. Please export SRT or VTT instead.');
  }

  // Load media element (video or image fallback)
  let videoEl: HTMLVideoElement | null = null;
  let imageEl: HTMLImageElement | null = null;
  let audioEl: HTMLAudioElement | null = null;

  if (project.mediaType === 'video' && project.mediaUrl) {
    videoEl = document.createElement('video');
    videoEl.src = project.mediaUrl;
    videoEl.playsInline = true;
    videoEl.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      if (!videoEl) return resolve();
      videoEl.onloadedmetadata = () => resolve();
      videoEl.onerror = () => reject(new Error('Could not read uploaded video for export.'));
    });
  } else {
    imageEl = new Image();
    imageEl.crossOrigin = 'anonymous';
    await new Promise<void>((resolve) => {
      if (!imageEl) return resolve();
      imageEl.onload = () => resolve();
      imageEl.onerror = () => resolve();
      imageEl.src = project.posterUrl;
    });
    if (project.mediaType === 'audio' && project.mediaUrl) {
      audioEl = document.createElement('audio');
      audioEl.src = project.mediaUrl;
      audioEl.crossOrigin = 'anonymous';
    }
  }

  const { width, height } = resolveExportSize(
    style,
    videoEl?.videoWidth,
    videoEl?.videoHeight,
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas rendering context.');
  }

  const sourceDuration =
    videoEl && Number.isFinite(videoEl.duration) && videoEl.duration > 0
      ? videoEl.duration
      : project.durationSeconds || 10;
  const duration = Math.max(1.5, Math.min(600, sourceDuration));

  const stream = canvas.captureStream(30);

  // Preserve original audio track when exporting a real uploaded video or audio clip
  let audioCtx: AudioContext | null = null;
  const mediaWithAudio = videoEl || audioEl;
  if (mediaWithAudio) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const srcNode = audioCtx.createMediaElementSource(mediaWithAudio);
        const destNode = audioCtx.createMediaStreamDestination();
        srcNode.connect(destNode);
        destNode.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      }
    } catch {
      // Continue cleanly without audio if browser restricts media capture
    }
  }

  const preferredMime = pickRecorderMime(preferMp4Mime);
  const pixelCount = width * height;
  const videoBitsPerSecond = pixelCount >= 1_800_000 ? 12_000_000 : pixelCount >= 900_000 ? 8_000_000 : 5_000_000;

  const recorder = new MediaRecorder(stream, {
    mimeType: preferredMime,
    videoBitsPerSecond,
    audioBitsPerSecond: 192_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: preferredMime }));
    recorder.onerror = () => reject(new Error('Video export recording failed.'));
  });

  recorder.start(250);
  if (videoEl) {
    videoEl.currentTime = 0;
    await videoEl.play().catch(() => {});
  }
  if (audioEl) {
    audioEl.currentTime = 0;
    await audioEl.play().catch(() => {});
  }

  const startTs = performance.now();

  await new Promise<void>((resolve) => {
    function drawFrame() {
      if (!ctx) return resolve();
      const elapsed = (performance.now() - startTs) / 1000;
      const t = videoEl ? videoEl.currentTime : Math.min(elapsed, duration);
      onProgress(
        Math.min(99, Math.round((Math.min(t, duration) / duration) * 100)),
        `Rendering ${width}×${height}`,
      );

      const bgMode = style.backgroundMode || 'media';

      // Background frame
      if (bgMode === 'green') {
        ctx.fillStyle = '#00B140';
        ctx.fillRect(0, 0, width, height);
      } else if (bgMode === 'black') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, width, height);
      } else {
        ctx.fillStyle = '#0E1015';
        ctx.fillRect(0, 0, width, height);

        const source = videoEl || imageEl;
        if (source) {
          const sw = videoEl ? videoEl.videoWidth : (imageEl?.naturalWidth ?? width);
          const sh = videoEl ? videoEl.videoHeight : (imageEl?.naturalHeight ?? height);
          if (sw > 0 && sh > 0) {
            const scale = Math.max(width / sw, height / sh);
            const dw = sw * scale;
            const dh = sh * scale;
            ctx.drawImage(source, (width - dw) / 2, (height - dh) / 2, dw, dh);
          }
        }

        // Scrim for caption readability
        const grad = ctx.createLinearGradient(0, height * 0.45, 0, height);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,0,0.72)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Motion search bar overlay if active
      if (style.motionOverlay === 'search_bar' || style.presetId === 'search_popup') {
        const barW = Math.min(width * 0.82, 540);
        const barH = 54;
        const barX = (width - barW) / 2;
        const barY = height * 0.14;
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        drawRoundedRect(ctx, barX, barY, barW, barH, 27);
        ctx.fill();
        ctx.fillStyle = '#0E1015';
        ctx.font = '600 22px "DM Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(style.overlayText || 'tanglish captions', barX + 26, barY + barH / 2);
      }

      // Active segment caption
      const seg = project.segments.find((s) => t >= s.start && t <= s.end);
      if (seg) {
        const rawText = getSegmentText(seg, style.scriptMode);
        const display = style.uppercase ? rawText.toUpperCase() : rawText;
        const allTokens = display.split(/\s+/).filter(Boolean);

        const globalActiveIdx = (() => {
          if (style.scriptMode === 'tanglish' && seg.words.length === allTokens.length) {
            const idx = seg.words.findIndex((w) => t >= w.start && t <= w.end);
            if (idx >= 0) return idx;
          }
          const progress = Math.max(0, Math.min(0.999, (t - seg.start) / Math.max(0.1, seg.end - seg.start)));
          return Math.floor(progress * Math.max(1, allTokens.length));
        })();

        // Chunk into short punchy Reel phrases instead of full paragraphs
        const rawChunkSize = style.wordsPerChunk ?? 3;
        const chunkSize = rawChunkSize === 0 ? allTokens.length : Math.max(1, Math.min(5, rawChunkSize));
        const chunkIdx = Math.floor(globalActiveIdx / chunkSize);
        const chunkStartIdx = chunkIdx * chunkSize;
        const chunkEndIdx = Math.min(allTokens.length, chunkStartIdx + chunkSize);
        const tokens = allTokens.slice(chunkStartIdx, chunkEndIdx);
        const activeWordIndex = Math.max(0, globalActiveIdx - chunkStartIdx);

        const segSpan = Math.max(0.25, seg.end - seg.start);
        const chunkStartT =
          style.scriptMode === 'tanglish' && seg.words[chunkStartIdx]
            ? seg.words[chunkStartIdx].start
            : seg.start + (chunkStartIdx / allTokens.length) * segSpan;
        const chunkEndT =
          style.scriptMode === 'tanglish' && seg.words[chunkEndIdx - 1]
            ? seg.words[chunkEndIdx - 1].end
            : seg.start + (chunkEndIdx / allTokens.length) * segSpan;
        const chunkDur = Math.max(0.22, chunkEndT - chunkStartT);
        const chunkProgress = Math.max(0, Math.min(1, (t - chunkStartT) / chunkDur));

        // Smooth enter slide-in (first 16%) and exit fade/lift (final 16%)
        const enterT = Math.min(1, chunkProgress / 0.16);
        const exitT = chunkProgress > 0.84 ? (chunkProgress - 0.84) / 0.16 : 0;
        const phraseAlpha = Math.max(0, Math.min(1, enterT * (1 - exitT)));
        const phraseOffsetY = (1 - enterT) * 18 - exitT * 14;

        ctx.save();
        ctx.globalAlpha = phraseAlpha;

        const scaledSize = Math.round(style.fontSize * (width / 360));
        const fontWeight = style.presetId === 'mrbeast' || style.presetId === 'karaoke' ? 800 : 600;
        const fontFamily =
          style.presetId === 'typewriter' ? '"JetBrains Mono", monospace' : '"Plus Jakarta Sans", sans-serif';
        ctx.font = `${fontWeight} ${scaledSize}px ${fontFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        const maxTextW = width * 0.84;
        const canUseWordStyles =
          style.scriptMode === 'tanglish' && seg.words.length === allTokens.length;
        const wordStyles: (WordStyleOverride | undefined)[] = tokens.map((_, localIdx) =>
          canUseWordStyles ? seg.words[chunkStartIdx + localIdx]?.style : undefined,
        );

        const transformedTokens = tokens.map((word, localIdx) => {
          const ws = wordStyles[localIdx];
          if (ws?.uppercase === true) return word.toUpperCase();
          if (ws?.uppercase === false) return word.toLowerCase();
          return word;
        });

        const visibleTokens =
          style.presetId === 'typewriter' ||
          style.presetId === 'slide_up' ||
          style.presetId === 'flip_3d'
            ? transformedTokens.slice(0, activeWordIndex + 1)
            : transformedTokens;

        const lines = wrapCanvasText(ctx, visibleTokens, maxTextW, style.maxWordsPerLine);
        const lineHeight = scaledSize * 1.28;
        const blockH = lines.length * lineHeight;

        const anchorY =
          style.position === 'top'
            ? height * 0.22
            : style.position === 'center'
              ? height * 0.5
              : height * 0.78;
        const anchorX =
          style.textAlign === 'left'
            ? width * 0.08
            : style.textAlign === 'right'
              ? width * 0.92
              : width * 0.5;

        const shiftX = ((style.offsetX || 0) / 100) * width;
        const shiftY = ((style.offsetY || 0) / 100) * height;
        const userScale = style.scale ?? 1;
        const rad = ((style.rotation || 0) * Math.PI) / 180;

        ctx.translate(anchorX + shiftX, anchorY + shiftY + phraseOffsetY);
        ctx.rotate(rad);
        ctx.scale(userScale, userScale);

        const baseY = -blockH / 2;

        if (style.presetId === 'editorial_box') {
          ctx.fillStyle = 'rgba(14, 16, 21, 0.78)';
          const boxW = width * 0.84;
          const boxX =
            style.textAlign === 'left' ? 0 : style.textAlign === 'right' ? -boxW : -boxW / 2;
          drawRoundedRect(ctx, boxX, baseY - 18, boxW, blockH + 36, 16);
          ctx.fill();
        }

        let runningWordIdx = 0;
        lines.forEach((lineWords, lIdx) => {
          const lineStr = lineWords.join(' ');
          const lineW = ctx.measureText(lineStr).width;
          let drawX =
            style.textAlign === 'left'
              ? 0
              : style.textAlign === 'right'
                ? -lineW
                : -lineW / 2;
          const drawY = baseY + lIdx * lineHeight + lineHeight / 2;

          lineWords.forEach((word) => {
            const localIdx = runningWordIdx;
            const ws = wordStyles[localIdx];
            const isActive = localIdx === activeWordIndex;
            const wordW = ctx.measureText(word).width;
            const piece = `${word} `;
            const pieceW = ctx.measureText(piece).width;

            if (!ws?.hidden) {
              const wordScale = ws?.scale ?? 1;
              const wordRot = ((ws?.rotation || 0) * Math.PI) / 180;
              const wordOx = (ws?.offsetX || 0) * (width / 360);
              const wordOy = (ws?.offsetY || 0) * (width / 360);
              const wordCenterX = drawX + wordW / 2;

              ctx.save();
              ctx.translate(wordCenterX + wordOx, drawY + wordOy);
              if (wordRot !== 0) ctx.rotate(wordRot);
              if (wordScale !== 1) ctx.scale(wordScale, wordScale);
              if (ws?.italic) {
                ctx.font = `italic ${fontWeight} ${scaledSize}px ${fontFamily}`;
              }

              const localDrawX = -wordW / 2;
              const customBg = ws?.bgColor;
              const customColor = ws?.color;
              const isLightColor = (hex: string) =>
                ['#facc15', '#fef08a', '#4ade80', '#ffffff'].includes(hex.toLowerCase());

              if (
                customBg ||
                ((style.presetId === 'box_pop' || style.presetId === 'marker_wipe' || ws?.animation === 'box' || ws?.animation === 'marker') && isActive)
              ) {
                const bgFill = customBg || style.highlightColor || '#FACC15';
                ctx.fillStyle = bgFill;
                drawRoundedRect(
                  ctx,
                  localDrawX - 10,
                  -scaledSize * 0.58,
                  wordW + 20,
                  scaledSize * 1.16,
                  style.presetId === 'marker_wipe' || ws?.animation === 'marker' ? 6 : 12,
                );
                ctx.fill();
                ctx.fillStyle = customColor || (isLightColor(bgFill) ? '#0E1015' : '#FFFFFF');
                ctx.fillText(word, localDrawX, 0);
              } else if ((style.presetId === 'glitch_rgb' || ws?.animation === 'glitch') && isActive) {
                ctx.fillStyle = '#ff2e63';
                ctx.fillText(word, localDrawX - 4, 0);
                ctx.fillStyle = '#08d9d6';
                ctx.fillText(word, localDrawX + 4, 0);
                ctx.fillStyle = customColor || style.highlightColor || '#FFFFFF';
                ctx.fillText(word, localDrawX, 0);
              } else if ((style.presetId === 'neon_pulse' || ws?.animation === 'neon') && isActive) {
                ctx.save();
                ctx.shadowColor = customColor || style.highlightColor || '#38BDF8';
                ctx.shadowBlur = 28;
                ctx.fillStyle = customColor || '#FFFFFF';
                ctx.fillText(word, localDrawX, 0);
                ctx.restore();
              } else {
                if (style.presetId === 'spotlight_focus' && !isActive && !customColor) {
                  ctx.globalAlpha *= 0.35;
                }
                if (
                  style.presetId === 'mrbeast' ||
                  style.presetId === 'karaoke' ||
                  style.presetId === 'box_pop' ||
                  style.presetId === 'flip_3d' ||
                  style.presetId === 'wave_bounce'
                ) {
                  ctx.lineWidth = Math.max(5, Math.round(scaledSize * 0.14));
                  ctx.strokeStyle = '#000000';
                  ctx.lineJoin = 'round';
                  ctx.strokeText(word, localDrawX, 0);
                }
                ctx.fillStyle =
                  customColor ||
                  (isActive && style.presetId !== 'minimal' ? style.highlightColor : style.textColor);
                ctx.fillText(word, localDrawX, 0);
              }
              ctx.restore();
            }

            drawX += pieceW;
            runningWordIdx += 1;
          });
        });
        ctx.restore();
      }

      if ((videoEl && videoEl.ended) || elapsed >= duration) {
        onProgress(100);
        resolve();
        return;
      }
      requestAnimationFrame(drawFrame);
    }
    requestAnimationFrame(drawFrame);
  });

  if (videoEl) videoEl.pause();
  if (audioEl) audioEl.pause();
  recorder.stop();
  const blob = await recordingDone;
  if (audioCtx) {
    await audioCtx.close().catch(() => {});
  }
  return { blob, mimeType: preferredMime, width, height };
}

export async function exportBurnedInWebM(
  project: CaptionProject,
  style: CaptionStyleConfig,
  onProgress: (percent: number, stage?: string) => void,
): Promise<Blob> {
  const { blob } = await captureBurnedInStream(project, style, false, onProgress);
  return blob;
}

export async function exportBurnedInMP4(
  project: CaptionProject,
  style: CaptionStyleConfig,
  onProgress: (percent: number, stage?: string) => void,
): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; width: number; height: number }> {
  // Reserve 0–80% for high-quality capture and 80–100% for H.264/AAC MP4 encoding
  const captured = await captureBurnedInStream(project, style, true, (pct, stage) => {
    onProgress(Math.round(pct * 0.8), stage);
  });

  onProgress(85, 'Encoding MP4 (H.264)');

  try {
    const response = await fetch('/api/export-mp4', {
      method: 'POST',
      headers: {
        'Content-Type': captured.mimeType || 'video/webm',
      },
      body: captured.blob,
    });

    if (response.ok) {
      const mp4Blob = await response.blob();
      onProgress(100, 'MP4 ready');
      return {
        blob: mp4Blob,
        ext: 'mp4',
        width: captured.width,
        height: captured.height,
      };
    }
  } catch {
    // Fall back gracefully if server MP4 transcoding is unreachable
  }

  // If browser recorded directly as MP4, return that as .mp4; otherwise return WebM
  const isAlreadyMp4 = captured.mimeType.toLowerCase().includes('mp4');
  onProgress(100, isAlreadyMp4 ? 'MP4 ready' : 'WebM ready');
  return {
    blob: captured.blob,
    ext: isAlreadyMp4 ? 'mp4' : 'webm',
    width: captured.width,
    height: captured.height,
  };
}
