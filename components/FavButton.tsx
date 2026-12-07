'use client';
import { useEffect, useState } from 'react';
import { K, lsGet, lsSet } from './local';
import { toast } from './Toast';

export default function FavButton({ slug, name }: { slug: string; name: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(lsGet<string[]>(K.fav, []).includes(slug));
    sync();
    window.addEventListener('ieum-store', sync);
    return () => window.removeEventListener('ieum-store', sync);
  }, [slug]);
  function toggle() {
    const f = lsGet<string[]>(K.fav, []);
    const next = f.includes(slug) ? f.filter((x) => x !== slug) : [...f, slug];
    lsSet(K.fav, next);
    toast(next.includes(slug) ? '관심학교에 담았어요. 관심학교 탭에서 나란히 비교할 수 있어요.' : '관심학교에서 뺐습니다.');
  }
  return (
    <button type="button" className="fav-btn" aria-pressed={on} aria-label={`${name} 관심학교 ${on ? '해제' : '추가'}`} onClick={toggle} data-fav={slug}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
    </button>
  );
}
