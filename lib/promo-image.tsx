import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import QRCode from 'qrcode';
import type { School } from './types';
import { SITE_LABEL } from './config';
import { absUrl } from './seo';
import { sidoLabel } from './regions';

// 학교 홍보 그림(정사각 공유 카드·가로 배너·공유 썸네일). 사진 없이 학교 자료 글자 + 자체 도형 + QR 만 씀.
export type PromoKind = 'square' | 'banner' | 'og';
export const PROMO_SIZE: Record<PromoKind, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  banner: { width: 728, height: 180 },
  og: { width: 1200, height: 630 }
};

let fontP: Promise<Buffer> | null = null;
const font = () => (fontP ||= readFile(join(process.cwd(), 'assets/fonts/IBMPlexSansKR-Bold.ttf')));

const NAVY = '#1b3a8c', YELLOW = '#ffc933', CREAM = '#fff8e1';

function facts(s: School) {
  const head = s.intro_title || s.slogan || '';
  const nums = [s.total_students != null ? `전교생 ${s.total_students}명` : '', s.total_classes ? `${s.total_classes}학급` : ''].filter(Boolean).join(' · ');
  return { head, nums, where: `${sidoLabel(s.region_sido)} ${s.region_sigungu}`, tags: s.tags.slice(0, 3) };
}

function Mark({ size }: { size: number }) {
  return (
    <svg width={size} height={size * 56 / 64} viewBox="0 0 64 56">
      <path d="M6 24 32 6l26 18" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="38" r="11" fill="none" stroke={YELLOW} strokeWidth="6" />
      <circle cx="40" cy="38" r="11" fill="none" stroke="#fff" strokeWidth="6" />
    </svg>
  );
}

export async function promoImage(s: School, kind: PromoKind, utm: string) {
  const { width, height } = PROMO_SIZE[kind];
  const f = facts(s);
  const fonts = [{ name: 'Plex', data: await font(), weight: 700 as const, style: 'normal' as const }];
  const base = { fontFamily: 'Plex', display: 'flex', color: '#fff', background: NAVY, width: '100%', height: '100%', position: 'relative' as const, overflow: 'hidden' as const };
  const ring = (sz: number, b: number, style: Record<string, number | string>) => <div style={{ position: 'absolute', width: sz, height: sz, borderRadius: sz, border: `${b}px solid ${YELLOW}`, display: 'flex', ...style }} />;

  if (kind === 'banner') {
    return new ImageResponse(
      <div style={{ ...base, alignItems: 'center', padding: '0 36px', gap: 24 }}>
        {ring(200, 24, { right: -110, top: -120 })}
        <Mark size={84} />
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
          <div style={{ fontSize: 20, color: YELLOW, display: 'flex' }}>작은학교 이음 · 우리 학교 소개</div>
          <div style={{ fontSize: 44, letterSpacing: -1.5, display: 'flex' }}>{s.name}</div>
          <div style={{ fontSize: 20, opacity: 0.85, display: 'flex' }}>{[f.where, f.nums].filter(Boolean).join(' · ')}</div>
        </div>
        <div style={{ display: 'flex', background: YELLOW, color: NAVY, fontSize: 22, padding: '12px 20px', borderRadius: 999 }}>학교 소개 보기 ›</div>
      </div>,
      { width, height, fonts }
    );
  }

  if (kind === 'og') {
    return new ImageResponse(
      <div style={{ ...base, flexDirection: 'column', padding: '64px 72px', justifyContent: 'space-between' }}>
        {ring(420, 52, { right: -120, top: -140 })}
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 30 }}><Mark size={60} />작은학교 이음</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ fontSize: 30, color: YELLOW, display: 'flex' }}>{f.where}</div>
          <div style={{ fontSize: s.name.length > 10 ? 76 : 92, letterSpacing: -3, lineHeight: 1.1, display: 'flex' }}>{s.name}</div>
          {f.head ? <div style={{ fontSize: 34, opacity: 0.9, display: 'flex', maxWidth: 980 }}>{f.head.slice(0, 40)}</div> : null}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 28 }}>
          <div style={{ display: 'flex', gap: 12 }}>{f.nums ? <span style={{ background: 'rgba(255,255,255,.14)', padding: '8px 18px', borderRadius: 999 }}>{f.nums}</span> : null}{f.tags.slice(0, 2).map((t) => <span key={t} style={{ background: 'rgba(255,255,255,.14)', padding: '8px 18px', borderRadius: 999 }}>{t}</span>)}</div>
          <div style={{ display: 'flex', opacity: 0.8 }}>{SITE_LABEL}</div>
        </div>
      </div>,
      { width, height, fonts }
    );
  }

  // 정사각 공유 카드: 학교 이름·한 줄·숫자·분야 + 학교 화면 QR
  const qr = await QRCode.toDataURL(absUrl(`/schools/${s.slug}?${utm}`), { width: 300, margin: 1, color: { dark: NAVY, light: '#ffffff' } });
  return new ImageResponse(
    <div style={{ ...base, flexDirection: 'column', padding: 80, justifyContent: 'space-between' }}>
      {ring(560, 70, { right: -180, top: -200 })}
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 36 }}><Mark size={72} />작은학교 이음</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ fontSize: 38, color: YELLOW, display: 'flex' }}>{f.where}</div>
        <div style={{ fontSize: s.name.length > 9 ? 92 : 112, letterSpacing: -4, lineHeight: 1.1, display: 'flex' }}>{s.name}</div>
        {f.head ? <div style={{ fontSize: 42, lineHeight: 1.4, opacity: 0.92, display: 'flex', maxWidth: 900 }}>{f.head.slice(0, 44)}</div> : null}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 32, marginTop: 8 }}>
          {f.nums ? <span style={{ background: CREAM, color: NAVY, padding: '10px 24px', borderRadius: 999 }}>{f.nums}</span> : null}
          {f.tags.map((t) => <span key={t} style={{ background: 'rgba(255,255,255,.14)', padding: '10px 24px', borderRadius: 999 }}>{t}</span>)}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 30, gap: 6 }}>
          <span style={{ opacity: 0.85 }}>찍으면 학교 소개가 열려요</span>
          <span style={{ fontSize: 36 }}>{SITE_LABEL}</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} width={220} height={220} style={{ borderRadius: 20, border: '10px solid #fff' }} alt="" />
      </div>
    </div>,
    { width, height, fonts }
  );
}
