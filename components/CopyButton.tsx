'use client';
import { toast } from './Toast';

export default function CopyButton({ text, label, okMsg, absolute }: { text: string; label: string; okMsg: string; absolute?: boolean }) {
  async function copy() {
    const value = absolute ? new URL(text, window.location.origin).href : text;
    try { await navigator.clipboard.writeText(value); toast(okMsg); }
    catch { toast('복사하지 못했습니다. 길게 눌러 직접 복사해 주세요: ' + value); }
  }
  return <button type="button" className="btn secondary small" onClick={copy}>{label}</button>;
}
