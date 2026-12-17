// Getting the finished picture off the page: the system share sheet where it accepts
// files, a download everywhere else, and the review's address on the clipboard.

// Whether this browser's share sheet takes an image file at all.
export function canShareFiles() {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function' || typeof File !== 'function') return false;
    return navigator.canShare({ files: [new File([''], 'probe.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function download(blob, fileName) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // The download reads the address after the click returns.
  window.setTimeout(() => URL.revokeObjectURL(href), 30000);
}

/**
 * Call it straight from the tap, with the picture already made: both the share sheet
 * and the clipboard refuse a call that does not come from the visitor's own gesture.
 *
 *   sharePicture({ blob, fileName, title, url })
 *   resolves to { result: 'shared' | 'downloaded' | 'cancelled' | 'failed', copied }
 *   (never rejects)
 */
export async function sharePicture({ blob, fileName, title, url }) {
  // Started before the sheet opens; read once the sheet has closed.
  const copying = copyText(url);
  try {
    if (canShareFiles()) {
      const file = new File([blob], fileName, { type: 'image/png' });
      try {
        await navigator.share({ files: [file], title });
        return { result: 'shared', copied: await copying };
      } catch (error) {
        // Closing the sheet is a choice, not a failure. Anything else falls back to a download.
        if (error?.name === 'AbortError') return { result: 'cancelled', copied: await copying };
      }
    }
    download(blob, fileName);
    return { result: 'downloaded', copied: await copying };
  } catch {
    return { result: 'failed', copied: await copying };
  }
}
