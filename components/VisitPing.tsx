'use client';
import { useEffect } from 'react';
import { sendVisit, visitSource } from './visit';

// 학교 화면 방문 세기. 열 때마다 셈(2026-12-10부터 중복 포함, 쿠키 없음)
export default function VisitPing({ slug }: { slug: string }) {
  useEffect(() => {
    sendVisit(slug, 'view', visitSource());
  }, [slug]);
  return null;
}
