// קומפוננטה שנטענת בנפרד מהבאנדל הראשי, אבל מתחילה לרדת מיד כשהמודול הזה נטען.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/**
 * כמו React.lazy, עם טעינה מוקדמת: ההורדה מתחילה מיד (ברקע, בזמן מסך הפתיחה).
 * אחרי שהיא הסתיימה, ה-factory מחזיר thenable שמתממש מיד, ו-React מציג את הקומפוננטה בלי להשהות (Suspense).
 * כך גם בבדיקות, שמרנדרות באופן סינכרוני, הקומפוננטה זמינה ברגע שצריך אותה.
 */
export function preloadedLazy<P extends object>(
  load: () => Promise<ComponentType<P>>,
): LazyExoticComponent<ComponentType<P>> {
  let loaded: { default: ComponentType<P> } | null = null;
  const pending = load().then((component) => (loaded = { default: component }));
  // כשל בטעינה יוצג כשמנסים לרנדר (React.lazy זורק אותו); כאן רק לא משאירים דחייה בלי טיפול.
  pending.catch(() => undefined);
  return lazy(() => {
    const ready = loaded;
    if (ready) return { then: (resolve: (m: typeof ready) => void) => resolve(ready) } as unknown as Promise<typeof ready>;
    return pending;
  });
}
