// The last answer of /api/library, kept on the device so the site opens on it at once
// and catches up with the server afterwards. Nothing here is private: the library is
// what every visitor is sent anyway.

const KEY = 'cinerooms_library_v1';
// Far more than the library weighs; a guard against filling the store with something odd.
const MAX_CHARS = 1500000;

/**
 * The kept answer, as { data, body }: `data` is what the server sent last time and
 * `body` its text, to tell an unchanged answer apart from a new one. null when there is
 * nothing usable (first visit, storage switched off, something else under the key).
 */
export function readKeptLibrary(storage) {
  try {
    const body = storage?.getItem(KEY);
    if (!body) return null;
    const data = JSON.parse(body);
    if (!data || !Array.isArray(data.items) || !data.items.every((item) => item && typeof item === 'object' && Number.isInteger(item.id))) return null;
    return { data, body };
  } catch {
    return null;
  }
}

/** Keep an answer for next time. Fails silently: the site works without it. */
export function keepLibrary(storage, body) {
  try {
    if (typeof body !== 'string' || body.length > MAX_CHARS) return;
    storage?.setItem(KEY, body);
  } catch {
    /* storage full or switched off */
  }
}
