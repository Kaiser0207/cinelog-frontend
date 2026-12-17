// The API stores genre names in Traditional Chinese (as TMDB returns them for
// zh-TW). The English interface maps them back; an unknown name is shown as is.
const EN = {
  動作: 'Action', 冒險: 'Adventure', 動畫: 'Animation', 喜劇: 'Comedy', 犯罪: 'Crime',
  紀錄: 'Documentary', 劇情: 'Drama', 家庭: 'Family', 奇幻: 'Fantasy', 歷史: 'History',
  恐怖: 'Horror', 音樂: 'Music', 懸疑: 'Mystery', 愛情: 'Romance', 科幻: 'Science Fiction',
  電視電影: 'TV Movie', 驚悚: 'Thriller', 戰爭: 'War', 西部: 'Western',
  '動作冒險': 'Action & Adventure', 兒童: 'Kids', 新聞: 'News', 真人秀: 'Reality',
  'Sci-Fi & Fantasy': 'Sci-Fi & Fantasy', 肥皂劇: 'Soap', 脫口秀: 'Talk', '戰爭政治': 'War & Politics',
};

export function genreName(name, lang) {
  if (lang !== 'en' || !name) return name;
  return EN[name] || name;
}

export function genreNames(names, lang) {
  return (names || []).map((name) => genreName(name, lang));
}
