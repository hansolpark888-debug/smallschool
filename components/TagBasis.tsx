import { Fragment } from 'react';
import type { School } from '@/lib/types';

/** 특색교육 이름과 공시 값만 간단히 보여 줍니다. 출처·근거 문장은 화면에서 숨기고 데이터(tag_basis)에는 남겨 둡니다. */
export default function TagBasis({ s }: { s: School }) {
  const facts = s.facts || [];
  const sp = s.special_programs || [];
  const hl = sp.length ? [] : (s.auto_highlights || []).slice(0, 2);
  if (!facts.length && !hl.length && !sp.length) return null;
  return (
    <div className="basis">
      {sp.length ? <ul className="special-list">{sp.map((x) => <li key={x.title}><b>{x.title}</b>{x.detail ? <span className="meta"> {x.detail}</span> : null}</li>)}</ul> : null}
      {hl.length ? <ul className="special-list">{hl.map((h) => <li key={h.text}>{h.text}</li>)}</ul> : null}
      {facts.length ? <dl className="kv">{facts.map((f) => <Fragment key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></Fragment>)}</dl> : null}
    </div>
  );
}
