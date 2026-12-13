// Web Worker שמריץ את הקוד של המשתמש בבידוד (PLAN שלב 1, כלל engine: חריג ל-DOM).
// כל Worker מריץ ניתוח אחד בלבד ונעצר (runner.ts, החלטה 44).
import { executeSync } from './execute';

export interface WorkerRequest {
  id: number;
  code: string;
  inputs: number[];
}

interface WorkerScope {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope & Record<string, unknown>;
const reply = scope.postMessage.bind(scope);

// הגנה נוספת מעבר ל-rules.ts: מנתקים רשת, טעינת קוד וטיימרים לפני שקוד המשתמש רץ (החלטות 30, 44).
for (const name of [
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel',
  'postMessage', 'setTimeout', 'setInterval', 'queueMicrotask', 'requestAnimationFrame',
]) {
  try {
    Object.defineProperty(scope, name, { value: undefined, configurable: false, writable: false });
  } catch {
    // מאפיין שאי אפשר להגדיר מחדש — rules.ts חוסם אותו ממילא
  }
}

// גם אם מישהו הגיע ל-.constructor של פונקציה, הוא לא מוצא שם את בנאי Function (החלטה 44).
// execute.ts משתמש ב-Function הגלובלי ישירות, ולא דרך .constructor.
for (const sample of [function () {}, async function () {}, function* () {}, async function* () {}]) {
  try {
    Object.defineProperty(Object.getPrototypeOf(sample), 'constructor', { value: undefined, configurable: false, writable: false });
  } catch {
    // אם הדפדפן לא מאפשר — החסימה הסטטית (rules.ts) נשארת
  }
}

scope.onmessage = (event) => {
  const { id, code, inputs } = event.data;
  reply({ id, result: executeSync(code, inputs) });
};
