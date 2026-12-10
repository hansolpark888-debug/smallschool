'use client';
import { useEffect } from 'react';
import { isLang, LANG_KEY } from '@/lib/i18n/langs';
import { lookup, type Dict } from '@/lib/i18n/translate';

const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'] as const;
const SKIP = 'script,style,textarea,[data-no-i18n],[contenteditable]';

/** 고른 언어가 한국어가 아니면, 화면의 한국어 문구를 사전으로 바꿔 끼운다.
 *  글자 노드의 값만 바꾸고(노드를 새로 만들지 않음) React 가 다시 한국어로 그리면 곧바로 다시 바꾼다. */
export default function I18nRuntime() {
  useEffect(() => {
    let lang: string | null = null;
    try { lang = localStorage.getItem(LANG_KEY); } catch { /* 저장소 막힘 */ }
    const root = document.documentElement;
    const done = () => root.classList.remove('i18n-wait');
    if (!isLang(lang) || lang === 'ko') { done(); return; }
    let obs: MutationObserver | null = null;
    let stop = false;
    const w = window as unknown as { __ieumDict?: Promise<Dict> };
    const p: Promise<Dict> = w.__ieumDict || fetch(`/i18n/${lang}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
    p.then((dict) => {
      if (stop) return;
      const mine = new WeakMap<Node, string>(); // 내가 넣은 번역문 (다시 번역하지 않게)
      const text = (n: Node) => {
        const v = n.nodeValue || '';
        if (mine.get(n) === v) return;
        const pe = n.parentElement;
        if (!pe || pe.closest(SKIP)) return;
        const t = lookup(dict, v);
        if (t != null && t !== v) { mine.set(n, t); n.nodeValue = t; }
      };
      const attrs = (el: Element) => {
        if (el.closest(SKIP)) return;
        for (const a of ATTRS) {
          const v = el.getAttribute(a);
          if (!v) continue;
          const t = lookup(dict, v);
          if (t != null && t !== v) el.setAttribute(a, t);
        }
      };
      const walk = (node: Node) => {
        if (node.nodeType === 3) { text(node); return; }
        if (node.nodeType !== 1) return;
        const el = node as Element;
        if (el.matches(SKIP)) return;
        attrs(el);
        const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        let n: Node | null;
        while ((n = tw.nextNode())) { if (n.nodeType === 3) text(n); else attrs(n as Element); }
      };
      const title = () => { const t = lookup(dict, document.title); if (t) document.title = t; };
      walk(document.body); title();
      obs = new MutationObserver((list) => {
        for (const m of list) {
          if (m.type === 'characterData') text(m.target);
          else if (m.type === 'attributes') attrs(m.target as Element);
          else m.addedNodes.forEach(walk);
          if (m.target.nodeName === 'TITLE' || m.target.parentNode?.nodeName === 'TITLE') title();
        }
      });
      obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
      const t = document.querySelector('title');
      if (t) obs.observe(t, { childList: true, characterData: true, subtree: true });
    }).finally(done);
    return () => { stop = true; obs?.disconnect(); };
  }, []);
  return null;
}
