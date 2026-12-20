import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileAudio,
  FileText,
  Film,
  FolderOpen,
  Italic,
  Loader2,
  Mic,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Square,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { ASSETS, DEFAULT_STYLE, DIALECTS, SAMPLE_PROJECTS, STYLE_PRESETS } from '../data/presets';
import type {
  AspectRatioId,
  CanvasBackgroundMode,
  CaptionPosition,
  CaptionProject,
  CaptionStyleConfig,
  DialectId,
  MotionOverlayId,
  ScriptMode,
  StylePresetId,
  TextAlignment,
  WordAnimationId,
  WordStyleOverride,
} from '../types/captions';
import {
  downloadTextFile,
  exportBurnedInMP4,
  exportBurnedInWebM,
  formatTimeShort,
  generateSRT,
  generateTXT,
  generateVTT,
  rebuildSegmentWords,
  slugifyFilename,
} from '../utils/exports';
import { extractAudioForTranscription, formatFileSizeMB } from '../utils/audioExtract';
import { CaptionRenderer } from './CaptionRenderer';

interface StudioEditorProps {
  initialPresetId?: StylePresetId;
  initialProjectId?: string;
  initialDialect?: DialectId;
  initialOpenUpload?: boolean;
  initialBackgroundMode?: CanvasBackgroundMode;
  onBack: () => void;
}

const STORAGE_KEY = 'vc_tanglish_projects_v1';

type StudioTab = 'transcript' | 'style' | 'import' | 'projects';

function loadSavedProjects(): CaptionProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((proj: CaptionProject) => ({
      ...proj,
      mediaUrl: proj.mediaUrl?.startsWith('blob:') ? undefined : proj.mediaUrl,
      mediaType: proj.mediaUrl?.startsWith('blob:') ? 'image' : proj.mediaType,
    }));
  } catch {
    return [];
  }
}

function readFileAsBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function getMediaDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const isVideo = file.type.startsWith('video/');
    const el = document.createElement(isVideo ? 'video' : 'audio');
    el.preload = 'metadata';
    const url = URL.createObjectURL(file);
    el.onloadedmetadata = () => {
      const d = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 15;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(15);
    };
    el.src = url;
  });
}

export function StudioEditor({
  initialPresetId,
  initialProjectId,
  initialDialect = 'tanglish',
  initialOpenUpload = false,
  initialBackgroundMode,
  onBack,
}: StudioEditorProps) {
  const [savedProjects, setSavedProjects] = useState<CaptionProject[]>(() => loadSavedProjects());
  const allProjects = useMemo(() => [...savedProjects, ...SAMPLE_PROJECTS], [savedProjects]);

  const [activeProject, setActiveProject] = useState<CaptionProject>(() => {
    const match =
      allProjects.find((p) => p.id === initialProjectId) || SAMPLE_PROJECTS[0];
    const presetMeta = initialPresetId
      ? STYLE_PRESETS.find((p) => p.id === initialPresetId)
      : undefined;
    return {
      ...match,
      dialect: initialDialect || match.dialect,
      style: {
        ...DEFAULT_STYLE,
        ...match.style,
        ...(presetMeta?.defaults ?? {}),
        presetId: initialPresetId || match.style.presetId,
        backgroundMode: initialBackgroundMode || match.style.backgroundMode || 'media',
      },
    };
  });

  const [activeTab, setActiveTab] = useState<StudioTab>(initialOpenUpload ? 'import' : 'transcript');
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  const [selectedDialect, setSelectedDialect] = useState<DialectId>(
    initialDialect || activeProject.dialect,
  );
  const [scriptDraft, setScriptDraft] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingMessage, setProcessingMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [exportStage, setExportStage] = useState<string>('');
  const [styleScope, setStyleScope] = useState<'all' | 'word'>('all');
  const [selectedWord, setSelectedWord] = useState<{ segId: string; wordIdx: number } | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      const toStore = savedProjects.map((p) => ({
        ...p,
        mediaUrl: p.mediaUrl?.startsWith('blob:') ? undefined : p.mediaUrl,
        mediaType: p.mediaUrl?.startsWith('blob:') ? 'image' : p.mediaType,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [savedProjects]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    const mediaEl =
      activeProject.mediaType === 'video'
        ? videoRef.current
        : activeProject.mediaType === 'audio'
          ? audioRef.current
          : null;

    if (mediaEl) {
      mediaEl.playbackRate = playbackRate;
      mediaEl.muted = isMuted;
    }

    if (!isPlaying) {
      mediaEl?.pause();
      return;
    }

    if (mediaEl && activeProject.mediaUrl) {
      mediaEl.play().catch(() => {});
      let rafId = 0;
      const sync = () => {
        setCurrentTime(mediaEl.currentTime);
        if (mediaEl.ended) {
          setIsPlaying(false);
          setCurrentTime(0);
          return;
        }
        rafId = requestAnimationFrame(sync);
      };
      rafId = requestAnimationFrame(sync);
      return () => cancelAnimationFrame(rafId);
    }

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = ((now - lastTs) / 1000) * playbackRate;
      lastTs = now;
      setCurrentTime((prev) => {
        const next = prev + dt;
        if (next >= activeProject.durationSeconds) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playbackRate, isMuted, activeProject.mediaType, activeProject.mediaUrl, activeProject.durationSeconds]);

  const seekTo = (timeSec: number) => {
    const clamped = Math.max(0, Math.min(activeProject.durationSeconds, timeSec));
    setCurrentTime(clamped);
    if (videoRef.current && activeProject.mediaType === 'video') {
      videoRef.current.currentTime = clamped;
    }
    if (audioRef.current && activeProject.mediaType === 'audio') {
      audioRef.current.currentTime = clamped;
    }
  };

  const persistActiveUpdate = (updater: (prev: CaptionProject) => CaptionProject) => {
    setActiveProject((prev) => {
      const updated = updater(prev);
      if (!updated.isSample) {
        setSavedProjects((list) => {
          const exists = list.some((p) => p.id === updated.id);
          return exists ? list.map((p) => (p.id === updated.id ? updated : p)) : [updated, ...list];
        });
      }
      return updated;
    });
  };

  const updateStyle = (patch: Partial<CaptionStyleConfig>) => {
    persistActiveUpdate((prev) => ({
      ...prev,
      style: { ...prev.style, ...patch },
    }));
  };

  const handleSegmentTextChange = (segId: string, nextValue: string) => {
    persistActiveUpdate((prev) => ({
      ...prev,
      segments: prev.segments.map((seg) => {
        if (seg.id !== segId) return seg;
        if (prev.style.scriptMode === 'native') {
          return { ...seg, native: nextValue };
        }
        if (prev.style.scriptMode === 'english') {
          return { ...seg, english: nextValue };
        }
        return rebuildSegmentWords(seg, nextValue);
      }),
    }));
  };

  const selectWordForEdit = (segId: string, wordIdx: number, openStyleTab = true) => {
    const seg = activeProject.segments.find((s) => s.id === segId);
    const word = seg?.words[wordIdx];
    if (!seg || !word) return;
    setIsPlaying(false);
    setSelectedWord({ segId, wordIdx });
    seekTo(word.start + 0.02);
    if (openStyleTab) {
      setActiveTab('style');
      setStyleScope('word');
    }
  };

  const updateWordStyle = (
    segId: string,
    wordIdx: number,
    patch: Partial<WordStyleOverride>,
  ) => {
    persistActiveUpdate((prev) => ({
      ...prev,
      isSample: false,
      segments: prev.segments.map((seg) => {
        if (seg.id !== segId) return seg;
        return {
          ...seg,
          words: seg.words.map((w, idx) => {
            if (idx !== wordIdx) return w;
            const merged: WordStyleOverride = { ...(w.style || {}), ...patch };
            (Object.keys(merged) as (keyof WordStyleOverride)[]).forEach((key) => {
              if (merged[key] === undefined) delete merged[key];
            });
            return {
              ...w,
              style: Object.keys(merged).length > 0 ? merged : undefined,
            };
          }),
        };
      }),
    }));
  };

  const resetWordStyle = (segId: string, wordIdx: number) => {
    persistActiveUpdate((prev) => ({
      ...prev,
      isSample: false,
      segments: prev.segments.map((seg) => {
        if (seg.id !== segId) return seg;
        return {
          ...seg,
          words: seg.words.map((w, idx) => {
            if (idx !== wordIdx) return w;
            const { style: _removed, ...rest } = w;
            return rest;
          }),
        };
      }),
    }));
  };

  const applyWordStyleToSegment = (segId: string, sourceStyle: WordStyleOverride | undefined) => {
    persistActiveUpdate((prev) => ({
      ...prev,
      isSample: false,
      segments: prev.segments.map((seg) => {
        if (seg.id !== segId) return seg;
        return {
          ...seg,
          words: seg.words.map((w) => ({
            ...w,
            style: sourceStyle ? { ...sourceStyle } : undefined,
          })),
        };
      }),
    }));
    showToast('Applied word style to all words in this line.');
  };

  const updateWordText = (segId: string, wordIdx: number, nextWordText: string) => {
    const cleaned = nextWordText.replace(/\s+/g, '');
    persistActiveUpdate((prev) => ({
      ...prev,
      isSample: false,
      segments: prev.segments.map((seg) => {
        if (seg.id !== segId) return seg;
        const nextWords = seg.words.map((w, idx) =>
          idx === wordIdx ? { ...w, text: cleaned } : w,
        );
        return {
          ...seg,
          words: nextWords,
          tanglish: nextWords.map((w) => w.text).filter(Boolean).join(' '),
        };
      }),
    }));
  };

  const updateWordTiming = (
    segId: string,
    wordIdx: number,
    field: 'start' | 'end',
    value: number,
  ) => {
    if (!Number.isFinite(value)) return;
    persistActiveUpdate((prev) => ({
      ...prev,
      isSample: false,
      segments: prev.segments.map((seg) => {
        if (seg.id !== segId) return seg;
        return {
          ...seg,
          words: seg.words.map((w, idx) => {
            if (idx !== wordIdx) return w;
            if (field === 'start') {
              const nextStart = Math.max(0, Number(value.toFixed(2)));
              return { ...w, start: nextStart, end: Math.max(nextStart + 0.1, w.end) };
            }
            const nextEnd = Math.max(w.start + 0.1, Number(value.toFixed(2)));
            return { ...w, end: nextEnd };
          }),
        };
      }),
    }));
  };

  const handleAddSegment = () => {
    const last = activeProject.segments[activeProject.segments.length - 1];
    const start = last ? last.end : 0;
    const end = Number((start + 2.5).toFixed(2));
    const newSeg = rebuildSegmentWords(
      {
        id: `seg-${Date.now()}`,
        start,
        end,
        tanglish: 'New Tanglish caption line',
        native: 'புதிய தமிழ் வரி',
        english: 'New caption line',
        words: [],
      },
      'New Tanglish caption line',
    );
    persistActiveUpdate((prev) => ({
      ...prev,
      durationSeconds: Math.max(prev.durationSeconds, end),
      segments: [...prev.segments, newSeg],
    }));
    seekTo(start);
  };

  const handleDeleteSegment = (segId: string) => {
    persistActiveUpdate((prev) => ({
      ...prev,
      segments: prev.segments.filter((s) => s.id !== segId),
    }));
  };

  const handleUploadFile = async (file: File) => {
    setErrorMessage(null);
    const maxBytes = 350 * 1024 * 1024;
    if (file.size > maxBytes) {
      setErrorMessage(
        `This file is ${formatFileSizeMB(file.size)}. Please upload a video or audio clip up to 350 MB.`,
      );
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name);
    const sizeLabel = formatFileSizeMB(file.size);
    const isLargeFile = file.size > 18 * 1024 * 1024;

    setIsProcessing(true);
    setProcessingMessage(
      isLargeFile
        ? `Extracting audio track from ${sizeLabel} video for transcription...`
        : 'Reading media file and transcribing into Tanglish...',
    );

    try {
      const durationSeconds = await getMediaDuration(file);
      let mediaBase64 = '';
      let uploadMime = file.type || (file.name.endsWith('.mp3') ? 'audio/mp3' : isVideo ? 'video/mp4' : 'audio/wav');

      if (isLargeFile) {
        try {
          const extracted = await extractAudioForTranscription(file);
          mediaBase64 = await readFileAsBase64(extracted.blob);
          uploadMime = extracted.mimeType;
          setProcessingMessage('Transcribing extracted audio into Tanglish...');
        } catch {
          // Still load the full 350 MB video cleanly into Studio for manual/script captions & MP4 export
          const fallbackProject: CaptionProject = {
            id: `proj-${Date.now()}`,
            title: file.name.replace(/\.[^.]+$/, '') || 'Uploaded Video',
            creatorLabel: `Uploaded Video · ${sizeLabel}`,
            dialect: selectedDialect,
            detectedLanguage: 'Tamil + English',
            durationSeconds: Math.max(1, durationSeconds),
            posterUrl: ASSETS.techCreator,
            mediaUrl: objectUrl,
            mediaType: isVideo ? 'video' : 'audio',
            createdAt: new Date().toISOString().slice(0, 10),
            isSample: false,
            segments: [],
            style: { ...activeProject.style, scriptMode: 'tanglish' },
          };
          setSavedProjects((list) => [fallbackProject, ...list]);
          setActiveProject(fallbackProject);
          setCurrentTime(0);
          setIsPlaying(false);
          setActiveTab('transcript');
          setErrorMessage(
            `Loaded your ${sizeLabel} video at full quality, but this browser could not extract its audio track automatically. Add caption lines or paste a script to sync and export MP4.`,
          );
          return;
        }
      } else {
        mediaBase64 = await readFileAsBase64(file);
      }

      const response = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaBase64,
          mimeType: uploadMime,
          dialect: selectedDialect,
          durationSeconds,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to transcribe uploaded file.');
      }

      const newProject: CaptionProject = {
        id: `proj-${Date.now()}`,
        title: file.name.replace(/\.[^.]+$/, '') || 'Uploaded Clip',
        creatorLabel: isVideo ? `Uploaded Video · ${sizeLabel}` : `Uploaded Audio · ${sizeLabel}`,
        dialect: selectedDialect,
        detectedLanguage: data.detectedLanguage || 'Tamil + English',
        durationSeconds: Math.max(durationSeconds, data.durationSeconds || 1),
        posterUrl: ASSETS.techCreator,
        mediaUrl: objectUrl,
        mediaType: isVideo ? 'video' : 'audio',
        createdAt: new Date().toISOString().slice(0, 10),
        isSample: false,
        segments: Array.isArray(data.segments) ? data.segments : [],
        style: { ...activeProject.style, scriptMode: 'tanglish' },
      };

      setSavedProjects((list) => [newProject, ...list]);
      setActiveProject(newProject);
      setCurrentTime(0);
      setIsPlaying(false);
      setActiveTab('transcript');
      showToast(
        newProject.segments.length > 0
          ? `Generated ${newProject.segments.length} synced caption lines.`
          : 'No speech detected in this clip.',
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to transcribe this file.');
    } finally {
      setIsProcessing(false);
      setProcessingMessage('');
    }
  };

  const handleToggleRecording = async () => {
    setErrorMessage(null);
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMessage('Microphone recording is not available in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordedChunksRef.current = [];
      setRecordingSeconds(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const recordedDuration = Math.max(1.5, recordingSeconds);
        if (blob.size < 200) {
          setErrorMessage('Recording was too short. Try speaking for at least 2 seconds.');
          return;
        }
        setIsProcessing(true);
        setProcessingMessage('Transcribing your voice recording into Tanglish...');
        try {
          const mediaBase64 = await readFileAsBase64(blob);
          const response = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mediaBase64,
              mimeType,
              dialect: selectedDialect,
              durationSeconds: recordedDuration,
            }),
          });
          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || 'Voice transcription failed.');
          }

          const audioUrl = URL.createObjectURL(blob);
          const newProject: CaptionProject = {
            id: `voice-${Date.now()}`,
            title: `Voice Note — ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            creatorLabel: 'Mic Recording',
            dialect: selectedDialect,
            detectedLanguage: data.detectedLanguage || 'Tamil + English',
            durationSeconds: Math.max(recordedDuration, data.durationSeconds || 2),
            posterUrl: ASSETS.podcastHost,
            mediaUrl: audioUrl,
            mediaType: 'audio',
            createdAt: new Date().toISOString().slice(0, 10),
            isSample: false,
            segments: Array.isArray(data.segments) ? data.segments : [],
            style: { ...activeProject.style, scriptMode: 'tanglish' },
          };

          setSavedProjects((list) => [newProject, ...list]);
          setActiveProject(newProject);
          setCurrentTime(0);
          setActiveTab('transcript');
          showToast(`Transcribed ${newProject.segments.length} voice caption lines.`);
        } catch (err) {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to transcribe recording.');
        } finally {
          setIsProcessing(false);
          setProcessingMessage('');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(200);
      setIsRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMessage('Microphone permission was denied. Allow mic access or upload a clip instead.');
    }
  };

  const handleConvertScript = async () => {
    if (!scriptDraft.trim()) {
      setErrorMessage('Paste a Tamil, Tanglish, or English script first.');
      return;
    }
    setErrorMessage(null);
    setIsProcessing(true);
    setProcessingMessage('Converting script into timed Tanglish captions...');

    try {
      const response = await fetch('/api/convert-tanglish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scriptText: scriptDraft, dialect: selectedDialect }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not convert script.');
      }

      const newProject: CaptionProject = {
        id: `script-${Date.now()}`,
        title: `${DIALECTS.find((d) => d.id === selectedDialect)?.name || 'Tanglish'} Script Reel`,
        creatorLabel: 'Script Caption',
        dialect: selectedDialect,
        detectedLanguage: data.detectedLanguage || 'Tamil + English',
        durationSeconds: Math.max(2, data.durationSeconds || 10),
        posterUrl: ASSETS.foodVlog,
        mediaType: 'image',
        createdAt: new Date().toISOString().slice(0, 10),
        isSample: false,
        segments: Array.isArray(data.segments) ? data.segments : [],
        style: { ...activeProject.style, scriptMode: 'tanglish' },
      };

      setSavedProjects((list) => [newProject, ...list]);
      setActiveProject(newProject);
      setCurrentTime(0);
      setScriptDraft('');
      setActiveTab('transcript');
      showToast(`Created ${newProject.segments.length} timed caption lines.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Script conversion failed.');
    } finally {
      setIsProcessing(false);
      setProcessingMessage('');
    }
  };

  const handlePolishTanglish = async () => {
    if (activeProject.segments.length === 0) return;
    setErrorMessage(null);
    setIsProcessing(true);
    setProcessingMessage('Polishing Tanglish spelling and readability...');

    try {
      const response = await fetch('/api/polish-tanglish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segments: activeProject.segments,
          dialect: activeProject.dialect,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not polish captions.');
      }

      persistActiveUpdate((prev) => ({
        ...prev,
        isSample: false,
        segments: Array.isArray(data.segments) && data.segments.length > 0 ? data.segments : prev.segments,
      }));
      showToast('Captions polished for crisp mobile readability.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Caption polish failed.');
    } finally {
      setIsProcessing(false);
      setProcessingMessage('');
    }
  };

  const handleExport = async (kind: 'srt' | 'vtt' | 'txt' | 'copy' | 'mp4' | 'webm') => {
    setExportMenuOpen(false);
    const baseName = slugifyFilename(activeProject.title);
    const mode = activeProject.style.scriptMode;

    if (kind === 'srt') {
      downloadTextFile(generateSRT(activeProject.segments, mode), `${baseName}-${mode}.srt`, 'application/x-subrip');
      showToast(`Downloaded ${baseName}-${mode}.srt`);
      return;
    }
    if (kind === 'vtt') {
      downloadTextFile(generateVTT(activeProject.segments, mode), `${baseName}-${mode}.vtt`, 'text/vtt');
      showToast(`Downloaded ${baseName}-${mode}.vtt`);
      return;
    }
    if (kind === 'txt') {
      downloadTextFile(generateTXT(activeProject.segments, mode), `${baseName}-${mode}.txt`, 'text/plain');
      showToast(`Downloaded ${baseName}-${mode}.txt`);
      return;
    }
    if (kind === 'copy') {
      try {
        await navigator.clipboard.writeText(generateTXT(activeProject.segments, mode));
        setCopiedTranscript(true);
        showToast('Transcript copied to clipboard.');
        window.setTimeout(() => setCopiedTranscript(false), 1800);
      } catch {
        setErrorMessage('Could not copy automatically. Use the TXT download option instead.');
      }
      return;
    }

    setErrorMessage(null);
    setExportProgress(1);
    setExportStage(kind === 'mp4' ? 'Preparing MP4' : 'Preparing WebM');
    setIsPlaying(false);
    try {
      if (kind === 'mp4') {
        const result = await exportBurnedInMP4(
          activeProject,
          activeProject.style,
          (pct, stage) => {
            setExportProgress(pct);
            if (stage) setExportStage(stage);
          },
        );
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}-tanglish.${result.ext}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast(
          result.ext === 'mp4'
            ? `Exported ${result.width}×${result.height} MP4 video.`
            : `Exported ${result.width}×${result.height} WebM video.`,
        );
      } else {
        const blob = await exportBurnedInWebM(
          activeProject,
          activeProject.style,
          (pct, stage) => {
            setExportProgress(pct);
            if (stage) setExportStage(stage);
          },
        );
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${baseName}-tanglish.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Exported burned-in WebM video.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      setExportProgress(null);
      setExportStage('');
    }
  };

  const activeSegment = useMemo(
    () =>
      activeProject.segments.find((s) => currentTime >= s.start && currentTime <= s.end) ||
      null,
    [activeProject.segments, currentTime],
  );

  // Resolve currently edited single word (fallback to active word in active segment)
  const resolvedWordTarget = useMemo(() => {
    if (selectedWord) {
      const seg = activeProject.segments.find((s) => s.id === selectedWord.segId);
      if (seg && seg.words[selectedWord.wordIdx]) {
        return { seg, wordIdx: selectedWord.wordIdx, word: seg.words[selectedWord.wordIdx] };
      }
    }
    if (activeSegment && activeSegment.words.length > 0) {
      const foundIdx = activeSegment.words.findIndex(
        (w) => currentTime >= w.start && currentTime <= w.end,
      );
      const wordIdx = foundIdx >= 0 ? foundIdx : 0;
      return { seg: activeSegment, wordIdx, word: activeSegment.words[wordIdx] };
    }
    const firstSeg = activeProject.segments.find((s) => s.words.length > 0);
    if (firstSeg) {
      return { seg: firstSeg, wordIdx: 0, word: firstSeg.words[0] };
    }
    return null;
  }, [selectedWord, activeProject.segments, activeSegment, currentTime]);

  const previewSelectedWordIdx =
    styleScope === 'word' &&
    activeTab === 'style' &&
    activeSegment &&
    resolvedWordTarget &&
    activeSegment.id === resolvedWordTarget.seg.id
      ? resolvedWordTarget.wordIdx
      : selectedWord && activeSegment && activeSegment.id === selectedWord.segId
        ? selectedWord.wordIdx
        : null;

  const canvasFrameClass =
    activeProject.style.aspectRatio === '16:9'
      ? 'aspect-video w-full max-w-[680px]'
      : activeProject.style.aspectRatio === '1:1'
        ? 'aspect-square w-full max-w-[440px]'
        : 'aspect-[9/16] h-full max-h-[540px] w-auto';

  return (
    <div className="h-screen flex flex-col bg-black text-[#F9FAFB] overflow-hidden">
      {/* Studio Top Bar */}
      <header className="h-14 shrink-0 bg-[#09090B] border-b border-white/10 px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A1A1AA] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back</span>
          </button>
          <span className="text-white/20" aria-hidden="true">/</span>
          <input
            type="text"
            aria-label="Project title"
            value={activeProject.title}
            onChange={(e) =>
              persistActiveUpdate((prev) => ({ ...prev, title: e.target.value, isSample: false }))
            }
            className="text-sm font-semibold text-white bg-transparent border border-transparent hover:border-white/15 focus:border-[#3B82F6] focus:outline-none rounded-md px-2 py-1 min-w-0 max-w-[260px] truncate"
          />
        </div>

        {/* Script Mode Toggle */}
        <div className="hidden md:inline-flex items-center gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg shrink-0">
          {(
            [
              { id: 'tanglish', label: 'Tanglish' },
              { id: 'native', label: 'தமிழ்' },
              { id: 'english', label: 'English' },
            ] as { id: ScriptMode; label: string }[]
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => updateStyle({ scriptMode: mode.id })}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeProject.style.scriptMode === mode.id
                  ? 'bg-white text-black shadow-sm'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Export Menu */}
        <div className="relative shrink-0">
          <button
            type="button"
            disabled={exportProgress !== null}
            onClick={() => setExportMenuOpen((o) => !o)}
            className="px-4 py-1.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#3B82F6] disabled:opacity-60 rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {exportProgress !== null ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {exportStage ? `${exportStage} · ${exportProgress}%` : `Exporting ${exportProgress}%`}
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Export
              </>
            )}
          </button>

          {exportMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 rounded-xl bg-[#111115] border border-white/15 shadow-2xl py-1.5 z-50">
              <button
                type="button"
                onClick={() => handleExport('mp4')}
                className="w-full px-3.5 py-2.5 text-left text-sm hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Film className="w-4 h-4 text-[#60A5FA]" />
                <div>
                  <div className="font-semibold text-white">High-Quality Video (.MP4)</div>
                  <div className="text-xs text-[#9CA3AF]">Original quality · H.264 + Audio</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleExport('webm')}
                className="w-full px-3.5 py-2 text-left text-sm text-[#E4E4E7] hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <Film className="w-4 h-4 text-[#9CA3AF]" />
                <span>Burned-in Video (.WebM)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('srt')}
                className="w-full px-3.5 py-2 text-left text-sm text-[#E4E4E7] hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#9CA3AF]" />
                <span>Subtitle file (.SRT)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('vtt')}
                className="w-full px-3.5 py-2 text-left text-sm text-[#E4E4E7] hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#9CA3AF]" />
                <span>Web caption track (.VTT)</span>
              </button>
              <button
                type="button"
                onClick={() => handleExport('txt')}
                className="w-full px-3.5 py-2 text-left text-sm text-[#E4E4E7] hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#9CA3AF]" />
                <span>Plain transcript (.TXT)</span>
              </button>
              <div className="my-1 border-t border-white/10" />
              <button
                type="button"
                onClick={() => handleExport('copy')}
                className="w-full px-3.5 py-2 text-left text-sm text-[#E4E4E7] hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
              >
                {copiedTranscript ? (
                  <Check className="w-4 h-4 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-4 h-4 text-[#9CA3AF]" />
                )}
                <span>Copy text transcript</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Inline error / toast banners */}
      {errorMessage && (
        <div className="bg-[#2B0F12] border-b border-[#7F1D1D] px-4 py-2 text-sm text-[#FCA5A5] flex items-center justify-between gap-4 shrink-0">
          <span>{errorMessage}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setErrorMessage(null)}
            className="text-[#FCA5A5] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-24 right-5 z-50 bg-[#18181B] border border-white/15 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-xl flex items-center gap-2">
          <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid lg:grid-cols-[380px_1fr] overflow-hidden">
        {/* Left Inspector */}
        <aside className="bg-[#09090B] border-r border-white/10 flex flex-col min-h-0 overflow-hidden">
          {/* Inspector Tabs */}
          <div className="grid grid-cols-4 border-b border-white/10 shrink-0">
            {(
              [
                { id: 'transcript', label: 'Captions', icon: FileText },
                { id: 'style', label: 'Style', icon: Palette },
                { id: 'import', label: 'Import', icon: Upload },
                { id: 'projects', label: 'Projects', icon: FolderOpen },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2.5 px-2 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'border-[#3B82F6] text-[#60A5FA]'
                      : 'border-transparent text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto studio-scroll p-4">
            {/* TRANSCRIPT TAB */}
            {activeTab === 'transcript' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                  <span className="text-xs font-medium text-[#9CA3AF]">
                    {activeProject.segments.length} lines · {activeProject.detectedLanguage}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isProcessing || activeProject.segments.length === 0}
                      onClick={handlePolishTanglish}
                      className="px-2.5 py-1 text-xs font-semibold text-[#60A5FA] hover:bg-[#2563EB]/15 rounded-md inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                    >
                      <Wand2 className="w-3 h-3" />
                      Polish
                    </button>
                    <button
                      type="button"
                      onClick={handleAddSegment}
                      className="px-2.5 py-1 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 rounded-md inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Line
                    </button>
                  </div>
                </div>

                {activeProject.segments.length === 0 ? (
                  <div className="py-12 text-center">
                    <FileAudio className="w-8 h-8 text-[#71717A] mx-auto mb-3" />
                    <p className="text-sm font-semibold text-white">No captions yet</p>
                    <p className="text-xs text-[#9CA3AF] mt-1">
                      Upload a video, record your mic, or paste a script to generate Tanglish captions.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('import')}
                      className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#3B82F6] rounded-lg cursor-pointer"
                    >
                      Import Media or Script
                    </button>
                  </div>
                ) : (
                  activeProject.segments.map((seg) => {
                    const isActive = currentTime >= seg.start && currentTime <= seg.end;
                    const value =
                      activeProject.style.scriptMode === 'native'
                        ? seg.native
                        : activeProject.style.scriptMode === 'english'
                          ? seg.english
                          : seg.tanglish;
                    return (
                      <div
                        key={seg.id}
                        className={`rounded-xl border p-3 transition-colors ${
                          isActive
                            ? 'border-[#3B82F6] bg-[#0B1224]'
                            : 'border-white/10 bg-[#111115] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <button
                            type="button"
                            onClick={() => seekTo(seg.start + 0.05)}
                            className="font-mono text-[11px] font-medium text-[#60A5FA] hover:underline tabular-nums cursor-pointer"
                          >
                            {formatTimeShort(seg.start)} → {formatTimeShort(seg.end)}
                          </button>
                          <button
                            type="button"
                            aria-label="Delete caption line"
                            onClick={() => handleDeleteSegment(seg.id)}
                            className="text-[#71717A] hover:text-[#F87171] p-0.5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={value}
                          onChange={(e) => handleSegmentTextChange(seg.id, e.target.value)}
                          onFocus={() => seekTo(seg.start + 0.05)}
                          className="w-full text-sm text-[#F4F4F5] bg-transparent resize-none focus:outline-none leading-snug"
                        />
                        {activeProject.style.scriptMode === 'tanglish' && seg.words.length > 0 && (
                          <div className="mt-1.5 pt-1.5 border-t border-white/10 flex flex-wrap gap-1">
                            {seg.words.map((w, wIdx) => {
                              const wordActive = currentTime >= w.start && currentTime <= w.end;
                              const isSelected =
                                selectedWord?.segId === seg.id && selectedWord?.wordIdx === wIdx;
                              const hasCustom = Boolean(w.style);
                              return (
                                <button
                                  key={`${seg.id}-w-${wIdx}`}
                                  type="button"
                                  title="Click to customize this word"
                                  onClick={() => selectWordForEdit(seg.id, wIdx, true)}
                                  className={`relative text-[11px] px-1.5 py-0.5 rounded cursor-pointer transition-colors ${
                                    isSelected
                                      ? 'bg-[#2563EB] text-white font-semibold'
                                      : wordActive
                                        ? 'bg-[#FACC15] text-black font-semibold'
                                        : hasCustom
                                          ? 'bg-white/10 text-white border border-[#3B82F6]/60'
                                          : 'text-[#A1A1AA] hover:text-white hover:bg-white/10'
                                  }`}
                                >
                                  {w.text}
                                  {hasCustom && !isSelected && (
                                    <span
                                      aria-hidden="true"
                                      className="inline-block w-1.5 h-1.5 rounded-full bg-[#3B82F6] ml-1 align-middle"
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* STYLE TAB — Text Customisation (All Captions / Single Word) */}
            {activeTab === 'style' && (
              <div className="space-y-6">
                <div className="space-y-3 pb-3 border-b border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">Text customisation</span>
                    {styleScope === 'all' ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateStyle({
                            position: 'bottom',
                            offsetX: 0,
                            offsetY: 0,
                            scale: 1,
                            rotation: 0,
                            textAlign: 'center',
                          })
                        }
                        className="text-[11px] font-medium text-[#60A5FA] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Reset transform
                      </button>
                    ) : (
                      resolvedWordTarget && (
                        <button
                          type="button"
                          onClick={() =>
                            resetWordStyle(resolvedWordTarget.seg.id, resolvedWordTarget.wordIdx)
                          }
                          className="text-[11px] font-medium text-[#60A5FA] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reset word
                        </button>
                      )
                    )}
                  </div>

                  {/* Scope switcher: All captions vs Single word */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setStyleScope('all')}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        styleScope === 'all'
                          ? 'bg-white text-black shadow-sm'
                          : 'text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      All captions
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStyleScope('word');
                        if (!selectedWord && resolvedWordTarget) {
                          setSelectedWord({
                            segId: resolvedWordTarget.seg.id,
                            wordIdx: resolvedWordTarget.wordIdx,
                          });
                        }
                      }}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        styleScope === 'word'
                          ? 'bg-[#2563EB] text-white shadow-sm'
                          : 'text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      Single word
                    </button>
                  </div>
                </div>

                {styleScope === 'word' && (
                  <div className="space-y-5">
                    {!resolvedWordTarget ? (
                      <div className="py-10 text-center text-xs text-[#9CA3AF]">
                        Add a caption line first to customize individual words.
                      </div>
                    ) : (() => {
                      const { seg, wordIdx, word } = resolvedWordTarget;
                      const ws = word.style || {};
                      const prevExists = wordIdx > 0;
                      const nextExists = wordIdx < seg.words.length - 1;

                      return (
                        <>
                          {/* Word selector strip */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-[#9CA3AF]">
                                Tap any word in line or preview
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label="Previous word"
                                  disabled={!prevExists}
                                  onClick={() => selectWordForEdit(seg.id, wordIdx - 1, false)}
                                  className="p-1 rounded bg-[#141418] border border-white/10 text-[#D4D4D8] hover:text-white disabled:opacity-35 cursor-pointer"
                                >
                                  <ChevronLeft className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Next word"
                                  disabled={!nextExists}
                                  onClick={() => selectWordForEdit(seg.id, wordIdx + 1, false)}
                                  className="p-1 rounded bg-[#141418] border border-white/10 text-[#D4D4D8] hover:text-white disabled:opacity-35 cursor-pointer"
                                >
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-[#111115] border border-white/10">
                              {seg.words.map((item, idx) => {
                                const active = idx === wordIdx;
                                const styled = Boolean(item.style);
                                return (
                                  <button
                                    key={`${seg.id}-pick-${idx}`}
                                    type="button"
                                    onClick={() => selectWordForEdit(seg.id, idx, false)}
                                    className={`px-2 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-[#2563EB] text-white'
                                        : styled
                                          ? 'bg-white/10 text-white border border-[#3B82F6]/60'
                                          : 'bg-[#1A1A20] text-[#A1A1AA] hover:text-white'
                                    }`}
                                  >
                                    {item.text || '(empty)'}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Exact word text & timing */}
                          <div className="space-y-3 pt-4 border-t border-white/10">
                            <div>
                              <label className="text-xs font-semibold text-[#D4D4D8] block mb-1.5">
                                Word text
                              </label>
                              <input
                                type="text"
                                value={word.text}
                                onChange={(e) => updateWordText(seg.id, wordIdx, e.target.value)}
                                className="w-full rounded-lg border border-white/15 bg-[#111115] text-white px-3 py-2 text-sm font-semibold focus:border-[#3B82F6] focus:outline-none"
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className="text-[11px] text-[#9CA3AF] block mb-1">
                                  Start (sec)
                                </label>
                                <input
                                  type="number"
                                  step={0.05}
                                  min={0}
                                  value={word.start}
                                  onChange={(e) =>
                                    updateWordTiming(seg.id, wordIdx, 'start', Number(e.target.value))
                                  }
                                  className="w-full rounded-lg border border-white/15 bg-[#111115] text-white px-2.5 py-1.5 text-xs font-mono tabular-nums focus:border-[#3B82F6] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] text-[#9CA3AF] block mb-1">
                                  End (sec)
                                </label>
                                <input
                                  type="number"
                                  step={0.05}
                                  min={0.1}
                                  value={word.end}
                                  onChange={(e) =>
                                    updateWordTiming(seg.id, wordIdx, 'end', Number(e.target.value))
                                  }
                                  className="w-full rounded-lg border border-white/15 bg-[#111115] text-white px-2.5 py-1.5 text-xs font-mono tabular-nums focus:border-[#3B82F6] focus:outline-none"
                                />
                              </div>
                            </div>

                            {/* Quick formatting toggles */}
                            <div className="grid grid-cols-3 gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateWordStyle(seg.id, wordIdx, {
                                    uppercase: ws.uppercase === true ? false : true,
                                  })
                                }
                                className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                  ws.uppercase === true
                                    ? 'border-[#3B82F6] bg-[#0B1224] text-[#93C5FD]'
                                    : 'border-white/10 bg-[#111115] text-[#A1A1AA] hover:text-white'
                                }`}
                              >
                                <Type className="w-3.5 h-3.5" />
                                {ws.uppercase === true ? 'CAPS' : ws.uppercase === false ? 'lower' : 'Case'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateWordStyle(seg.id, wordIdx, {
                                    italic: !ws.italic,
                                  })
                                }
                                className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                  ws.italic
                                    ? 'border-[#3B82F6] bg-[#0B1224] text-[#93C5FD]'
                                    : 'border-white/10 bg-[#111115] text-[#A1A1AA] hover:text-white'
                                }`}
                              >
                                <Italic className="w-3.5 h-3.5" />
                                Italic
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateWordStyle(seg.id, wordIdx, {
                                    hidden: !ws.hidden,
                                  })
                                }
                                className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                  ws.hidden
                                    ? 'border-[#EF4444]/60 bg-[#2B0F12] text-[#FCA5A5]'
                                    : 'border-white/10 bg-[#111115] text-[#A1A1AA] hover:text-white'
                                }`}
                              >
                                {ws.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                {ws.hidden ? 'Hidden' : 'Visible'}
                              </button>
                            </div>
                          </div>

                          {/* Position nudge, Scale, Rotation */}
                          <div className="space-y-3 pt-4 border-t border-white/10">
                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <div className="flex items-center justify-between text-[11px] mb-1">
                                  <span className="text-[#9CA3AF]">Offset X</span>
                                  <span className="font-mono text-[#D4D4D8] tabular-nums">
                                    {ws.offsetX || 0}px
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  aria-label="Word horizontal offset"
                                  min={-60}
                                  max={60}
                                  value={ws.offsetX || 0}
                                  onChange={(e) =>
                                    updateWordStyle(seg.id, wordIdx, {
                                      offsetX: Number(e.target.value) || undefined,
                                    })
                                  }
                                  className="w-full accent-[#3B82F6] cursor-pointer"
                                />
                              </div>
                              <div>
                                <div className="flex items-center justify-between text-[11px] mb-1">
                                  <span className="text-[#9CA3AF]">Offset Y</span>
                                  <span className="font-mono text-[#D4D4D8] tabular-nums">
                                    {ws.offsetY || 0}px
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  aria-label="Word vertical offset"
                                  min={-60}
                                  max={60}
                                  value={ws.offsetY || 0}
                                  onChange={(e) =>
                                    updateWordStyle(seg.id, wordIdx, {
                                      offsetY: Number(e.target.value) || undefined,
                                    })
                                  }
                                  className="w-full accent-[#3B82F6] cursor-pointer"
                                />
                              </div>
                            </div>

                            <div>
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="font-semibold text-[#D4D4D8]">Word scale</span>
                                <span className="font-mono text-[#9CA3AF] tabular-nums">
                                  {Math.round((ws.scale ?? 1) * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                aria-label="Word scale"
                                min={0.6}
                                max={2.2}
                                step={0.05}
                                value={ws.scale ?? 1}
                                onChange={(e) =>
                                  updateWordStyle(seg.id, wordIdx, {
                                    scale: Number(e.target.value),
                                  })
                                }
                                className="w-full accent-[#3B82F6] cursor-pointer"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between text-xs mb-1.5">
                                <span className="font-semibold text-[#D4D4D8]">Word rotation</span>
                                <span className="font-mono text-[#9CA3AF] tabular-nums">
                                  {ws.rotation || 0}°
                                </span>
                              </div>
                              <input
                                type="range"
                                aria-label="Word rotation"
                                min={-45}
                                max={45}
                                step={1}
                                value={ws.rotation || 0}
                                onChange={(e) =>
                                  updateWordStyle(seg.id, wordIdx, {
                                    rotation: Number(e.target.value) || undefined,
                                  })
                                }
                                className="w-full accent-[#3B82F6] cursor-pointer"
                              />
                            </div>
                          </div>

                          {/* Color & Highlight Box */}
                          <div className="space-y-3 pt-4 border-t border-white/10">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#D4D4D8]">Word color</span>
                              {ws.color && (
                                <button
                                  type="button"
                                  onClick={() => updateWordStyle(seg.id, wordIdx, { color: undefined })}
                                  className="text-[11px] text-[#9CA3AF] hover:text-white cursor-pointer"
                                >
                                  Auto
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {['#FACC15', '#38BDF8', '#4ADE80', '#FB7185', '#FFFFFF', '#0E1015'].map((col) => (
                                <button
                                  key={col}
                                  type="button"
                                  aria-label={`Word color ${col}`}
                                  onClick={() => updateWordStyle(seg.id, wordIdx, { color: col })}
                                  className={`w-6 h-6 rounded-full border cursor-pointer ${
                                    (ws.color || '').toLowerCase() === col.toLowerCase()
                                      ? 'ring-2 ring-offset-1 ring-offset-[#09090B] ring-[#3B82F6] border-white'
                                      : 'border-white/25'
                                  }`}
                                  style={{ backgroundColor: col }}
                                />
                              ))}
                              <input
                                type="color"
                                aria-label="Custom word color"
                                value={ws.color || activeProject.style.highlightColor}
                                onChange={(e) =>
                                  updateWordStyle(seg.id, wordIdx, { color: e.target.value })
                                }
                                className="w-6 h-6 rounded border border-white/25 bg-transparent cursor-pointer p-0"
                              />
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2">
                              <span className="text-xs font-semibold text-[#D4D4D8]">Highlight box</span>
                              {ws.bgColor && (
                                <button
                                  type="button"
                                  onClick={() => updateWordStyle(seg.id, wordIdx, { bgColor: undefined })}
                                  className="text-[11px] text-[#9CA3AF] hover:text-white cursor-pointer"
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {['#2563EB', '#FACC15', '#EF4444', '#10B981', '#EC4899', '#000000'].map((col) => (
                                <button
                                  key={col}
                                  type="button"
                                  aria-label={`Word background ${col}`}
                                  onClick={() => updateWordStyle(seg.id, wordIdx, { bgColor: col })}
                                  className={`w-6 h-6 rounded-md border cursor-pointer ${
                                    (ws.bgColor || '').toLowerCase() === col.toLowerCase()
                                      ? 'ring-2 ring-offset-1 ring-offset-[#09090B] ring-[#3B82F6] border-white'
                                      : 'border-white/25'
                                  }`}
                                  style={{ backgroundColor: col }}
                                />
                              ))}
                              <input
                                type="color"
                                aria-label="Custom word highlight box color"
                                value={ws.bgColor || '#2563EB'}
                                onChange={(e) =>
                                  updateWordStyle(seg.id, wordIdx, { bgColor: e.target.value })
                                }
                                className="w-6 h-6 rounded border border-white/25 bg-transparent cursor-pointer p-0"
                              />
                            </div>
                          </div>

                          {/* Word animation override */}
                          <div className="space-y-2 pt-4 border-t border-white/10">
                            <label className="text-xs font-semibold text-[#D4D4D8] block">
                              Word animation
                            </label>
                            <select
                              value={ws.animation || 'default'}
                              onChange={(e) => {
                                const val = e.target.value as WordAnimationId;
                                updateWordStyle(seg.id, wordIdx, {
                                  animation: val === 'default' ? undefined : val,
                                });
                              }}
                              className="w-full rounded-lg border border-white/15 px-3 py-2 text-sm bg-[#111115] text-white focus:border-[#3B82F6] focus:outline-none"
                            >
                              <option value="default">Inherit line animation</option>
                              <option value="pop">Pop Bounce</option>
                              <option value="slam">Impact Slam</option>
                              <option value="slide">Slide Up</option>
                              <option value="box">Box Pop</option>
                              <option value="wave">Wave Jump</option>
                              <option value="flip">3D Flip</option>
                              <option value="marker">Marker Wipe</option>
                              <option value="glitch">RGB Glitch</option>
                              <option value="neon">Neon Glow</option>
                              <option value="none">Static (no animation)</option>
                            </select>

                            <div className="pt-2 flex gap-2">
                              <button
                                type="button"
                                onClick={() => applyWordStyleToSegment(seg.id, word.style)}
                                className="flex-1 py-2 px-3 rounded-lg border border-white/15 bg-[#111115] hover:bg-white/10 text-xs font-semibold text-white cursor-pointer transition-colors"
                              >
                                Apply to line
                              </button>
                              <button
                                type="button"
                                onClick={() => resetWordStyle(seg.id, wordIdx)}
                                className="py-2 px-3 rounded-lg border border-white/15 bg-[#111115] hover:bg-white/10 text-xs font-semibold text-[#FCA5A5] cursor-pointer transition-colors"
                              >
                                Reset
                              </button>
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {styleScope === 'all' && (
                  <>

                {/* POSITION */}
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-[#D4D4D8] block">
                    Position
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141418] border border-white/10 rounded-lg">
                    {(['top', 'center', 'bottom'] as CaptionPosition[]).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => updateStyle({ position: pos, offsetY: 0 })}
                        className={`py-1.5 text-xs font-semibold capitalize rounded-md transition-colors cursor-pointer ${
                          activeProject.style.position === pos
                            ? 'bg-white text-black shadow-sm'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-[#9CA3AF]">Horizontal (X)</span>
                        <span className="font-mono text-[#D4D4D8] tabular-nums">
                          {activeProject.style.offsetX || 0}%
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Horizontal position"
                        min={-40}
                        max={40}
                        value={activeProject.style.offsetX || 0}
                        onChange={(e) => updateStyle({ offsetX: Number(e.target.value) })}
                        className="w-full accent-[#3B82F6] cursor-pointer"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-[#9CA3AF]">Vertical (Y)</span>
                        <span className="font-mono text-[#D4D4D8] tabular-nums">
                          {activeProject.style.offsetY || 0}%
                        </span>
                      </div>
                      <input
                        type="range"
                        aria-label="Vertical position"
                        min={-40}
                        max={40}
                        value={activeProject.style.offsetY || 0}
                        onChange={(e) => updateStyle({ offsetY: Number(e.target.value) })}
                        className="w-full accent-[#3B82F6] cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                {/* SCALE & ROTATION */}
                <div className="space-y-3 pt-4 border-t border-white/10">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-[#D4D4D8]">Scale</span>
                      <span className="font-mono text-[#9CA3AF] tabular-nums">
                        {Math.round((activeProject.style.scale ?? 1) * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Caption scale"
                      min={0.6}
                      max={1.8}
                      step={0.05}
                      value={activeProject.style.scale ?? 1}
                      onChange={(e) => updateStyle({ scale: Number(e.target.value) })}
                      className="w-full accent-[#3B82F6] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-[#D4D4D8]">Rotation</span>
                      <span className="font-mono text-[#9CA3AF] tabular-nums">
                        {activeProject.style.rotation || 0}°
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Caption rotation"
                      min={-30}
                      max={30}
                      step={1}
                      value={activeProject.style.rotation || 0}
                      onChange={(e) => updateStyle({ rotation: Number(e.target.value) })}
                      className="w-full accent-[#3B82F6] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-[#D4D4D8]">Font size</span>
                      <span className="font-mono text-[#9CA3AF] tabular-nums">
                        {activeProject.style.fontSize}px
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Font size"
                      min={18}
                      max={44}
                      value={activeProject.style.fontSize}
                      onChange={(e) => updateStyle({ fontSize: Number(e.target.value) })}
                      className="w-full accent-[#3B82F6] cursor-pointer"
                    />
                  </div>
                </div>

                {/* ALIGNMENT */}
                <div className="space-y-2.5 pt-4 border-t border-white/10">
                  <label className="text-xs font-semibold text-[#D4D4D8] block">
                    Alignment
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141418] border border-white/10 rounded-lg">
                    {(
                      [
                        { id: 'left', label: 'Left', Icon: AlignLeft },
                        { id: 'center', label: 'Center', Icon: AlignCenter },
                        { id: 'right', label: 'Right', Icon: AlignRight },
                      ] as { id: TextAlignment; label: string; Icon: typeof AlignLeft }[]
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updateStyle({ textAlign: id })}
                        className={`py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                          (activeProject.style.textAlign || 'center') === id
                            ? 'bg-white text-black shadow-sm'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center justify-between text-xs pt-1 cursor-pointer">
                    <span className="text-[#D4D4D8] font-medium">Uppercase letters</span>
                    <input
                      type="checkbox"
                      checked={activeProject.style.uppercase}
                      onChange={(e) => updateStyle({ uppercase: e.target.checked })}
                      className="accent-[#3B82F6] w-4 h-4 cursor-pointer"
                    />
                  </label>
                </div>

                {/* COLOR */}
                <div className="space-y-3 pt-4 border-t border-white/10">
                  <label className="text-xs font-semibold text-[#D4D4D8] block">
                    Color
                  </label>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#A1A1AA]">Highlight</span>
                      <div className="flex items-center gap-1.5">
                        {['#FACC15', '#38BDF8', '#4ADE80', '#FB7185', '#FFFFFF'].map((col) => (
                          <button
                            key={col}
                            type="button"
                            aria-label={`Highlight color ${col}`}
                            onClick={() => updateStyle({ highlightColor: col })}
                            className={`w-5 h-5 rounded-full border cursor-pointer ${
                              activeProject.style.highlightColor.toLowerCase() === col.toLowerCase()
                                ? 'ring-2 ring-offset-1 ring-offset-[#09090B] ring-[#3B82F6] border-white'
                                : 'border-white/25'
                            }`}
                            style={{ backgroundColor: col }}
                          />
                        ))}
                        <input
                          type="color"
                          aria-label="Custom highlight color"
                          value={activeProject.style.highlightColor}
                          onChange={(e) => updateStyle({ highlightColor: e.target.value })}
                          className="w-6 h-6 rounded border border-white/25 bg-transparent cursor-pointer p-0"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[#A1A1AA]">Text</span>
                      <div className="flex items-center gap-1.5">
                        {['#FFFFFF', '#FEF08A', '#CBD5E1', '#0E1015'].map((col) => (
                          <button
                            key={col}
                            type="button"
                            aria-label={`Text color ${col}`}
                            onClick={() => updateStyle({ textColor: col })}
                            className={`w-5 h-5 rounded-full border cursor-pointer ${
                              activeProject.style.textColor.toLowerCase() === col.toLowerCase()
                                ? 'ring-2 ring-offset-1 ring-offset-[#09090B] ring-[#3B82F6] border-white'
                                : 'border-white/25'
                            }`}
                            style={{ backgroundColor: col }}
                          />
                        ))}
                        <input
                          type="color"
                          aria-label="Custom text color"
                          value={activeProject.style.textColor}
                          onChange={(e) => updateStyle({ textColor: e.target.value })}
                          className="w-6 h-6 rounded border border-white/25 bg-transparent cursor-pointer p-0"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* ANIMATION */}
                <div className="space-y-3 pt-4 border-t border-white/10">
                  <label className="text-xs font-semibold text-[#D4D4D8] block">
                    Animation style
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {STYLE_PRESETS.map((preset) => {
                      const active = activeProject.style.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => updateStyle({ ...preset.defaults, presetId: preset.id })}
                          className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#3B82F6] bg-[#0B1224] text-[#93C5FD]'
                              : 'border-white/10 bg-[#111115] text-white hover:border-white/25'
                          }`}
                        >
                          <div className="text-[11px] font-semibold truncate">{preset.name}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <span className="text-[11px] text-[#9CA3AF] block mb-1.5">Animation speed</span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141418] border border-white/10 rounded-lg">
                      {(
                        [
                          { id: 'subtle', label: 'Subtle' },
                          { id: 'dynamic', label: 'Dynamic' },
                          { id: 'energetic', label: 'Energetic' },
                        ] as const
                      ).map((lvl) => (
                        <button
                          key={lvl.id}
                          type="button"
                          onClick={() => updateStyle({ animationIntensity: lvl.id })}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            (activeProject.style.animationIntensity || 'dynamic') === lvl.id
                              ? 'bg-white text-black shadow-sm'
                              : 'text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {lvl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] text-[#9CA3AF] block mb-1.5">Words on screen</span>
                    <div className="grid grid-cols-5 gap-1 p-1 bg-[#141418] border border-white/10 rounded-lg">
                      {(
                        [
                          { value: 1, label: '1' },
                          { value: 2, label: '2' },
                          { value: 3, label: '3' },
                          { value: 4, label: '4' },
                          { value: 0, label: 'Full' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() =>
                            updateStyle({
                              wordsPerChunk: opt.value,
                              maxWordsPerLine: opt.value === 0 ? 5 : Math.min(3, opt.value),
                            })
                          }
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                            (activeProject.style.wordsPerChunk ?? 3) === opt.value
                              ? 'bg-white text-black shadow-sm'
                              : 'text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* CANVAS & BACKGROUND */}
                <div className="space-y-3 pt-4 border-t border-white/10">
                  <label className="text-xs font-semibold text-[#D4D4D8] block">
                    Background screen
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141418] border border-white/10 rounded-lg">
                    {(
                      [
                        { id: 'media', label: 'Video' },
                        { id: 'black', label: 'Black' },
                        { id: 'green', label: 'Green' },
                      ] as { id: CanvasBackgroundMode; label: string }[]
                    ).map((bg) => {
                      const active = (activeProject.style.backgroundMode || 'media') === bg.id;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() => updateStyle({ backgroundMode: bg.id })}
                          className={`py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                            active
                              ? bg.id === 'green'
                                ? 'bg-[#00B140] text-black shadow-sm'
                                : bg.id === 'black'
                                  ? 'bg-black text-white border border-white/30'
                                  : 'bg-white text-black shadow-sm'
                              : 'text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {bg.id !== 'media' && (
                            <span
                              className={`w-2.5 h-2.5 rounded-full border border-white/50 ${
                                bg.id === 'green' ? 'bg-[#00B140]' : 'bg-black'
                              }`}
                            />
                          )}
                          {bg.label}
                        </button>
                      );
                    })}
                  </div>
                  {(activeProject.style.backgroundMode === 'black' ||
                    activeProject.style.backgroundMode === 'green') && (
                    <p className="text-[11px] text-[#9CA3AF]">
                      {activeProject.style.backgroundMode === 'green'
                        ? 'Exports on pure #00B140 chroma green for CapCut, Premiere & Resolve.'
                        : 'Exports on pure #000000 black for Screen / Add blend mode overlays.'}
                    </p>
                  )}

                  <label className="text-xs font-semibold text-[#D4D4D8] block pt-1">
                    Aspect ratio
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#141418] border border-white/10 rounded-lg">
                    {(['9:16', '1:1', '16:9'] as AspectRatioId[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => updateStyle({ aspectRatio: ratio })}
                        className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          activeProject.style.aspectRatio === ratio
                            ? 'bg-white text-black shadow-sm'
                            : 'text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {ratio}
                      </button>
                    ))}
                  </div>

                  <label className="flex items-center justify-between text-xs pt-1 cursor-pointer">
                    <span className="text-[#D4D4D8] font-medium">Reels / Shorts safe-zone guide</span>
                    <input
                      type="checkbox"
                      checked={activeProject.style.showSafeZones}
                      onChange={(e) => updateStyle({ showSafeZones: e.target.checked })}
                      className="accent-[#3B82F6] w-4 h-4 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="pt-4 border-t border-white/10 space-y-2.5">
                  <label className="text-xs font-semibold text-[#D4D4D8] block">
                    Motion overlay
                  </label>
                  <select
                    value={activeProject.style.motionOverlay}
                    onChange={(e) =>
                      updateStyle({ motionOverlay: e.target.value as MotionOverlayId })
                    }
                    className="w-full rounded-lg border border-white/15 px-3 py-2 text-sm bg-[#111115] text-white focus:border-[#3B82F6] focus:outline-none"
                  >
                    <option value="none">None</option>
                    <option value="search_bar">Search bar popup</option>
                    <option value="counter">Animated view counter</option>
                    <option value="notification">Comment notification alert</option>
                  </select>
                  {activeProject.style.motionOverlay !== 'none' &&
                    activeProject.style.motionOverlay !== 'counter' && (
                      <input
                        type="text"
                        value={activeProject.style.overlayText}
                        onChange={(e) => updateStyle({ overlayText: e.target.value })}
                        placeholder="Overlay text..."
                        className="w-full rounded-lg border border-white/15 bg-[#111115] text-white placeholder-[#71717A] px-3 py-2 text-sm focus:border-[#3B82F6] focus:outline-none"
                      />
                    )}
                </div>
                  </>
                )}
              </div>
            )}

            {/* IMPORT TAB */}
            {activeTab === 'import' && (
              <div className="space-y-5">
                <div>
                  <label className="text-xs font-semibold text-[#D4D4D8] block mb-2">
                    Target caption dialect
                  </label>
                  <select
                    value={selectedDialect}
                    onChange={(e) => setSelectedDialect(e.target.value as DialectId)}
                    className="w-full rounded-lg border border-white/15 px-3 py-2 text-sm bg-[#111115] text-white focus:border-[#3B82F6] focus:outline-none"
                  >
                    {DIALECTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.languages})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp3,audio/wav,audio/m4a,audio/webm"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadFile(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleUploadFile(f);
                    }}
                    className="w-full rounded-xl border-2 border-dashed border-white/20 hover:border-[#3B82F6] bg-[#111115] hover:bg-[#0B1224] p-6 text-center transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-6 h-6 text-[#60A5FA] mx-auto mb-2" />
                    <div className="text-sm font-semibold text-white">
                      Upload video or audio clip
                    </div>
                    <div className="text-xs text-[#9CA3AF] mt-1">
                      MP4, MOV, WebM, MP3, WAV · Up to 350 MB
                    </div>
                  </button>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#111115] p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-white">Record voice directly</div>
                    <div className="text-xs text-[#9CA3AF] mt-0.5">
                      {isRecording
                        ? `Recording · ${formatTimeShort(recordingSeconds)}`
                        : 'Speak Tanglish and auto-transcribe'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleToggleRecording}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isRecording
                        ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                        : 'bg-white hover:bg-[#E4E4E7] text-black'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        Record
                      </>
                    )}
                  </button>
                </div>

                <div className="pt-4 border-t border-white/10 space-y-2.5">
                  <label className="text-xs font-semibold text-[#D4D4D8] block">
                    Or paste Tamil / Tanglish / English script
                  </label>
                  <textarea
                    rows={4}
                    value={scriptDraft}
                    onChange={(e) => setScriptDraft(e.target.value)}
                    placeholder="e.g. வணக்கம் நண்பர்களே! இன்னைக்கு நம்ம ஒரு சூப்பர் பட்ஜெட் கேமரா ரிவ்யூ பார்க்க போறோம்..."
                    className="w-full rounded-lg border border-white/15 bg-[#111115] text-white placeholder-[#71717A] p-3 text-sm leading-relaxed focus:border-[#3B82F6] focus:outline-none resize-none"
                  />
                  <button
                    type="button"
                    disabled={isProcessing || !scriptDraft.trim()}
                    onClick={handleConvertScript}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Generate Timed Captions
                  </button>
                </div>

                {isProcessing && (
                  <div className="rounded-xl bg-[#0B1224] border border-[#2563EB]/50 p-3.5 flex items-center gap-3 text-xs text-[#93C5FD]">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{processingMessage || 'Processing...'}</span>
                  </div>
                )}
              </div>
            )}

            {/* PROJECTS TAB */}
            {activeTab === 'projects' && (
              <div className="space-y-3">
                <div className="text-xs font-medium text-[#9CA3AF] pb-2 border-b border-white/10">
                  {savedProjects.length} saved · {SAMPLE_PROJECTS.length} sample reels
                </div>
                {allProjects.map((proj) => {
                  const active = proj.id === activeProject.id;
                  return (
                    <div
                      key={proj.id}
                      className={`rounded-xl border p-2.5 flex items-center gap-3 transition-colors ${
                        active
                          ? 'border-[#3B82F6] bg-[#0B1224]'
                          : 'border-white/10 bg-[#111115] hover:border-white/25'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveProject(proj);
                          setCurrentTime(0);
                          setIsPlaying(false);
                        }}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <img
                          src={proj.posterUrl}
                          alt={proj.title}
                          referrerPolicy="no-referrer"
                          className="w-11 h-14 rounded-lg object-cover object-top shrink-0 bg-[#18181B]"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {proj.title}
                          </div>
                          <div className="text-xs text-[#9CA3AF] mt-0.5 tabular-nums">
                            {proj.isSample ? 'Sample' : 'Saved'} · {formatTimeShort(proj.durationSeconds)} · {proj.segments.length} lines
                          </div>
                        </div>
                      </button>
                      {!proj.isSample && (
                        <button
                          type="button"
                          aria-label="Delete project"
                          onClick={() => {
                            setSavedProjects((list) => list.filter((p) => p.id !== proj.id));
                            if (activeProject.id === proj.id) {
                              setActiveProject(SAMPLE_PROJECTS[0]);
                            }
                          }}
                          className="p-1.5 text-[#71717A] hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>

        {/* Center Video Preview Canvas */}
        <section className="flex flex-col min-h-0 bg-black">
          <div className="flex-1 min-h-0 flex items-center justify-center p-4 lg:p-6 overflow-hidden">
            <div
              className={`relative ${canvasFrameClass} rounded-2xl border border-white/10 shadow-2xl overflow-hidden flex items-center justify-center transition-colors duration-200`}
              style={{
                backgroundColor:
                  activeProject.style.backgroundMode === 'green'
                    ? '#00B140'
                    : activeProject.style.backgroundMode === 'black'
                      ? '#000000'
                      : '#09090B',
              }}
            >
              {activeProject.mediaType === 'video' && activeProject.mediaUrl ? (
                <video
                  ref={videoRef}
                  src={activeProject.mediaUrl}
                  playsInline
                  muted={isMuted}
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      persistActiveUpdate((prev) => ({ ...prev, durationSeconds: dur }));
                    }
                  }}
                  className={`w-full h-full object-cover ${
                    activeProject.style.backgroundMode === 'green' ||
                    activeProject.style.backgroundMode === 'black'
                      ? 'opacity-0 pointer-events-none'
                      : ''
                  }`}
                />
              ) : (
                <>
                  {(activeProject.style.backgroundMode || 'media') === 'media' && (
                    <img
                      src={activeProject.posterUrl}
                      alt={activeProject.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                  )}
                  {activeProject.mediaType === 'audio' && activeProject.mediaUrl && (
                    <audio
                      ref={audioRef}
                      src={activeProject.mediaUrl}
                      muted={isMuted}
                      className="hidden"
                    />
                  )}
                </>
              )}

              {(activeProject.style.backgroundMode || 'media') === 'media' && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15 pointer-events-none" />
              )}

              <CaptionRenderer
                segment={activeSegment}
                currentTime={currentTime}
                style={activeProject.style}
                selectedWordIdx={previewSelectedWordIdx}
                onWordClick={
                  activeSegment && activeProject.style.scriptMode === 'tanglish'
                    ? (globalWordIdx) => selectWordForEdit(activeSegment.id, globalWordIdx, true)
                    : undefined
                }
              />

              {isProcessing && (
                <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-3 px-6 text-center">
                  <Loader2 className="w-7 h-7 animate-spin text-[#60A5FA]" />
                  <div className="text-sm font-semibold">{processingMessage}</div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Timeline & Transport Controls */}
          <div className="shrink-0 bg-[#09090B] border-t border-white/10 px-4 py-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Skip back 3 seconds"
                  onClick={() => seekTo(currentTime - 3)}
                  className="p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  onClick={() => setIsPlaying((p) => !p)}
                  className="w-9 h-9 rounded-lg bg-white hover:bg-[#E4E4E7] text-black flex items-center justify-center cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  aria-label="Skip forward 3 seconds"
                  onClick={() => seekTo(currentTime + 3)}
                  className="p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <span className="ml-2 font-mono text-xs text-[#D4D4D8] tabular-nums">
                  {formatTimeShort(currentTime)} / {formatTimeShort(activeProject.durationSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const speeds = [0.75, 1, 1.25, 1.5];
                    const next = speeds[(speeds.indexOf(playbackRate) + 1) % speeds.length];
                    setPlaybackRate(next);
                  }}
                  className="px-2.5 py-1 rounded-md border border-white/15 bg-[#111115] text-xs font-mono font-medium text-[#E4E4E7] hover:bg-white/10 tabular-nums cursor-pointer"
                >
                  {playbackRate}x
                </button>
                <button
                  type="button"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                  onClick={() => setIsMuted((m) => !m)}
                  className="p-2 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Visual Segment Timeline Track */}
            <div className="relative h-12 rounded-lg bg-[#111115] border border-white/10 overflow-hidden">
              {activeProject.segments.map((seg) => {
                const dur = Math.max(1, activeProject.durationSeconds);
                const leftPct = (seg.start / dur) * 100;
                const widthPct = Math.max(2, ((seg.end - seg.start) / dur) * 100);
                const active = currentTime >= seg.start && currentTime <= seg.end;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => seekTo(seg.start + 0.05)}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    className={`absolute top-1.5 bottom-1.5 rounded-md px-2 text-[11px] font-medium truncate text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white border-[#3B82F6]'
                        : 'bg-[#1D1D24] text-[#D4D4D8] border-white/10 hover:border-[#3B82F6]'
                    }`}
                  >
                    {seg.tanglish}
                  </button>
                );
              })}

              {/* Playhead */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white"
                style={{
                  left: `${Math.min(
                    100,
                    (currentTime / Math.max(1, activeProject.durationSeconds)) * 100,
                  )}%`,
                }}
              />

              <input
                type="range"
                aria-label="Timeline playhead"
                min={0}
                max={Math.max(1, activeProject.durationSeconds)}
                step={0.05}
                value={currentTime}
                onChange={(e) => seekTo(Number(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
