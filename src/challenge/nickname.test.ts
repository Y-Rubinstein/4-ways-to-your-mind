import { generateNickname, rerollNickname } from './nickname';

const SHAPE = /^[א-ת]+־[א-ת]+־[1-9]\d$/;

describe('החלטה 14: כינוי אקראי בלי שם אמיתי', () => {
  test('בעל חיים, צבע ומספר דו-ספרתי', () => {
    for (let i = 0; i < 50; i += 1) expect(generateNickname()).toMatch(SHAPE);
  });

  test('התאמת מין: בעל חיים נקבה מקבל צבע בנקבה', () => {
    const values = [0.76, 0, 0.5]; // יונה (נקבה, מקום 15 מתוך 20), כתום, מספר
    let i = 0;
    const nick = generateNickname(() => values[i++ % values.length]);
    expect(nick.split('־')[1]).toBe('כתומה');
  });

  test('הגרלה מחדש נותנת כינוי אחר', () => {
    for (let i = 0; i < 20; i += 1) {
      const current = generateNickname();
      expect(rerollNickname(current)).not.toBe(current);
    }
  });
});
