import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Pause,
  Play,
  Upload,
  X,
} from 'lucide-react';
import {
  COMPARISON_SCENARIOS,
  DEFAULT_STYLE,
  DIALECTS,
  FAQ_ITEMS,
  PRICING_TIERS,
  SAMPLE_PROJECTS,
  STYLE_PRESETS,
} from '../data/presets';
import type {
  DialectId,
  PricingTier,
  ScriptMode,
  StylePresetId,
} from '../types/captions';
import { formatTimeShort } from '../utils/exports';
import { CaptionRenderer } from './CaptionRenderer';

interface LandingPageProps {
  onOpenStudio: (options?: {
    presetId?: StylePresetId;
    projectId?: string;
    dialect?: DialectId;
    openUpload?: boolean;
    backgroundMode?: 'media' | 'black' | 'green';
  }) => void;
}

export function LandingPage({ onOpenStudio }: LandingPageProps) {
  const [heroTime, setHeroTime] = useState(0.4);
  const [heroPlaying, setHeroPlaying] = useState(true);
  const [heroPreset, setHeroPreset] = useState<StylePresetId>('box_pop');
  const [heroScriptMode, setHeroScriptMode] = useState<ScriptMode>('tanglish');
  const [heroBgMode, setHeroBgMode] = useState<'media' | 'black' | 'green'>('media');
  const [heroSwapIdx, setHeroSwapIdx] = useState(0);

  const heroSwapWords = ['Tanglish', 'Hinglish', 'Tenglish', 'Manglish'];

  useEffect(() => {
    const id = window.setInterval(() => {
      setHeroSwapIdx((prev) => (prev + 1) % heroSwapWords.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  const [scenarioId, setScenarioId] = useState(COMPARISON_SCENARIOS[0].id);
  const [styleFilter, setStyleFilter] = useState<'all' | 'highlight' | 'minimal' | 'motion'>('all');
  const [selectedDialect, setSelectedDialect] = useState<DialectId>('tanglish');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);
  const [selectedPlan, setSelectedPlan] = useState<PricingTier | null>(null);

  const heroProject = SAMPLE_PROJECTS[0];
  const heroDuration = heroProject.durationSeconds;

  useEffect(() => {
    if (!heroPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setHeroTime((prev) => {
        const next = prev + dt;
        return next >= heroDuration ? 0 : next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [heroPlaying, heroDuration]);

  const activeHeroSegment = useMemo(
    () =>
      heroProject.segments.find((s) => heroTime >= s.start && heroTime <= s.end) ||
      heroProject.segments[0],
    [heroProject.segments, heroTime],
  );

  const heroStyle = useMemo(() => {
    const presetMeta = STYLE_PRESETS.find((p) => p.id === heroPreset);
    return {
      ...DEFAULT_STYLE,
      ...(presetMeta?.defaults ?? {}),
      presetId: heroPreset,
      scriptMode: heroScriptMode,
      backgroundMode: heroBgMode,
      fontSize: heroPreset === 'mrbeast' ? 27 : heroPreset === 'karaoke' ? 25 : 22,
    };
  }, [heroPreset, heroScriptMode, heroBgMode]);

  const activeScenario = useMemo(
    () => COMPARISON_SCENARIOS.find((s) => s.id === scenarioId) || COMPARISON_SCENARIOS[0],
    [scenarioId],
  );

  const filteredPresets = useMemo(
    () =>
      styleFilter === 'all'
        ? STYLE_PRESETS
        : STYLE_PRESETS.filter((p) => p.category === styleFilter),
    [styleFilter],
  );

  const activeDialect = useMemo(
    () => DIALECTS.find((d) => d.id === selectedDialect) || DIALECTS[0],
    [selectedDialect],
  );

  const cardLoopTime = heroTime % 3.2;

  return (
    <div className="min-h-screen bg-black text-[#F9FAFB]">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-black/88 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            VideoCaptions.ai
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A1AA]">
            <a
              href="#styles"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Styles
            </a>
            <a
              href="#how-it-works"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#languages"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Languages
            </a>
            <a
              href="#pricing"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenStudio()}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#3B82F6] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] cursor-pointer"
          >
            Open Studio
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-[1200px] mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-10 items-stretch">
            {/* Left Copy */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <div className="text-[13px] font-medium text-[#A1A1AA] flex items-center gap-2 mb-5">
                <span className="text-[#60A5FA] font-semibold">Tanglish Captions Generator</span>
                <span aria-hidden="true">·</span>
                <span>Reels, Shorts &amp; TikTok</span>
              </div>

              <h1
                className="font-display font-extrabold tracking-tight text-white leading-[1.08] max-w-[16ch]"
                style={{ fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)', textWrap: 'balance' }}
              >
                <span className="inline-block animate-hero-word" style={{ animationDelay: '0ms' }}>
                  Auto
                </span>{' '}
                <span className="inline-block animate-hero-word" style={{ animationDelay: '70ms' }}>
                  captions
                </span>{' '}
                <span className="inline-block animate-hero-word" style={{ animationDelay: '130ms' }}>
                  in
                </span>{' '}
                <span
                  key={heroSwapWords[heroSwapIdx]}
                  className="inline-block relative px-2.5 py-0.5 rounded-xl text-black bg-[#FACC15] animate-hero-swap align-baseline"
                >
                  {heroSwapWords[heroSwapIdx]}
                </span>{' '}
                <span className="inline-block animate-hero-word" style={{ animationDelay: '210ms' }}>
                  for
                </span>{' '}
                <span className="inline-block animate-hero-word" style={{ animationDelay: '270ms' }}>
                  Reels
                </span>{' '}
                <span className="inline-block animate-hero-word" style={{ animationDelay: '330ms' }}>
                  &amp;
                </span>{' '}
                <span className="inline-block animate-hero-word" style={{ animationDelay: '390ms' }}>
                  Shorts
                </span>
              </h1>

              <p className="mt-6 text-base lg:text-[17px] leading-[1.65] text-[#B4B4BC] max-w-[54ch]">
                Stop fighting broken English transcripts or slow native Tamil script. Upload your
                video and get clean Romanized Tamil mixed with natural English words, synced
                word-by-word with creator-ready animations.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenStudio({ openUpload: true })}
                  className="px-6 py-3 text-sm font-semibold text-black bg-white hover:bg-[#E4E4E7] rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
                >
                  <Upload className="w-4 h-4" />
                  Start Captioning Free
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStudio({ projectId: heroProject.id })}
                  className="px-4 py-3 text-sm font-semibold text-[#60A5FA] hover:text-[#93C5FD] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Try sample project
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Interactive preview switcher right below CTA */}
              <div className="mt-10 pt-8 border-t border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[13px] font-medium text-[#A1A1AA]">
                    Preview output mode
                  </span>
                  <div className="inline-flex items-center gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg">
                    {(
                      [
                        { id: 'tanglish', label: 'Tanglish' },
                        { id: 'native', label: 'தமிழ் Script' },
                        { id: 'english', label: 'English' },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setHeroScriptMode(mode.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          heroScriptMode === mode.id
                            ? 'bg-white text-black shadow-sm'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { id: 'marker_wipe', label: 'Marker Sweep' },
                      { id: 'flip_3d', label: '3D Flip' },
                      { id: 'wave_bounce', label: 'Wave Bounce' },
                      { id: 'glitch_rgb', label: 'RGB Glitch' },
                      { id: 'neon_pulse', label: 'Neon Pulse' },
                      { id: 'spotlight_focus', label: 'Spotlight' },
                      { id: 'box_pop', label: 'Word Box' },
                      { id: 'mrbeast', label: 'Bold Slam' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setHeroPreset(preset.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        heroPreset === preset.id
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-[#0C0C10] text-[#D4D4D8] border-white/12 hover:border-white/30 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[13px] font-medium text-[#A1A1AA]">
                    Canvas background
                  </span>
                  <div className="inline-flex items-center gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg">
                    {(
                      [
                        { id: 'media', label: 'Video' },
                        { id: 'black', label: 'Black Screen' },
                        { id: 'green', label: 'Green Screen' },
                      ] as const
                    ).map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setHeroBgMode(bg.id)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                          heroBgMode === bg.id
                            ? bg.id === 'green'
                              ? 'bg-[#00B140] text-black shadow-sm'
                              : bg.id === 'black'
                                ? 'bg-black text-white border border-white/25'
                                : 'bg-white text-black shadow-sm'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {bg.id !== 'media' && (
                          <span
                            className={`w-2.5 h-2.5 rounded-full border ${
                              bg.id === 'green'
                                ? 'bg-[#00B140] border-white/50'
                                : 'bg-black border-white/50'
                            }`}
                          />
                        )}
                        {bg.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Right Dominant Focal Visual: Live 9:16 Tanglish Reel Frame */}
            <div className="lg:col-span-5 flex items-center justify-center lg:justify-end">
              <div className="w-full max-w-[330px] rounded-2xl bg-[#0B0B0F] border border-white/15 shadow-2xl shadow-black/60 overflow-hidden flex flex-col">
                <div
                  className="relative aspect-[9/16] w-full overflow-hidden transition-colors duration-200"
                  style={{
                    backgroundColor:
                      heroBgMode === 'green'
                        ? '#00B140'
                        : heroBgMode === 'black'
                          ? '#000000'
                          : '#09090B',
                  }}
                >
                  {heroBgMode === 'media' && (
                    <>
                      <img
                        src={heroProject.posterUrl}
                        alt="South Indian tech creator speaking about a wireless microphone in a studio"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/78 via-black/10 to-black/22" />
                    </>
                  )}

                  <CaptionRenderer
                    segment={activeHeroSegment}
                    currentTime={heroTime}
                    style={heroStyle}
                  />

                  {/* Subtle top playback overlay */}
                  <div
                    className={`absolute top-3 left-3 right-3 flex items-center justify-between text-[11px] font-mono ${
                      heroBgMode === 'green' ? 'text-black/75' : 'text-white/85'
                    }`}
                  >
                    <span>
                      {heroBgMode === 'green'
                        ? 'Chroma Green #00B140'
                        : heroBgMode === 'black'
                          ? 'Black Screen #000000'
                          : heroProject.creatorLabel}
                    </span>
                    <span className="tabular-nums">
                      {formatTimeShort(heroTime)} / {formatTimeShort(heroDuration)}
                    </span>
                  </div>
                </div>

                {/* Working video transport bar */}
                <div className="px-3.5 py-3 bg-[#0B0B0F] border-t border-white/10 flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={heroPlaying ? 'Pause preview' : 'Play preview'}
                    onClick={() => setHeroPlaying((p) => !p)}
                    className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    {heroPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>
                  <input
                    type="range"
                    aria-label="Scrub preview timeline"
                    min={0}
                    max={heroDuration}
                    step={0.05}
                    value={heroTime}
                    onChange={(e) => {
                      setHeroPlaying(false);
                      setHeroTime(Number(e.target.value));
                    }}
                    className="w-full accent-[#3B82F6] cursor-pointer h-1.5"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onOpenStudio({
                        presetId: heroPreset,
                        projectId: heroProject.id,
                        backgroundMode: heroBgMode,
                      })
                    }
                    className="text-xs font-semibold text-[#60A5FA] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column quantitative specs strip below hero split */}
          <div className="mt-16 pt-8 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">Word-level</div>
              <p className="mt-1 text-sm text-[#A1A1AA]">Synchronized timestamps per spoken Tanglish beat</p>
            </div>
            <div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">99+ languages</div>
              <p className="mt-1 text-sm text-[#A1A1AA]">Tanglish, Hinglish, Tenglish, Manglish, and more</p>
            </div>
            <div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">14 presets</div>
              <p className="mt-1 text-sm text-[#A1A1AA]">3D Flip, Glitch, Marker Sweep, Spotlight &amp; Wave Bounce</p>
            </div>
            <div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">MP4 &amp; SRT</div>
              <p className="mt-1 text-sm text-[#A1A1AA]">Download subtitle files or burned-in video right here</p>
            </div>
          </div>
        </section>

        {/* Before / After Comparison */}
        <section className="bg-[#09090B] border-y border-white/10">
          <div className="max-w-[1200px] mx-auto px-6 py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
              <div>
                <div className="text-[13px] font-medium text-[#A1A1AA] mb-2">
                  Why Romanized Tanglish wins on mobile
                </div>
                <h2
                  className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white max-w-[20ch]"
                  style={{ textWrap: 'balance' }}
                >
                  Same spoken sentence, three different outputs
                </h2>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg self-start">
                {COMPARISON_SCENARIOS.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => setScenarioId(sc.id)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      scenarioId === sc.id
                        ? 'bg-white text-black shadow-sm'
                        : 'text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6 items-stretch">
              <div className="rounded-xl border border-white/10 bg-[#111115] p-6 flex flex-col">
                <div className="text-xs font-medium text-[#9CA3AF] mb-3">
                  01 · Generic English auto-caption
                </div>
                <p className="font-display text-lg font-semibold text-[#D4D4D8] leading-snug line-through decoration-[#F87171]/70">
                  “{activeScenario.brokenEnglish}”
                </p>
                <p className="mt-auto pt-5 text-sm text-[#9CA3AF]">
                  English-only transcribers mishear Tamil words into confusing phonetic guesses.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#111115] p-6 flex flex-col">
                <div className="text-xs font-medium text-[#9CA3AF] mb-3">
                  02 · Native Tamil script only
                </div>
                <p className="font-sans text-lg font-semibold text-[#E4E4E7] leading-relaxed">
                  “{activeScenario.nativeTamil}”
                </p>
                <p className="mt-auto pt-5 text-sm text-[#9CA3AF]">
                  Accurate for long-form news, yet slower for younger Reel viewers to skim quickly.
                </p>
              </div>

              <div className="rounded-xl border border-[#2563EB] bg-[#0B1224] text-white p-6 flex flex-col">
                <div className="text-xs font-medium text-[#93C5FD] mb-3">
                  03 · VideoCaptions.ai Tanglish
                </div>
                <p className="font-display text-xl font-bold leading-snug">
                  “
                  {activeScenario.words.map((word, idx) => (
                    <span
                      key={`${activeScenario.id}-${idx}`}
                      className={idx === 4 ? 'text-[#FACC15]' : 'text-white'}
                    >
                      {word}{idx < activeScenario.words.length - 1 ? ' ' : ''}
                    </span>
                  ))}
                  ”
                </p>
                <p className="mt-auto pt-5 text-sm text-[#CBD5E1]">
                  Matches how Tamil audiences actually chat—natural slang plus clean English words.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Caption Styles & Motion Presets */}
        <section id="styles" className="max-w-[1200px] mx-auto px-6 py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
            <div>
              <div className="text-[13px] font-medium text-[#A1A1AA] mb-2">
                Creator-tested templates
              </div>
              <h2
                className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white max-w-[18ch]"
                style={{ textWrap: 'balance' }}
              >
                Animate captions without After Effects
              </h2>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg self-start">
              {(
                [
                  { id: 'all', label: 'All Styles' },
                  { id: 'highlight', label: 'Word Highlight' },
                  { id: 'minimal', label: 'Minimal' },
                  { id: 'motion', label: 'Motion Overlays' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStyleFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    styleFilter === tab.id
                      ? 'bg-white text-black shadow-sm'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPresets.map((preset) => {
              const tokens = preset.sampleLine.split(/\s+/);
              const sampleSeg = {
                id: preset.id,
                start: 0,
                end: 3.2,
                tanglish: preset.sampleLine,
                native: preset.sampleLine,
                english: preset.sampleLine,
                words: tokens.map((text, idx) => ({
                  text,
                  start: idx * (3.2 / tokens.length),
                  end: (idx + 1) * (3.2 / tokens.length),
                })),
              };
              const cardStyle = {
                ...DEFAULT_STYLE,
                ...preset.defaults,
                presetId: preset.id,
                scriptMode: 'tanglish' as ScriptMode,
              };

              return (
                <article
                  key={preset.id}
                  className="group rounded-xl border border-white/10 bg-[#0D0D11] overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#18181B]">
                    <img
                      src={preset.previewImage}
                      alt={`${preset.name} caption style preview`}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${
                        preset.id === 'minimal' ? 'object-top scale-110' : 'object-center'
                      } transition-transform duration-300 group-hover:scale-[1.04]`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/25 to-transparent" />
                    <CaptionRenderer
                      segment={sampleSeg}
                      currentTime={cardLoopTime}
                      style={cardStyle}
                      compact
                    />
                  </div>

                  <div className="p-5 flex flex-col flex-1">
                    <div className="text-xs text-[#9CA3AF] capitalize mb-1">
                      {preset.category} preset
                    </div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {preset.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#A1A1AA] leading-relaxed">
                      {preset.summary}
                    </p>
                    <div className="mt-auto pt-4">
                      <button
                        type="button"
                        onClick={() => onOpenStudio({ presetId: preset.id })}
                        className="text-sm font-semibold text-[#60A5FA] hover:text-[#93C5FD] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        Use this style
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="bg-[#09090B] border-y border-white/10">
          <div className="max-w-[1200px] mx-auto px-6 py-20">
            <div className="max-w-xl mb-12">
              <div className="text-[13px] font-medium text-[#A1A1AA] mb-2">
                Browser-based workflow
              </div>
              <h2
                className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                From raw video to posted Reel in three steps
              </h2>
            </div>

            <div className="grid md:grid-cols-3 gap-10 lg:gap-12">
              <div className="border-t border-white pt-6">
                <div className="font-mono text-sm font-semibold text-[#60A5FA] mb-3">01</div>
                <h3 className="font-display text-xl font-bold text-white">
                  Upload video, audio, or paste a script
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA]">
                  Drop in any MP4, MOV, WebM, MP3, or WAV clip—or record directly with your
                  microphone inside the browser. No desktop install required.
                </p>
              </div>

              <div className="border-t border-white/15 pt-6">
                <div className="font-mono text-sm font-semibold text-[#60A5FA] mb-3">02</div>
                <h3 className="font-display text-xl font-bold text-white">
                  Generate synced Tanglish captions
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA]">
                  Speech is transcribed into clean Romanized Tamil alongside natural English words,
                  plus native Tamil script and English translation ready to toggle anytime.
                </p>
              </div>

              <div className="border-t border-white/15 pt-6">
                <div className="font-mono text-sm font-semibold text-[#60A5FA] mb-3">03</div>
                <h3 className="font-display text-xl font-bold text-white">
                  Customize styles and export
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA]">
                  Edit any spelling inline, check Reels safe zones, pick a caption preset, and
                  download SRT, VTT, TXT, or high-quality burned-in MP4 video.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Supported South Asian & Global Dialects */}
        <section id="languages" className="max-w-[1200px] mx-auto px-6 py-20">
          <div className="grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center">
              <div className="text-[13px] font-medium text-[#A1A1AA] mb-2">
                Built for multilingual creators
              </div>
              <h2
                className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white"
                style={{ textWrap: 'balance' }}
              >
                Tanglish plus six more Romanized dialects
              </h2>
              <p className="mt-4 text-sm lg:text-base leading-relaxed text-[#A1A1AA]">
                Select any dialect to compare how native script converts into fast-reading Roman
                captions mixed naturally with English.
              </p>

              <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
                {DIALECTS.map((dialect) => {
                  const isActive = dialect.id === selectedDialect;
                  return (
                    <button
                      key={dialect.id}
                      type="button"
                      onClick={() => setSelectedDialect(dialect.id)}
                      className={`px-3.5 py-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white border-white text-black'
                          : 'bg-[#0D0D11] border-white/10 text-white hover:border-white/30'
                      }`}
                    >
                      <div className="text-sm font-semibold whitespace-nowrap">{dialect.name}</div>
                      <div
                        className={`text-xs mt-0.5 truncate ${
                          isActive ? 'text-[#3F3F46]' : 'text-[#9CA3AF]'
                        }`}
                      >
                        {dialect.languages}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 flex">
              <div className="w-full rounded-2xl border border-white/10 bg-[#0D0D11] p-8 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-medium text-[#9CA3AF] flex items-center gap-2">
                    <span className="font-semibold text-[#60A5FA]">{activeDialect.name}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDialect.languages}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeDialect.region}</span>
                  </div>

                  <div className="mt-8 space-y-6">
                    <div className="pb-6 border-b border-white/10">
                      <div className="text-xs font-medium text-[#9CA3AF] mb-2">
                        Spoken native script
                      </div>
                      <p className="text-lg font-medium text-[#E4E4E7] leading-relaxed">
                        {activeDialect.nativeExample}
                      </p>
                    </div>

                    <div className="pb-6 border-b border-white/10">
                      <div className="text-xs font-medium text-[#60A5FA] mb-2">
                        Romanized caption output
                      </div>
                      <p className="font-display text-2xl lg:text-3xl font-extrabold tracking-tight text-white leading-tight">
                        {activeDialect.romanExample}
                      </p>
                    </div>

                    <div>
                      <div className="text-xs font-medium text-[#9CA3AF] mb-2">
                        Optional English subtitle track
                      </div>
                      <p className="text-base text-[#B4B4BC]">
                        {activeDialect.englishExample}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <span className="text-xs text-[#9CA3AF]">
                    Instant dual-track SRT &amp; VTT exports included
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenStudio({ dialect: activeDialect.id })}
                    className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#3B82F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Try {activeDialect.name} in Studio
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="bg-[#09090B] border-y border-white/10">
          <div className="max-w-[1200px] mx-auto px-6 py-20">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
              <div>
                <div className="text-[13px] font-medium text-[#A1A1AA] mb-2">
                  Simple transparent plans
                </div>
                <h2
                  className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white"
                  style={{ textWrap: 'balance' }}
                >
                  Pricing built for solo creators and editing teams
                </h2>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg self-start">
                <button
                  type="button"
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    billingCycle === 'monthly'
                      ? 'bg-white text-black shadow-sm'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('annual')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    billingCycle === 'annual'
                      ? 'bg-white text-black shadow-sm'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  Annual · Save 20%
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-6 items-stretch">
              {PRICING_TIERS.map((tier) => {
                const price = billingCycle === 'annual' ? tier.annualPrice : tier.monthlyPrice;
                return (
                  <div
                    key={tier.id}
                    className={`rounded-2xl border p-7 flex flex-col ${
                      tier.highlighted
                        ? 'border-[#2563EB] bg-[#0B1224] text-white'
                        : 'border-white/10 bg-[#111115] text-white'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-xl font-bold">{tier.name}</h3>
                      {tier.highlighted && (
                        <span className="text-xs font-medium text-[#93C5FD]">Most popular</span>
                      )}
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#B4B4BC]">
                      {tier.audience}
                    </p>

                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="font-display text-4xl font-extrabold tabular-nums">
                        ${price}
                      </span>
                      <span className="text-sm text-[#9CA3AF]">
                        / month{billingCycle === 'annual' && price > 0 ? ', billed yearly' : ''}
                      </span>
                    </div>

                    <div className="mt-6 pt-6 border-t border-white/10 space-y-3 text-sm">
                      {tier.limits.map((lim) => (
                        <div key={lim.label} className="flex items-center justify-between gap-3">
                          <span className="text-[#B4B4BC]">{lim.label}</span>
                          <span className="font-medium text-white tabular-nums text-right">
                            {lim.value}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (tier.id === 'free') {
                          onOpenStudio({ openUpload: true });
                        } else {
                          setSelectedPlan(tier);
                        }
                      }}
                      className={`mt-8 w-full py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                        tier.highlighted
                          ? 'bg-[#2563EB] hover:bg-[#3B82F6] text-white'
                          : 'bg-white hover:bg-[#E4E4E7] text-black'
                      }`}
                    >
                      {tier.ctaLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="max-w-[900px] mx-auto px-6 py-20">
          <div className="mb-10">
            <div className="text-[13px] font-medium text-[#A1A1AA] mb-2">
              Common questions
            </div>
            <h2 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-white">
              Tanglish captions FAQ
            </h2>
          </div>

          <div className="divide-y divide-white/10 border-y border-white/10">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div key={item.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                    className="w-full py-5 flex items-center justify-between gap-6 text-left cursor-pointer"
                  >
                    <span className="font-display text-base lg:text-[17px] font-semibold text-white">
                      {item.question}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#9CA3AF] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-white' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pr-10 text-sm lg:text-[15px] leading-relaxed text-[#B4B4BC]">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Final Conversion Block */}
        <section className="max-w-[1200px] mx-auto px-6 pb-20">
          <div className="rounded-2xl bg-[#0D0D11] border border-white/12 text-white px-8 py-14 lg:px-14 lg:py-16 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-xl">
              <h2
                className="font-display text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Ready to caption your next Reel in Tanglish?
              </h2>
              <p className="mt-3 text-base text-[#B4B4BC]">
                Upload a video clip, record your voice, or paste a script—edit word timings and
                export SRT or burned-in video right from your browser.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onOpenStudio({ openUpload: true })}
                className="px-6 py-3 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#3B82F6] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Caption Studio
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 bg-[#050507]">
        <div className="max-w-[1200px] mx-auto px-6 py-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div>
            <div className="font-display text-base font-extrabold text-white">
              VideoCaptions.ai
            </div>
            <p className="mt-2.5 text-[#9CA3AF] leading-relaxed">
              Word-level Tanglish, Hinglish, and multilingual captions for short-form video
              creators.
            </p>
          </div>

          <div>
            <div className="font-semibold text-white mb-3">Product</div>
            <ul className="space-y-2 text-[#A1A1AA]">
              <li>
                <a href="#styles" className="hover:text-white transition-colors">
                  Caption Styles
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-white transition-colors">
                  How It Works
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-white transition-colors">
                  Pricing
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenStudio()}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Open Studio
                </button>
              </li>
            </ul>
          </div>

          <div>
            <div className="font-semibold text-white mb-3">Romanized Captions</div>
            <ul className="space-y-2 text-[#A1A1AA]">
              {DIALECTS.slice(0, 5).map((d) => (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => onOpenStudio({ dialect: d.id })}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    {d.name} Captions
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="font-semibold text-white mb-3">Resources</div>
            <ul className="space-y-2 text-[#A1A1AA]">
              <li>
                <a href="#faq" className="hover:text-white transition-colors">
                  Tanglish FAQ
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenStudio({ projectId: 'sample-tech-reel' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Sample Tech Reel
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenStudio({ projectId: 'sample-food-vlog' })}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Sample Food Vlog
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-[1200px] mx-auto px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[#9CA3AF]">
            <span>© 2026 VideoCaptions.ai · Tanglish Captions Generator</span>
            <span>MP4, WebM, SRT, VTT &amp; TXT export</span>
          </div>
        </div>
      </footer>

      {/* Plan selection confirmation modal */}
      {selectedPlan && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="plan-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#111115] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="plan-modal-title" className="font-display text-xl font-bold text-white">
                  {selectedPlan.name} Plan
                </h3>
                <p className="text-sm text-[#A1A1AA] mt-1">
                  ${billingCycle === 'annual' ? selectedPlan.annualPrice : selectedPlan.monthlyPrice}/month
                  {billingCycle === 'annual' ? ' billed annually' : ' billed monthly'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setSelectedPlan(null)}
                className="p-1.5 rounded-lg text-[#9CA3AF] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ul className="mt-5 space-y-2.5 text-sm text-[#D4D4D8]">
              {selectedPlan.limits.map((lim) => (
                <li key={lim.label} className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#60A5FA] shrink-0" />
                  <span>
                    <strong className="font-semibold text-white">{lim.label}:</strong>{' '}
                    {lim.value}
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-5 text-xs text-[#9CA3AF] leading-relaxed">
              Full Studio editing, AI Tanglish transcription, SRT/VTT downloads, and burned-in
              MP4 and WebM exports are available immediately with no card required in this workspace.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="px-4 py-2 text-sm font-medium text-[#A1A1AA] hover:text-white rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedPlan(null);
                  onOpenStudio({ openUpload: true });
                }}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#3B82F6] rounded-lg cursor-pointer"
              >
                Launch Studio Free
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
