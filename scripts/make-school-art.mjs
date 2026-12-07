// 학교 유형별 대표 그림(SVG)을 만듭니다. 실제 학교 사진이 아닌, 이 사이트가 직접 그린 그림입니다.
// node scripts/make-school-art.mjs → public/school-art/<유형>.svg
import { mkdirSync, writeFileSync } from 'node:fs';

const W = 800, H = 450;
const C = {
  navy: '#1b3a8c', navyD: '#132a66', yellow: '#ffc933', cream: '#fffaf0', wall: '#f4efe4',
  sky1: '#dbe8fb', sky2: '#f4f8ff', win: '#bcd6f5', grass: '#8cc77a', grassD: '#6fae63', hill: '#b9dca5',
  soil: '#e9d3a8', road: '#c9ced6', sea: '#7fb7e0', seaD: '#5e9fd0', mount1: '#a9c7b4', mount2: '#7fa98f', mount3: '#5f8c74',
  tree: '#4f9a5e', trunk: '#8a6a4a', roofR: '#d9694a', roofB: '#5a7fbf', gray: '#e3e8ef', grayD: '#c3cbd6'
};

const rect = (x, y, w, h, f, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" ${extra}/>`;
const tree = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-4" y="-6" width="8" height="26" rx="2" fill="${C.trunk}"/><circle cx="0" cy="-22" r="22" fill="${C.tree}"/><circle cx="-12" cy="-10" r="14" fill="${C.tree}"/><circle cx="12" cy="-10" r="14" fill="${C.tree}"/></g>`;
const pine = (x, y, s = 1, f = C.mount3) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-3" y="-4" width="6" height="14" fill="${C.trunk}"/><path d="M0-52 L18-18 L9-18 L22 2 L-22 2 L-9-18 L-18-18 Z" fill="${f}"/></g>`;
const cloud = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".95"><ellipse cx="0" cy="0" rx="38" ry="14"/><ellipse cx="-16" cy="-8" rx="18" ry="14"/><ellipse cx="12" cy="-12" rx="20" ry="16"/></g>`;
const house = (x, y, w, h, roof, wall = C.cream) => `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}" stroke="${C.grayD}" stroke-width="1"/><path d="M${x - 6} ${y} L${x + w / 2} ${y - h * 0.55} L${x + w + 6} ${y} Z" fill="${roof}"/><rect x="${x + w * 0.38}" y="${y + h * 0.45}" width="${w * 0.24}" height="${h * 0.55}" fill="${C.trunk}" opacity=".7"/></g>`;
function windows(x, y, cols, rows, w, h, gx, gy, f = C.win) {
  let s = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) s += rect(x + c * (w + gx), y + r * (h + gy), w, h, f, 'rx="2"');
  return s;
}
// 학교 건물(모든 그림 공통). cx: 가운데, base: 바닥선, k: 크기
function school(cx, base, k = 1) {
  const w = 300 * k, h = 96 * k, x = cx - w / 2, y = base - h;
  const tw = 70 * k, th = 128 * k, tx = cx - tw / 2, ty = base - th;
  return `<g>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.wall}" stroke="${C.grayD}" stroke-width="1.5"/>
  <rect x="${x - 6 * k}" y="${y - 10 * k}" width="${w + 12 * k}" height="${12 * k}" fill="${C.navy}" rx="${3 * k}"/>
  ${windows(x + 16 * k, y + 16 * k, 3, 2, 26 * k, 22 * k, 12 * k, 14 * k)}
  ${windows(cx + tw / 2 + 14 * k, y + 16 * k, 3, 2, 26 * k, 22 * k, 12 * k, 14 * k)}
  <rect x="${tx}" y="${ty}" width="${tw}" height="${th}" fill="${C.cream}" stroke="${C.grayD}" stroke-width="1.5"/>
  <path d="M${tx - 10 * k} ${ty} L${cx} ${ty - 34 * k} L${tx + tw + 10 * k} ${ty} Z" fill="${C.navy}"/>
  <circle cx="${cx}" cy="${ty + 22 * k}" r="${13 * k}" fill="#fff" stroke="${C.navy}" stroke-width="${3 * k}"/>
  <path d="M${cx} ${ty + 22 * k} v${-8 * k} M${cx} ${ty + 22 * k} h${6 * k}" stroke="${C.navy}" stroke-width="${2.5 * k}" stroke-linecap="round"/>
  <rect x="${cx - 18 * k}" y="${base - 46 * k}" width="${36 * k}" height="${46 * k}" fill="${C.navy}" rx="${3 * k}"/>
  <rect x="${cx - 1 * k}" y="${base - 46 * k}" width="${2 * k}" height="${46 * k}" fill="${C.yellow}"/>
  <rect x="${tx + 8 * k}" y="${ty + 44 * k}" width="${tw - 16 * k}" height="${10 * k}" fill="${C.yellow}" rx="${2 * k}"/>
  <line x1="${x + w + 30 * k}" y1="${base}" x2="${x + w + 30 * k}" y2="${base - 120 * k}" stroke="${C.grayD}" stroke-width="${3 * k}"/>
  <path d="M${x + w + 31 * k} ${base - 120 * k} h${30 * k} v${18 * k} h${-30 * k} Z" fill="${C.yellow}"/>
</g>`;
}
// 운동장과 축구 골대
function field(cx, y, w, h) {
  return `<g><ellipse cx="${cx}" cy="${y}" rx="${w / 2}" ry="${h / 2}" fill="${C.soil}"/><ellipse cx="${cx}" cy="${y}" rx="${w / 2 - 14}" ry="${h / 2 - 8}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="6 6" opacity=".9"/>
  <path d="M${cx - w / 2 + 26} ${y - 6} v-16 h-16 v16" fill="none" stroke="#fff" stroke-width="3"/><path d="M${cx + w / 2 - 26} ${y - 6} v-16 h16 v16" fill="none" stroke="#fff" stroke-width="3"/></g>`;
}
const sun = (x, y) => `<circle cx="${x}" cy="${y}" r="30" fill="${C.yellow}"/><circle cx="${x}" cy="${y}" r="44" fill="${C.yellow}" opacity=".25"/>`;
const sky = (id) => `<defs><linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.sky1}"/><stop offset="1" stop-color="${C.sky2}"/></linearGradient></defs>${rect(0, 0, W, H, `url(#sky-${id})`)}`;

const scenes = {
  // 동 지역: 뒤쪽에 아파트·건물
  city: () => `${sky('city')}${cloud(150, 70)}${cloud(330, 50, .8)}${sun(470, 64)}
    ${[[20, 190, 100, 130], [130, 170, 80, 150], [560, 180, 90, 140], [660, 160, 80, 160], [750, 196, 60, 124]].map(([x, y, w, h]) => `${rect(x, y, w, h, C.gray, `stroke="${C.grayD}"`)}${windows(x + 10, y + 12, Math.floor((w - 10) / 20), Math.floor((h - 60) / 24), 10, 12, 10, 12, '#d4e2f4')}`).join('')}
    ${rect(0, 300, W, 150, C.grass)}${rect(0, 300, W, 12, C.grassD)}
    ${school(400, 318)}${field(400, 380, 380, 70)}${rect(0, 425, W, 25, C.road)}${rect(0, 436, W, 3, '#fff', 'opacity=".8"')}
    ${tree(120, 330, .9)}${tree(690, 336, .9)}`,
  // 읍 지역: 낮은 상가·주택과 들판
  town: () => `${sky('town')}${cloud(140, 80)}${cloud(560, 60, .9)}${sun(690, 92)}
    <path d="M0 250 Q200 190 400 236 T800 220 V320 H0Z" fill="${C.hill}"/>
    ${house(40, 250, 70, 50, C.roofB)}${rect(120, 230, 80, 70, C.gray, `stroke="${C.grayD}"`)}${windows(130, 240, 3, 2, 14, 14, 10, 10, '#d4e2f4')}${house(600, 252, 66, 48, C.roofR)}${rect(680, 226, 90, 74, C.gray, `stroke="${C.grayD}"`)}${windows(690, 236, 3, 2, 16, 16, 12, 12, '#d4e2f4')}
    ${rect(0, 300, W, 150, C.grass)}${rect(0, 300, W, 10, C.grassD)}
    ${school(400, 318)}${field(400, 380, 360, 66)}
    ${tree(90, 340)}${tree(720, 344, .9)}`,
  // 면 지역: 논밭과 마을
  village: () => `${sky('village')}${cloud(160, 76)}${cloud(600, 60, .8)}${sun(700, 92)}
    <path d="M0 230 Q180 150 360 220 T800 196 V320 H0Z" fill="${C.hill}"/><path d="M0 260 Q240 210 480 250 T800 240 V320 H0Z" fill="${C.grass}" opacity=".8"/>
    ${house(60, 262, 60, 40, C.roofR)}${house(150, 270, 52, 34, C.roofB)}${house(640, 266, 58, 38, C.roofR)}
    ${rect(0, 300, W, 150, C.grass)}
    ${[0, 1, 2, 3].map((i) => `<path d="M${-20 + i * 14} ${330 + i * 30} L${170 - i * 10} ${330 + i * 30}" stroke="${C.grassD}" stroke-width="10" opacity=".5"/>`).join('')}
    ${[0, 1, 2, 3].map((i) => `<path d="M${640 + i * 10} ${330 + i * 30} L${820} ${330 + i * 30}" stroke="${C.grassD}" stroke-width="10" opacity=".5"/>`).join('')}
    ${school(400, 318)}${field(400, 382, 340, 64)}${tree(250, 332, .9)}${tree(560, 336, .9)}`,
  // 산촌: 겹겹 산과 소나무
  mountain: () => `${sky('mountain')}${cloud(200, 70, .9)}${sun(660, 86)}
    <path d="M-20 300 L120 110 L230 230 L340 90 L470 250 L590 120 L820 300Z" fill="${C.mount1}"/>
    <path d="M-20 300 L80 190 L200 280 L320 170 L440 290 L600 180 L820 300Z" fill="${C.mount2}"/>
    ${pine(60, 296, .9)}${pine(110, 300, 1.1)}${pine(680, 296, 1)}${pine(740, 300, 1.2)}${pine(630, 300, .8)}
    ${rect(0, 300, W, 150, C.grass)}${rect(0, 300, W, 10, C.grassD)}
    ${school(400, 318)}${field(400, 382, 340, 64)}${pine(160, 360, 1.1)}${pine(650, 366, 1.1)}`,
  // 어촌: 바다·배·등대
  fishing: () => `${sky('fishing')}${cloud(170, 70)}${sun(660, 86)}
    <path d="M0 236 Q140 196 280 230 V300 H0Z" fill="${C.hill}"/>
    ${rect(0, 250, W, 70, C.sea)}${[0, 1, 2].map((i) => `<path d="M${470 + i * 90} ${270 + (i % 2) * 14} q12 -8 24 0 t24 0" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>`).join('')}
    <g transform="translate(560 262)"><path d="M0 0 h70 l-10 16 h-50z" fill="${C.roofR}"/><rect x="26" y="-22" width="4" height="22" fill="${C.navyD}"/><path d="M30 -22 l20 18 h-20z" fill="#fff"/></g>
    <g transform="translate(720 168)"><path d="M0 92 L8 0 h16 l8 92z" fill="#fff" stroke="${C.grayD}"/><rect x="6" y="24" width="20" height="12" fill="${C.roofR}"/><rect x="6" y="58" width="22" height="12" fill="${C.roofR}"/><rect x="8" y="-14" width="16" height="14" fill="${C.yellow}"/><path d="M4 -14 L16 -28 L28 -14z" fill="${C.navy}"/></g>
    ${rect(0, 300, W, 150, C.grass)}${rect(0, 300, W, 10, C.grassD)}<path d="M470 300 Q520 292 600 296 T800 292 V312 Q680 320 600 316 T470 310Z" fill="${C.soil}"/>
    ${school(340, 318)}${field(340, 382, 340, 64)}${tree(80, 336)}`,
  // 섬: 바다 가운데 섬과 배
  island: () => `${sky('island')}${cloud(150, 66)}${cloud(620, 50, .8)}${sun(690, 88)}
    ${rect(0, 230, W, 220, C.sea)}<path d="M640 232 q40 -40 90 0z" fill="${C.mount2}"/><path d="M40 234 q30 -26 66 0z" fill="${C.mount2}"/>
    <path d="M90 360 Q140 250 400 248 Q660 250 710 360 Q560 400 400 398 Q240 400 90 360Z" fill="${C.grass}"/><path d="M90 360 Q240 400 400 398 Q560 400 710 360 Q560 416 400 414 Q240 416 90 360Z" fill="${C.soil}"/>
    ${school(400, 318, .78)}${field(400, 350, 240, 40)}${tree(170, 340, .8)}${tree(630, 340, .8)}
    ${[0, 1, 2, 3].map((i) => `<path d="M${40 + i * 200} ${420 + (i % 2) * 12} q12 -8 24 0 t24 0" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>`).join('')}
    <g transform="translate(700 400)"><path d="M0 0 h80 l-12 18 h-56z" fill="#fff" stroke="${C.grayD}"/><rect x="18" y="-16" width="40" height="16" fill="${C.navy}"/><rect x="24" y="-12" width="8" height="6" fill="${C.win}"/><rect x="40" y="-12" width="8" height="6" fill="${C.win}"/></g>`,
  // 유형 확인 전: 공통
  common: () => `${sky('common')}${cloud(160, 76)}${cloud(600, 56, .85)}${sun(690, 92)}
    <path d="M0 250 Q200 196 400 240 T800 224 V320 H0Z" fill="${C.hill}"/>
    ${rect(0, 300, W, 150, C.grass)}${rect(0, 300, W, 10, C.grassD)}
    ${school(400, 318)}${field(400, 382, 360, 66)}${tree(110, 338)}${tree(700, 342, .9)}`
};

const out = new URL('../public/school-art/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const [k, f] of Object.entries(scenes)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"><title>학교 유형 그림 (실제 학교 사진 아님) · 작은학교 이음 제작</title>${f().replace(/\n\s*/g, '')}</svg>\n`;
  writeFileSync(new URL(`${k}.svg`, out), svg);
  console.log(k, svg.length);
}
