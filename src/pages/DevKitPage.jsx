import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useLibrary } from '../api/library.jsx';
import { useFilmAudio } from '../audio/FilmAudio.jsx';
import { useLanguage } from '../i18n/index.jsx';
import { avoidClash, cssVars, deepVars } from '../lib/colors.js';
import { formatDay } from '../lib/dates.js';
import { tmdb } from '../lib/img.js';
import { catalogNo, displayTitle, secondaryTitle } from '../lib/titles.js';
import FilmTitle from '../components/shared/FilmTitle.jsx';
import Pill, { Cta } from '../components/shared/Pill.jsx';
import Poster from '../components/shared/Poster.jsx';
import ScoreSticker from '../components/shared/ScoreSticker.jsx';
import Seg from '../components/shared/Seg.jsx';
import Spine from '../components/shared/Spine.jsx';
import { Empty, Loading, LoadError } from '../components/shared/StateViews.jsx';
import SiteFooter from '../components/shell/SiteFooter.jsx';
import { TopBar } from '../components/shell/TopMenu.jsx';
import './DevKitPage.css';

// Development only: every shared component laid out with real library data.

const TOKENS = ['--pink', '--cobalt', '--ink', '--ink-soft', '--paper', '--sticker', '--periwinkle'];
const lastWatch = (item) => item.watch_dates[item.watch_dates.length - 1] || '';

// Titles the sample library does not have yet (title_zh is filled in later).
const TITLE_CASES = [
  { id: 9001, title: 'Resident Evil', title_zh: '惡靈古堡：爆發夜', title_en: 'Resident Evil' },
  { id: 9002, title: '劇場版 吉伊卡哇 人魚島的秘密', title_zh: '劇場版 吉伊卡哇 人魚島的秘密', title_en: 'Chiikawa the Movie' },
  { id: 9003, title: 'Spider-Man: Brand New Day', title_zh: '蜘蛛人：嶄新之日', title_en: 'Spider-Man: Brand New Day' },
  { id: 9004, title: 'The Fantastic 4: First Steps', title_zh: '驚奇4超人：第一步・最初的一步—完整加長版', title_en: 'The Fantastic 4: First Steps' },
  { id: 9005, title: 'Tony', title_zh: null, title_en: null },
];

export default function DevKitPage() {
  const { items, today } = useLibrary();
  const { lang } = useLanguage();
  const [view, setView] = useState('cal');
  const [side, setSide] = useState('front');
  const [offset, setOffset] = useState(0);
  const [failed, setFailed] = useState(false);
  const audio = useFilmAudio(43, { url: 'https://example.invalid/preview.m4a' });

  const recent = useMemo(() => [...items].sort((a, b) => lastWatch(b).localeCompare(lastWatch(a))), [items]);
  const varied = useMemo(() => {
    // One film per rough hue band, so the samples are visibly different colours.
    const seen = new Set();
    return recent.filter((item) => {
      const band = Math.floor(item.colors.h / 40);
      if (seen.has(band)) return false;
      seen.add(band);
      return true;
    }).slice(0, 6);
  }, [recent]);
  const six = avoidClash(recent.slice(offset, offset + 6));
  const hero = recent[0];

  return (
    <main className="kit">
      <header className="kit-head">
        <TopBar />
        <p className="cr-mono">/dev/kit · {items.length} films · today {today}</p>
        <h1>Kit</h1>
        <p>共用元件的驗收頁，只在開發模式存在。</p>
        <Cta as={Link} to="/">回首頁</Cta>
        <Link className="kit-link" to={`/dev/kit?n=${offset + 1}`}>只換網址參數（不該有過場）</Link>
      </header>

      <section className="kit-sec">
        <h2>Tokens</h2>
        <div className="kit-tokens">
          {TOKENS.map((name) => (
            <div key={name} style={{ background: `var(${name})` }}><span className="cr-mono">{name}</span></div>
          ))}
        </div>
        <div className="kit-type">
          <p style={{ font: '900 44px/.9 var(--disp)', textTransform: 'uppercase' }}>Big Shoulders 9.4</p>
          <p style={{ font: 'italic 400 34px/1 var(--serif)' }}>Instrument Serif italic</p>
          <p style={{ font: '600 13px/1.4 var(--mono)' }}>MARTIAN MONO 2026-12-17</p>
          <p style={{ font: '900 26px/1.2 var(--cjk)' }}>思源黑體：個人觀影日誌</p>
          <p style={{ font: '400 15px/1 var(--brand)', letterSpacing: '.32em' }}>CINEROOMS</p>
        </div>
      </section>

      <section className="kit-sec">
        <h2>Poster + ScoreSticker</h2>
        <div className="kit-posters">
          {varied.map((item) => (
            <Link key={item.id} to={`/case/${item.id}`} state={{ fromTap: true }} style={cssVars(item.colors)}>
              <Poster item={item} w={342} />
              <ScoreSticker score={item.total_score} size={64} />
              <span className="cr-mono">No. {catalogNo(item)}</span>
            </Link>
          ))}
        </div>
        <div className="kit-row">
          <ScoreSticker score={9.4} />
          <ScoreSticker score={10} size={64} />
          <ScoreSticker score={5.5} size={48} />
          <span className="kit-null"><ScoreSticker score={null} /><span className="cr-mono">score null → 不渲染</span></span>
        </div>
        <div className="kit-row">
          <div className="kit-noposter"><Poster item={{ title: 'No Poster', poster_path: null }} w={185} /></div>
          <div className="kit-noposter" style={cssVars(hero?.colors)}><Poster item={{ ...hero, poster_path: '/does-not-exist.jpg' }} w={185} /></div>
          <span className="cr-mono">沒有海報／載入失敗</span>
        </div>
      </section>

      <section className="kit-sec kit-ink">
        <h2>Spine</h2>
        <div className="kit-spines">
          {recent.map((item) => <Spine key={item.id} item={item} as={Link} to={`/case/${item.id}`} state={{ fromTap: true }} />)}
        </div>
        <p className="cr-mono">盒子側面（size=&quot;case&quot;，36 × 326）</p>
        <div className="kit-row">
          {varied.slice(0, 4).map((item) => (
            <div key={item.id} className="kit-case-side"><Spine item={item} size="case" /></div>
          ))}
          {TITLE_CASES.slice(0, 4).map((item) => (
            <div key={item.id} className="kit-case-side"><Spine item={item} size="case" /></div>
          ))}
        </div>
        <p className="cr-mono">長片名：先縮字再折行</p>
        <div className="kit-spines">
          {TITLE_CASES.map((item) => <Spine key={item.id} item={item} />)}
          {TITLE_CASES.map((item) => <Spine key={`en${item.id}`} item={item} lang="en" />)}
          <Spine item={{ id: 9100, title: 'Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb' }} />
          <Spine item={{ id: 9101, title: 'Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb' }} />
          <Spine item={{ id: 9102, title: 'Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb' }} />
        </div>
      </section>

      <section className="kit-sec">
        <h2>FilmTitle</h2>
        {TITLE_CASES.map((item, i) => (
          <div key={item.id} className="kit-title" style={cssVars(varied[i % Math.max(varied.length, 1)]?.colors)}>
            <span className="cr-mono">fit max=3</span>
            <FilmTitle item={item} as="h3" fit max={3} />
            {secondaryTitle(item, lang) ? <div className="kit-sub">{secondaryTitle(item, lang)}</div> : null}
          </div>
        ))}
        <div className="kit-title kit-narrow" style={deepVars(hero?.colors)}>
          <span className="cr-mono">窄欄 200px，fit max=2</span>
          <FilmTitle item={TITLE_CASES[0]} as="h3" fit max={2} />
        </div>
        <div className="kit-title kit-narrow" style={cssVars(hero?.colors)}>
          <span className="cr-mono">窄欄 200px，不 fit（對照）</span>
          <FilmTitle item={TITLE_CASES[3]} as="h3" />
        </div>
      </section>

      <section className="kit-sec kit-cobalt">
        <h2>Seg / Pill / Cta</h2>
        <Seg name="檢視" value={view} onChange={setView} options={[{ value: 'cal', label: '月曆' }, { value: 'gal', label: '畫廊' }, { value: 'list', label: '時間線' }]} />
        <Seg name="盒子" size="sm" value={side} onChange={setSide} options={[{ value: 'front', label: '正面' }, { value: 'back', label: '背面' }, { value: 'open', label: '打開' }]} />
        <Seg name="滿版" block value={view} onChange={setView} options={[{ value: 'cal', label: '今天 12/17' }, { value: 'gal', label: '昨天' }, { value: 'list', label: '選日期' }]} />
        <div className="kit-row">
          <Pill>打開盒子</Pill>
          <Pill variant="line">{formatDay(lastWatch(hero || { watch_dates: [] }), lang)}</Pill>
          <Pill as="button" dot>選單</Pill>
        </div>
        <Cta>讀完整影評</Cta>
        <Cta variant="ghost">接著寫影評</Cta>
        <p className="cr-mono">
          useFilmAudio → playing {String(audio.playing)} · muted {String(audio.muted)} · hasTrack {String(audio.hasTrack)}
          <button type="button" className="kit-link" onClick={audio.toggleMute}>toggleMute</button>
        </p>
      </section>

      <section className="kit-sec">
        <h2>avoidClash</h2>
        <div className="kit-row">
          <Pill as="button" onClick={() => setOffset(Math.max(0, offset - 3))}>← 3</Pill>
          <span className="cr-mono">第 {offset + 1}–{offset + 6} 部</span>
          <Pill as="button" onClick={() => setOffset(Math.min(Math.max(recent.length - 6, 0), offset + 3))}>3 →</Pill>
        </div>
      </section>
      {six.map(({ item, vars, deep }, i) => (
        <section key={item.id} className="kit-film" style={vars}>
          <div className="kit-still"><img src={tmdb(item.backdrop_path, 780)} alt="" loading="lazy" /><span className="cr-mono">0{i + 1}</span></div>
          <Pill variant="line">{formatDay(lastWatch(item), lang) || '—'}</Pill>
          <div className="cr-mono">h {item.colors.h} · {deep ? '深色版（和上一部撞色）' : '原色'}</div>
          <FilmTitle item={item} as="h3" fit max={3} />
          <div className="kit-film-row"><span className="cr-mono">No. {catalogNo(item)} · {displayTitle(item, 'en')}</span><b>{item.total_score?.toFixed(1)}</b></div>
        </section>
      ))}

      <section className="kit-sec">
        <h2>Loading / LoadError / Empty</h2>
        <div className="kit-state"><Loading /></div>
        <div className="kit-state kit-ink">
          {failed
            ? <Empty title="重試過了">onRetry 有被呼叫。</Empty>
            : <LoadError error={{ status: 404 }} onRetry={() => setFailed(true)} />}
        </div>
        <div className="kit-state kit-pink"><LoadError error={{ status: 0 }} onRetry={() => {}} /></div>
        <div className="kit-state"><Empty title="這個月沒有紀錄">可以先記一筆，影評之後再補。</Empty></div>
      </section>

      <SiteFooter />
    </main>
  );
}
