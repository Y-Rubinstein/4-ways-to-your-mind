// Web Worker שמריץ את הקוד של המשתמש בבידוד (PLAN שלב 1, כלל engine: חריג ל-DOM).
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

// הגנה נוספת מעבר ל-rules.ts: מנתקים גישה לרשת ולטעינת קוד לפני שקוד המשתמש רץ.
for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'postMessage']) {
  try {
    Object.defineProperty(scope, name, { value: undefined, configurable: false, writable: false });
  } catch {
    // מאפיין שאי אפשר להגדיר מחדש — rules.ts חוסם אותו ממילא
  }
}

scope.onmessage = (event) => {
  const { id, code, inputs } = event.data;
  reply({ id, result: executeSync(code, inputs) });
};
