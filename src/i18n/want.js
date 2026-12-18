// Strings for the watchlist, read as t('want.key'). It has no page of its own: it shows
// on search, on home and on the quick log. Keep zh and en in step.
export default {
  zh: {
    chip: '想看',
    intro: '還沒看、想看的片。點一張看是誰推薦的。',
    fromName: '{name} 推薦',
    fromVisitor: '訪客推薦',
    ownNote: '備註',
    filmLabel: '{title}，還沒看',

    // The card a film opens
    cardKicker: '想看　還沒看',
    close: '關閉',
    suggestToo: '我也有想推薦的片',
    logIt: '看完了，記一筆',
    remove: '移出待看',
    removeConfirm: '確定移出',
    removed: '已把《{title}》移出待看',
    noteAdd: '加一句備註',
    noteEdit: '改備註',
    noteLabel: '備註',
    notePlaceholder: '例如：等上映、要找人一起看',
    noteSave: '存好',
    noteCancel: '取消',
    failed: '操作失敗，請再試一次。',

    // Home
    homeLabel: '待看　{n} 部',
    homeAll: '看全部',

    // Quick log
    addLabel: '{n} 部，點一張就選它',
    addTag: '待看',
    addToList: '還沒看，先放進待看',
    adding: '放進去…',
    added: '已把《{title}》放進待看',
    addFailed: '放不進去，請再試一次。',
    addLogged: '這部片已經記過了。',

    // Inbox
    adopted: '已採用，放進待看了',
  },
  en: {
    chip: 'To watch',
    intro: 'Films waiting to be watched. Tap one to see who suggested it.',
    fromName: 'From {name}',
    fromVisitor: 'From a visitor',
    ownNote: 'Note',
    filmLabel: '{title}, not watched yet',

    cardKicker: 'To watch　not seen yet',
    close: 'Close',
    suggestToo: 'I have one to suggest too',
    logIt: 'Watched it: log it',
    remove: 'Take off the list',
    removeConfirm: 'Yes, take it off',
    removed: '{title} is off the watchlist',
    noteAdd: 'Add a note',
    noteEdit: 'Change the note',
    noteLabel: 'Note',
    notePlaceholder: 'Waiting for the release, see it with someone…',
    noteSave: 'Save',
    noteCancel: 'Cancel',
    failed: 'That did not work. Please try again.',

    homeLabel: 'To watch　{n}',
    homeAll: 'See all',

    addLabel: '{n} waiting: tap one to pick it',
    addTag: 'To watch',
    addToList: 'Not seen yet: put it on the watchlist',
    adding: 'Adding…',
    added: '{title} is on the watchlist',
    addFailed: 'Could not add it. Please try again.',
    addLogged: 'This one is already logged.',

    adopted: 'Adopted and put on the watchlist',
  },
};
