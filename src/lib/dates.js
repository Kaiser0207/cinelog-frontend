// Every date in the API is a 'YYYY-MM-DD' string in Asia/Taipei. Slice it; never hand it
// to `new Date()`, which reads it as UTC midnight and shifts the day west of Greenwich.

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseDay(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date || '');
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

// '2026-07-12' -> '2026-07'
export function monthKey(date) {
  return /^\d{4}-\d{2}/.test(date || '') ? date.slice(0, 7) : '';
}

// '2026-10-08' -> '10 月 8 日' / 'Oct 8'; with { year: true } -> '2026 年 10 月 8 日' / 'Oct 8, 2026'
export function formatDay(date, lang = 'zh', { year = false } = {}) {
  const day = parseDay(date);
  if (!day) return '';
  if (lang === 'en') {
    const text = `${EN_MONTHS[day.m - 1]} ${day.d}`;
    return year ? `${text}, ${day.y}` : text;
  }
  const text = `${day.m} 月 ${day.d} 日`;
  return year ? `${day.y} 年 ${text}` : text;
}

// Today's date in Taipei (UTC+8, no daylight saving), whatever the device's zone is.
export function taipeiToday(now = new Date()) {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// shiftMonth('2026-12', 1) -> '2027-01'
export function shiftMonth(ym, delta) {
  const match = /^(\d{4})-(\d{2})$/.exec(ym || '');
  if (!match) return '';
  const index = Number(match[1]) * 12 + (Number(match[2]) - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}
