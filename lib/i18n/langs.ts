/** 다국어 화면 (2026-12-10). 기본은 한국어, 나머지는 '참고용 번역'.
 *  번역문은 data/i18n/ 에 있고, scripts/build-i18n.mjs 가 public/i18n/<code>.json 으로 묶는다.
 *  화면은 서버에서 늘 한국어로 그리고, 고른 언어가 있으면 브라우저에서 사전에 있는 문구만 바꿔 끼운다
 *  (서버·유료 번역 API를 쓰지 않음. 사전에 없는 글—학교 소개글 등—은 한국어 그대로). */
export const LANGS = [
  { code: 'ko', label: '한국어', html: 'ko' },
  { code: 'zh', label: '中文(简体)', html: 'zh-Hans' },
  { code: 'ru', label: 'Русский', html: 'ru' },
  { code: 'vi', label: 'Tiếng Việt', html: 'vi' },
  { code: 'en', label: 'English', html: 'en' },
] as const;
export type LangCode = (typeof LANGS)[number]['code'];
export const LANG_KEY = 'ieum-lang';
export const isLang = (v: unknown): v is LangCode => LANGS.some((l) => l.code === v);

/** <head> 에 바로 넣는 짧은 스크립트: 고른 언어가 있으면 그림이 그려지기 전에 사전을 받기 시작하고,
 *  번역이 끝날 때까지(최대 2초) 화면을 잠깐 가린다. 한국어면 아무것도 안 함. */
export const HEAD_SCRIPT = `try{var l=localStorage.getItem('${LANG_KEY}'),m={zh:'zh-Hans',ru:'ru',vi:'vi',en:'en'};if(l&&m[l]){var d=document.documentElement;d.lang=m[l];d.setAttribute('data-lang',l);d.classList.add('i18n-wait');setTimeout(function(){d.classList.remove('i18n-wait')},2000);window.__ieumDict=fetch('/i18n/'+l+'.json').then(function(r){return r.ok?r.json():{}}).catch(function(){return {}})}}catch(e){}`;
