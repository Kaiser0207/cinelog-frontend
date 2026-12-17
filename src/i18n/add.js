// Strings for this page only, read as t('add.key'). Keep zh and en in step.
export default {
  zh: {
    title: '記一筆',
    display: 'Log it',
    crumb: '管理員　記一筆',

    gateBody: '記一筆要先登入。',
    gateLogin: '登入',

    stepFilm: '哪一部',
    stepDay: '哪一天看的',
    stepScore: '總分',
    stepColour: '這部片的顏色（演算法先選，不對就自己點）',

    filmPlaceholder: '輸入片名',
    filmLoading: '讀取這部片…',
    filmsOnly: '記一筆只收電影。',
    seenBefore: '已看過 {n} 次，這次是第 {next} 次',
    change: '換一部',

    dayLabel: '觀看日期',
    today: '今天 {date}',
    yesterday: '昨天',
    pickDay: '選日期',
    pickDayLabel: '選一個日期',
    dayAlready: '這一天已經記過這部片了。',

    scoreNone: '還沒打分，可以先空著。',
    scoreClear: '不打分',
    scoreSlider: '總分，0 到 10',
    keptAsIs: '這部片已經有分數和顏色，這次只加上觀看日期。',

    colourLabel: '主色',
    colourOption: '色票 {n}：{hex}',
    colourLoading: '讀取色票…',
    colourFailed: '色票讀不到，會先用自動選的顏色，之後可以在編輯頁改。',
    colourNoPoster: '這部片沒有海報，顏色之後在編輯頁選。',

    save: '只記這一筆',
    saving: '儲存中…',
    thenWrite: '接著寫影評（分項評分、配樂、封面、長文）',
    thenEdit: '記下，然後打開編輯',
    openEdit: '打開編輯',

    savedNew: '已記下《{title}》',
    savedAgain: '已記下《{title}》，第 {n} 次',
    errorDeleted: '這部片有一筆已刪除的紀錄，要先還原才能再記。',
    errorSeries: '這個編號在片庫裡是影集，記一筆只收電影。',
    errorSession: '登入過期了，請重新登入後再試一次。',
    errorNotFound: 'TMDB 找不到這部片。',
    errorOffline: '連不上伺服器，請確認網路後再試一次。',
    errorOther: '儲存失敗，請再試一次。',
  },
  en: {
    title: 'Log a film',
    display: 'Log it',
    crumb: 'Admin  Log a film',

    gateBody: 'Sign in to log a film.',
    gateLogin: 'Sign in',

    stepFilm: 'Which film',
    stepDay: 'Watched on',
    stepScore: 'Score',
    stepColour: 'This film’s colour (picked for you; tap another if it is wrong)',

    filmPlaceholder: 'Type a title',
    filmLoading: 'Loading this film…',
    filmsOnly: 'Quick log takes films only.',
    seenBefore: 'Watched {n} times; this is number {next}',
    change: 'Choose another',

    dayLabel: 'Watch date',
    today: 'Today {date}',
    yesterday: 'Yesterday',
    pickDay: 'Pick a date',
    pickDayLabel: 'Pick a date',
    dayAlready: 'This film is already logged on that day.',

    scoreNone: 'No score yet. It can stay empty.',
    scoreClear: 'No score',
    scoreSlider: 'Score, 0 to 10',
    keptAsIs: 'This film already has a score and a colour. Only the watch date is added.',

    colourLabel: 'Colour',
    colourOption: 'Swatch {n}: {hex}',
    colourLoading: 'Loading swatches…',
    colourFailed: 'Could not load the swatches. The automatic colour is used; change it later in the editor.',
    colourNoPoster: 'This film has no poster. Choose a colour later in the editor.',

    save: 'Log just this',
    saving: 'Saving…',
    thenWrite: 'Go on to the review (sub-scores, music, cover, text)',
    thenEdit: 'Log it, then open the editor',
    openEdit: 'Open the editor',

    savedNew: 'Logged {title}',
    savedAgain: 'Logged {title}, watch number {n}',
    errorDeleted: 'This film has a deleted entry. Restore it before logging again.',
    errorSeries: 'This id is stored as a series. Quick log takes films only.',
    errorSession: 'Your sign-in has expired. Sign in again and retry.',
    errorNotFound: 'TMDB does not have this film.',
    errorOffline: 'Cannot reach the server. Check your connection and try again.',
    errorOther: 'Could not save. Please try again.',
  },
};
