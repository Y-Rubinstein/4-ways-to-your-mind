// שעון פעיל (החלטה 76): סופר רק זמן שבו הכרטיסייה גלויה. בלי React ובלי document.
// מקבל שעון קיר (`now`) ומצב נראות התחלתי; את שינויי הנראות מדווחים לו מבחוץ.

export interface ActiveClock {
  /** זמן פעיל מצטבר, באלפיות שנייה. */
  active(): number;
  /** האם הכרטיסייה גלויה עכשיו, לפי הדיווח האחרון. */
  visible(): boolean;
  /**
   * מדווח על מצב נראות. במעבר מוסתר ← גלוי מחזיר כמה זמן (שעון קיר) הכרטיסייה הייתה ברקע.
   * בכל מקרה אחר מחזיר null.
   */
  setVisible(visible: boolean): number | null;
}

/**
 * @param now שעון קיר.
 * @param visible מצב הנראות ברגע היצירה.
 * @param activeAtStart זמן פעיל שכבר נצבר (בהמשך אתגר שמור).
 */
export function createActiveClock(now: () => number, visible: boolean, activeAtStart = 0): ActiveClock {
  let base = activeAtStart;
  let since = now();
  let isVisible = visible;
  return {
    active: () => (isVisible ? base + Math.max(0, now() - since) : base),
    visible: () => isVisible,
    setVisible(next) {
      if (next === isVisible) return null;
      const t = now();
      const span = Math.max(0, t - since);
      since = t;
      isVisible = next;
      if (!next) {
        base += span;
        return null;
      }
      return span;
    },
  };
}
