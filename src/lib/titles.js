const CJK = /[぀-ヿ㐀-鿿가-힯豈-﫿]/;
// Where a CJK title may wrap: after a colon, an interpunct, a dash or whitespace.
const BREAK_AFTER = /([：:・—\s])/;

export function hasCjk(text) {
  return CJK.test(text || '');
}

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// The big title follows the interface language.
export function displayTitle(item, lang = 'zh') {
  if (!item) return '';
  const preferred = lang === 'en' ? item.title_en : item.title_zh;
  return clean(preferred) || clean(item.title);
}

// The title in the other language, for the small line; null when there is nothing new to say.
export function secondaryTitle(item, lang = 'zh') {
  if (!item) return null;
  const main = displayTitle(item, lang);
  const candidates = lang === 'en'
    ? [item.title_zh, item.original_title, item.title]
    : [item.title_en, item.original_title, item.title];
  for (const candidate of candidates) {
    const text = clean(candidate);
    if (text && !same(text, main)) return text;
  }
  return null;
}

/**
 * Split a title into the pieces that must stay on one line. Latin titles wrap at
 * spaces on their own, so they come back whole. Written without a lookbehind:
 * older iOS Safari refuses to parse a script that contains one.
 */
export function titleSegments(text) {
  const title = clean(text);
  if (!title) return [];
  if (!hasCjk(title)) return [title];
  const segments = [];
  let current = '';
  for (const part of title.split(BREAK_AFTER)) {
    current += part;
    if (BREAK_AFTER.test(part)) {
      if (current.trim()) segments.push(current.trim());
      current = '';
    }
  }
  if (current.trim()) segments.push(current.trim());
  return segments;
}

// 'No.' as printed on a case: the catalogue number, three digits.
export function catalogNo(item) {
  const number = item?.catalog_number ?? item?.id;
  return number == null ? '' : String(number).padStart(3, '0');
}
