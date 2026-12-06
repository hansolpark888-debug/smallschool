'use client';
import { useState } from 'react';
import { toast } from './Toast';
import { sendVisit } from './visit';

// 학교 공유: 휴대폰 기본 공유(없으면 주소 복사), 주소 복사, QR코드 보기·저장. 주소는 대표 주소(SITE_URL) 기준.
export default function ShareBox({ name, url }: { name: string; url: string }) {
  const slug = new URL(url).pathname.split('/').pop() || '';
  const track = (how: string) => sendVisit(slug, 'share', how);
  const [qr, setQr] = useState(false);
  const shareUrl = `${url}?utm_source=share&utm_medium=social`;
  async function copy(v = url) {
    try { await navigator.clipboard.writeText(v); toast('학교 주소를 복사했습니다.'); }
    catch { toast('복사하지 못했습니다. 길게 눌러 직접 복사해 주세요: ' + v); }
  }
  async function share() {
    track('share');
    if (navigator.share) {
      try { await navigator.share({ title: `${name} · 작은학교 이음`, text: `${name}을(를) 소개합니다.`, url: shareUrl }); } catch { /* 사용자가 닫음 */ }
    } else copy(shareUrl);
  }
  const qrSrc = `${new URL(url).pathname}/qr`;
  return (
    <div className="share-box">
      <div className="row">
        <button type="button" className="btn small" onClick={share}>공유하기</button>
        <button type="button" className="btn secondary small" onClick={() => { track('direct'); copy(); }}>주소 복사</button>
        <button type="button" className="btn ghost small" aria-expanded={qr} onClick={() => { if (!qr) track('qr'); setQr(!qr); }}>QR코드</button>
      </div>
      {qr ? (
        <div className="qr-panel">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrSrc} width={180} height={180} alt={`${name} 학교 소개 주소 QR코드`} />
          <div className="stack">
            <p className="meta">입학 안내장·리플렛·현수막·학교 홈페이지에 넣어 쓰세요. 찍으면 이 학교 화면이 열려요.</p>
            <a className="btn small" href={`${qrSrc}?download`} download>QR 이미지 저장</a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
