export type StylePresetId =
  | 'karaoke'
  | 'mrbeast'
  | 'box_pop'
  | 'slide_up'
  | 'wave_bounce'
  | 'flip_3d'
  | 'marker_wipe'
  | 'glitch_rgb'
  | 'neon_pulse'
  | 'spotlight_focus'
  | 'typewriter'
  | 'minimal'
  | 'search_popup'
  | 'editorial_box';

export type AnimationIntensity = 'subtle' | 'dynamic' | 'energetic';

export type CanvasBackgroundMode = 'media' | 'black' | 'green';

export type TextAlignment = 'left' | 'center' | 'right';

export type ScriptMode = 'tanglish' | 'native' | 'english';

export type DialectId =
  | 'tanglish'
  | 'hinglish'
  | 'tenglish'
  | 'manglish'
  | 'kanglish'
  | 'roman_urdu'
  | 'banglish';

export type AspectRatioId = '9:16' | '1:1' | '16:9';

export type CaptionPosition = 'top' | 'center' | 'bottom';

export type MotionOverlayId = 'none' | 'search_bar' | 'counter' | 'notification';

export type WordAnimationId =
  | 'default'
  | 'pop'
  | 'slam'
  | 'slide'
  | 'box'
  | 'wave'
  | 'flip'
  | 'marker'
  | 'glitch'
  | 'neon'
  | 'none';

export interface WordStyleOverride {
  color?: string;
  bgColor?: string;
  scale?: number;
  rotation?: number;
  offsetX?: number;
  offsetY?: number;
  uppercase?: boolean;
  italic?: boolean;
  hidden?: boolean;
  animation?: WordAnimationId;
}

export interface CaptionWord {
  text: string;
  start: number;
  end: number;
  style?: WordStyleOverride;
}

export interface CaptionSegment {
  id: string;
  start: number;
  end: number;
  tanglish: string;
  native: string;
  english: string;
  words: CaptionWord[];
}

export interface CaptionStyleConfig {
  presetId: StylePresetId;
  scriptMode: ScriptMode;
  aspectRatio: AspectRatioId;
  position: CaptionPosition;
  fontSize: number;
  textColor: string;
  highlightColor: string;
  uppercase: boolean;
  maxWordsPerLine: number;
  showSafeZones: boolean;
  motionOverlay: MotionOverlayId;
  overlayText: string;
  animationIntensity?: AnimationIntensity;
  backgroundMode?: CanvasBackgroundMode;
  wordsPerChunk?: number;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  rotation?: number;
  textAlign?: TextAlignment;
}

export interface CaptionProject {
  id: string;
  title: string;
  creatorLabel: string;
  dialect: DialectId;
  detectedLanguage: string;
  durationSeconds: number;
  posterUrl: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
  createdAt: string;
  isSample?: boolean;
  segments: CaptionSegment[];
  style: CaptionStyleConfig;
}

export interface StylePresetMeta {
  id: StylePresetId;
  name: string;
  category: 'highlight' | 'minimal' | 'motion';
  summary: string;
  sampleLine: string;
  previewImage: string;
  defaults: Partial<CaptionStyleConfig>;
}

export interface DialectMeta {
  id: DialectId;
  name: string;
  languages: string;
  region: string;
  nativeExample: string;
  romanExample: string;
  englishExample: string;
  availableCountLabel: string;
}

export interface ComparisonScenario {
  id: string;
  label: string;
  context: string;
  posterUrl: string;
  brokenEnglish: string;
  nativeTamil: string;
  tanglish: string;
  words: string[];
}

export interface PricingTier {
  id: string;
  name: string;
  audience: string;
  monthlyPrice: number;
  annualPrice: number;
  ctaLabel: string;
  highlighted?: boolean;
  limits: {
    label: string;
    value: string;
  }[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}
