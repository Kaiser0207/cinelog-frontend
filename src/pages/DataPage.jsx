import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { apiGet, apiSend } from '../api/client.js';
import { useLibrary } from '../api/library.jsx';
import { useAdmin } from '../components/AdminAuth.jsx';
import {
  FILL_GROUPS, auditLists, changeValue, deletedRows, draftRows, fieldsParam, groupChanges, problemKey, readHeard, statusRows, storeHeard,
  toggleHeard,
} from '../components/admin/dataModel.js';
import { usePageMetadata } from '../components/RouteMetadata.jsx';
import { useToast } from '../components/Toast.jsx';
import { Cta } from '../components/shared/Pill.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { PERF_KEY } from '../lib/perfWanted.js';
import { displayTitle } from '../lib/titles.js';
import { downloadBackup } from '../utils/exportBackup.js';
import './DataPage.css';

function Top() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const leaving = useRef(false);
  const goBack = () => {
    // A second tap while the page fades out must not go back twice.
    if (leaving.current) return;
    leaving.current = true;
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/');
  };
  return (
    <>
      <div className="dt-top">
        <button type="button" className="dt-round" aria-label={t('back')} onClick={goBack}><span aria-hidden="true">←</span></button>
        <p className="cr-mono">{t('data.crumb')}</p>
        <span className="dt-round-space" aria-hidden="true" />
      </div>
      <h1 className="dt-title">{t('data.display')}</h1>
    </>
  );
}

/** GET once, again whenever `again` changes: { status: 'loading' | 'ready' | 'error', data }. */
function useAdminGet(path, again = 0) {
  const [answer, setAnswer] = useState({ key: -1, status: 'loading', data: null });
  useEffect(() => {
    const controller = new AbortController();
    apiGet(path, { admin: true, signal: controller.signal })
      .then((data) => setAnswer({ key: again, status: 'ready', data }))
      .catch((error) => {
        if (error?.name !== 'AbortError') setAnswer({ key: again, status: 'error', data: null });
      });
    return () => controller.abort();
  }, [path, again]);
  // While a refresh is on its way the last answer stays on screen.
  return answer.key === -1 ? { status: 'loading', data: null } : answer;
}

function Problem({ problem }) {
  const { t } = useLanguage();
  const key = problemKey(problem);
  const where = problem.review_id == null ? t('data.problemWhole') : problem.title || `#${problem.review_id}`;
  const group = FILL_GROUPS.includes(problem.field) ? t(`data.group_${problem.field}`) : problem.field;
  return <li>{[where, group, key ? t(key) : problem.error].filter(Boolean).join('　')}</li>;
}

function FillIn() {
  const { t } = useLanguage();
  const [round, setRound] = useState(0);
  const status = useAdminGet('/api/admin/backfill/status', round);
  const [chosen, setChosen] = useState(FILL_GROUPS);
  const [busy, setBusy] = useState('');
  const [report, setReport] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState('');

  const fields = fieldsParam(chosen);
  const run = async (dryRun) => {
    if (busy || !fields) return;
    setBusy(dryRun ? 'preview' : 'write');
    setNote('');
    setConfirming(false);
    try {
      // A dry run changes nothing, so the library has no reason to reload.
      const result = await apiSend('POST', '/api/admin/backfill', undefined, { params: { dry_run: dryRun ? 1 : 0, fields }, invalidate: !dryRun });
      const changes = Array.isArray(result?.changes) ? result.changes : [];
      const problems = Array.isArray(result?.errors) ? result.errors : [];
      if (dryRun) {
        setReport({ fields, changes, problems });
      } else {
        setReport(null);
        setNote(t('data.written', { n: changes.length }));
        setRound((count) => count + 1);
      }
    } catch {
      setNote(t(dryRun ? 'data.previewFailed' : 'data.writeFailed'));
      // A write that failed halfway may have stored some of it: show where things stand.
      if (!dryRun) setRound((count) => count + 1);
    }
    setBusy('');
  };
  const toggle = (group) => {
    setChosen((current) => (current.includes(group) ? current.filter((entry) => entry !== group) : [...current, group]));
    // The report belongs to the groups it was made for.
    setReport(null);
    setConfirming(false);
  };

  const { total, rows, complete } = statusRows(status.data);
  const groups = report ? groupChanges(report.changes) : [];

  return (
    <section className="dt-step">
      <h2 className="dt-label cr-mono"><span>01</span>{t('data.stepFill')}</h2>
      <p className="dt-note">{t('data.fillIntro')}</p>
      {status.status === 'loading' ? <p className="dt-note" role="status">{t('data.statusLoading')}</p> : null}
      {status.status === 'error' ? <p className="dt-note" role="alert">{t('data.statusFailed')}</p> : null}
      {status.status === 'ready' ? (
        <>
          <dl className="dt-status">
            <div className="dt-status-total"><dt className="cr-mono">{t('data.statusTotal', { n: total })}</dt></div>
            {rows.map((row) => (
              <div key={row.key} data-done={row.missing === 0 ? '' : undefined}>
                <dt>{t(`data.col_${row.key}`)}</dt>
                <dd className="cr-mono">{row.missing === 0 ? t('data.statusDone') : t('data.statusMissing', { n: row.missing })}</dd>
              </div>
            ))}
          </dl>
          {complete ? <p className="dt-note" role="status">{t('data.statusAllDone')}</p> : null}
        </>
      ) : null}

      <div className="dt-groups" role="group" aria-label={t('data.groupsLabel')}>
        {FILL_GROUPS.map((group) => (
          <button key={group} type="button" className="dt-chip" role="checkbox" aria-checked={chosen.includes(group)} disabled={Boolean(busy)} onClick={() => toggle(group)}>
            {t(`data.group_${group}`)}
          </button>
        ))}
      </div>
      <Cta className="dt-go" disabled={Boolean(busy) || !fields} aria-busy={busy === 'preview' || undefined} onClick={() => run(true)}>
        {busy === 'preview' ? t('data.previewing') : t('data.preview')}
      </Cta>
      {note ? <p className="dt-note" role="status">{note}</p> : null}

      {report ? (
        <div className="dt-report">
          <p className="dt-report-sum">
            {report.changes.length ? t('data.reportSummary', { n: report.changes.length }) : t('data.reportNone')}
            {report.problems.length ? <span>{t('data.reportProblems', { n: report.problems.length })}</span> : null}
          </p>
          {groups.map((group) => (
            <details key={group.key}>
              <summary><span>{t(`data.col_${group.key}`)}</span><span className="cr-mono">{group.items.length}</span></summary>
              <ul>
                {group.items.map((change) => {
                  const value = changeValue(change);
                  return (
                    <li key={`${change.review_id}-${change.field}`}>
                      <span className="dt-change-film">{change.title}</span>
                      <span className="dt-change-value">
                        {value.hex ? <i style={{ '--sw': value.hex }} aria-hidden="true" /> : null}
                        {value.text || (value.count ? t('data.stills', { n: value.count }) : value.hex ? `${t('data.colourPicked')} ${value.hex}` : '')}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
          {report.problems.length ? <ul className="dt-problems">{report.problems.map((problem, index) => <Problem key={index} problem={problem} />)}</ul> : null}
          {report.changes.length ? (
            confirming ? (
              <div className="dt-confirm">
                <button type="button" className="dt-chip" data-danger="" disabled={Boolean(busy)} onClick={() => run(false)}>{t('data.writeConfirm')}</button>
                <button type="button" className="dt-chip" disabled={Boolean(busy)} onClick={() => setConfirming(false)}>{t('data.writeCancel')}</button>
              </div>
            ) : (
              <Cta variant="ghost" className="dt-second" disabled={Boolean(busy)} aria-busy={busy === 'write' || undefined} onClick={() => setConfirming(true)}>
                {busy === 'write' ? t('data.writing') : t('data.write', { n: report.changes.length })}
              </Cta>
            )
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Plays one film's clip at a time, fetching its address on the first tap. */
function useClipPlayer() {
  const element = useRef(null);
  const turn = useRef(0);
  const [state, setState] = useState({ id: 0, status: 'idle' });
  const [tracks, setTracks] = useState({});
  useEffect(() => () => {
    turn.current += 1;
    element.current?.pause();
  }, []);

  const start = (url) => {
    if (!element.current) {
      element.current = new Audio();
      element.current.addEventListener('ended', () => setState({ id: 0, status: 'idle' }));
    }
    element.current.src = url;
    return element.current.play();
  };
  const stop = () => {
    turn.current += 1;
    element.current?.pause();
    setState({ id: 0, status: 'idle' });
  };
  const toggle = async (id) => {
    if (state.id === id && state.status !== 'failed') {
      stop();
      return;
    }
    element.current?.pause();
    const mine = (turn.current += 1);
    setState({ id, status: 'loading' });
    try {
      const review = await apiGet(`/api/reviews/${id}`);
      if (mine !== turn.current) return;
      if (!review?.preview?.url) throw new Error('no clip');
      setTracks((current) => ({ ...current, [id]: [review.preview.name, review.preview.artist].filter(Boolean).join(' — ') }));
      try {
        await start(review.preview.url);
      } catch {
        if (mine !== turn.current) return;
        // The store's addresses expire; the server looks the clip up again when one has.
        const fresh = await apiSend('POST', `/api/reviews/${id}/preview/refresh`, undefined, { admin: false, invalidate: false });
        if (mine !== turn.current) return;
        if (!fresh?.refreshed || !fresh.preview?.url) throw new Error('no fresh clip');
        await start(fresh.preview.url);
      }
      if (mine === turn.current) setState({ id, status: 'playing' });
    } catch {
      if (mine === turn.current) setState({ id, status: 'failed' });
    }
  };
  return { state, tracks, toggle };
}

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function Audit() {
  const { t, lang } = useLanguage();
  const { status, items } = useLibrary();
  const [heard, setHeard] = useState(() => readHeard(storage()));
  const player = useClipPlayer();
  const { withClip, without } = auditLists(status === 'ready' ? items : []);
  const done = withClip.filter((item) => heard.includes(item.id)).length;
  const tick = (id) => {
    const next = toggleHeard(heard, id);
    setHeard(next);
    storeHeard(storage(), next);
  };

  return (
    <section className="dt-step">
      <h2 className="dt-label cr-mono"><span>02</span>{t('data.stepAudit')}</h2>
      <p className="dt-note">{t('data.auditIntro')}</p>
      {status !== 'ready' ? <p className="dt-note" role="status">{t('loading')}</p> : null}
      {status === 'ready' && withClip.length === 0 ? <p className="dt-note">{t('data.auditNone')}</p> : null}
      {withClip.length > 0 ? (
        <>
          <p className="dt-progress cr-mono" role="status">{t('data.auditProgress', { n: done, total: withClip.length })}</p>
          <ul className="dt-audit">
            {withClip.map((item) => {
              const title = displayTitle(item, lang);
              const mine = player.state.id === item.id ? player.state.status : 'idle';
              const active = mine === 'playing' || mine === 'loading';
              return (
                <li key={item.id} data-heard={heard.includes(item.id) ? '' : undefined}>
                  <button
                    type="button"
                    className="dt-play"
                    aria-label={active ? t('data.auditStop') : t('data.auditPlay', { title })}
                    aria-pressed={active}
                    onClick={() => player.toggle(item.id)}
                  >
                    <span aria-hidden="true">{active ? '■' : '▶'}</span>
                  </button>
                  <p>
                    <b>{title}</b>
                    <span className="cr-mono">
                      {mine === 'loading' ? t('data.auditLoading') : mine === 'failed' ? t('data.auditFailed') : player.tracks[item.id] || item.release_year || ''}
                    </span>
                  </p>
                  <button type="button" className="dt-chip dt-chip-sm" role="checkbox" aria-checked={heard.includes(item.id)} aria-label={t('data.auditHeardLabel', { title })} onClick={() => tick(item.id)}>
                    {t('data.auditHeard')}
                  </button>
                  <Link className="dt-link" to={`/edit/${item.id}`} aria-label={t('data.auditEditLabel', { title })}>{t('data.auditEdit')}</Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {without.length > 0 ? (
        <details className="dt-without">
          <summary><span>{t('data.auditWithout', { n: without.length })}</span></summary>
          <ul>
            {without.map((item) => (
              <li key={item.id}>
                <span className="dt-change-film">{displayTitle(item, lang)}</span>
                <Link className="dt-link" to={`/edit/${item.id}`} aria-label={t('data.auditEditLabel', { title: displayTitle(item, lang) })}>{t('data.auditEdit')}</Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}

const stamp = (iso, lang) => {
  const time = new Date(iso);
  if (Number.isNaN(time.getTime())) return '';
  const clock = time.toLocaleTimeString(lang === 'en' ? 'en-GB' : 'zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${time.getMonth() + 1}/${time.getDate()} ${clock}`;
};

function Drafts() {
  const { t, lang } = useLanguage();
  const { byId } = useLibrary();
  const drafts = useAdminGet('/api/drafts');
  const rows = draftRows(drafts.data);
  return (
    <section className="dt-step">
      <h2 className="dt-label cr-mono"><span>03</span>{t('data.stepDrafts')}</h2>
      {drafts.status === 'loading' ? <p className="dt-note" role="status">{t('data.draftsLoading')}</p> : null}
      {drafts.status === 'error' ? <p className="dt-note" role="alert">{t('data.draftsFailed')}</p> : null}
      {drafts.status === 'ready' && rows.length === 0 ? <p className="dt-note">{t('data.draftsNone')}</p> : null}
      {rows.length > 0 ? (
        <ul className="dt-rows">
          {rows.map((row) => {
            const item = byId?.get(row.id);
            return (
              <li key={row.id}>
                <p>
                  <b>{item ? displayTitle(item, lang) : t('data.draftUnknown', { id: row.id })}</b>
                  <span className="cr-mono">{stamp(row.updatedAt, lang)}</span>
                </p>
                <Link className="dt-chip dt-chip-sm" to={`/edit/${row.id}`}>{t('data.draftOpen')}</Link>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function Deleted() {
  const { t } = useLanguage();
  const { addToast } = useToast();
  const [round, setRound] = useState(0);
  const deleted = useAdminGet('/api/reviews/deleted', round);
  const [busy, setBusy] = useState(0);
  const [failed, setFailed] = useState(false);
  const rows = deletedRows(deleted.data);

  const restore = async (row) => {
    if (busy) return;
    setBusy(row.id);
    setFailed(false);
    try {
      await apiSend('POST', `/api/reviews/${row.id}/restore`);
      addToast(t('data.restored', { title: row.title }), 'success');
      setRound((count) => count + 1);
    } catch {
      setFailed(true);
    }
    setBusy(0);
  };

  return (
    <section className="dt-step">
      <h2 className="dt-label cr-mono"><span>04</span>{t('data.stepDeleted')}</h2>
      {deleted.status === 'loading' ? <p className="dt-note" role="status">{t('data.deletedLoading')}</p> : null}
      {deleted.status === 'error' ? <p className="dt-note" role="alert">{t('data.deletedFailed')}</p> : null}
      {deleted.status === 'ready' && rows.length === 0 ? <p className="dt-note">{t('data.deletedNone')}</p> : null}
      {rows.length > 0 ? (
        <ul className="dt-rows">
          {rows.map((row) => (
            <li key={row.id}>
              <p>
                <b>{row.title}</b>
                {row.year ? <span className="cr-mono">{row.year}</span> : null}
              </p>
              <button type="button" className="dt-chip dt-chip-sm" disabled={busy === row.id} aria-label={t('data.restoreLabel', { title: row.title })} onClick={() => restore(row)}>
                {t('data.restore')}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {failed ? <p className="dt-note" role="alert">{t('data.restoreFailed')}</p> : null}
    </section>
  );
}

function Backup() {
  const { t } = useLanguage();
  const { password } = useAdmin();
  const { addToast } = useToast();
  const [busy, setBusy] = useState(false);
  const exportAll = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const summary = await downloadBackup(password);
      addToast(t('exportDone', summary), 'success');
    } catch {
      addToast(t('exportFailed'), 'error');
    }
    setBusy(false);
  }, [addToast, busy, password, t]);
  return (
    <section className="dt-step">
      <h2 className="dt-label cr-mono"><span>05</span>{t('data.stepExport')}</h2>
      <p className="dt-note">{t('data.exportIntro')}</p>
      <Cta variant="ghost" className="dt-second dt-go" disabled={busy} aria-busy={busy || undefined} onClick={exportAll}>
        {busy ? t('data.exporting') : t('data.exportButton')}
      </Cta>
    </section>
  );
}

/** The owner's frame meter (lib/perfMeter.js): a switch for this device. */
function Meter() {
  const { t } = useLanguage();
  const [on, setOn] = useState(() => {
    try {
      return window.localStorage.getItem(PERF_KEY) === '1';
    } catch {
      return false;
    }
  });
  const toggle = () => {
    try {
      if (on) window.localStorage.removeItem(PERF_KEY);
      else window.localStorage.setItem(PERF_KEY, '1');
    } catch {
      return;
    }
    setOn(!on);
    import('../lib/perfMeter.js').then((meter) => (on ? meter.stopPerfMeter() : meter.startPerfMeter())).catch(() => {});
  };
  return (
    <section className="dt-step">
      <h2 className="dt-label cr-mono"><span>06</span>{t('data.stepMeter')}</h2>
      <p className="dt-note">{t('data.meterIntro')}</p>
      <div className="dt-groups">
        <button type="button" className="dt-chip" role="checkbox" aria-checked={on} onClick={toggle}>{t('data.meterToggle')}</button>
      </div>
    </section>
  );
}

function Gate() {
  const { t } = useLanguage();
  const { requireAuth } = useAdmin();
  return (
    <main className="dt">
      <Top />
      <p className="dt-note dt-gate">{t('data.gateBody')}</p>
      <Cta className="dt-go" onClick={() => requireAuth(() => {})}>{t('data.gateLogin')}</Cta>
    </main>
  );
}

export default function DataPage() {
  const { t } = useLanguage();
  const { isAdmin } = useAdmin();
  usePageMetadata({ title: `${t('data.title')} | CineRooms`, path: '/admin/data' });
  if (!isAdmin) return <Gate />;
  return (
    <main className="dt">
      <Top />
      <FillIn />
      <Audit />
      <Drafts />
      <Deleted />
      <Backup />
      <Meter />
    </main>
  );
}
