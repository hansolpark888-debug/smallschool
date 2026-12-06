// PDF 읽기 도구(pdf.js)의 워커 파일을 public/ 으로 복사합니다. npm install 때 자동 실행.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
const src = 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs';
if (existsSync(src)) { mkdirSync('public', { recursive: true }); copyFileSync(src, 'public/pdf.worker.min.mjs'); console.log('pdf.worker.min.mjs → public/'); }
