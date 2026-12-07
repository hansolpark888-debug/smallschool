'use client';
import { useTransition } from 'react';
import { removeVideo, setNewsPublic } from '@/app/admin/actions';
import { toast } from './Toast';

type N = { id: string; title: string; kind: string; is_public: boolean; created_at: string; school_id: string; school: string; hasVideo: boolean };
export default function NewsAdmin({ n }: { n: N }) {
  const [pending, start] = useTransition();
  const run = (f: () => Promise<{ ok: boolean; error?: string }>, msg: string) => start(async () => { const r = await f(); toast(r.ok ? msg : (r as { error: string }).error); });
  return (
    <li className="row" style={{ justifyContent: 'space-between' }}>
      <span><b>{n.school}</b> · {n.title} <span className="meta">{new Date(n.created_at).toLocaleDateString('ko-KR')}{n.is_public ? '' : ' · 숨김'}</span></span>
      <span className="row">
        <button type="button" className="btn ghost small" disabled={pending} onClick={() => run(() => setNewsPublic(n.id, !n.is_public), n.is_public ? '소식을 숨겼습니다.' : '소식을 다시 보이게 했습니다.')}>{n.is_public ? '숨기기' : '다시 보이기'}</button>
        {n.kind === 'video' && n.hasVideo ? <button type="button" className="btn ghost small" disabled={pending} onClick={() => run(() => removeVideo(n.school_id), '영상을 내렸습니다.')}>영상 내리기</button> : null}
      </span>
    </li>
  );
}
