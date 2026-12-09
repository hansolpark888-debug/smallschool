'use client';
// 브라우저에서 교육과정 파일의 글자를 뽑습니다. 파일 자체는 서버로 보내지 않습니다.

export async function extractText(file: File): Promise<string> {
  return (await extractDoc(file)).text;
}

// 소개글에 쓸 만한 쪽을 고르는 단서 (특색·중점·학년별 활동·방과후·돌봄 등)
const PAGE_CUES = ['특색', '중점', '역점', '브랜드', '프로젝트', '체험', '방과후', '돌봄', '늘봄', '동아리', '행사', '학년별', '교육활동', '자율', '창의적 체험', '통학', '학교 소개', '학교 현황', '비전', '교육 목표', '생태', '예술', '독서', '생존수영', '진로', '마을'];
/**
 * 쪽마다 단서 낱말 수를 세어 소개글에 쓸 만한 쪽만 고릅니다(앞 3쪽은 학교 현황이라 늘 포함).
 * 고른 쪽 바로 옆의 '글자가 거의 없는 쪽'(특색교육을 그림으로 정리한 쪽이 많음)도 함께 넣습니다.
 * 낱말은 쪽을 고르는 데만 쓰고, 글은 사람이(관리자·Claude) 발췌본을 읽고 씁니다.
 */
// 연간 일정·행사표(학사일정, 월별 행사, 시수표 속 행사 이름) — 참고용이라 특색 쪽을 다 고른 뒤 최대 6쪽
const SCHEDULE_CUES = ['학사일정', '연간 일정', '연간일정', '교육활동 일정', '월별', '행사', '운동회', '현장체험', '수학여행', '학예회', '축제', '입학식', '졸업식', '방학', '시수'];
const MONTH_RE = /(^|\D)(1[0-2]|[1-9])월/g;

export function pickPages(pages: string[], opts: { maxPages?: number; maxChars?: number } = {}): { text: string; picked: number[] } {
  const maxPages = opts.maxPages ?? 25, maxChars = opts.maxChars ?? 40_000;
  const len = (i: number) => pages[i].replace(/\s/g, '').length;
  const scored = pages.map((t, i) => ({ i, n: PAGE_CUES.reduce((a, c) => a + (t.split(c).length - 1), 0) }));
  const keep = new Set<number>([0, 1, 2].filter((i) => i < pages.length));
  let total = [...keep].reduce((a, i) => a + pages[i].length, 0);
  for (const p of scored.filter((x) => x.n >= 2 && len(x.i) > 80).sort((a, b) => b.n - a.n)) {
    if (keep.size >= maxPages) break;
    if (total + pages[p.i].length > maxChars) continue;
    keep.add(p.i); total += pages[p.i].length;
  }
  // 일정·행사 쪽: 단서 낱말 + '3월·4월…' 이 여러 번 나오는 쪽
  const sched = pages.map((t, i) => ({ i, n: SCHEDULE_CUES.reduce((a, c) => a + (t.split(c).length - 1), 0) + Math.min((t.match(MONTH_RE) || []).length, 12) / 2 }))
    .filter((x) => !keep.has(x.i) && x.n >= 4 && len(x.i) > 80).sort((a, b) => b.n - a.n).slice(0, 6);
  for (const p of sched) { if (total + pages[p.i].length > maxChars + 20_000) continue; keep.add(p.i); total += pages[p.i].length; }
  for (const i of [...keep]) for (const j of [i - 1, i + 1]) {
    if (j >= 0 && j < pages.length && !keep.has(j) && len(j) < 80 && keep.size < maxPages + 11) keep.add(j);
  }
  const picked = [...keep].sort((a, b) => a - b);
  return { text: picked.map((i) => `[원본 ${i + 1}쪽]\n${pages[i]}`).join('\n\n'), picked: picked.map((i) => i + 1) };
}

/** 고른 쪽만 담은 발췌본 PDF (그림·표 그대로). pages 는 1부터 센 쪽 번호. */
export async function makeExcerpt(file: File, pages: number[]): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pages.map((p) => p - 1));
  copied.forEach((pg) => out.addPage(pg));
  const bytes = await out.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

export async function extractDoc(file: File): Promise<{ text: string; pages: string[] }> {
  const name = file.name.toLowerCase();
  if (/\.(hwp|hwpx)$/.test(name)) throw new Error('한글(HWP) 파일은 아직 읽을 수 없습니다. 한글에서 "PDF로 저장" 후 올려 주세요.');
  if (name.endsWith('.txt') || file.type === 'text/plain') { const t = await file.text(); return { text: t, pages: [t] }; }
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { text: r.value, pages: [r.value] };
  }
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: string[] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      let out = '', lastY: number | null = null;
      for (const it of tc.items as { str?: string; transform?: number[] }[]) {
        if (typeof it.str !== 'string') continue;
        const y = it.transform ? it.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) out += '\n';
        out += it.str; lastY = y;
      }
      pages.push(out);
    }
    return { text: pages.join('\n'), pages };
  }
  throw new Error('PDF, DOCX, TXT 파일만 올릴 수 있습니다.');
}
