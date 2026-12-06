'use client';
import { useState } from 'react';

// 유튜브 공식 플레이어(개인정보 보호 강화 모드). 누르기 전에는 유튜브에 아무것도 요청하지 않음(썸네일도 안 불러옴).
export default function YouTube({ id, title }: { id: string; title: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="yt">
      {on ? (
        <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
      ) : (
        <button type="button" className="yt-play" onClick={() => setOn(true)} aria-label={`${title} 재생`}>
          <i aria-hidden="true" /><b>{title}</b><span>누르면 유튜브(youtube-nocookie.com)에서 영상을 불러와요</span>
        </button>
      )}
    </div>
  );
}
