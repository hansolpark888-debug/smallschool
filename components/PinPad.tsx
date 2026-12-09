'use client';
/* 관리자 '보기 전용' 숫자 PIN 입력판 (휴대폰 한 손으로 누르기 좋게 큰 버튼) */
import { useState, useTransition } from 'react';
import { openWithPin } from '@/app/admin/pin/actions';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];

export default function PinPad() {
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  function submit(p: string) {
    start(async () => {
      const r = await openWithPin(p);
      if (r.ok) { window.location.replace('/admin'); return; }
      setMsg(r.error); setPin('');
    });
  }
  function press(k: string) {
    if (pending) return;
    if (k === '⌫') { setPin((p) => p.slice(0, -1)); return; }
    if (!k || pin.length >= 6) return;
    const p = pin + k; setPin(p); setMsg('');
    if (p.length === 6) submit(p);
  }
  return (
    <div className="pin-box">
      <div className="pin-dots" aria-label={`${pin.length}자리 입력됨`}>{[0, 1, 2, 3, 4, 5].map((i) => <span key={i} className={i < pin.length ? 'on' : ''} />)}</div>
      <p className="meta pin-msg" role="status">{pending ? '확인하는 중…' : msg || '숫자 6자리를 눌러 주세요'}</p>
      <div className="pin-keys">
        {KEYS.map((k, i) => k ? <button key={i} type="button" className="pin-key" onClick={() => press(k)} disabled={pending} aria-label={k === '⌫' ? '지우기' : k}>{k}</button> : <span key={i} />)}
      </div>
    </div>
  );
}
