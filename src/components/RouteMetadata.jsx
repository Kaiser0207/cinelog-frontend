import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useLanguage } from '../i18n/index.jsx';
import { applyPageMetadata } from '../utils/seo';

const HOME = {
  zh: ['CineRooms — 個人觀影日誌', '個人觀影日誌：評分、長文影評，還有哪一天看了什麼。'],
  en: ['CineRooms — A Personal Film Diary', 'A personal film diary: ratings, long-form reviews, and what was watched on which day.'],
};

// [pattern, zh [title, description], en [title, description], extra]
const ROUTES = [
  [/^\/diary$/, ['日誌 | CineRooms', '哪一天看了什麼：月曆、畫廊與時間線。'], ['Diary | CineRooms', 'What was watched on which day: calendar, gallery and timeline.']],
  [/^\/search$/, ['搜尋 | CineRooms', '搜尋片名、導演、演員和影評內文，或瀏覽整個片庫。'], ['Search | CineRooms', 'Search titles, directors, cast and review text, or browse the whole library.']],
  [/^\/stats$/, ['統計 | CineRooms', '平均分數、分數分布、每個月看了幾部，還有年度回顧。'], ['Stats | CineRooms', 'Average score, score spread, films per month, and the year in review.']],
  [/^\/wrap\/[^/]+$/, ['年度回顧 | CineRooms', '這一年看了哪些電影。'], ['Year in Review | CineRooms', 'The films of the year.']],
  [/^\/case\/[^/]+$/, ['DVD 盒 | CineRooms', '打開這部片的盒子：評分、筆記和配樂。'], ['The Case | CineRooms', 'Open the case: scores, notes and music.']],
  [/^\/review\/[^/]+\/share$/, ['分享圖 | CineRooms', '把這篇影評做成一張圖。'], ['Share Card | CineRooms', 'Turn this review into an image.'], { robots: 'noindex,nofollow' }],
  [/^\/review\/[^/]+$/, ['影評 | CineRooms', '閱讀 CineRooms 的電影評分與深度影評。'], ['Movie Review | CineRooms', 'Read a CineRooms rating and in-depth movie review.'], { type: 'article' }],
  [/^\/suggestions$/, ['電影推薦箱 | CineRooms', '推薦一部你喜歡的電影或影集給 Kaiser。'], ['Recommend a Movie | CineRooms', 'Send Kaiser a movie or series recommendation.']],
  [/^\/lists\/[^/]+\/edit$/, ['管理 | CineRooms', 'CineRooms 管理頁面。'], ['Admin | CineRooms', 'CineRooms admin page.'], { robots: 'noindex,nofollow' }],
  [/^\/lists(\/[^/]+)?$/, ['片單 | CineRooms', '照自己的排名排的幾份電影名單。'], ['Lists | CineRooms', 'A few film lists, in my own order.']],
  [/^\/about$/, ['關於本站 | CineRooms', 'CineRooms 是什麼、怎麼評分。'], ['About | CineRooms', 'What CineRooms is and how films are scored.']],
  [/^\/(add|edit\/[^/]+|admin\/.*)$/, ['管理 | CineRooms', 'CineRooms 管理頁面。'], ['Admin | CineRooms', 'CineRooms admin page.'], { robots: 'noindex,nofollow' }],
];

const NOT_FOUND = {
  zh: ['找不到頁面 | CineRooms', '這個 CineRooms 頁面不存在。'],
  en: ['Page Not Found | CineRooms', 'This CineRooms page does not exist.'],
};

export function usePageMetadata(metadata) {
  const { title, description, path, image, type, robots } = metadata;
  useEffect(() => {
    applyPageMetadata({ title, description, path, image, type, robots });
  }, [title, description, path, image, type, robots]);
}

// Default title and description for each route. A page that knows better (a review
// knows its film) calls usePageMetadata itself and overrides these.
export default function RouteMetadata() {
  const { pathname } = useLocation();
  const { lang } = useLanguage();

  useEffect(() => {
    const pick = (zh, en) => (lang === 'en' ? en : zh);
    if (pathname === '/') {
      const [title, description] = pick(HOME.zh, HOME.en);
      applyPageMetadata({ title, description, path: pathname });
      return;
    }
    const route = ROUTES.find(([pattern]) => pattern.test(pathname));
    if (route) {
      const [title, description] = pick(route[1], route[2]);
      applyPageMetadata({ title, description, path: pathname, ...(route[3] || {}) });
      return;
    }
    const [title, description] = pick(NOT_FOUND.zh, NOT_FOUND.en);
    applyPageMetadata({ title, description, path: pathname, robots: 'noindex,nofollow' });
  }, [lang, pathname]);

  return null;
}
