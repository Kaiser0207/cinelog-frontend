import { useCallback, useEffect, useRef, useState } from 'react';
import { apiSend } from '../../api/client.js';
import { draftKey, draftPayload, isDirty, localDraftKey } from './editModel.js';

// How long the typing has to stop before the draft goes to the server.
const QUIET_MS = 2000;

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The draft kept on this device, or null. */
export function readLocalDraft(reviewId) {
  try {
    return JSON.parse(storage()?.getItem(localDraftKey(reviewId)) || 'null');
  } catch {
    return null;
  }
}

export function clearLocalDraft(reviewId) {
  try {
    storage()?.removeItem(localDraftKey(reviewId));
  } catch {
    /* private mode: there was nothing to clear */
  }
}

function writeLocalDraft(reviewId, payload) {
  try {
    storage()?.setItem(localDraftKey(reviewId), JSON.stringify(payload));
  } catch {
    /* full or blocked: the server copy is the one that counts */
  }
}

/** Drops the server's copy; a failure only means it is offered again next time. */
export function deleteServerDraft(reviewId) {
  return apiSend('DELETE', `/api/drafts/${draftKey(reviewId)}`, undefined, { invalidate: false }).catch(() => null);
}

/**
 * Keeps a draft of the form while it differs from the stored review: on this device at
 * once, on the server once the typing has stopped for two seconds.
 *
 *   const draft = useDraft(reviewId, base, { onServer: true, resumed: true });
 *   draft.track(nextForm)      call with every change
 *   draft.status               'clean' | 'dirty' | 'saving' | 'saved' | 'local'
 *   draft.stop()               after a save or a delete: nothing more is written
 */
export function useDraft(reviewId, base, { onServer = false, resumed = false } = {}) {
  const [state, setState] = useState({ status: resumed ? 'saved' : 'clean', savedAt: '' });
  const timer = useRef(0);
  const pending = useRef(null);
  const serverHas = useRef(onServer);
  const stopped = useRef(false);
  const alive = useRef(true);
  const sequence = useRef(0);

  const send = useCallback((leaving = false) => {
    timer.current = 0;
    const form = pending.current;
    pending.current = null;
    if (!form || stopped.current) return;
    const mine = ++sequence.current;
    const savedAt = new Date().toISOString();
    if (alive.current) setState({ status: 'saving', savedAt: '' });
    // A request made while the page is going away is only finished when marked keepalive.
    const fetchImpl = leaving ? (url, init) => fetch(url, { ...init, keepalive: true }) : undefined;
    apiSend('PUT', `/api/drafts/${draftKey(reviewId)}`, { payload: draftPayload(form, savedAt) }, { invalidate: false, ...(fetchImpl ? { fetchImpl } : {}) })
      .then(() => {
        serverHas.current = true;
        if (alive.current && mine === sequence.current && !stopped.current) setState({ status: 'saved', savedAt });
      })
      .catch(() => {
        if (alive.current && mine === sequence.current && !stopped.current) setState({ status: 'local', savedAt });
      });
  }, [reviewId]);

  const track = useCallback((form) => {
    if (stopped.current) return;
    clearTimeout(timer.current);
    timer.current = 0;
    sequence.current += 1;
    if (!isDirty(form, base)) {
      // Back to what is published: there is nothing left to resume.
      pending.current = null;
      clearLocalDraft(reviewId);
      if (serverHas.current) {
        serverHas.current = false;
        deleteServerDraft(reviewId);
      }
      setState({ status: 'clean', savedAt: '' });
      return;
    }
    writeLocalDraft(reviewId, draftPayload(form, new Date().toISOString()));
    pending.current = form;
    timer.current = setTimeout(() => send(), QUIET_MS);
    setState({ status: 'dirty', savedAt: '' });
  }, [base, reviewId, send]);

  const stop = useCallback(() => {
    stopped.current = true;
    clearTimeout(timer.current);
    timer.current = 0;
    pending.current = null;
    clearLocalDraft(reviewId);
  }, [reviewId]);

  // Leaving with the two seconds not yet up (another page, another app, a closed tab):
  // send what there is now.
  useEffect(() => {
    alive.current = true;
    const flush = () => {
      if (!timer.current) return;
      clearTimeout(timer.current);
      send(true);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
      alive.current = false;
      flush();
    };
  }, [send]);

  return { status: state.status, savedAt: state.savedAt, track, stop };
}
