'use client';
// 브라우저에서 교육과정 파일의 글자를 뽑습니다. 파일 자체는 서버로 보내지 않습니다.

export async function extractText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (/\.(hwp|hwpx)$/.test(name)) throw new Error('한글(HWP) 파일은 아직 읽을 수 없습니다. 한글에서 "PDF로 저장" 후 올려 주세요.');
  if (name.endsWith('.txt') || file.type === 'text/plain') return file.text();
  if (name.endsWith('.docx')) {
    const mammoth = await import('mammoth');
    const r = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return r.value;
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
    return pages.join('\n');
  }
  throw new Error('PDF, DOCX, TXT 파일만 올릴 수 있습니다.');
}
