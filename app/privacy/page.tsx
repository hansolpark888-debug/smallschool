import Link from 'next/link';

export const metadata = { title: '개인정보 처리방침', alternates: { canonical: '/privacy' } };

// 처리방침을 바꾸면 아래 날짜와 '바뀐 내용'을 함께 고칩니다.
const EFFECTIVE = '2026년 12월 6일';
const CONTACT = 'azage@naver.com';

export default function Privacy() {
  return (
    <div className="prose privacy">
      <h1>개인정보 처리방침</h1>
      <p>작은학교 이음(이하 &lsquo;이 서비스&rsquo;)은 현직 초등교사가 개인 자격으로 운영하는 비영리 안내 서비스입니다. 이 서비스는 「개인정보 보호법」에 따라 이용자의 개인정보를 보호하고, 관련 고민을 빠르게 처리하기 위해 아래와 같이 처리방침을 둡니다. 이 서비스는 필요한 최소한의 정보만 다룹니다. <b>학부모와 아이의 개인정보는 받지 않습니다.</b></p>

      <h2>1. 처리하는 개인정보와 목적</h2>
      <div className="table-scroll">
        <table className="compare">
          <thead><tr><th>누가</th><th>항목</th><th>목적</th><th>보관 기간</th></tr></thead>
          <tbody>
            <tr><td>학교 담당자 (로그인)</td><td>이메일 주소(필수), 로그인 기록(접속 시각·IP 주소), 작성자 직위(필수)</td><td>본인 확인, 학교 정보 등록·고치기 요청과 검토 결과 안내</td><td>탈퇴 요청 시까지. 탈퇴하면 계정과 제출 기록을 함께 지웁니다(승인되어 공개된 학교 정보는 남습니다).</td></tr>
            <tr><td>응원 한마디를 쓴 사람</td><td>별명(선택), 글 내용, 작성 시각</td><td>학교 응원 글 게시, 악용 방지</td><td>본인이나 관리자가 지울 때까지</td></tr>
            <tr><td>모든 방문자</td><td>접속 기록(IP 주소, 브라우저 종류, 방문 시각)</td><td>서비스 제공, 장애·악용 대응</td><td>각 업체가 정한 짧은 기간 뒤 자동 삭제</td></tr>
          </tbody>
        </table>
      </div>
      <ul>
        <li>회원가입은 학교 담당자만 할 수 있으며, 이름·휴대전화 번호는 받지 않습니다. 학교 정보에는 학교 대표 전화만 적습니다.</li>
        <li>응원 한마디에는 아이 이름이나 연락처를 쓰지 마세요. 전화번호·이메일·인터넷 주소가 든 글은 자동으로 막습니다.</li>
        <li>교육과정 파일로 소개 초안을 만들 때 파일 원본은 저장하지 않습니다. AI 요약을 쓰면 파일에서 뽑은 글자(휴대전화·이메일이 든 줄은 빼고)가 아래 5번의 Anthropic으로 전송되며, 사용 횟수와 글자 수만 기록합니다.</li>
        <li><b>내 위치:</b> 학교 찾기에서 &lsquo;내 위치 주변 학교 보기&rsquo;를 누르고 휴대폰(브라우저)의 위치 허용 질문에 &lsquo;허용&rsquo;하면, 현재 위치로 지도를 옮기고 가까운 학교까지의 거리를 계산합니다. 이 계산은 이용자의 기기 안에서만 이루어지며, <b>위치는 서버로 보내거나 저장·기록하지 않습니다.</b> 페이지를 닫거나 새로고침하거나 &lsquo;내 위치 끄기&rsquo;를 누르면 바로 사라집니다. 허용하지 않아도 시·도를 골라 똑같이 찾을 수 있습니다.</li>
        <li>관심학교와 &lsquo;나의 조건&rsquo;은 서버로 보내지 않고 이용자의 기기(브라우저 저장소)에만 저장됩니다. 브라우저 기록을 지우면 함께 지워집니다.</li>
      </ul>

      <h2>2. 만 14세 미만 아동</h2>
      <p>이 서비스는 만 14세 미만 아동의 회원가입을 받지 않고, 아동의 개인정보를 모으지 않습니다. 응원 한마디는 이름·연락처 없이 쓰도록 되어 있습니다.</p>

      <h2>3. 제3자 제공</h2>
      <p>이용자의 개인정보를 다른 사람이나 기관에 제공하지 않습니다. 법령에 따라 수사기관 등이 정해진 절차로 요청하는 경우만 예외입니다.</p>

      <h2>4. 처리 위탁</h2>
      <p>서비스 운영을 위해 아래 업체의 서비스를 씁니다. 이 업체들은 정해진 일을 위해서만 정보를 처리합니다.</p>
      <ul>
        <li>Supabase: 데이터베이스, 로그인, 로그인 메일 발송</li>
        <li>Vercel: 웹사이트 호스팅</li>
        <li>Google: 글꼴(Google Fonts) 제공</li>
        <li>Anthropic: 교육과정 AI 요약 (이 기능을 쓸 때만)</li>
      </ul>

      <h2>5. 국외 이전</h2>
      <p>위 업체들의 서버가 외국에 있어, 서비스를 쓰는 동안 개인정보가 인터넷으로 외국에 전송·보관됩니다. 「개인정보 보호법」 제28조의8에 따라 아래 내용을 알립니다.</p>
      <div className="table-scroll">
        <table className="compare">
          <thead><tr><th>받는 자 (연락처)</th><th>나라</th><th>항목</th><th>목적</th><th>보관 기간</th></tr></thead>
          <tbody>
            <tr><td>Supabase Inc. (privacy@supabase.io)</td><td>일본(도쿄) 서버, 미국 회사</td><td>이메일, 로그인 기록, 직위, 응원 한마디, 접속 기록</td><td>데이터베이스·로그인</td><td>1번 표와 같음</td></tr>
            <tr><td>Vercel Inc. (privacy@vercel.com)</td><td>미국 등</td><td>접속 기록, 화면에서 보낸 내용</td><td>웹사이트 호스팅</td><td>Vercel이 정한 짧은 기간</td></tr>
            <tr><td>Google LLC</td><td>미국 등</td><td>접속 기록(IP 주소, 브라우저 정보)</td><td>글꼴 제공</td><td>Google이 정한 기간</td></tr>
            <tr><td>Anthropic, PBC (privacy@anthropic.com)</td><td>미국</td><td>교육과정에서 뽑은 글자</td><td>AI 요약</td><td>Anthropic API 정책에 따른 기간</td></tr>
          </tbody>
        </table>
      </div>
      <ul>
        <li>전송 시기와 방법: 서비스를 이용할 때마다 암호화된 통신(HTTPS)으로 전송합니다.</li>
        <li>거부 방법: 로그인·응원 한마디·AI 요약을 쓰지 않으면 해당 정보는 전송되지 않습니다. 학교 찾기와 정책 보기는 로그인 없이 쓸 수 있습니다. 다만 웹사이트를 보는 동안 생기는 접속 기록은 서비스 제공에 꼭 필요해 거부할 수 없습니다.</li>
      </ul>

      <h2>6. 파기</h2>
      <p>보관 기간이 끝나거나 목적을 다 이룬 정보는 바로 지웁니다. 전자 파일은 되살릴 수 없는 방법으로 삭제합니다.</p>

      <h2>7. 이용자의 권리와 행사 방법</h2>
      <p>이용자는 언제든지 자기 개인정보의 열람, 정정, 삭제, 처리 정지와 탈퇴(계정 삭제)를 요청할 수 있습니다. 아래 메일로 요청하면 본인 확인 뒤 10일 안에 처리하고 결과를 알려 드립니다. 직접 쓴 응원 한마디를 지우고 싶을 때나, 응원 한마디가 내 권리를 침해한다고 생각될 때도 같은 메일로 알려 주세요.</p>

      <h2>8. 쿠키</h2>
      <p>학교 담당자가 로그인하면 로그인 상태를 지키기 위한 쿠키를 씁니다. 광고나 방문 분석을 위한 쿠키는 쓰지 않습니다. 브라우저 설정에서 쿠키를 막을 수 있지만, 그러면 로그인을 할 수 없습니다.</p>

      <h2>9. 안전하게 지키는 방법</h2>
      <ul>
        <li>모든 통신을 암호화(HTTPS)합니다.</li>
        <li>데이터베이스는 표마다 접근 권한을 정해, 제출 내용과 기록은 본인과 관리자만 볼 수 있습니다.</li>
        <li>관리자 권한은 운영자에게만 주고, 승인·변경 기록을 남깁니다.</li>
        <li>필요한 최소한의 정보만 받습니다.</li>
      </ul>

      <h2>10. 개인정보 보호책임자</h2>
      <p>개인정보 보호책임자: 박한솔 (운영자) · 이메일 <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>

      <h2>11. 권익 침해 구제</h2>
      <p>개인정보 침해에 대한 상담이나 피해 구제가 필요하면 아래 기관에 문의할 수 있습니다.</p>
      <ul>
        <li>개인정보침해신고센터: 국번 없이 118 (<a href="https://privacy.kisa.or.kr" target="_blank" rel="noopener noreferrer">privacy.kisa.or.kr</a>)</li>
        <li>개인정보분쟁조정위원회: 1833-6972 (<a href="https://www.kopico.go.kr" target="_blank" rel="noopener noreferrer">www.kopico.go.kr</a>)</li>
        <li>대검찰청: 국번 없이 1301 (<a href="https://www.spo.go.kr" target="_blank" rel="noopener noreferrer">www.spo.go.kr</a>)</li>
        <li>경찰청: 국번 없이 182 (<a href="https://ecrm.police.go.kr" target="_blank" rel="noopener noreferrer">ecrm.police.go.kr</a>)</li>
      </ul>

      <h2>12. 시행일과 변경</h2>
      <p>이 처리방침은 {EFFECTIVE}부터 적용합니다. 내용을 바꾸면 적용 7일 전에 이 페이지에 알립니다.</p>
      <p className="meta"><Link href="/about">이 서비스에 대해</Link></p>
    </div>
  );
}
