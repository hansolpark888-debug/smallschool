import CheerSummary from '@/components/CheerSummary';

export const metadata = {
  title: '놀면서 작은학교 응원하기',
  description: '한 판 하고, 오늘의 작은학교 한 곳을 알아 가요. 통학버스·폴짝 등굣길·운동회 박 터뜨리기·별빛 잇기·텃밭 일손·눈사람 굴리기·운동회 이어달리기 — 날마다 실제 작은학교가 무대가 되는 짧은 게임.',
  alternates: { canonical: '/games' }
};

// 보여 주는 순서(2026-12-07 사용자): 통학버스 → 폴짝 → 박 터뜨리기 → 별빛 잇기 → 텃밭 일손(2026-12-11 추가) → 눈사람 굴리기·이어달리기(2026-12-12 추가)
const GAMES = [
  {
    href: '/game', img: '/game/promo-bus.jpg', vid: '/game/promo-bus.mp4', name: '작은학교 통학버스', len: '60초', how: '누르고 있는 쪽으로 운전',
    line: '친구를 태울수록 버스가 길어져요. 학교 앞 정류장에 내려 주면 학년별 교실에 불이 켜져요.'
  },
  {
    href: '/games/hop', img: '/games/hop/promo-hop.jpg', vid: '/games/hop/promo-hop.mp4', name: '폴짝 등굣길', len: '한 판 1~2분', how: '꾹 눌렀다 떼면 폴짝',
    line: '바다 위 징검돌을 건너 학교 섬까지. 학교 섬에 갈 때마다 한 학년씩 자라고, 6학년을 지나면 졸업이에요.'
  },
  {
    href: '/games/bak', img: '/games/promo-bak.jpg', vid: '/games/promo-bak.mp4', name: '운동회 박 터뜨리기', len: '한 판 1~2분', how: '위로 쓱 밀어 던지기',
    line: '오재미를 던져 장대에 매단 박을 펑! 그 학년 실제 학생 수만큼 맞히면 친구들이 응원단으로 달려 나와요.'
  },
  {
    href: '/games/star', img: '/games/promo-star.jpg', vid: '/games/promo-star.mp4', name: '별빛 잇기', len: '한 판 2분 안팎', how: '손을 떼지 않고 쭉 잇기',
    line: '밤하늘의 별 하나가 실제 학생 한 명. 별을 이어 학년 별자리를 그리면 교실에 불이 켜지고, 이을 때마다 자장가가 한 음씩 울려요.'
  },
  {
    href: '/games/farm', img: '/games/promo-farm.jpg', vid: '/games/promo-farm.mp4', name: '텃밭 일손', len: '60초', how: '쓱쓱 그어 뽑고 거두기',
    line: '학교 텃밭의 잡초는 쏙, 익은 작물은 리어카로! 강아지 바둑이를 쓰다듬으면 한 줄을 싹 달리고, 고양이 나비는 두더지를 잡아 줘요.'
  },
  {
    href: '/games/snow', img: '/games/promo-snow.jpg', vid: '/games/promo-snow.mp4', name: '눈사람 굴리기', len: '60초', how: '누른 채 끌어 굴리기',
    line: '눈 오는 운동장에서 눈덩이를 굴려 키우고 몸통·머리를 올려 눈사람을! 썰매 발판을 밟으면 슝, 친구 눈뭉치는 피해요.',
    badge: '새 게임'
  },
  {
    href: '/games/relay', img: '/games/promo-relay.jpg', vid: '/games/promo-relay.mp4', name: '운동회 이어달리기', len: '60초', how: '왼발·오른발 번갈아 톡톡',
    line: '1·2학년부터 선생님까지 바통을 이어 달려요. 허들은 폴짝, 친구 손에 딱 붙었을 때 바통! 강아지·토끼·오리팀을 이겨요.',
    badge: '새 게임'
  }
];

export default function Games() {
  return (
    <div className="games-page">
      <h1>놀면서 작은학교 응원하기</h1>
      <p className="games-sub">한 판 하고, 오늘의 작은학교 한 곳을 알아 가요. 날마다 실제 작은학교 한 곳이 게임 무대가 돼요.</p>
      <CheerSummary />
      <div className="games-list">
        {GAMES.map((g) => (
          <a key={g.href} className="game-card" href={g.href}>
            <span className="game-shot"><img src={g.img} alt={`${g.name} 게임 장면`} width={960} height={540} />
              <video src={g.vid} poster={g.img} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
              {g.badge ? <em>{g.badge}</em> : null}
              <span className="game-playbtn" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l10.5-6.5z" fill="#1b3a8c" /></svg></span></span>
            <span className="game-body">
              <b>{g.name}</b>
              <span className="game-tags"><span>{g.how}</span><span>{g.len}</span></span>
              <span className="game-line">{g.line}</span>
              <span className="game-go">하러 가기 ›</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
