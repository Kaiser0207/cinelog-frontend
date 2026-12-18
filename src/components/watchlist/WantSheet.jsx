import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { removeFromWatchlist, saveWatchNote } from '../../api/watchlist.js';
import { useAdmin } from '../AdminAuth.jsx';
import { useToast } from '../Toast.jsx';
import { useLanguage } from '../../i18n/index.jsx';
import { displayTitle } from '../../lib/titles.js';
import { useDialogA11y } from '../../utils/dialogA11y.js';
import Pill, { Cta } from '../shared/Pill.jsx';
import Poster from '../shared/Poster.jsx';
import { NOTE_MAX, wantLogLink, wantSource } from './wantModel.js';
import './watchlist.css';

const GAP = '　';

/** Kind, director and year on one line, as the search list prints them. */
export function useWantFacts() {
  const { t } = useLanguage();
  return (item) => [item.media_type === 'tv' ? t('mediaTv') : t('mediaMovie'), item.directors?.[0], item.release_year].filter(Boolean).join(GAP);
}

/** The small label that says who a film came from; '' for the owner's own pick. */
export function useWantSource() {
  const { t } = useLanguage();
  return (item) => {
    const source = wantSource(item);
    if (!source) return '';
    return source.kind === 'name' ? t('want.fromName', { name: source.name }) : t('want.fromVisitor');
  };
}

// The owner's own line about the film: shown, and changed in place.
function OwnNote({ item }) {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.note || '');
  const [saving, setSaving] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await saveWatchNote(item.id, text.trim());
      setEditing(false);
    } catch {
      addToast(t('want.failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form className="wl-note-form" onSubmit={save}>
        <input
          className="wl-note-input"
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={NOTE_MAX}
          aria-label={t('want.noteLabel')}
          placeholder={t('want.notePlaceholder')}
        />
        <div className="wl-note-acts">
          <button type="submit" className="wl-chip" data-main="" disabled={saving}>{t('want.noteSave')}</button>
          <button type="button" className="wl-chip" disabled={saving} onClick={() => { setText(item.note || ''); setEditing(false); }}>{t('want.noteCancel')}</button>
        </div>
      </form>
    );
  }
  return (
    <button type="button" className="wl-link" onClick={() => setEditing(true)}>{t(item.note ? 'want.noteEdit' : 'want.noteAdd')}</button>
  );
}

/**
 * What a tap on a film in the watchlist opens. The film has no case yet, so this card
 * says what there is to say: what it is, and who wanted it watched. The owner can log
 * it from here or take it off the list.
 */
export default function WantSheet({ item, onClose }) {
  const { t, lang } = useLanguage();
  const { isAdmin } = useAdmin();
  const { addToast } = useToast();
  const facts = useWantFacts();
  const sourceOf = useWantSource();
  const panel = useRef(null);
  const [confirming, setConfirming] = useState(false);
  const [removing, setRemoving] = useState(false);
  useDialogA11y({ open: Boolean(item), containerRef: panel, onClose });

  // The page behind stays where it is while the card is up.
  useEffect(() => {
    if (!item) return undefined;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, [item]);
  useEffect(() => { setConfirming(false); }, [item?.id]);

  if (!item) return null;
  const title = displayTitle(item, lang);
  const source = sourceOf(item);

  const remove = async () => {
    if (removing) return;
    setRemoving(true);
    try {
      await removeFromWatchlist(item.id);
      addToast(t('want.removed', { title }), 'info');
      onClose();
    } catch {
      addToast(t('want.failed'), 'error');
    } finally {
      setRemoving(false);
    }
  };

  return createPortal(
    <div className="wl-veil" onClick={onClose}>
      <div ref={panel} className="wl-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onClick={(event) => event.stopPropagation()}>
        <div className="wl-sheet-top">
          <span className="cr-mono">{t('want.cardKicker')}</span>
          <Pill as="button" className="wl-sheet-close" onClick={onClose}>{t('want.close')}<span aria-hidden="true">✕</span></Pill>
        </div>
        <div className="wl-sheet-film">
          <Poster item={item} w={185} decorative className="wl-sheet-poster" />
          <div className="wl-sheet-text">
            <h2 className="wl-sheet-title">{title}</h2>
            <p className="cr-mono">{facts(item)}</p>
            {item.overview ? <p className="wl-sheet-overview">{item.overview}</p> : null}
          </div>
        </div>
        {/* The words only show when the visitor agreed to it; the label always does. */}
        {source && item.from_note ? (
          <p className="wl-sheet-from">
            <span className="cr-mono">{source}</span>
            {item.from_note}
          </p>
        ) : null}
        {source && !item.from_note ? <p className="wl-sheet-source cr-mono">{source}</p> : null}
        {item.note ? (
          <p className="wl-sheet-from">
            <span className="cr-mono">{t('want.ownNote')}</span>
            {item.note}
          </p>
        ) : null}
        {isAdmin ? (
          <>
            <OwnNote key={item.id} item={item} />
            <div className="wl-sheet-actions">
              <Cta as={Link} to={wantLogLink(item)}>{t('want.logIt')}</Cta>
              {confirming ? (
                <Cta variant="ghost" arrow={null} className="wl-sheet-second" disabled={removing} onClick={remove} onBlur={() => setConfirming(false)}>{t('want.removeConfirm')}</Cta>
              ) : (
                <Cta variant="ghost" arrow={null} className="wl-sheet-second" onClick={() => setConfirming(true)}>{t('want.remove')}</Cta>
              )}
            </div>
          </>
        ) : (
          <div className="wl-sheet-actions">
            <Cta as={Link} variant="ghost" to="/suggestions" className="wl-sheet-second">{t('want.suggestToo')}</Cta>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
