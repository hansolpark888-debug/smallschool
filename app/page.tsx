import Link from 'next/link';
import HeroArt from '@/components/HeroArt';

// 첫 화면은 입구 두 개만: 가족(학교 찾기)·학교(학교 홍보하기). 숫자·지역·분야는 /schools, 정책은 /support (사용자 요청 2026-12-06)
export default function Home() {
  return (
    <section className="hero hero-min"><div className="hero-card hero-navy">
      <HeroArt>
        <div className="hero-copy">
          <p className="hero-lock"><svg viewBox="6 0 68 76" width="22" height="25" aria-hidden="true"><g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M18 34V72h44V34" stroke="#fff" strokeWidth="8" /><circle cx="40" cy="45" r="8" fill="#ffd23f" /><path d="M26 72c0-11 6-17 14-17s14 6 14 17z" fill="#ffd23f" /><path d="M10 37 40 15l30 22" stroke="#fff" strokeWidth="9" /></g></svg>작은학교 이음</p>
          <h1>작아도 <em>오지게</em> 키우는 학교</h1>
          <p className="hero-sub">찾는 가족과 기다리는 학교를 잇습니다</p>
        </div>
      </HeroArt>
      <div className="bridge">
        <Link className="bridge-side" href="/schools"><svg viewBox="0 0 40 40" width="30" height="30" aria-hidden="true"><g fill="none" stroke="#1b3a8c" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="14" cy="11" r="5" /><path d="M5 34c0-9 4-14 9-14s9 5 9 14" /></g><circle cx="29" cy="20" r="4" fill="#ffd23f" /><path d="M22 35c0-6 3-9 7-9s7 3 7 9z" fill="#ffd23f" /></svg><span className="bridge-who">학부모·학생</span><b>우리 아이에게<br />맞는 학교 찾기</b><span className="bridge-go">학교 찾기 ›</span></Link>
        <span className="bridge-knot" aria-hidden="true"><i /><i /></span>
        <Link className="bridge-side" href="/school"><svg viewBox="6 0 68 76" width="28" height="30" aria-hidden="true"><g fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M18 34V72h44V34" stroke="#1b3a8c" strokeWidth="8" /><circle cx="40" cy="45" r="8" fill="#ffd23f" /><path d="M26 72c0-11 6-17 14-17s14 6 14 17z" fill="#ffd23f" /><path d="M10 37 40 15l30 22" stroke="#1b3a8c" strokeWidth="9" /></g></svg><span className="bridge-who">작은학교</span><b>우리 학교<br />홍보하기</b><span className="bridge-go">학교 알리기 ›</span></Link>
      </div>
    </div></section>
  );
}
