'use client';
import { useEffect, useState } from 'react';

/** 어디서든 toast('문구') 로 짧은 알림을 띄웁니다. */
export function toast(msg: string) { window.dispatchEvent(new CustomEvent('ieum-toast', { detail: msg })); }

export default function Toast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => { setMsg((e as CustomEvent).detail); clearTimeout(t); t = setTimeout(() => setMsg(null), 2600); };
    window.addEventListener('ieum-toast', on);
    return () => { window.removeEventListener('ieum-toast', on); clearTimeout(t); };
  }, []);
  return <div className="toast" role="status" aria-live="polite" hidden={!msg}>{msg}</div>;
}
