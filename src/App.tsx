import { useState } from 'react';
import { LandingPage } from './components/LandingPage';
import { StudioEditor } from './components/StudioEditor';
import type { CanvasBackgroundMode, DialectId, StylePresetId } from './types/captions';

interface StudioLaunchOptions {
  presetId?: StylePresetId;
  projectId?: string;
  dialect?: DialectId;
  openUpload?: boolean;
  backgroundMode?: CanvasBackgroundMode;
}

export default function App() {
  const [view, setView] = useState<'landing' | 'studio'>('landing');
  const [launchOptions, setLaunchOptions] = useState<StudioLaunchOptions>({});

  const openStudio = (options: StudioLaunchOptions = {}) => {
    setLaunchOptions(options);
    setView('studio');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (view === 'studio') {
    return (
      <StudioEditor
        initialPresetId={launchOptions.presetId}
        initialProjectId={launchOptions.projectId}
        initialDialect={launchOptions.dialect}
        initialOpenUpload={launchOptions.openUpload}
        initialBackgroundMode={launchOptions.backgroundMode}
        onBack={() => {
          setView('landing');
          window.scrollTo({ top: 0, behavior: 'auto' });
        }}
      />
    );
  }

  return <LandingPage onOpenStudio={openStudio} />;
}
