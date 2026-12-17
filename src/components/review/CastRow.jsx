import { useState } from 'react';
import { useLanguage } from '../../i18n/index.jsx';
import { tmdb } from '../../lib/img.js';
import PersonLink from '../shared/PersonLink.jsx';

function Face({ person }) {
  const [failed, setFailed] = useState(false);
  const src = tmdb(person.profile_path, 185);
  if (!src || failed) {
    // No photograph: the initial on the film's colour.
    return <span className="rv-face rv-face-none" aria-hidden="true">{Array.from(person.name || '?')[0]}</span>;
  }
  return <img className="rv-face" src={src} alt="" width="185" height="247" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

// The cast, with photographs, in a row that scrolls sideways. Each one leads to the
// other films in the library with that person in them.
export default function CastRow({ cast }) {
  const { t } = useLanguage();
  const people = (cast || []).filter((person) => person?.name);
  if (!people.length) return null;
  return (
    <section className="rv-sec">
      <h2 className="rv-h2">{t('review.cast')}</h2>
      <ul className="rv-row" tabIndex={0} aria-label={t('review.cast')}>
        {people.map((person, index) => (
          <li key={`${person.id ?? person.name}-${index}`}>
            <PersonLink name={person.name} className="cr-press">
              <Face person={person} />
              <b>{person.name}</b>
              {person.character ? <span>{person.character}</span> : null}
            </PersonLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
