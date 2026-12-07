'use client';
import { useEffect } from 'react';
import { sendVisit, visitSource } from './visit';

// 학교 화면 방문 1회 세기. 같은 탭에서 같은 학교를 다시 열면 세지 않음(탭 저장소만 씀, 쿠키 없음)
export default function VisitPing({ slug }: { slug: string }) {
  useEffect(() => {
    const k = 'ieum.v.' + slug;
    try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, '1'); } catch { /* */ }
    sendVisit(slug, 'view', visitSource());
  }, [slug]);
  return null;
}
