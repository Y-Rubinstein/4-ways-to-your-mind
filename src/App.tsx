import { Suspense, useState } from 'react';
import './styles/global.css';
import './App.css';
import './components/challenge.css';
import './components/profile.css';
import { generateNickname, rerollNickname } from './challenge/nickname';
import {
  clearLastResult, clearProgress, loadLastResult, loadLastSavedRef, loadProgress, saveLastResult, saveLastSavedRef,
  type SavedProgress,
} from './challenge/progress';
import { withPrizeChoices, type ChallengeResult } from './challenge/state';
import { EnvProvider, defaultEnv, useEnv, type ChallengeEnv } from './components/env';
import { preloadedLazy } from './components/preloadedLazy';
import { ProfileScreen } from './components/ProfileScreen';
import { Welcome } from './components/Welcome';
import { saveResult, updatePrizeChoices } from './community/client';

// מסך האתגר (עם המנוע ו-acorn) נטען בנפרד מהבאנדל הראשי, ומתחיל לרדת כבר במסך הפתיחה.
const Challenge = preloadedLazy(() => import('./components/Challenge').then((m) => m.Challenge));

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
      <Suspense fallback={<div className="page" aria-busy="true" />}>
        <Challenge
          nickname={nickname}
          resume={screen.resume}
          onFinish={(result) => {
            clearProgress(storage);
            saveLastResult(storage, result);
            setOpen(null);
            // שלב 4: שורה אחת ב-Supabase; בלי מפתחות — לא קורה כלום. המזהה והסוד נשמרים במכשיר
            // עם הפרופיל, כדי שבחירת כרטיס אחרי רענון תגיע לשרת (החלטה 83).
            void saveResult(result).then((ref) => {
              if (ref) saveLastSavedRef(storage, ref);
            });
            setScreen({ name: 'result', result });
          }}
        />
      </Suspense>
    );
  }
  if (screen.name === 'result') {
    return (
      <ProfileScreen
        result={screen.result}
        onPrizeChoices={(choices) => {
          // אחרי רענון, המזהה והסוד מגיעים מהמכשיר (החלטה 83). בלעדיהם — השמירה האחרונה בביקור הזה.
          const ref = loadLastSavedRef(storage);
          saveLastResult(storage, withPrizeChoices(screen.result, choices), ref);
          void updatePrizeChoices(choices, ref);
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

/** פתיחה ← אתגר ← סיום. `env` מוזרק בבדיקות. */
export default function App({ env }: { env?: Partial<ChallengeEnv> }) {
  return (
    <EnvProvider value={{ ...defaultEnv, ...env }}>
      <Flow />
    </EnvProvider>
  );
}
