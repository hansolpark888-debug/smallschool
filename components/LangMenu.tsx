'use client';
import { useEffect, useRef, useState } from 'react';
import { LANGS, LANG_KEY, isLang, type LangCode } from '@/lib/i18n/langs';

/** 위쪽 막대의 🌐 언어 고르기. 고른 언어는 이 기기에만 저장(서버로 안 보냄). */
export default function LangMenu() {
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState<LangCode>('ko');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try { const v = localStorage.getItem(LANG_KEY); if (isLang(v)) setCur(v); } catch { /* 무시 */ }
  }, []);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  const pick = (c: LangCode) => {
    setOpen(false);
    if (c === cur) return;
    try { if (c === 'ko') localStorage.removeItem(LANG_KEY); else localStorage.setItem(LANG_KEY, c); } catch { /* 무시 */ }
    window.location.reload();
  };
  return (
    <div className="lang" ref={box} data-no-i18n>
      <button type="button" className={'lang-btn' + (cur !== 'ko' ? ' on' : '')} aria-haspopup="menu" aria-expanded={open}
        aria-label="Language · 언어 · 语言 · Язык · Ngôn ngữ" onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z" /></svg>
        <span className="lang-code">{cur !== 'ko' ? cur.toUpperCase() : 'Language'}</span>
      </button>
      {open ? (
        <div className="lang-menu" role="menu">
          {LANGS.map((l) => (
            <button key={l.code} type="button" role="menuitemradio" aria-checked={cur === l.code} lang={l.html} onClick={() => pick(l.code)}>
              {l.label}{cur === l.code ? <span aria-hidden="true"> ✓</span> : null}
            </button>
          ))}
          <p className="lang-note">한국어 외에는 참고용 자동 번역이에요 · Translations are for reference</p>
        </div>
      ) : null}
    </div>
  );
}
