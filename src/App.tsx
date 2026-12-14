import { useState } from 'react';
import './styles/global.css';
import './App.css';
import './components/challenge.css';
import './components/profile.css';
import DesignPreview from './DesignPreview';
import { generateNickname, rerollNickname } from './challenge/nickname';
import {
  clearLastResult, clearProgress, loadLastResult, loadProgress, saveLastResult, type SavedProgress,
} from './challenge/progress';
import { withPrizeChoices, type ChallengeResult } from './challenge/state';
import { Challenge } from './components/Challenge';
import { EnvProvider, defaultEnv, useEnv, type ChallengeEnv } from './components/env';
import { ProfileScreen } from './components/ProfileScreen';
import { Welcome } from './components/Welcome';
import { saveResult, updatePrizeChoices } from './community/client';

type Screen =
  | { name: 'welcome' }
  | { name: 'challenge'; resume: SavedProgress | null }
  | { name: 'result'; result: ChallengeResult };

function Flow() {
  const { storage } = useEnv();
  const [nickname, setNickname] = useState(() => generateNickname());
  // החלטה 78: אתגר שלא הסתיים מוצע להמשך; פרופיל אחרון שורד רענון.
  const [open, setOpen] = useState(() => loadProgress(storage));
  const [screen, setScreen] = useState<Screen>(() => {
    const last = open ? null : loadLastResult(storage);
    return last ? { name: 'result', result: last } : { name: 'welcome' };
  });

  if (screen.name === 'challenge') {
    return (
      <Challenge
        nickname={nickname}
        resume={screen.resume}
        onFinish={(result) => {
          clearProgress(storage);
          saveLastResult(storage, result);
          setOpen(null);
          void saveResult(result); // שלב 4: שורה אחת ב-Supabase; בלי מפתחות — לא קורה כלום.
          setScreen({ name: 'result', result });
        }}
      />
    );
  }
  if (screen.name === 'result') {
    return (
      <ProfileScreen
        result={screen.result}
        onPrizeChoices={(choices) => {
          saveLastResult(storage, withPrizeChoices(screen.result, choices));
          void updatePrizeChoices(choices); // update לפי id של השורה שנשמרה
        }}
        onRestart={() => {
          clearLastResult(storage);
          setNickname(generateNickname());
          setScreen({ name: 'welcome' });
        }}
      />
    );
  }
  return (
    <Welcome
      nickname={nickname}
      onReroll={() => setNickname((n) => rerollNickname(n))}
      onStart={() => {
        clearProgress(storage);
        clearLastResult(storage);
        setOpen(null);
        setScreen({ name: 'challenge', resume: null });
      }}
      resume={open && {
        onContinue: () => setScreen({ name: 'challenge', resume: open }),
        onDiscard: () => {
          clearProgress(storage);
          setOpen(null);
        },
      }}
    />
  );
}

/** פתיחה ← אתגר ← סיום. `?design` מציג את תצוגת העיצוב. `env` מוזרק בבדיקות. */
export default function App({ env }: { env?: Partial<ChallengeEnv> }) {
  if (new URLSearchParams(window.location.search).has('design')) return <DesignPreview />;
  return (
    <EnvProvider value={{ ...defaultEnv, ...env }}>
      <Flow />
    </EnvProvider>
  );
}
