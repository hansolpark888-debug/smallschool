/* 소리 (2026-12-09): 첫 화면 3D 장면 오른쪽 위에 있던 소리 버튼을 상단바로 올림(사용자 요청).
   곡은 원래 그 오르골 멜로디 그대로(직접 작곡·합성, 3/4박자 8마디 반복, 녹음 파일 없음).
   상단바는 화면을 옮겨도 그대로라 음악이 끊기지 않음. 다른 탭으로 가거나 화면이 꺼지면 잠시 멈춤.
   첫 화면 3D 장면의 동물 소리도 이 버튼을 따라감(window.__ieumSound, public/vendor/ieum3d.js). */

type Snd = { on: boolean; ctx: AudioContext | null; sfx: GainNode | null };
declare global { interface Window { __ieumSound?: Snd; webkitAudioContext?: typeof AudioContext } }

const SONG: { bpm: number; mel: [string | null, number][]; bass: string[] } = {
  bpm: 92,
  mel: [['E5', 1], ['G5', 1], ['C6', 1], ['B5', 1], ['G5', 1], ['E5', 1], ['F5', 1], ['A5', 1], ['D6', 1], ['C6', 3], ['A5', 1], ['F5', 1], ['D5', 1], ['G5', 1], ['E5', 1], ['C5', 1], ['D5', 1], ['G5', 1], ['B5', 1], ['C6', 2], [null, 1]],
  bass: ['C4', 'G3', 'F3', 'C4', 'F3', 'C4', 'G3', 'C4']
};
const hz = (nm: string) => { const i = ({ C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 } as Record<string, number>)[nm[0]]; return 440 * Math.pow(2, (i + (+nm[1] - 4) * 12) / 12); };

let ctx: AudioContext | null = null, out: GainNode | null = null, music: GainNode | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let playing = false;

function shared(): Snd {
  if (!window.__ieumSound) window.__ieumSound = { on: false, ctx: null, sfx: null };
  return window.__ieumSound;
}

function setup() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  out = ctx.createGain(); out.gain.value = 0.18; out.connect(ctx.destination);
  const s = shared(); s.ctx = ctx; s.sfx = out;
  document.addEventListener('visibilitychange', () => { if (!ctx || !playing) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });
  return ctx;
}

function boxNote(t0: number, f: number, peak: number, dur: number) {
  const c = ctx!;
  ([[1, 'sine', 1], [2, 'sine', 0.35], [1, 'triangle', 0.25]] as [number, OscillatorType, number][]).forEach(([m, type, v]) => {
    const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f * m; o.connect(g); g.connect(music!);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak * v, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.start(t0); o.stop(t0 + dur + 0.05);
  });
}

function startMusic() {
  const c = ctx!; if (music) return;
  music = c.createGain(); music.gain.value = 0.28; const d = c.createDelay(1), fb = c.createGain(); d.delayTime.value = 0.32; fb.gain.value = 0.25;
  music.connect(out!); music.connect(d); d.connect(fb); fb.connect(d); d.connect(out!);
  const beat = 60 / SONG.bpm; let next = c.currentTime + 0.3, mi = 0, bar = 0, beatInBar = 0;
  timer = setInterval(() => {
    if (c.state !== 'running') return;
    if (next < c.currentTime) next = c.currentTime + 0.1; // 멈췄다 돌아오면 밀린 음은 건너뜀
    while (next < c.currentTime + 0.6) {
      const [nm, len] = SONG.mel[mi]; if (beatInBar === 0) boxNote(next, hz(SONG.bass[bar % 8]), 0.16, beat * 3);
      if (nm) boxNote(next, hz(nm), 0.22, Math.max(1.1, len * beat * 1.4));
      next += len * beat; beatInBar += len; while (beatInBar >= 3) { beatInBar -= 3; bar++; } mi = (mi + 1) % SONG.mel.length;
    }
  }, 150);
}

/** 소리 켜기. 반드시 사용자가 누르거나 탭한 순간에 불러야 함(브라우저 자동재생 규칙). */
export function startBgm() {
  const c = setup(); if (!c) return false;
  playing = true; shared().on = true;
  c.resume(); startMusic();
  return true;
}

/** 소리 끄기 */
export function stopBgm() {
  playing = false; shared().on = false;
  ctx?.suspend();
}

export const BGM_KEY = 'ieum-bgm';
