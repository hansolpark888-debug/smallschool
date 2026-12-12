'use client';
import { useEffect, useRef, useState } from 'react';

// 게임 입구 카드: 게임 중 하나를 무작위로 골라 실제 게임 장면 영상을 보여 줌.
// 첫 화면·학교 찾기·소식·지원정책 목록 사이에 같은 카드를 씀. 게임을 더하면 GAMES 에 한 줄만 추가.
const GAMES = [
  { href: '/game', vid: '/game/promo-bus.mp4', poster: '/game/promo-bus.jpg', tag: '60초 게임', name: '작은학교 통학버스', sub: '친구들을 태우고 오늘의 작은학교로 출발!' },
  { href: '/games/hop', vid: '/games/hop/promo-hop.mp4', poster: '/games/hop/promo-hop.jpg', tag: '한 판 1~2분', name: '작은학교 폴짝 등굣길', sub: '꾹 눌렀다 떼면 폴짝! 징검돌 건너 등교해요' },
  { href: '/games/bak', vid: '/games/promo-bak.mp4', poster: '/games/promo-bak.jpg', tag: '한 판 1~2분', name: '운동회 박 터뜨리기', sub: '오재미를 던져 박을 펑! 친구들이 달려 나와요' },
  { href: '/games/star', vid: '/games/promo-star.mp4', poster: '/games/promo-star.jpg', tag: '한 판 2분', name: '작은학교 별빛 잇기', sub: '별 하나가 학생 한 명! 별을 이어 교실에 불을 켜요' },
  { href: '/games/farm', vid: '/games/promo-farm.mp4', poster: '/games/promo-farm.jpg', tag: '60초 게임', name: '작은학교 텃밭 일손', sub: '쓱쓱 그어 잡초 뽑고 수확! 바둑이·나비가 도와줘요' },
  { href: '/games/snow', vid: '/games/promo-snow.mp4', poster: '/games/promo-snow.jpg', tag: '새 게임', name: '작은학교 눈사람 굴리기', sub: '눈덩이를 굴려 운동장에 눈사람을 세워요' },
  { href: '/games/relay', vid: '/games/promo-relay.mp4', poster: '/games/promo-relay.jpg', tag: '새 게임', name: '운동회 이어달리기', sub: '왼발·오른발 톡톡! 허들 넘고 바통을 착!' }
];
let nextInline = 1; // 목록 사이 카드는 GAMES 순서대로 돌아가며(폴짝→박→별빛→버스…), 첫 화면 카드는 늘 통학버스

export default function GamePromo({ inline = false }: { inline?: boolean }) {
  const [i, setI] = useState<number | null>(null);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!inline) { setI(0); return; }
    const k = nextInline % GAMES.length; nextInline++; setI(k);
  }, [inline]);
  // 화면에 보일 때만 영상 재생 (데이터·배터리 아끼기)
  useEffect(() => {
    const v = ref.current; if (!v || i === null || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.25 });
    io.observe(v); return () => io.disconnect();
  }, [i]);
  const g = i === null ? null : GAMES[i];
  return (
    <a className={'game-cta game-promo' + (inline ? ' game-inline' : '') + (g ? ' on' : '')} href={g ? g.href : '/games'} aria-label={g ? `게임 ${g.name} 하러 가기` : '작은학교 게임 하러 가기'} style={g ? { backgroundImage: `url(${g.poster})` } : undefined}>
      {g ? <video key={g.vid} ref={ref} className="game-vid" src={g.vid} poster={g.poster} muted loop playsInline preload="metadata" aria-hidden="true" /> : null}
      <span className="game-veil" aria-hidden="true" />
      {g ? <span className="game-txt"><span className="game-tag">{g.tag}</span><b>{g.name}</b><span className="game-sub">{g.sub}</span></span> : null}
      <span className="game-play" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l10.5-6.5z" fill="#1b3a8c" /></svg></span>
    </a>
  );
}
