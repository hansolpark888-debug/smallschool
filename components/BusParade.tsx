/* 상단바 버스 행렬 (2026-12-08): 로고와 '학교 담당자' 사이 빈자리에서
   노란 통학버스를 아이들과 동물(강아지·고양이·오리·토끼)이 졸졸 따라 왔다 갔다 합니다.
   첫 화면 3D 장면과 같은 색. 그림은 SVG, 움직임은 CSS 만 씀(스크립트 없음).
   행렬은 자리 왼쪽 밖에서 들어와 오른쪽 밖으로 나간 뒤, 보이지 않는 곳에서 돌아서 다시 옴.
   좁은 휴대폰에서는 작은 창으로 지나가는 모습만 보이고, 아주 좁으면 숨김. */

function Kid({ x, shirt, bag, girl, d }: { x: number; shirt: string; bag: string; girl?: boolean; d: number }) {
  const delay = { animationDelay: `${d}s` };
  return (
    <g transform={`translate(${x} 0)`}>
      <g className="bp-step" style={delay}>
        <rect className="bp-leg" style={delay} x="-2.2" y="27.5" width="2.6" height="6.5" rx="1" fill="#1b3a8c" />
        <rect className="bp-leg bp-leg2" style={delay} x="0.2" y="27.5" width="2.6" height="6.5" rx="1" fill="#1b3a8c" />
        {girl ? <rect x="-4.6" y="10.8" width="3.4" height="11.5" rx="1.4" fill="#3a2a20" /> : null}
        <rect x="-7" y="19.2" width="3.8" height="7.4" rx="1.2" fill={bag} />
        <rect x="-3.6" y="18.6" width="7.4" height="9.6" rx="1.6" fill={shirt} />
        <rect className="bp-arm" style={delay} x="-0.6" y="19.6" width="2.2" height="6.4" rx="1" fill="#f6d2b0" />
        <rect x="-3.6" y="11.2" width="7.8" height="7.8" rx="1.6" fill="#f6d2b0" />
        <path d="M-4 15V12.2a2 2 0 0 1 2-2h4.4a2 2 0 0 1 2 2v1H0v2z" fill="#3a2a20" />
        <circle cx="2.4" cy="15.2" r="0.75" fill="#17213f" />
        <circle cx="2.1" cy="17.2" r="0.9" fill="#ff8a65" opacity=".45" />
      </g>
    </g>
  );
}

export default function BusParade() {
  return (
    <div className="bus-parade" aria-hidden="true">
      <div className="bp-run">
        <div className="bp-flip">
        <svg className="bp-art" viewBox="0 0 218 36" width="218" height="36" focusable="false">
          {/* 토끼 */}
          <g transform="translate(8 0)">
            <g className="bp-hop">
              <rect x="1.6" y="14.2" width="2.4" height="8" rx="1.2" fill="#fff" stroke="#b9c7e6" strokeWidth=".9" />
              <rect x="4.4" y="13.6" width="2.4" height="8.4" rx="1.2" fill="#fff" stroke="#b9c7e6" strokeWidth=".9" />
              <ellipse cx="-1" cy="29.2" rx="5.6" ry="4.3" fill="#fff" stroke="#b9c7e6" strokeWidth=".9" />
              <circle cx="-6.4" cy="28" r="1.6" fill="#fff" stroke="#b9c7e6" strokeWidth=".9" />
              <circle cx="4.4" cy="24.2" r="3.6" fill="#fff" stroke="#b9c7e6" strokeWidth=".9" />
              <circle cx="5.8" cy="23.6" r=".7" fill="#17213f" />
              <circle cx="7.7" cy="25" r=".55" fill="#f7a8c4" />
            </g>
          </g>
          <Kid x={28} shirt="#f7a8c4" bag="#1b3a8c" girl d={-0.18} />
          {/* 오리(노란 아기 오리) */}
          <g transform="translate(48 0)">
            <g className="bp-waddle">
              <ellipse cx="0" cy="29.4" rx="6.2" ry="4.3" fill="#ffd45c" />
              <path d="M-6 27.6l-2.4-1.8 1.2 3.4z" fill="#ffd45c" />
              <circle cx="4.2" cy="23.4" r="3.4" fill="#ffd45c" />
              <path d="M7.2 23.2h3l-0.6 1.6H7.2z" fill="#ff9a3c" />
              <circle cx="5.2" cy="22.6" r=".7" fill="#17213f" />
              <path d="M-2.6 28.6q2.6 2.2 5 0" fill="none" stroke="#f0b93a" strokeWidth=".9" strokeLinecap="round" />
              <rect x="-1.4" y="33" width="1.4" height="1.4" fill="#ff9a3c" />
              <rect x="1.4" y="33" width="1.4" height="1.4" fill="#ff9a3c" />
            </g>
          </g>
          <Kid x={70} shirt="#ff8a65" bag="#ffd45c" d={-0.36} />
          {/* 고양이 */}
          <g transform="translate(92 0)">
            <g className="bp-trot">
              <path className="bp-ctail" d="M-6.5 26.5q-4.5-2-3.6-7.4" fill="none" stroke="#f6a35a" strokeWidth="2.2" strokeLinecap="round" />
              <rect className="bp-paw" x="-5" y="29" width="2" height="5" rx=".9" fill="#e48d43" />
              <rect className="bp-paw bp-paw2" x="2.6" y="29" width="2" height="5" rx=".9" fill="#e48d43" />
              <rect x="-7" y="24.2" width="12.4" height="6.2" rx="3" fill="#f6a35a" />
              <path d="M3.6 18.6l.8-3.6 2.4 2.6zM8.4 18.6l.2-3.6 -2.6 2z" fill="#f6a35a" />
              <circle cx="6.6" cy="21.6" r="4.4" fill="#f6a35a" />
              <circle cx="8.2" cy="20.9" r=".75" fill="#17213f" />
              <path d="M9.6 22.8l1.6-.3M9.6 23.6l1.6.3" stroke="#8a5a3b" strokeWidth=".45" strokeLinecap="round" />
            </g>
          </g>
          <Kid x={116} shirt="#6cc28c" bag="#ffd45c" d={-0.54} />
          {/* 강아지 */}
          <g transform="translate(138 0)">
            <g className="bp-trot bp-dog">
              <rect className="bp-tail" x="-10.6" y="19.6" width="2" height="6.4" rx="1" fill="#c98b5a" />
              <rect className="bp-paw" x="-7" y="28.6" width="2.2" height="5.4" rx=".9" fill="#8a5a3b" />
              <rect className="bp-paw bp-paw2" x="3" y="28.6" width="2.2" height="5.4" rx=".9" fill="#8a5a3b" />
              <rect x="-9.6" y="23" width="15.6" height="6.6" rx="2.2" fill="#c98b5a" />
              <rect x="3.4" y="17.4" width="8.4" height="8" rx="2.2" fill="#c98b5a" />
              <rect x="10.6" y="21.2" width="3.4" height="3.6" rx="1.2" fill="#8a5a3b" />
              <rect x="4.4" y="16.8" width="3" height="6.4" rx="1.3" fill="#8a5a3b" />
              <circle cx="9.4" cy="20.4" r=".8" fill="#17213f" />
              <circle cx="13.6" cy="21.6" r=".8" fill="#17213f" />
            </g>
          </g>
          {/* 통학버스: 노란 상자 + 남색 '작은학교 이음' 간판 */}
          <g transform="translate(154 0)">
            <g className="bp-bus">
              <rect x="0" y="7.5" width="62" height="23" rx="3.4" fill="#ffd45c" stroke="#1b3a8c" strokeWidth="1.5" />
              <rect x="3.6" y="10.6" width="45.4" height="8.8" rx="1.6" fill="#1b3a8c" />
              <g className="bp-sign"><text x="26.3" y="17.2" textAnchor="middle" fontSize="6" fontWeight="800" fill="#fff" fontFamily="'Gothic A1','IBM Plex Sans KR',sans-serif" letterSpacing="-.2">작은학교 이음</text></g>
              <rect x="51.6" y="10.6" width="7.4" height="10.6" rx="1.6" fill="#1b3a8c" />
              <rect x="52.6" y="11.6" width="2.4" height="4" rx=".8" fill="#e6effc" opacity=".7" />
              <circle cx="59" cy="25.2" r="1.5" fill="#fff" stroke="#1b3a8c" strokeWidth=".8" />
              <rect x="3.6" y="22.4" width="44" height="1.4" rx=".7" fill="#1b3a8c" opacity=".22" />
            </g>
            <g className="bp-wheel">
              <circle cx="13" cy="30.5" r="4.6" fill="#17213f" />
              <circle cx="13" cy="30.5" r="1.7" fill="#e6effc" />
              <rect x="12.4" y="26.6" width="1.2" height="2" rx=".5" fill="#e6effc" />
            </g>
            <g className="bp-wheel">
              <circle cx="48" cy="30.5" r="4.6" fill="#17213f" />
              <circle cx="48" cy="30.5" r="1.7" fill="#e6effc" />
              <rect x="47.4" y="26.6" width="1.2" height="2" rx=".5" fill="#e6effc" />
            </g>
          </g>
        </svg>
        </div>
      </div>
    </div>
  );
}
