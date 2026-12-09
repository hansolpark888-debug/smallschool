'use client';
/* 관리자(메일 로그인)만: 보기 전용 숫자 PIN 정하기 */
import { useState, useTransition } from 'react';
import { setViewPin } from '@/app/admin/actions';

export default function ViewPinSetup({ status }: { status: { set: boolean; locked: boolean } | null }) {
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  if (!status) return <p className="meta">보기 전용 PIN 표가 아직 없어요. (0013 SQL 필요)</p>;
  return (
    <details className="pw-setup" open={!status.set}>
      <summary>보기 전용 숫자 PIN {saved || status.set ? <span className="badge verified">정해짐</span> : <span className="badge pending">아직 없음</span>}{status.locked ? <span className="badge pending">잠김</span> : null}</summary>
      <p className="meta">PIN 을 정해 두면 로그인 없이 <b>작은학교.kr/admin</b> 에서 숫자 6자리만 눌러 이 화면을 볼 수 있어요(보기만, 12시간). 5번 틀리면 15분 잠기고, 새로 정하면 잠금이 풀리고 열려 있던 보기는 모두 닫혀요.</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await setViewPin(pin); setMsg(r.ok ? 'PIN 을 저장했어요.' : r.error); if (r.ok) { setSaved(true); setPin(''); } }); }}>
        <input type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="off" required value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="숫자 6자리" aria-label="새 PIN 숫자 6자리" style={{ maxWidth: 140 }} />
        <button className="btn small" type="submit" disabled={pending || pin.length !== 6}>{status.set || saved ? 'PIN 바꾸기' : 'PIN 정하기'}</button>
      </form>
      {msg ? <p className="meta" role="status">{msg}</p> : null}
    </details>
  );
}
