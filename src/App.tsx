import { useState } from 'react';
import './styles/global.css';
import './App.css';
import './components/challenge.css';
import './components/profile.css';
import DesignPreview from './DesignPreview';
import { generateNickname, rerollNickname } from './challenge/nickname';
import type { ChallengeResult } from './challenge/state';
import { Challenge } from './components/Challenge';
import { EnvProvider, defaultEnv, type ChallengeEnv } from './components/env';
import { ProfileScreen } from './components/ProfileScreen';
import { Welcome } from './components/Welcome';
import { saveResult, updatePrizeChoices } from './community/client';

type Screen = { name: 'welcome' } | { name: 'challenge' } | { name: 'result'; result: ChallengeResult };

function Flow() {
  const [nickname, setNickname] = useState(() => generateNickname());
  const [screen, setScreen] = useState<Screen>({ name: 'welcome' });

  if (screen.name === 'challenge') {
    return (
      <Challenge
        nickname={nickname}
        onFinish={(result) => {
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
        onPrizeChoices={(choices) => void updatePrizeChoices(choices)} // update לפי id של השורה שנשמרה
        onRestart={() => {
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
      onStart={() => setScreen({ name: 'challenge' })}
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
