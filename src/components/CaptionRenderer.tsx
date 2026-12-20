import { Search, Bell } from 'lucide-react';
import type {
  CaptionSegment,
  CaptionStyleConfig,
  WordAnimationId,
  WordStyleOverride,
} from '../types/captions';
import { getSegmentText } from '../utils/exports';

interface CaptionRendererProps {
  segment: CaptionSegment | null;
  currentTime: number;
  style: CaptionStyleConfig;
  compact?: boolean;
  selectedWordIdx?: number | null;
  onWordClick?: (globalWordIdx: number) => void;
}

const ANIMATION_CLASS_MAP: Record<Exclude<WordAnimationId, 'default' | 'none' | 'marker'>, string> = {
  pop: 'animate-word-pop',
  slam: 'animate-word-slam',
  slide: 'animate-word-slide',
  box: 'animate-box-pop',
  wave: 'animate-wave-word',
  flip: 'animate-flip-3d',
  glitch: 'animate-glitch',
  neon: 'animate-neon-pulse',
};

export function CaptionRenderer({
  segment,
  currentTime,
  style,
  compact = false,
  selectedWordIdx = null,
  onWordClick,
}: CaptionRendererProps) {
  const showSearch =
    style.motionOverlay === 'search_bar' || style.presetId === 'search_popup';
  const showCounter = style.motionOverlay === 'counter';
  const showNotification = style.motionOverlay === 'notification';

  const positionClass =
    style.position === 'top'
      ? 'top-[14%]'
      : style.position === 'center'
        ? 'top-1/2'
        : compact
          ? 'bottom-[14%]'
          : 'bottom-[18%]';

  const alignTextClass =
    style.textAlign === 'left'
      ? 'text-left'
      : style.textAlign === 'right'
        ? 'text-right'
        : 'text-center';

  const alignJustifyClass =
    style.textAlign === 'left'
      ? 'justify-start'
      : style.textAlign === 'right'
        ? 'justify-end'
        : 'justify-center';

  const activeData = (() => {
    if (!segment) return null;
    const raw = getSegmentText(segment, style.scriptMode);
    const display = style.uppercase ? raw.toUpperCase() : raw;
    const allTokens = display.split(/\s+/).filter(Boolean);
    if (allTokens.length === 0) return null;

    const canUseWordStyles =
      style.scriptMode === 'tanglish' && segment.words.length === allTokens.length;

    let globalActiveIdx = 0;
    if (canUseWordStyles) {
      const found = segment.words.findIndex(
        (w) => currentTime >= w.start && currentTime <= w.end,
      );
      if (found >= 0) {
        globalActiveIdx = found;
      } else if (currentTime >= segment.end) {
        globalActiveIdx = allTokens.length - 1;
      }
    } else {
      const ratio = Math.max(
        0,
        Math.min(
          0.999,
          (currentTime - segment.start) / Math.max(0.15, segment.end - segment.start),
        ),
      );
      globalActiveIdx = Math.floor(ratio * allTokens.length);
    }

    // Break long sentences into punchy short-form Reel phrase chunks (default 3 words)
    const rawChunkSize = style.wordsPerChunk ?? 3;
    const chunkSize =
      rawChunkSize === 0 ? allTokens.length : Math.max(1, Math.min(5, rawChunkSize));
    const chunkIdx = Math.floor(globalActiveIdx / chunkSize);
    const chunkStartIdx = chunkIdx * chunkSize;
    const chunkEndIdx = Math.min(allTokens.length, chunkStartIdx + chunkSize);

    const words = allTokens.slice(chunkStartIdx, chunkEndIdx).map((token, localIdx) => {
      const globalIdx = chunkStartIdx + localIdx;
      const ws: WordStyleOverride | undefined = canUseWordStyles
        ? segment.words[globalIdx]?.style
        : undefined;
      let text = token;
      if (ws?.uppercase === true) text = text.toUpperCase();
      if (ws?.uppercase === false) text = text.toLowerCase();
      return { text, localIdx, globalIdx, style: ws };
    });

    const activeIdx = Math.max(0, globalActiveIdx - chunkStartIdx);

    // Compute chunk start/end time for smooth exit interpolation before next phrase
    const segSpan = Math.max(0.25, segment.end - segment.start);
    const chunkStartTime =
      canUseWordStyles && segment.words[chunkStartIdx]
        ? segment.words[chunkStartIdx].start
        : segment.start + (chunkStartIdx / allTokens.length) * segSpan;
    const chunkEndTime =
      canUseWordStyles && segment.words[chunkEndIdx - 1]
        ? segment.words[chunkEndIdx - 1].end
        : segment.start + (chunkEndIdx / allTokens.length) * segSpan;
    const chunkDur = Math.max(0.22, chunkEndTime - chunkStartTime);
    const chunkElapsed = Math.max(0, currentTime - chunkStartTime);
    const chunkProgress = Math.max(0, Math.min(1, chunkElapsed / chunkDur));

    // Smooth exit drift & fade during the final 16% of each chunk
    const exitStart = 0.84;
    const exitT =
      chunkProgress > exitStart ? (chunkProgress - exitStart) / (1 - exitStart) : 0;

    const chunkDisplay = words.filter((w) => !w.style?.hidden).map((w) => w.text).join(' ');
    const typedText = chunkDisplay.slice(
      0,
      Math.max(1, Math.round(chunkDisplay.length * Math.min(1, chunkProgress * 1.18))),
    );

    return {
      words,
      activeIdx,
      typedText,
      display: chunkDisplay,
      chunkKey: `${segment.id}-c${chunkIdx}-${style.scriptMode}-${style.presetId}`,
      exitT,
      hasWordOverrides: words.some((w) => Boolean(w.style)),
    };
  })();

  const fontScale = compact ? 0.68 : 1;
  const computedFontSize = Math.round(style.fontSize * fontScale);

  const counterValue = Math.min(999, Math.max(1, Math.floor(120 + currentTime * 42)));
  const intensity = style.animationIntensity || 'dynamic';
  const durationToken =
    intensity === 'subtle' ? '0.36s' : intensity === 'energetic' ? '0.16s' : '0.24s';

  const isLightColor = (hex: string) => {
    const clean = (hex || '').toLowerCase();
    return (
      clean === '#facc15' ||
      clean === '#fef08a' ||
      clean === '#4ade80' ||
      clean === '#ffffff'
    );
  };

  const renderWord = (
    item: {
      text: string;
      localIdx: number;
      globalIdx: number;
      style?: WordStyleOverride;
    },
    activeIdx: number,
  ) => {
    const ws = item.style;
    if (ws?.hidden) return null;

    const isActive = item.localIdx === activeIdx;
    const isPast = item.localIdx < activeIdx;
    const isSelected = selectedWordIdx !== null && selectedWordIdx === item.globalIdx;
    const interactive = Boolean(onWordClick);

    const animOverride = ws?.animation && ws.animation !== 'default' ? ws.animation : null;

    // Hidden until spoken for reveal-style presets (unless currently selected in editor)
    if (
      (style.presetId === 'slide_up' || style.presetId === 'flip_3d') &&
      item.localIdx > activeIdx &&
      !isSelected
    ) {
      return (
        <span
          key={`${segment?.id}-${item.globalIdx}-hidden`}
          className="inline-block opacity-0"
          aria-hidden="true"
        >
          {item.text}
        </span>
      );
    }

    // Determine effective animation class on the INNER span
    let innerAnimClass = '';
    if (animOverride === 'none') {
      innerAnimClass = '';
    } else if (animOverride && animOverride !== 'marker') {
      innerAnimClass = isActive || isSelected ? ANIMATION_CLASS_MAP[animOverride] : '';
    } else {
      switch (style.presetId) {
        case 'mrbeast':
          innerAnimClass = isActive ? 'animate-word-slam' : '';
          break;
        case 'karaoke':
        case 'search_popup':
          innerAnimClass = isActive ? 'animate-word-pop' : '';
          break;
        case 'box_pop':
          innerAnimClass = isActive ? 'animate-box-pop shadow-lg' : '';
          break;
        case 'slide_up':
          innerAnimClass = 'animate-word-slide';
          break;
        case 'flip_3d':
          innerAnimClass = 'animate-flip-3d';
          break;
        case 'wave_bounce':
          innerAnimClass = isActive ? 'animate-wave-word' : '';
          break;
        case 'glitch_rgb':
          innerAnimClass = isActive ? 'animate-glitch' : '';
          break;
        case 'neon_pulse':
          innerAnimClass = isActive ? 'animate-neon-pulse' : '';
          break;
        case 'spotlight_focus':
          innerAnimClass = isActive ? 'animate-focus-snap' : '';
          break;
        default:
          innerAnimClass = '';
      }
    }

    const useMarker =
      (animOverride === 'marker' && isActive) ||
      (!animOverride && style.presetId === 'marker_wipe' && isActive);
    const useBox =
      Boolean(ws?.bgColor) ||
      (animOverride === 'box' && isActive) ||
      (!animOverride && style.presetId === 'box_pop' && isActive);
    const useGlitch =
      (animOverride === 'glitch' && isActive) ||
      (!animOverride && style.presetId === 'glitch_rgb' && isActive);
    const useNeon =
      (animOverride === 'neon' && isActive) ||
      (!animOverride && style.presetId === 'neon_pulse' && isActive);

    const activeAccent = ws?.color || style.highlightColor || '#FACC15';
    const boxBg = ws?.bgColor || style.highlightColor || '#2563EB';
    const hasCustomTransform =
      (ws?.scale !== undefined && ws.scale !== 1) ||
      Boolean(ws?.rotation) ||
      Boolean(ws?.offsetX) ||
      Boolean(ws?.offsetY);

    let textColor = style.textColor;
    if (ws?.color) {
      textColor = ws.color;
    } else if (useBox || useMarker) {
      textColor = isLightColor(boxBg) ? '#0E1015' : '#FFFFFF';
    } else if (useNeon) {
      textColor = '#FFFFFF';
    } else if (isActive && style.presetId !== 'minimal' && style.presetId !== 'typewriter') {
      textColor = style.highlightColor;
    }

    let textShadow: string | undefined;
    let webkitTextStroke: string | undefined;
    let opacity = 1;
    let filter: string | undefined;

    if (useBox || useMarker) {
      webkitTextStroke = '0px transparent';
      textShadow = 'none';
    } else if (useNeon) {
      textShadow = `0 0 8px ${activeAccent}, 0 0 18px ${activeAccent}, 0 0 36px ${activeAccent}`;
    } else if (useGlitch) {
      textShadow = undefined;
    } else if (style.presetId === 'slide_up') {
      textShadow = isActive
        ? `0 0 18px ${activeAccent}80, 0 2px 10px rgba(0,0,0,0.85)`
        : '0 2px 10px rgba(0,0,0,0.85)';
    } else if (style.presetId === 'spotlight_focus') {
      opacity = isActive || ws?.color || isSelected ? 1 : 0.34;
      filter = isActive || ws?.color || isSelected ? 'blur(0px)' : 'blur(1.8px)';
      textShadow = isActive
        ? `0 4px 18px rgba(0,0,0,0.9), 0 0 22px ${activeAccent}55`
        : 'none';
    } else if (style.presetId === 'neon_pulse' && !isActive && !ws?.color) {
      opacity = 0.72;
      textShadow = '0 2px 8px rgba(0,0,0,0.85)';
    } else if (style.presetId === 'karaoke' && !isActive && !isPast && !ws?.color) {
      opacity = 0.72;
    } else if (style.presetId === 'karaoke' && isActive) {
      textShadow = `0 0 20px ${activeAccent}70, 0 3px 10px rgba(0,0,0,0.8)`;
    } else if (style.presetId === 'glitch_rgb' && !isActive) {
      textShadow = '0 2px 10px rgba(0,0,0,0.9)';
    } else if (style.presetId === 'marker_wipe' && !isActive) {
      textShadow = '0 2px 10px rgba(0,0,0,0.85)';
    } else if (style.presetId === 'minimal') {
      textShadow = '0 2px 12px rgba(0,0,0,0.85), 0 1px 2px rgba(0,0,0,0.9)';
    }

    const strokeClass =
      !useBox &&
      !useMarker &&
      (style.presetId === 'mrbeast'
        ? 'caption-stroke-lg'
        : style.presetId === 'karaoke' ||
            style.presetId === 'box_pop' ||
            style.presetId === 'flip_3d' ||
            style.presetId === 'wave_bounce' ||
            style.presetId === 'search_popup'
          ? 'caption-stroke'
          : '');

    const outerTransform = hasCustomTransform
      ? `translate(${ws?.offsetX || 0}px, ${ws?.offsetY || 0}px) scale(${ws?.scale ?? 1}) rotate(${ws?.rotation || 0}deg)`
      : undefined;

    return (
      <span
        key={`${segment?.id}-${item.globalIdx}-${isActive ? 'a' : 'i'}-${animOverride || 'd'}`}
        onClick={
          interactive
            ? (e) => {
                e.stopPropagation();
                onWordClick?.(item.globalIdx);
              }
            : undefined
        }
        className={`relative inline-block transition-[outline-color] ${
          interactive ? 'pointer-events-auto cursor-pointer hover:outline hover:outline-1 hover:outline-white/50 hover:outline-offset-2 rounded-md' : ''
        } ${
          isSelected
            ? 'outline-2 outline-dashed outline-[#3B82F6] outline-offset-3 rounded-md z-20'
            : ''
        }`}
        style={{
          transform: outerTransform,
          transformOrigin: 'center center',
        }}
      >
        <span
          className={`relative inline-block ${strokeClass} ${
            useBox ? 'px-2 py-0.5 rounded-lg' : useMarker ? 'px-1.5 py-0.5' : ''
          } ${ws?.italic ? 'italic' : ''} ${innerAnimClass}`}
          style={{
            backgroundColor: useBox && !useMarker ? boxBg : undefined,
            color: textColor,
            opacity,
            filter,
            textShadow,
            WebkitTextStroke: webkitTextStroke,
          }}
        >
          {useMarker && (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-sm animate-marker-wipe"
              style={{ backgroundColor: boxBg }}
            />
          )}
          <span className="relative z-10">{item.text}</span>
        </span>
      </span>
    );
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={{ ['--vc-dur' as string]: durationToken }}
    >
      {/* Safe-zone guides for Reels / Shorts */}
      {style.showSafeZones && (
        <div className="absolute inset-0">
          <div className="absolute inset-x-0 top-0 h-[12%] border-b border-dashed border-white/45 bg-black/20 flex items-end justify-center pb-1">
            <span className="text-[10px] font-mono text-white/80">Top UI Zone</span>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-[20%] border-t border-dashed border-white/45 bg-black/20 flex items-start justify-center pt-1">
            <span className="text-[10px] font-mono text-white/80">Caption & Buttons Zone</span>
          </div>
          <div className="absolute right-0 top-[28%] bottom-[22%] w-[16%] border-l border-dashed border-white/45 bg-black/15" />
        </div>
      )}

      {/* Motion Overlays */}
      {showSearch && (
        <div
          className={`absolute inset-x-0 ${compact ? 'top-4 px-3' : 'top-8 px-6'} flex justify-center`}
        >
          <div className="w-full max-w-[300px] rounded-full bg-white/95 text-[#0E1015] shadow-lg px-3.5 py-2 flex items-center gap-2.5 animate-slide-up">
            <Search className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
            <span
              className={`${compact ? 'text-[11px]' : 'text-[13px]'} font-medium truncate`}
            >
              {style.overlayText || 'best tanglish captions app'}
            </span>
          </div>
        </div>
      )}

      {showCounter && (
        <div className={`absolute ${compact ? 'top-4 right-3' : 'top-7 right-5'}`}>
          <div className="rounded-lg bg-[#0E1015]/85 backdrop-blur-sm border border-white/15 px-3 py-1.5 text-right">
            <div className="text-[10px] text-white/70 font-medium">Views</div>
            <div
              className={`${compact ? 'text-base' : 'text-xl'} font-mono font-semibold text-[#FACC15] tabular-nums leading-tight`}
            >
              {counterValue}K
            </div>
          </div>
        </div>
      )}

      {showNotification && (
        <div
          className={`absolute inset-x-0 ${compact ? 'top-4 px-3' : 'top-7 px-5'} flex justify-center`}
        >
          <div className="w-full max-w-[290px] rounded-xl bg-white/95 text-[#0E1015] shadow-lg px-3.5 py-2.5 flex items-center gap-3 animate-float-toast">
            <div className="w-7 h-7 rounded-lg bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Bell className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold leading-tight truncate">
                New comment
              </div>
              <div className="text-[11px] text-[#4B5563] leading-tight truncate">
                {style.overlayText || 'Macha link send pannu!'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Caption Line */}
      {activeData && (
        <div
          className={`absolute inset-x-0 ${positionClass} ${compact ? 'px-3' : 'px-5'} flex ${alignJustifyClass}`}
          style={{
            transform: `translate(${style.offsetX || 0}%, ${
              style.position === 'center'
                ? `calc(-50% + ${style.offsetY || 0}%)`
                : `${style.offsetY || 0}%`
            }) scale(${style.scale ?? 1}) rotate(${style.rotation || 0}deg)`,
            transformOrigin:
              style.textAlign === 'left'
                ? 'left center'
                : style.textAlign === 'right'
                  ? 'right center'
                  : 'center center',
            willChange: 'transform',
          }}
        >
          <div
            className={`w-full flex ${alignJustifyClass} ${alignTextClass}`}
            style={{
              opacity: activeData.exitT > 0 ? Math.max(0, 1 - activeData.exitT * 1.15) : 1,
              transform:
                activeData.exitT > 0
                  ? `translateY(${(-activeData.exitT * 10).toFixed(1)}px) scale(${(1 - activeData.exitT * 0.04).toFixed(3)})`
                  : 'translateY(0) scale(1)',
              filter:
                activeData.exitT > 0
                  ? `blur(${(activeData.exitT * 3.5).toFixed(1)}px)`
                  : 'blur(0px)',
              willChange: 'transform, opacity, filter',
            }}
          >
            <div
              key={activeData.chunkKey}
              className={`w-full flex animate-phrase-enter ${alignJustifyClass} ${alignTextClass}`}
            >
              {style.presetId === 'typewriter' && !activeData.hasWordOverrides && !onWordClick ? (
                <div
                  className={`max-w-[92%] ${alignTextClass} font-mono font-semibold leading-snug bg-[#0E1015]/75 backdrop-blur-[2px] px-3.5 py-2 rounded-lg`}
                  style={{
                    fontSize: `${computedFontSize}px`,
                    color: style.textColor,
                  }}
                >
                  <span>{activeData.typedText}</span>
                  <span
                    className="inline-block w-[2px] h-[0.95em] ml-0.5 align-middle animate-caret"
                    style={{ backgroundColor: style.highlightColor }}
                  />
                </div>
              ) : style.presetId === 'editorial_box' ? (
                <div
                  className={`max-w-[92%] rounded-xl bg-[#0E1015]/80 backdrop-blur-sm px-4 py-2.5 ${alignTextClass} leading-snug font-display font-semibold`}
                  style={{ fontSize: `${computedFontSize}px` }}
                >
                  <div
                    className={`flex flex-wrap items-center ${alignJustifyClass} gap-x-[0.3em] gap-y-0.5`}
                  >
                    {activeData.words.map((item) => renderWord(item, activeData.activeIdx))}
                  </div>
                </div>
              ) : style.presetId === 'minimal' && !activeData.hasWordOverrides && !onWordClick ? (
                <div
                  className={`max-w-[90%] ${alignTextClass} font-sans font-semibold leading-snug animate-slide-up`}
                  style={{
                    fontSize: `${computedFontSize}px`,
                    color: style.textColor,
                    textShadow: '0 2px 12px rgba(0,0,0,0.85), 0 1px 2px rgba(0,0,0,0.9)',
                  }}
                >
                  {activeData.display}
                </div>
              ) : style.presetId === 'typewriter' ? (
                <div
                  className={`max-w-[92%] ${alignTextClass} font-mono font-semibold leading-snug bg-[#0E1015]/75 backdrop-blur-[2px] px-3.5 py-2 rounded-lg`}
                  style={{ fontSize: `${computedFontSize}px` }}
                >
                  <div
                    className={`flex flex-wrap items-center ${alignJustifyClass} gap-x-[0.32em] gap-y-1`}
                  >
                    {activeData.words.map((item) => renderWord(item, activeData.activeIdx))}
                  </div>
                </div>
              ) : (
                <div
                  className={`max-w-[94%] ${alignTextClass} ${
                    style.presetId === 'minimal'
                      ? 'font-sans font-semibold leading-snug'
                      : 'font-display font-extrabold tracking-tight leading-[1.2]'
                  }`}
                  style={{ fontSize: `${computedFontSize}px` }}
                >
                  <div
                    className={`flex flex-wrap items-center ${alignJustifyClass} gap-x-[0.3em] gap-y-1.5`}
                  >
                    {activeData.words.map((item) => renderWord(item, activeData.activeIdx))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
