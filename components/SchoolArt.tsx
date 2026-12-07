import type { School } from '@/lib/types';
import { ART_LABEL, artFor, type ArtKind } from '@/lib/school-art';
import st from './SchoolArt.module.css';

// 학교 대표 이미지 자리. 실제 사진이 아직 없으므로 학교 유형 그림을 보여 주고, 그림이라는 점을 꼭 적습니다.
export default function SchoolArt({ s, variant }: { s: School; variant: 'hero' | 'thumb' }) {
  const a = s.address !== undefined || !s.art ? artFor(s) : { kind: s.art as ArtKind, basis: '' };
  const label = ART_LABEL[a.kind];
  const alt = `${label} 그림 (실제 ${s.name} 사진 아님)`;
  if (variant === 'thumb') {
    return (
      <span className={st.thumb}>
        <img src={`/school-art/${a.kind}.svg`} alt={alt} width={96} height={54} loading="lazy" decoding="async" />
        <span className={st.tag} aria-hidden="true">그림</span>
      </span>
    );
  }
  return (
    <figure className={st.hero}>
      <img src={`/school-art/${a.kind}.svg`} alt={alt} width={800} height={450} decoding="async" />
      <span className={st.tag} aria-hidden="true">그림</span>
      <figcaption className={st.cap}>실제 학교 사진이 아닌 그림이에요 · {label} 그림{a.basis ? ` · ${a.basis}` : ''}</figcaption>
    </figure>
  );
}
