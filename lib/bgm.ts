/* 잔잔한 배경음악 (2026-12-08): 녹음 파일 없이 브라우저에서 직접 합성하는 곡(저작권 걱정 없음).
   - 부드러운 화음(패드) + 낮은 베이스 + 띄엄띄엄 울리는 종소리 멜로디, 울림(리버브)을 살짝.
   - 화음은 8마디마다 돌고, 멜로디는 매번 조금씩 다르게 고름(같은 소절이 똑같이 반복되지 않게).
   - 화면(탭)을 옮겨도 상단바가 그대로라 끊기지 않음. 다른 탭으로 가거나 화면이 꺼지면 잠시 멈춤.
   - 게임 화면은 따로 열리는 페이지라 게임 소리와 겹치지 않음.
   - 첫 화면 3D 장면의 동물 소리도 이 소리 버튼을 따라감(window.__ieumSound). */

type Snd = { on: boolean; ctx: AudioContext | null; sfx: GainNode | null };
declare global { interface Window { __ieumSound?: Snd; webkitAudioContext?: typeof AudioContext } }

const VOL = 0.2; // 전체 크기(작게)
const BPM = 66;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
// 화음: F장조 안에서 천천히 (한 화음 = 1마디)
const CHORDS: { root: number; tones: number[] }[] = [
  { root: 41, tones: [57, 60, 64, 65] }, // Fmaj7
  { root: 40, tones: [55, 59, 62, 64] }, // Em7
  { root: 38, tones: [57, 60, 62, 65] }, // Dm7
  { root: 36, tones: [55, 59, 60, 64] }, // Cmaj7
  { root: 34, tones: [57, 58, 62, 65] }, // Bbmaj7
  { root: 33, tones: [55, 57, 60, 64] }, // Am7
  { root: 31, tones: [58, 62, 65, 67] }, // Gm7
  { root: 36, tones: [55, 60, 62, 65] }  // Csus
];
// 멜로디에 쓰는 음(F 펜타토닉, 높은 쪽)
const PENTA = [72, 74, 76, 79, 81, 84, 86];
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bus: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let nextBar = 0, barNo = 0, lastNote = 76;
let playing = false;

function shared(): Snd {
  if (!window.__ieumSound) window.__ieumSound = { on: false, ctx: null, sfx: null };
  return window.__ieumSound;
}

function makeReverb(c: AudioContext) {
  const len = Math.floor(c.sampleRate * 3.2), buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  const cv = c.createConvolver(); cv.buffer = buf; return cv;
}

function setup() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.0001; master.connect(ctx.destination);
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2600; tone.connect(master);
  bus = ctx.createGain(); bus.gain.value = 1; bus.connect(tone);
  const rev = makeReverb(ctx), wet = ctx.createGain(); wet.gain.value = 0.38; bus.connect(rev); rev.connect(wet); wet.connect(master);
  // 동물 소리 등 효과음 자리(배경음악 크기와 따로)
  const sfx = ctx.createGain(); sfx.gain.value = 0.18; sfx.connect(ctx.destination);
  const s = shared(); s.ctx = ctx; s.sfx = sfx;
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !playing) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });
  return ctx;
}

function env(g: GainNode, t: number, a: number, peak: number, hold: number, r: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
}

function pad(t: number, notes: number[], dur: number) {
  const c = ctx!, lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4; lp.connect(bus!);
  notes.forEach((m) => [-5, 5].forEach((cents) => {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = hz(m); o.detune.value = cents;
    o.connect(g); g.connect(lp); env(g, t, 1.4, 0.05, dur - 1.4, 2.2); o.start(t); o.stop(t + dur + 2.4);
  }));
}

function bass(t: number, m: number, dur: number) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = hz(m);
  o.connect(g); g.connect(bus!); env(g, t, 0.08, 0.16, dur * 0.4, dur * 0.8); o.start(t); o.stop(t + dur * 1.3);
}

function bell(t: number, m: number, peak: number) {
  const c = ctx!;
  [[1, 1, 2.4], [2, 0.28, 0.9], [3.01, 0.08, 0.5]].forEach(([mul, v, d]) => {
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = hz(m) * mul;
    o.connect(g); g.connect(bus!); env(g, t, 0.012, peak * v, 0, d); o.start(t); o.stop(t + d + 0.1);
  });
}

function pickNote(chord: number[]) {
  // 지난 음에서 가까운 음 위주로, 가끔 화음 음으로 착지
  const near = PENTA.filter((m) => Math.abs(m - lastNote) <= 5 && m !== lastNote);
  const pool = Math.random() < 0.3 ? chord.map((m) => m + 12).filter((m) => m >= 69) : (near.length ? near : PENTA);
  lastNote = pool[Math.floor(Math.random() * pool.length)];
  return lastNote;
}

function scheduleBar(t: number) {
  const ch = CHORDS[barNo % CHORDS.length];
  pad(t, ch.tones, BAR);
  bass(t, ch.root, BEAT * 2); bass(t + BEAT * 2, ch.root + (barNo % 2 ? 7 : 0), BEAT * 2);
  // 멜로디: 8분음표 자리마다 띄엄띄엄(첫 두 마디는 화음만으로 조용히 시작)
  if (barNo >= 2) {
    const busy = barNo % 8 < 4 ? 0.28 : 0.38;
    for (let i = 0; i < 8; i++) {
      const p = i % 2 ? busy * 0.5 : busy;
      if (Math.random() < p) bell(t + i * BEAT / 2 + (Math.random() - 0.5) * 0.02, pickNote(ch.tones), 0.07 + Math.random() * 0.03);
    }
  }
  barNo++;
}

function tick() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1; // 멈췄다 돌아왔을 때 밀린 마디는 건너뜀
  while (nextBar < ctx.currentTime + 1.2) { scheduleBar(nextBar); nextBar += BAR; }
}

/** 소리 켜기. 반드시 사용자가 누르거나 탭한 순간에 불러야 함(브라우저 자동재생 규칙). */
export function startBgm() {
  const c = setup(); if (!c || !master) return false;
  playing = true; shared().on = true;
  c.resume();
  const now = c.currentTime;
  master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
  master.gain.exponentialRampToValueAtTime(VOL, now + 3);
  if (!timer) { nextBar = now + 0.15; barNo = 0; tick(); timer = setInterval(tick, 250); }
  return true;
}

/** 소리 끄기: 1초 동안 부드럽게 줄인 뒤 멈춤. */
export function stopBgm() {
  playing = false; shared().on = false;
  if (!ctx || !master) return;
  const c = ctx, now = c.currentTime;
  master.gain.cancelScheduledValues(now); master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1);
  setTimeout(() => { if (playing) return; if (timer) { clearInterval(timer); timer = null; } c.suspend(); }, 1100);
}

export const BGM_KEY = 'ieum-bgm';
