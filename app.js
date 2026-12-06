/* Väck djuren — djuren sover i nattskogen och barnet lyssnar på ett läte,
   letar upp djuret som låter och väcker det med ett tryck. Lätet är frågan,
   den vaknande kroppen är kvittot. Sex rundor, stjärnor, fri lek efteråt.
   Ingen timer, inga minuspoäng, ingen förlust. */
'use strict';

// Skolappar's snippet (kotten.js from skolappar.org) counts rounds for class mode; nothing else is sent
const report = (name, value) => window.skolappar?.event(name, value);

const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const live = document.getElementById('sr');

const DJUR = {
  ko:   { namn: 'kon',    läte: 'mu',   f: '#fffaf2', d: '#e2d8c8' },
  far:  { namn: 'fåret',  läte: 'bä',   f: '#fdf6e6', d: '#e6d3b4' },
  gris: { namn: 'grisen', läte: 'nöff', f: '#f2aebc', d: '#d98ea0' },
  hund: { namn: 'hunden', läte: 'voff', f: '#bb7f52', d: '#96603a' }
};
const SORTER = ['ko', 'far', 'gris', 'hund'];
const ORDNING = ['ko', 'far', 'gris', 'hund', 'ko', 'far'];
const TOTAL = ORDNING.length;

const COL = {
  sky1: '#131b38', sky2: '#22305c', sky3: '#3c4f7d',
  snow: '#e6edf7', snowL: '#f6faff', snowD: '#c3d1e6',
  pine: '#16283f', pineD: '#0f1d2f', pineL: '#213a55',
  trunk: '#2b2333',
  ink: '#2f3a4b', dim: '#6b7a8d', cream: '#fffdf7',
  star: '#ffd257', starD: '#dfa616',
  moon: '#fff4cf'
};

let W = 0, H = 0, DPR = 1, U = 1, porträtt = true;
const L = {
  gy: 0, s: 180, slots: [], bubble: { x: 0, y: 0, w: 0, h: 0 },
  home: { x: 0, y: 0, r: 26 }, starsY: 0, starsX0: 0,
  playX: 0, playY: 0, playR: 0,
  againX: 0, againY: 0, againR: 0, friX: 0, friY: 0, friR: 0,
  kottenX: 0, kottenY: 0, kottenS: 1
};

const G = {
  screen: 'intro',           // intro | spel | klar | fri
  t: 0, last: 0,
  runda: 0, svar: 'ko', djur: [], löSt: false, fel: 0, hint: false,
  stars: 0, token: 0, klarT: 0, förstaFörsök: 0,
  hits: [], sparks: [], confetti: [],
  pulse: 0, speakPulse: 0, mening: '',
  errs: []
};

/* ---------------- små hjälpmedel ---------------- */
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function rr(x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function el(cx, cy, rx, ry, col, rot) {
  ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(rx), Math.abs(ry), rot || 0, 0, Math.PI * 2);
  ctx.fillStyle = col; ctx.fill();
}
function ci(cx, cy, r, col) { ctx.beginPath(); ctx.arc(cx, cy, Math.abs(r), 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); }
function tri(a, b, c, col) {
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
  ctx.closePath(); ctx.fillStyle = col; ctx.fill();
}
function starPath(cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r;
    i ? ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
      : ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
}
function star(cx, cy, r, col, col2) {
  starPath(cx, cy, r); ctx.fillStyle = col; ctx.fill();
  if (col2) { ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.strokeStyle = col2; ctx.stroke(); }
}
function text(str, x, y, size, col, align, weight) {
  ctx.font = (weight || 'bold') + ' ' + Math.round(size) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = col; ctx.fillText(str, x, y);
}
function fitText(str, x, y, size, maxW, col, align, weight) {
  let s = size;
  ctx.font = 'bold ' + Math.round(s) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  while (ctx.measureText(str).width > maxW && s > 10) {
    s -= 1;
    ctx.font = 'bold ' + Math.round(s) + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  }
  text(str, x, y, s, col, align, weight);
}

/* ---------------- ljud ---------------- */
let actx = null;
function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, type, vol, delay, slideTo) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol || 0.05, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
const sfx = {
  chime: () => { tone(880, 0.12, 'sine', 0.04, 0); tone(1175, 0.22, 'sine', 0.035, 0.11); },
  star: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.2, 'sine', 0.05, i * 0.09)); },
  wrong: () => { tone(300, 0.16, 'sine', 0.035, 0, 230); tone(220, 0.2, 'sine', 0.03, 0.13, 180); },
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.32, 'triangle', 0.045, i * 0.13)); },
  plopp: () => tone(560, 0.09, 'sine', 0.04, 0, 760)
};

/* lätena: riktiga djurläten (ljud/djur-<djur>.mp3, gjorda med ElevenLabs ljudeffekter) –
   pipen nedan spelas bara om filen inte går att spela */
let djurLjud = null;
function läte(kind) {
  G.speakPulse = 1;
  try {
    if (djurLjud) { djurLjud.pause(); djurLjud = null; }
    const a = new Audio('ljud/djur-' + kind + '.mp3');
    djurLjud = a;
    const p = a.play();
    if (p && p.catch) p.catch(() => pip(kind));
    return;
  } catch (e) { /* inget ljudelement – pip i stället */ }
  pip(kind);
}
function pip(kind) {
  if (kind === 'ko') {
    tone(148, 0.5, 'sawtooth', 0.055, 0, 104);
    tone(150, 0.44, 'sine', 0.03, 0.06, 108);
  } else if (kind === 'far') {
    for (let i = 0; i < 8; i++) tone(i % 2 ? 505 : 575, 0.13, 'triangle', 0.05, i * 0.105);
  } else if (kind === 'gris') {
    for (let i = 0; i < 3; i++) {
      tone(196, 0.1, 'square', 0.045, i * 0.17, 118);
      tone(140, 0.07, 'sawtooth', 0.028, i * 0.17 + 0.05, 96);
    }
  } else if (kind === 'hund') {
    [0, 0.28].forEach(d => {
      tone(338, 0.13, 'square', 0.05, d, 178);
      tone(190, 0.12, 'triangle', 0.03, d + 0.01, 130);
    });
  }
}

/* ---------------- röst ---------------- */
let röst = null;
function say(str, now) {
  /* rösten är en inspelad mp3-fil (Shipholm TTS) – saknas den är appen tyst */
  if (!str) return;
  if (window.__rost && window.__rost(str)) return;
}

/* ---------------- layout ---------------- */
function layout() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = Math.max(300, window.innerWidth);
  H = Math.max(300, window.innerHeight);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  porträtt = H > W;
  U = clamp(Math.min(W, H) / 760, 0.62, 1.3);

  L.gy = Math.round(H * (porträtt ? 0.665 : 0.715));

  const bubW = Math.min(W * 0.62, 560);
  L.bubble = { x: Math.max(84, W * 0.5 - bubW / 2), y: H * 0.025, w: bubW, h: clamp(H * 0.085, 62, 96) };

  L.starsY = L.bubble.y + L.bubble.h + 26 * U;
  L.starsX0 = W - 16 * U;

  L.home = { x: 16 * U + 24 * U, y: L.bubble.y + L.bubble.h + 26 * U, r: 24 * U };

  L.s = clamp(Math.min(W / 4.25, H * 0.255), 88, 230);
  L.slots = [0.25, 0.5, 0.75].map(fx => ({ x: W * fx }));

  L.kottenS = clamp(Math.min(W, H) * 0.30, 100, 210);
  L.kottenX = W * 0.5;
  L.kottenY = H * (porträtt ? 0.60 : 0.70);

  L.playR = clamp(Math.min(W, H) * 0.085, 38, 66);
  L.playX = W * 0.5;
  L.playY = H * (porträtt ? 0.80 : 0.82);

  L.againR = clamp(Math.min(W, H) * 0.068, 32, 54);
  L.againX = W * 0.36; L.againY = H * (porträtt ? 0.34 : 0.33);
  L.friR = L.againR;
  L.friX = W * 0.64; L.friY = L.againY;
}

/* ---------------- scen ---------------- */
function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, L.gy + 20);
  g.addColorStop(0, COL.sky1);
  g.addColorStop(0.55, COL.sky2);
  g.addColorStop(1, COL.sky3);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // stjärnor
  for (let i = 0; i < 46; i++) {
    const x = hash(i * 3.1) * W;
    const y = hash(i * 7.7) * L.gy * 0.82;
    const r = (0.7 + hash(i * 5.3) * 1.5) * U;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.3 + i));
    ctx.globalAlpha = tw;
    ci(x, y, r, '#dfe8ff');
  }
  ctx.globalAlpha = 1;

  // måne
  const mx = W * 0.11, my = H * (porträtt ? 0.32 : 0.33), mr = clamp(Math.min(W, H) * 0.055, 26, 52);
  const mg = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 2.6);
  mg.addColorStop(0, 'rgba(255,244,207,.35)');
  mg.addColorStop(1, 'rgba(255,244,207,0)');
  ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, mr * 2.6, 0, Math.PI * 2); ctx.fill();
  ci(mx, my, mr, COL.moon);
  ci(mx - mr * 0.3, my - mr * 0.2, mr * 0.16, 'rgba(226,214,170,.75)');
  ci(mx + mr * 0.28, my + mr * 0.25, mr * 0.22, 'rgba(226,214,170,.6)');
  ci(mx + mr * 0.12, my - mr * 0.42, mr * 0.1, 'rgba(226,214,170,.5)');
}

function drawGran(x, baseY, h, col) {
  const w = h * 0.52;
  ctx.fillStyle = COL.trunk;
  ctx.fillRect(x - h * 0.035, baseY - h * 0.12, h * 0.07, h * 0.14);
  for (let i = 0; i < 3; i++) {
    const yy = baseY - h * (0.10 + i * 0.26);
    const ww = w * (1 - i * 0.24);
    const hh = h * 0.42;
    tri([x - ww / 2, yy], [x + ww / 2, yy], [x, yy - hh], col);
    // snö på grenen
    ctx.globalAlpha = 0.16;
    tri([x - ww / 2, yy], [x + ww / 2, yy], [x, yy - hh * 0.34], '#eaf2ff');
    ctx.globalAlpha = 1;
  }
}

function drawGround(t) {
  const g = ctx.createLinearGradient(0, L.gy - 10, 0, H);
  g.addColorStop(0, COL.snowL);
  g.addColorStop(0.45, COL.snow);
  g.addColorStop(1, COL.snowD);
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, L.gy);
  for (let x = 0; x <= W; x += 24) {
    const y = L.gy - 6 + Math.sin(x / 130 + 0.7) * 7 + Math.sin(x / 57) * 3;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = g; ctx.fill();

  // mjuka drivor
  for (let i = 0; i < 7; i++) {
    const x = hash(i * 11.3) * W, y = L.gy + (0.12 + hash(i * 4.7) * 0.55) * (H - L.gy);
    el(x, y, (60 + hash(i * 9.1) * 120) * U, (12 + hash(i * 2.3) * 16) * U, 'rgba(255,255,255,.42)');
  }
}

/* ---------------- djuren ----------------
   lokala enheter: 100 breda, fötterna på y = 0, kroppen uppåt (negativt y) */
function ögon(lx, ly, r, öppen, färg) {
  ctx.strokeStyle = färg; ctx.lineWidth = Math.max(1.6, r * 0.75); ctx.lineCap = 'round';
  if (öppen) {
    ci(lx, ly, r, färg);
    ci(lx + r * 0.34, ly - r * 0.36, r * 0.3, '#ffffff');
  } else {
    ctx.beginPath(); ctx.arc(lx, ly - r * 0.4, r, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  }
}
function svans(x, y, len, vift, col) {
  ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - len * 0.7, y - len * 0.25 + vift, x - len, y - len * 0.7 + vift * 1.4);
  ctx.stroke();
}

function drawKo(wa, t) {
  const br = 1 + Math.sin(t * 2.1) * 0.02 * (1 - wa);
  ctx.save(); ctx.scale(1, br);
  // ben
  [[-30, 22], [-20, 16], [18, 16], [28, 22]].forEach(([x, w]) => {
    ctx.fillStyle = '#e7dfd0'; ctx.fillRect(x, -20, w * 0.7, 20);
    ctx.fillStyle = '#4b4b55'; ctx.fillRect(x, -6, w * 0.7, 6);
  });
  svans(-44, -42, 16, Math.sin(t * 2.4) * 5 * wa, '#d9cfc0');
  // kropp
  el(-4, -38, 46, 30, DJUR.ko.f);
  ctx.strokeStyle = 'rgba(120,110,98,.28)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(-4, -38, 46, 30, 0, 0, Math.PI * 2); ctx.stroke();
  // fläckar
  el(-22, -46, 13, 10, '#4b4b55', -0.2);
  el(8, -32, 11, 8, '#4b4b55', 0.3);
  el(-6, -26, 7, 5.5, '#4b4b55', 0.1);
  // huvud
  const hx = 28 + wa * 8, hy = -18 - wa * 34;
  el(hx - 15, hy - 8, 7, 5, '#e7dfd0', -0.4);
  el(hx + 15, hy - 8, 7, 5, '#e7dfd0', 0.4);
  tri([hx - 13, hy - 15], [hx - 6, hy - 20], [hx - 12, hy - 22], '#d9b382');
  tri([hx + 13, hy - 15], [hx + 6, hy - 20], [hx + 12, hy - 22], '#d9b382');
  ci(hx, hy, 19, DJUR.ko.f);
  ctx.strokeStyle = 'rgba(120,110,98,.3)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(hx, hy, 19, 0, Math.PI * 2); ctx.stroke();
  el(hx + 9, hy + 7, 12, 9, '#f2b8bd');
  ci(hx + 5, hy + 6, 1.9, '#a9707a'); ci(hx + 13, hy + 6, 1.9, '#a9707a');
  ögon(hx - 5, hy - 3, 2.9, wa > 0.5, '#3f4b58');
  ögon(hx + 7, hy - 4, 2.9, wa > 0.5, '#3f4b58');
  ctx.restore();
}

function drawFar(wa, t) {
  const br = 1 + Math.sin(t * 2.4) * 0.022 * (1 - wa);
  ctx.save(); ctx.scale(1, br);
  ctx.fillStyle = '#6b5a4a';
  [[-26, 6], [-16, 6], [14, 6], [24, 6]].forEach(([x, w]) => ctx.fillRect(x, -18, w, 18));
  ctx.fillStyle = '#4d4038';
  [[-26, 6], [-16, 6], [14, 6], [24, 6]].forEach(([x, w]) => ctx.fillRect(x, -5, w, 5));
  [[-16, -46, 26], [4, -52, 25], [-32, -36, 20], [16, -38, 20], [0, -33, 22], [-8, -54, 18]].forEach(([x, y, r]) => {
    ci(x, y, r, DJUR.far.f);
  });
  ctx.globalAlpha = 0.85;
  ci(-20, -56, 14, '#fffdf7'); ci(8, -60, 12, '#fffdf7');
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(160,140,110,.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(-4, -42, 46, 25, 0, 0, Math.PI * 2); ctx.stroke();

  const hx = 30 + wa * 4, hy = -30 - wa * 26;
  el(hx - 15, hy - 4, 9, 5, '#d9bb95', -0.5);
  el(hx + 15, hy - 4, 9, 5, '#d9bb95', 0.5);
  ci(hx, hy, 16, '#f0dcc0');
  ci(hx - 5, hy - 11, 8, '#fbf3e0');
  el(hx + 8, hy + 5, 8, 6, '#e6cbab');
  ci(hx + 11, hy + 4, 1.6, '#8a6a54');
  ögon(hx - 4, hy - 2, 2.6, wa > 0.5, '#4a3f38');
  ögon(hx + 6, hy - 3, 2.6, wa > 0.5, '#4a3f38');
  ctx.restore();
}

function drawGris(wa, t) {
  const br = 1 + Math.sin(t * 2.6) * 0.022 * (1 - wa);
  ctx.save(); ctx.scale(1, br);
  ctx.fillStyle = '#e39aa9';
  [[-26, 12], [-8, 12], [14, 12], [28, 12]].forEach(([x, w]) => {
    ctx.fillRect(x, -16, w, 16);
    ctx.fillStyle = '#c97f8f'; ctx.fillRect(x, -4, w, 4); ctx.fillStyle = '#e39aa9';
  });
  // knorrsvans
  ctx.strokeStyle = '#d98ea0'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-46, -42 + Math.sin(t * 3) * 2 * wa, 7, 0.2, Math.PI * 1.7);
  ctx.stroke();
  el(0, -36, 44, 28, DJUR.gris.f);
  ctx.strokeStyle = 'rgba(160,110,120,.32)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, -36, 44, 28, 0, 0, Math.PI * 2); ctx.stroke();

  const hx = 30 + wa * 6, hy = -28 - wa * 28;
  tri([hx - 16, hy - 10], [hx - 4, hy - 20], [hx - 2, hy - 6], '#e39aa9');
  tri([hx + 16, hy - 10], [hx + 4, hy - 20], [hx + 2, hy - 6], '#e39aa9');
  ci(hx, hy, 17, DJUR.gris.f);
  el(hx + 12, hy + 4, 9, 7, '#f6bfc9');
  ci(hx + 9, hy + 4, 1.7, '#a86d7c'); ci(hx + 15, hy + 4, 1.7, '#a86d7c');
  ögon(hx - 5, hy - 4, 2.7, wa > 0.5, '#4a3f38');
  ögon(hx + 5, hy - 5, 2.7, wa > 0.5, '#4a3f38');
  ctx.restore();
}

function drawHund(wa, t) {
  const br = 1 + Math.sin(t * 2.3) * 0.022 * (1 - wa);
  ctx.save(); ctx.scale(1, br);
  ctx.fillStyle = '#96603a';
  [[-26, 11], [-10, 11], [14, 11], [26, 11]].forEach(([x, w]) => ctx.fillRect(x, -18, w, 18));
  svans(-42, -48, 20, Math.sin(t * 7) * 18 * wa, '#bb7f52');
  el(0, -40, 42, 26, DJUR.hund.f);
  el(-8, -38, 30, 17, '#c98d5e');
  ctx.strokeStyle = 'rgba(120,80,50,.35)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(0, -40, 42, 26, 0, 0, Math.PI * 2); ctx.stroke();

  const hx = 30 + wa * 6, hy = -34 - wa * 28;
  el(hx - 14, hy + 4, 9, 15, '#96603a', 0.25 + Math.sin(t * 3) * 0.05 * wa);
  ci(hx, hy, 18, '#c8834f');
  el(hx + 12, hy + 5, 11, 8, '#e2b78c');
  ci(hx + 19, hy + 3, 3.2, '#3b2c28');
  if (wa > 0.5) {
    ctx.fillStyle = '#e5757f';
    rr(hx + 10, hy + 9, 9, 8 + Math.sin(t * 6) * 1.5, 3); ctx.fill();
    ctx.strokeStyle = '#a34a52'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(hx + 14.5, hy + 10); ctx.lineTo(hx + 14.5, hy + 16); ctx.stroke();
  }
  ögon(hx - 5, hy - 4, 2.9, wa > 0.5, '#3b2c28');
  ögon(hx + 6, hy - 5, 2.9, wa > 0.5, '#3b2c28');
  ctx.restore();
}

function drawDjur(kind, x, fy, s, wa, t, glow, wrongT) {
  const sc = s / 100;
  // skugga
  ctx.globalAlpha = 0.22;
  el(x, fy + 2, s * 0.44, s * 0.075, '#1a2740');
  ctx.globalAlpha = 1;

  if (glow) {
    const p = 0.55 + 0.45 * Math.sin(t * 4);
    const g = ctx.createRadialGradient(x, fy - s * 0.42, s * 0.18, x, fy - s * 0.42, s * 0.95);
    g.addColorStop(0, 'rgba(255,226,130,' + (0.55 * p) + ')');
    g.addColorStop(1, 'rgba(255,226,130,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, fy - s * 0.42, s * 0.95, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,130,' + (0.5 + 0.5 * p) + ')';
    ctx.lineWidth = Math.max(3, s * 0.022);
    ctx.beginPath(); ctx.ellipse(x, fy - s * 0.45, s * 0.6, s * 0.52, 0, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.save();
  ctx.translate(x, fy);
  if (wrongT > 0) ctx.rotate(Math.sin(wrongT * 34) * 0.07 * (wrongT / 0.7));
  ctx.scale(sc, sc);
  const tt = t + (x % 7);
  if (kind === 'ko') drawKo(wa, tt);
  else if (kind === 'far') drawFar(wa, tt);
  else if (kind === 'gris') drawGris(wa, tt);
  else drawHund(wa, tt);
  ctx.restore();

  // Zzz när djuret sover
  if (wa < 0.35) {
    const al = (1 - wa / 0.35);
    for (let i = 0; i < 3; i++) {
      const ph = ((t * 0.42 + i * 0.34) % 1);
      const zx = x + s * (0.22 + ph * 0.16) + Math.sin(ph * 7 + i) * s * 0.02;
      const zy = fy - s * (0.78 + ph * 0.3);
      ctx.globalAlpha = al * (1 - ph) * 0.85;
      text('z', zx, zy, s * (0.13 + ph * 0.07), '#dfe8ff');
    }
    ctx.globalAlpha = 1;
  }
}

/* ---------------- hubb: knappar och HUD ---------------- */
function drawVidare(cx, cy, r, t, typ, tint) {
  const p = 1 + 0.035 * Math.sin(t * 6.2);
  ctx.save(); ctx.translate(cx, cy); ctx.scale(p, p);
  ctx.shadowColor = 'rgba(10,16,32,.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
  ci(0, 0, r, tint || '#6cc3ae');
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ci(0, -r * 0.06, r * 0.94, 'rgba(255,255,255,.12)');
  ctx.fillStyle = '#fffdf7';
  if (typ === 'play') {
    tri([-r * 0.26, -r * 0.34], [-r * 0.26, r * 0.34], [r * 0.38, 0], '#fffdf7');
  } else if (typ === 'right') {
    ctx.strokeStyle = '#fffdf7'; ctx.lineWidth = r * 0.17; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.3); ctx.lineTo(r * 0.2, 0); ctx.lineTo(-r * 0.1, r * 0.3); ctx.stroke();
  } else {
    ctx.strokeStyle = '#fffdf7'; ctx.lineWidth = r * 0.16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38, -0.4, Math.PI * 1.5); ctx.stroke();
    tri([r * 0.12, -r * 0.62], [r * 0.52, -r * 0.42], [r * 0.16, -r * 0.16], '#fffdf7');
  }
  ctx.restore();
  return { x: cx - r * 1.05, y: cy - r * 1.05, w: r * 2.1, h: r * 2.1 };
}

function drawHörIkon(x, y, r, col) {
  ctx.fillStyle = col;
  // högtalare
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y - r * 0.28);
  ctx.lineTo(x - r * 0.2, y - r * 0.28);
  ctx.lineTo(x + r * 0.12, y - r * 0.62);
  ctx.lineTo(x + r * 0.12, y + r * 0.62);
  ctx.lineTo(x - r * 0.2, y + r * 0.28);
  ctx.lineTo(x - r * 0.55, y + r * 0.28);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, r * 0.13); ctx.lineCap = 'round';
  const k = 1 + 0.18 * Math.sin(G.pulse * 5);
  [0.36, 0.62].forEach((rr2, i) => {
    ctx.beginPath();
    ctx.arc(x + r * 0.05, y, r * rr2 * (i ? k : 1), -0.7, 0.7);
    ctx.stroke();
  });
}

/* hem-knappens tryckyta: minst 44 px även när knappen ritas liten på en telefon */
function hemYta() {
  const r = Math.max(L.home.r, 22);
  return { kind: 'hem', x: L.home.x - r, y: L.home.y - r, w: r * 2, h: r * 2 };
}
function drawHome(x, y, r) {
  ctx.globalAlpha = 0.9;
  ci(x, y, r, 'rgba(20,30,58,.5)');
  ctx.strokeStyle = '#e6edf7'; ctx.lineWidth = Math.max(2.2, r * 0.14); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.45, y - r * 0.02);
  ctx.lineTo(x, y - r * 0.42);
  ctx.lineTo(x + r * 0.45, y - r * 0.02);
  ctx.stroke();
  ctx.strokeRect(x - r * 0.32, y - r * 0.04, r * 0.64, r * 0.46);
  ctx.globalAlpha = 1;
}

function drawBubbla(t) {
  const b = L.bubble;
  const pulse = 1 + 0.012 * Math.sin(t * 3);
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.scale(pulse, pulse);
  ctx.shadowColor = 'rgba(8,14,28,.35)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  rr(-b.w / 2, -b.h / 2, b.w, b.h, b.h / 2);
  ctx.fillStyle = 'rgba(255,253,247,.96)'; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

  const iconR = b.h * 0.30;
  const ix = -b.w * 0.34;
  drawHörIkon(ix, 0, iconR, '#2f3a4b');

  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  text('Lyssna!', ix + iconR * 1.8, -b.h * 0.10, b.h * 0.32, COL.ink, 'left');
  text('tryck för att höra igen', ix + iconR * 1.8, b.h * 0.22, b.h * 0.19, COL.dim, 'left', 'bold');
  ctx.restore();
}

function drawStjärnRad(n, t) {
  const r = clamp(14 * U, 10, 20);
  const gap = r * 2.5;
  // bakgrundsplatta
  const x0 = L.starsX0 - r * 0.9;
  const left = x0 - gap * (TOTAL - 1) - r * 1.3;
  const right = x0 + r * 1.3;
  rr(left, L.starsY - r * 1.5, right - left, r * 3, r * 1.4);
  ctx.fillStyle = 'rgba(16,24,48,.42)'; ctx.fill();
  for (let i = 0; i < TOTAL; i++) {
    const x = x0 - i * gap;
    if (i < n) star(x, L.starsY, r, COL.star, COL.starD);
    else { starPath(x, L.starsY, r); ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fill(); }
  }
}

/* ---------------- partiklar ---------------- */
function gnistor(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 150;
    G.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 1, col: i % 3 ? '#ffd257' : '#fffdf7', r: 2 + Math.random() * 3 });
  }
}
function konfetti() {
  for (let i = 0; i < 60; i++) {
    G.confetti.push({
      x: Math.random() * W, y: -20 - Math.random() * H * 0.3,
      vx: (Math.random() - 0.5) * 60, vy: 90 + Math.random() * 140,
      rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6,
      col: ['#ffd257', '#6cc3ae', '#f2b8bd', '#9aa8f0', '#fffdf7'][i % 5], s: 5 + Math.random() * 7
    });
  }
}

/* ---------------- spel ----------------- */
function startSpel() {
  audio();
  G.screen = 'spel'; G.stars = 0; G.runda = 0; G.klarT = 0; G.förstaFörsök = 0;
  G.sparks = []; G.confetti = [];
  report('round_start');   // a round = the six animals of one game
  startRunda(0);
}

function startRunda(n) {
  const tok = ++G.token;
  G.runda = n;
  G.svar = ORDNING[n % ORDNING.length];
  const andra = SORTER.filter(k => k !== G.svar);
  for (let i = andra.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = andra[i]; andra[i] = andra[j]; andra[j] = t; }
  const val = [G.svar, andra[0], andra[1]];
  for (let i = val.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = val[i]; val[i] = val[j]; val[j] = t; }
  G.djur = val.map(k => ({ kind: k, wa: 0, target: 0, wrongT: 0, glow: false, ph: Math.random() * 6 }));
  G.löSt = false; G.fel = 0; G.hint = false;
  sfx.chime();
  setTimeout(() => {
    if (G.token !== tok || G.löSt || G.screen !== 'spel') return;
    say('Vem låter så?');
    setTimeout(() => { if (G.token === tok && !G.löSt && G.screen === 'spel') läte(G.svar); }, 1600);
  }, 350);
}

function frågaIgen() {
  if (G.löSt || G.screen !== 'spel') return;
  sfx.chime();
  setTimeout(() => { if (!G.löSt && G.screen === 'spel') läte(G.svar); }, 250);
}

function rätt(i) {
  const a = G.djur[i];
  G.löSt = true;
  a.target = 1;
  G.stars++;
  if (G.fel === 0) G.förstaFörsök++;
  sfx.star();
  gnistor(L.slots[i].x, L.gy - L.s * 0.5, 22);
  say('Ja! Det var ' + DJUR[a.kind].namn + '.', true);
  setTimeout(() => läte(a.kind), 900);
  const tok = G.token;
  setTimeout(() => {
    if (G.token !== tok) return;
    if (G.screen !== 'spel') return;
    if (G.runda + 1 >= TOTAL) slut();
    else startRunda(G.runda + 1);
  }, 2700);
}

function fel(i) {
  const a = G.djur[i];
  a.wrongT = 0.7;
  G.fel++;
  report('hint');   // a wrong animal: the child listens and tries again
  sfx.wrong();
  say(G.fel === 1 ? 'Nej. Lyssna igen!' : 'Nej. Titta, det lyser!', true);
  const tok = G.token;
  setTimeout(() => {
    if (G.token !== tok || G.löSt || G.screen !== 'spel') return;
    if (G.fel >= 2) {
      G.hint = true;
      G.djur.forEach(d => { d.glow = (d.kind === G.svar); });
    }
    läte(G.svar);
  }, 1500);
}

function slut() {
  G.screen = 'klar'; G.klarT = 0;
  report('round_done', Math.round(100 * G.förstaFörsök / TOTAL));
  G.djur.forEach(a => { a.target = 1; });
  sfx.win();
  konfetti();
  say('Alla djuren är vakna! Bra jobbat!', true);
}

function startFri() {
  audio();
  G.screen = 'fri'; G.klarT = 0; G.confetti = [];
  G.djur = SORTER.map(k => ({ kind: k, wa: 0.35, target: 0, wrongT: 0, glow: false, ph: Math.random() * 6, friT: 0 }));
  G.löSt = true;
  say('Lek fritt! Tryck på ett djur.', true);
}

function goIntro() {
  if (window.__rostStopp) window.__rostStopp();
  G.token++;
  G.screen = 'intro';
  G.confetti = []; G.sparks = [];
  G.djur = SORTER.map(k => ({ kind: k, wa: 0, target: 0, wrongT: 0, glow: false, ph: Math.random() * 6 }));
  say('', true);
}

/* ---------------- tryck ---------------- */
function punkter(e) {
  const r = cv.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}
function hitAt(x, y) {
  for (let i = G.hits.length - 1; i >= 0; i--) {
    const h = G.hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}
function onDown(e) {
  audio();
  const p = punkter(e);
  const h = hitAt(p.x, p.y);
  if (!h) return;
  if (h.kind === 'hör') { frågaIgen(); return; }
  if (h.kind === 'hem') { goIntro(); return; }
  if (h.kind === 'play') { startSpel(); return; }
  if (h.kind === 'again') { startSpel(); return; }
  if (h.kind === 'fri') { startFri(); return; }
  if (h.kind === 'djur') {
    const i = h.idx;
    if (G.screen === 'spel') {
      if (G.löSt) return;
      const a = G.djur[i];
      if (a.kind === G.svar) rätt(i); else fel(i);
    } else if (G.screen === 'fri') {
      const a = G.djur[i];
      a.target = a.target > 0.5 ? 0 : 1;
      a.friT = G.t;
      if (a.target > 0.5) {
        sfx.plopp();
        say(DJUR[a.kind].namn.charAt(0).toUpperCase() + DJUR[a.kind].namn.slice(1) + ' säger ' + DJUR[a.kind].läte + '!', true);
        setTimeout(() => läte(a.kind), 800);
        gnistor(L.slots[i].x, L.gy - L.s * 0.5, 10);
      }
    }
  }
}
cv.addEventListener('pointerdown', onDown, { passive: true });
cv.addEventListener('contextmenu', e => e.preventDefault());

/* ---------------- rita ---------------- */
function drawIntro(t) {
  fitText('Väck djuren', W * 0.5, H * (porträtt ? 0.15 : 0.13), clamp(W * 0.105, 30, 74), W * 0.86, '#fffdf7', 'center');
  fitText('Lyssna — vem sover i skogen?', W * 0.5, H * (porträtt ? 0.215 : 0.21), clamp(Math.min(W, H) * 0.042, 15, 26), W * 0.84, '#c9d6ef', 'center');

  const s = clamp(Math.min(W * 0.24, H * 0.22), 100, 200);
  const xs = [0.15, 0.38, 0.62, 0.85].map(f => W * f);
  G.djur.forEach((a, i) => {
    drawDjur(a.kind, xs[i], L.gy, s * 0.82, 0.12 + 0.1 * Math.sin(t * 1.6 + a.ph), t, false, 0);
  });

  const pb = drawVidare(L.playX, L.playY, L.playR, t, 'play', '#6cc3ae');
  G.hits.push({ kind: 'play', x: pb.x, y: pb.y, w: pb.w, h: pb.h });
  text('tryck för att lyssna', L.playX, L.playY + L.playR * 1.55, clamp(W * 0.026, 12, 17), '#4d5d80');   /* mörk nog att läsa på snön */
}

function drawSpel(t) {
  G.djur.forEach((a, i) => {
    const x = L.slots[i].x;
    a.wa += (a.target - a.wa) * Math.min(1, 0.12);
    if (a.wrongT > 0) a.wrongT = Math.max(0, a.wrongT - 0.016);
    const hop = a.wa > 0.9 ? Math.abs(Math.sin(t * 3.2)) * L.s * 0.05 : 0;
    drawDjur(a.kind, x, L.gy - hop, L.s, a.wa, t, a.glow, a.wrongT);
    G.hits.push({ kind: 'djur', idx: i, x: x - L.s * 0.62, y: L.gy - L.s * 1.0, w: L.s * 1.24, h: L.s * 1.05 });
    if (a.glow) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      const ay = L.gy - L.s * 1.10 - Math.abs(Math.sin(t * 3)) * L.s * 0.05;
      ctx.globalAlpha = 0.7 + 0.3 * pulse;
      tri([x - L.s * 0.10, ay], [x + L.s * 0.10, ay], [x, ay + L.s * 0.13], '#ffd257');
      ctx.globalAlpha = 1;
    }
  });

  drawBubbla(t);
  G.hits.push({ kind: 'hör', x: L.bubble.x, y: L.bubble.y, w: L.bubble.w, h: L.bubble.h });
  drawStjärnRad(G.stars, t);
  drawHome(L.home.x, L.home.y, L.home.r);
  G.hits.push(hemYta());
}

function drawKlar(t) {
  G.djur.forEach((a, i) => {
    a.wa += (1 - a.wa) * Math.min(1, 0.1);
    const hop = Math.abs(Math.sin(t * 2.4 + i * 0.9)) * L.s * 0.10;
    drawDjur(a.kind, L.slots[i].x, L.gy - hop, L.s * 0.82, 1, t, false, 0);
  });
  fitText('Alla är vakna!', W * 0.5, H * (porträtt ? 0.185 : 0.20), clamp(W * 0.075, 26, 56), W * 0.86, '#fffdf7');
  drawStjärnRad(TOTAL, t);
  const ab = drawVidare(L.againX, L.againY, L.againR, t, 'again', '#6cc3ae');
  const fb = drawVidare(L.friX, L.friY, L.friR, t, 'play', '#e9a13b');
  G.hits.push({ kind: 'again', x: ab.x, y: ab.y, w: ab.w, h: ab.h });
  G.hits.push({ kind: 'fri', x: fb.x, y: fb.y, w: fb.w, h: fb.h });
  text('igen', L.againX, L.againY + L.againR * 1.5, clamp(W * 0.024, 12, 16), '#b9c6e2');
  text('lek fritt', L.friX, L.friY + L.friR * 1.5, clamp(W * 0.024, 12, 16), '#b9c6e2');
  drawHome(L.home.x, L.home.y, L.home.r);
  G.hits.push(hemYta());
}

function drawFri(t) {
  const s = clamp(Math.min(W, H) * 0.30, 96, 200);
  const xs = [0.16, 0.38, 0.62, 0.84].map(f => W * f);
  G.djur.forEach((a, i) => {
    a.wa += (a.target - a.wa) * Math.min(1, 0.1);
    const hop = a.wa > 0.9 ? Math.abs(Math.sin(t * 2.6 + i)) * s * 0.05 : 0;
    drawDjur(a.kind, xs[i], L.gy - hop, s, a.wa, t, false, a.wrongT);
    G.hits.push({ kind: 'djur', idx: i, x: xs[i] - s * 0.62, y: L.gy - s * 1.0, w: s * 1.24, h: s * 1.05 });
  });
  fitText('Lek fritt — tryck på ett djur', W * 0.5, L.bubble.y + L.bubble.h * 0.5, clamp(W * 0.032, 14, 22), W * 0.8, '#dfe8ff');
  drawHome(L.home.x, L.home.y, L.home.r);
  G.hits.push(hemYta());
}

function draw(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  G.hits = [];
  drawSky(t);
  // granar bakom
  for (let i = 0; i < 9; i++) {
    const x = (i + 0.3 + hash(i * 2.2) * 0.5) * W / 9;
    const h = H * (0.16 + hash(i * 6.6) * 0.14);
    drawGran(x, L.gy + 6, h, i % 2 ? COL.pine : COL.pineD);
  }
  drawGround(t);
  // granar fram, i kanterna
  drawGran(W * 0.045, L.gy + 18, H * 0.26, COL.pineD);
  drawGran(W * 0.955, L.gy + 14, H * 0.23, COL.pine);

  if (G.screen === 'intro') drawIntro(t);
  else if (G.screen === 'spel') drawSpel(t);
  else if (G.screen === 'klar') drawKlar(t);
  else if (G.screen === 'fri') drawFri(t);

  // partiklar
  G.sparks.forEach(p => {
    p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.vy += 260 * 0.016; p.life -= 0.02;
    ctx.globalAlpha = Math.max(0, p.life);
    star(p.x, p.y, p.r, p.col);
  });
  G.sparks = G.sparks.filter(p => p.life > 0);
  ctx.globalAlpha = 1;
  G.confetti.forEach(c => {
    c.x += c.vx * 0.016; c.y += c.vy * 0.016; c.vy += 40 * 0.016; c.rot += c.vr * 0.016;
    if (c.y > H + 30) { c.y = -20; c.x = Math.random() * W; }
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillStyle = c.col; ctx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2);
    ctx.restore();
  });

  // spill över skärmen (lgr22-märket bor i HTML, ovanpå)
}

/* ---------------- loop ---------------- */
function frame(ts) {
  try {
    if (!G.last) G.last = ts;
    const dt = Math.min(0.05, (ts - G.last) / 1000);
    G.last = ts;
    G.t += dt;
    G.pulse += dt;
    if (window.innerWidth !== W || window.innerHeight !== H) layout();
    if (G.screen === 'spel' || G.screen === 'fri' || G.screen === 'klar') {
      if (G.screen === 'klar') G.klarT += dt;
    }
    draw(G.t);
  } catch (err) {
    G.errs.push(String(err));
    if (G.errs.length > 6) G.errs.shift();
  }
  requestAnimationFrame(frame);
}

window.__vk = {
  state: () => ({
    screen: G.screen, runda: G.runda, svar: G.svar, djur: G.djur.map(d => d.kind),
    löst: G.löSt, stars: G.stars, fel: G.fel, hint: G.hint, hits: G.hits.length,
    errs: G.errs.slice()
  }),
  tap: (i) => {
    const p = G.hits.find(h => h.kind === 'djur' && h.idx === i);
    if (p) onDown({ clientX: p.x + p.w / 2, clientY: p.y + p.h / 2 });
  },
  tapKinds: () => G.hits.map(h => h.kind + (h.idx != null ? ':' + h.idx : '')),
  hör: () => frågaIgen(),
  start: () => startSpel(),
  fri: () => startFri(),
  hem: () => goIntro(),
  läte: (k) => läte(k)
};

layout();
G.djur = SORTER.map(k => ({ kind: k, wa: 0, target: 0, wrongT: 0, glow: false, ph: Math.random() * 6 }));
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}