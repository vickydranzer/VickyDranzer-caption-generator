# VideoCaptions.ai — Tanglish Captions Generator

A full-stack caption studio for South Asian short-form creators that generates accurate, word-level synced **Tanglish** (plus native Tamil and English) captions for Instagram Reels, YouTube Shorts, and vertical videos.

**Live App:** [https://ais-pre-ipxvrxnp74b3dyhlrx75re-757042473226.asia-southeast1.run.app](https://ais-pre-ipxvrxnp74b3dyhlrx75re-757042473226.asia-southeast1.run.app)

## Features

- **Multi-Dialect Transcription & Script Support**
  - Upload video or audio clips up to **350 MB** (`MP4`, `MOV`, `WebM`, `MP3`, `WAV`, `M4A`), record directly via microphone, or paste Tamil/Tanglish/English scripts.
  - Large videos keep full local playback quality while extracting a compact mono 16 kHz WAV audio track client-side for fast transcription.
  - Switch live between **Tanglish**, **Native Script (தமிழ்)**, and **English** translations. Supports Tanglish, Hinglish, Tenglish, Manglish, Kanglish, Roman Urdu, and Banglish.
  - One-click **Polish** endpoint cleans up Romanized spelling and readability.

- **14 Kinetic Caption Animation Presets**
  - Includes Karaoke Highlight, Impact Slam, Box Pop, Slide Up, Wave Bounce, 3D Flip, Marker Wipe, RGB Glitch, Neon Pulse, Spotlight Focus, Typewriter, Minimal, Search Popup, and Editorial Box.
  - Phrase-chunked word display (`1`, `2`, `3`, `4`, or `Full`) with smooth slide-in and fade-lift transitions.
  - Adjustable animation speed (`Subtle`, `Dynamic`, `Energetic`).

- **Global & Single-Word Text Customisation**
  - **All captions:** Position (`Top` / `Center` / `Bottom` + X/Y sliders), Scale, Rotation, Font size, Alignment (`Left` / `Center` / `Right`), Uppercase toggle, Highlight & Text color pickers, Aspect ratio (`9:16`, `1:1`, `16:9`), safe-zone guides, and motion overlays.
  - **Single word:** Click any word directly on the video preview or in the transcript to edit its exact text, timing, uppercase/italic/visibility, X/Y offset, scale, rotation, text color, highlight box color, and per-word animation override—or apply its style to the whole line.

- **Background Screen Modes**
  - Toggle between **Video**, **Black Screen (`#000000`)**, and **Green Screen (`#00B140` chroma key)** for clean editing overlays in CapCut, Premiere Pro, or DaVinci Resolve.

- **High-Quality Export**
  - **MP4 (`.mp4`):** Matches source video resolution (up to 1080p Full HD), preserves the original audio track, and encodes via FFmpeg (`libx264`, CRF 18, `yuv420p`, AAC `192k`, `faststart`) with automatic browser fallback.
  - **WebM (`.webm`), SRT (`.srt`), VTT (`.vtt`), TXT (`.txt`)**, and clipboard transcript copy.

- **Project Persistence**
  - Saved projects and caption edits persist in browser `localStorage` alongside built-in sample reels.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons
- **Backend:** Express, Node.js (`tsx`), FFmpeg (`libx264` + `aac`)
- **AI Transcription & Conversion:** Server-side `@google/genai` SDK (API key kept strictly on the server)

## Environment Variables

Copy `.env.example` to `.env` and configure:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

> Never commit `.env` or expose API keys in client-side code.

## Prerequisites

- Node.js 20+
- FFmpeg installed on the host machine (recommended for H.264/AAC `.mp4` exports; browser fallback is used if unavailable)

## Getting Started

```bash
# Install dependencies
npm install

# Start the full-stack development server (Express + Vite middleware on port 3000)
npm run dev
```

Open `http://localhost:3000` in your browser.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Express + Vite dev server on port 3000 |
| `npm run build` | Builds the production frontend bundle into `dist/` |
| `npm run start` | Runs `server.ts` in production mode |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Removes `dist` and build artifacts |

## Server API Routes

| Endpoint | Method | Purpose |
| --- | --- | --- |
| `/api/health` | `GET` | Health status, API key presence, and FFmpeg availability |
| `/api/transcribe` | `POST` | Transcribes uploaded audio/video into word-timed captions |
| `/api/convert-tanglish` | `POST` | Converts pasted scripts into timed caption lines |
| `/api/polish-tanglish` | `POST` | Polishes Tanglish spelling and pacing across caption lines |
| `/api/export-mp4` | `POST` | Streams captured video through FFmpeg and returns an H.264/AAC `.mp4` |

## Project Structure

```text
.
├── index.html
├── metadata.json
├── package.json
├── server.ts
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── assets/
    ├── components/
    │   ├── CaptionRenderer.tsx
    │   ├── LandingPage.tsx
    │   └── StudioEditor.tsx
    ├── data/
    │   └── presets.ts
    ├── types/
    │   └── captions.ts
    └── utils/
        ├── audioExtract.ts
        └── exports.ts
```

## Notes

- Uploaded video streams sent to `/api/export-mp4` are capped at **400 MB**, written to isolated temporary files under the OS temp directory, encoded without shell interpolation, and deleted automatically after streaming completes.
- Uploaded media blobs stay local in the current browser session; reloading clears temporary `blob:` media URLs while keeping saved caption transcripts and styles.
