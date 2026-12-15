import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { hexToRgb, Lamps, LAMP_X, LAMP_STRIP } from './lcd.js';

/* =====================================================================
   Geometria base (unidades da cena). A frente do painel olha para +z.
   ===================================================================== */

const OUTLINE = [
  [-1.72, 1.24], [1.72, 1.24], [2.24, 0.82], [2.24, -0.5], [1.86, -1.2], [-1.86, -1.2], [-2.24, -0.5], [-2.24, 0.82],
];
const LCD_W = 3.7;
const LCD_H = 1.85;
const LCD_Y = -0.04;
const WIN = [
  [-1.81, LCD_Y + 0.9], [1.81, LCD_Y + 0.9], [1.81, LCD_Y - 0.9], [-1.81, LCD_Y - 0.9],
];
const LAMP_Y = 1.04;

// placa: mesmo desenho da carcaça, um pouco menor para caber dentro dela
const BOARD_S = [0.925, 0.905];
const BOARD = OUTLINE.map(([x, y]) => [x * BOARD_S[0], y * BOARD_S[1]]);
const BB = { x0: -2.24 * BOARD_S[0], x1: 2.24 * BOARD_S[0], y0: -1.2 * BOARD_S[1], y1: 1.24 * BOARD_S[1] };

// componentes da placa (coordenadas locais da placa)
const U1 = { x: -0.85, y: -0.1, s: 0.42, n: 16, p: 0.0205, txt: ['U1', 'QFP-64', '2338'] };
const U2 = { x: 0.55, y: -0.1, s: 0.5, n: 20, p: 0.0205, txt: ['U2', 'LCD DRV', 'QFP-80'] };
const PAD_TOP = 0.84;
const PAD_BOT = -0.92;
const PADS_U1 = Array.from({ length: 16 }, (_, i) => -1.3 + i * 0.052);
const PADS_U2 = Array.from({ length: 20 }, (_, i) => 0.0 + i * 0.055);
const LEDS_BL = [];
for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) LEDS_BL.push([sx * 1.72, -0.75 + i * 0.28]);
const CAPS = [
  { x: 1.45, y: 0.42, r: 0.075, h: 0.13 },
  { x: 1.45, y: 0.12, r: 0.075, h: 0.13 },
  { x: -1.45, y: -0.5, r: 0.06, h: 0.1 },
];
const XTAL = { x: -0.2, y: -0.6 };
const REG = { x: 1.38, y: -0.62 };
const HOLES = [[-1.92, 0.6], [1.92, 0.6], [-1.7, -0.95], [1.7, -0.95]];

const LAMPS_OFF = { l: false, r: false, n: false, hi: false, fi: false, oil: false };

const pinY = (u, j) => u.y + (j - (u.n - 1) / 2) * u.p;
const pinX = (u, j) => u.x + (j - (u.n - 1) / 2) * u.p;

// resistores e capacitores SMD: [x, y, vertical, tipo]
const PASSIVES = [];
const COL_A = [0, 3, 6, 9, 12, 15].map((j) => pinY(U1, j));
COL_A.forEach((y) => PASSIVES.push([-1.36, y, 0, 'r'], [-1.56, y, 0, 'c']));
const COL_B = [0, 3, 6, 9, 12, 15, 18].map((j) => pinY(U2, j));
COL_B.forEach((y) => PASSIVES.push([1.0, y, 0, 'r']));
LEDS_BL.forEach(([x, y]) => PASSIVES.push([x + Math.sign(x) * 0.16, y, 0, 'r']));
LAMP_X.forEach((x) => PASSIVES.push([x, 0.965, 0, 'r']));
PASSIVES.push([-0.2, -0.4, 1, 'c'], [-0.2, -0.8, 1, 'c']);
PASSIVES.push([1.12, -0.52, 0, 'c'], [1.12, -0.62, 0, 'c'], [1.12, -0.72, 0, 'r'], [1.62, -0.6, 0, 'c']);

/* =====================================================================
   Utilidades
   ===================================================================== */

function roundedPath(pts, r, PathClass = THREE.Shape) {
  const p = new PathClass();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const d1 = Math.hypot(prev[0] - cur[0], prev[1] - cur[1]);
    const d2 = Math.hypot(next[0] - cur[0], next[1] - cur[1]);
    const rr = Math.min(r, d1 / 2, d2 / 2);
    const a = [cur[0] + ((prev[0] - cur[0]) / d1) * rr, cur[1] + ((prev[1] - cur[1]) / d1) * rr];
    const b = [cur[0] + ((next[0] - cur[0]) / d2) * rr, cur[1] + ((next[1] - cur[1]) / d2) * rr];
    if (i === 0) p.moveTo(a[0], a[1]);
    else p.lineTo(a[0], a[1]);
    p.quadraticCurveTo(cur[0], cur[1], b[0], b[1]);
  }
  p.closePath();
  return p;
}

const scalePts = (pts, sx, sy = sx) => pts.map(([x, y]) => [x * sx, y * sy]);
const rectPts = (cx, cy, w, h) => [[cx - w / 2, cy + h / 2], [cx + w / 2, cy + h / 2], [cx + w / 2, cy - h / 2], [cx - w / 2, cy - h / 2]];

function extrude(shape, depth, bevel = 0, segs = 3) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: segs,
    curveSegments: 8,
  });
}

function canvasTex(cv, srgb = true) {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// granulado do plástico texturizado
function grainTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  const img = c.createImageData(256, 256);
  const r = rand(5);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + r() * 60;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const t = canvasTex(cv, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 9);
  return t;
}

/* =====================================================================
   Placa de circuito: roteamento e texturas (cor, relevo, metal)
   ===================================================================== */

// leque de trilhas em 45°, sem cruzamentos, das ilhas do display até os pinos do CI
function fan(padsX, pinsX, yPad, yPin, g = 0.019) {
  const dir = Math.sign(yPin - yPad);
  const out = [];
  const idx = padsX.map((_, i) => i);
  const dirR = idx.filter((i) => pinsX[i] >= padsX[i]);
  const dirL = idx.filter((i) => pinsX[i] < padsX[i]).reverse();
  dirR.forEach((i, k) => {
    const dA = 0.03 + (padsX[i] - padsX[dirR[0]]) - k * g;
    const dx = pinsX[i] - padsX[i];
    out.push([[padsX[i], yPad], [padsX[i], yPad + dir * dA], [pinsX[i], yPad + dir * (dA + dx)], [pinsX[i], yPin]]);
  });
  dirL.forEach((i, k) => {
    const dA = 0.03 + (padsX[dirL[0]] - padsX[i]) - k * g;
    const dx = padsX[i] - pinsX[i];
    out.push([[padsX[i], yPad], [padsX[i], yPad + dir * dA], [pinsX[i], yPad + dir * (dA + dx)], [pinsX[i], yPin]]);
  });
  return out;
}

function pcbLayout() {
  const traces = [];
  const pads = [];
  const vias = [];
  const keep = [];

  const qfpPads = (u) => {
    const half = u.s / 2 + 0.035;
    for (let j = 0; j < u.n; j++) {
      const o = (j - (u.n - 1) / 2) * u.p;
      pads.push([u.x + o, u.y + half, 0.012, 0.055], [u.x + o, u.y - half, 0.012, 0.055]);
      pads.push([u.x + half, u.y + o, 0.055, 0.012], [u.x - half, u.y + o, 0.055, 0.012]);
    }
    keep.push([u.x, u.y, u.s + 0.2, u.s + 0.2]);
  };
  qfpPads(U1);
  qfpPads(U2);

  // ilhas do conector zebra (todas) e leques para os CIs
  const fanPads = [...PADS_U1, ...PADS_U2];
  const addRow = (y) => {
    for (const x of fanPads) pads.push([x, y, 0.016, 0.08]);
    for (let x = -1.56; x <= 1.56; x += 0.052) {
      if (fanPads.some((p) => Math.abs(p - x) < 0.03)) continue;
      pads.push([x, y, 0.016, 0.08]);
      const yy = y + (y > 0 ? -0.11 : 0.11);
      traces.push({ w: 0.009, pts: [[x, y], [x, yy]] });
      vias.push([x, yy]);
    }
  };
  addRow(PAD_TOP);
  addRow(PAD_BOT);
  const ext = (u, side) => u.y + side * (u.s / 2 + 0.035);
  for (const [u, padsX] of [[U1, PADS_U1], [U2, PADS_U2]]) {
    const pins = padsX.map((_, j) => pinX(u, j));
    fan(padsX, pins, PAD_TOP - 0.04, ext(u, 1)).forEach((pts) => traces.push({ w: 0.009, pts }));
    fan(padsX, pins, PAD_BOT + 0.04, ext(u, -1)).forEach((pts) => traces.push({ w: 0.009, pts }));
  }
  keep.push([-0.9, 0.5, 0.9, 0.8], [0.52, 0.5, 1.2, 0.8], [-0.9, -0.62, 0.9, 0.6], [0.52, -0.64, 1.2, 0.56]);

  // barramento U1 -> U2
  for (let j = 0; j < 16; j++) {
    const y = pinY(U1, j);
    traces.push({ w: 0.009, pts: [[U1.x + U1.s / 2 + 0.035, y], [U2.x - U2.s / 2 - 0.035, y]] });
  }
  // U1 -> colunas de passivos à esquerda
  COL_A.forEach((y) => {
    traces.push({ w: 0.009, pts: [[U1.x - U1.s / 2 - 0.035, y], [-1.33, y]] });
    traces.push({ w: 0.009, pts: [[-1.39, y], [-1.53, y]] });
    traces.push({ w: 0.012, pts: [[-1.59, y], [-1.66, y], [-1.66, -0.95]] });
  });
  keep.push([-1.46, -0.1, 0.36, 0.5]);
  // U2 -> coluna de passivos à direita
  COL_B.forEach((y, i) => {
    traces.push({ w: 0.009, pts: [[U2.x + U2.s / 2 + 0.035, y], [0.97, y]] });
    const xe = 1.18 + i * 0.03;
    traces.push({ w: 0.012, pts: [[1.03, y], [xe, y], [xe, y + 0.06]] });
    vias.push([xe, y + 0.06]);
  });
  keep.push([1.0, -0.1, 0.16, 0.5]);
  // LEDs laterais: via -> LED -> resistor
  LEDS_BL.forEach(([x, y]) => {
    const s = Math.sign(x);
    traces.push({ w: 0.014, pts: [[x - s * 0.06, y], [x - s * 0.16, y]] });
    vias.push([x - s * 0.16, y]);
    traces.push({ w: 0.014, pts: [[x + s * 0.03, y], [x + s * 0.13, y]] });
    pads.push([x - s * 0.03, y, 0.03, 0.05], [x + s * 0.03, y, 0.03, 0.05]);
    keep.push([x, y, 0.42, 0.12]);
  });
  // luzes-espia
  LAMP_X.forEach((x) => {
    pads.push([x - 0.03, LAMP_Y, 0.03, 0.05], [x + 0.03, LAMP_Y, 0.03, 0.05]);
    traces.push({ w: 0.012, pts: [[x, LAMP_Y - 0.02], [x, 0.99]] });
    keep.push([x, 1.0, 0.16, 0.16]);
  });
  // passivos: ilhas
  PASSIVES.forEach(([x, y, v]) => {
    if (v) pads.push([x, y - 0.027, 0.032, 0.022], [x, y + 0.027, 0.032, 0.022]);
    else pads.push([x - 0.027, y, 0.022, 0.032], [x + 0.027, y, 0.022, 0.032]);
  });
  // cristal, regulador, capacitores
  pads.push([XTAL.x - 0.09, XTAL.y, 0.05, 0.07], [XTAL.x + 0.09, XTAL.y, 0.05, 0.07]);
  traces.push({ w: 0.009, pts: [[XTAL.x - 0.09, XTAL.y], [XTAL.x - 0.09, -0.46], [-0.42, -0.46], [-0.42, -0.36]] });
  traces.push({ w: 0.009, pts: [[XTAL.x + 0.09, XTAL.y], [XTAL.x + 0.09, -0.46], [0.02, -0.46]] });
  keep.push([XTAL.x, XTAL.y, 0.36, 0.5]);
  pads.push([REG.x, REG.y + 0.05, 0.17, 0.1], [REG.x - 0.05, REG.y - 0.1, 0.03, 0.05], [REG.x + 0.05, REG.y - 0.1, 0.03, 0.05]);
  traces.push({ w: 0.03, pts: [[REG.x, REG.y + 0.08], [REG.x, -0.3], [1.45, -0.3], [1.45, 0.05]] });
  traces.push({ w: 0.03, pts: [[REG.x + 0.05, REG.y - 0.12], [REG.x + 0.05, -0.95], [1.6, -0.95]] });
  keep.push([REG.x, REG.y, 0.4, 0.4]);
  CAPS.forEach((cp) => {
    pads.push([cp.x, cp.y + cp.r * 0.75, 0.05, 0.06], [cp.x, cp.y - cp.r * 0.75, 0.05, 0.06]);
    keep.push([cp.x, cp.y, cp.r * 2.6, cp.r * 2.6]);
  });
  HOLES.forEach(([x, y]) => keep.push([x, y, 0.28, 0.28]));
  keep.push([0, PAD_TOP, 3.3, 0.16], [0, PAD_BOT, 3.3, 0.16], [0, -0.1, 1.6, 0.5]);

  // vias de costura no plano de terra
  const inBoard = (x, y) => {
    const m = 0.09;
    if (Math.abs(x) > BB.x1 - m || y > BB.y1 - m || y < BB.y0 + m) return false;
    if (y > 0.74 && Math.abs(x) > 1.58 + (BB.y1 - y) * 1.1) return false;
    if (y < -0.42 && Math.abs(x) > 1.6 + (y - BB.y0) * 0.5) return false;
    return true;
  };
  for (let y = -1.0; y <= 1.08; y += 0.13) {
    for (let x = -1.98; x <= 1.98; x += 0.13) {
      const xx = x + (Math.abs(Math.round(y / 0.13)) % 2) * 0.065;
      if (!inBoard(xx, y)) continue;
      if (keep.some(([kx, ky, kw, kh]) => Math.abs(xx - kx) < kw / 2 && Math.abs(y - ky) < kh / 2)) continue;
      vias.push([xx, y]);
    }
  }
  return { traces, pads, vias };
}

function pcbTextures() {
  const TW = 2048;
  const TH = Math.round((TW * (BB.y1 - BB.y0)) / (BB.x1 - BB.x0));
  const S = TW / (BB.x1 - BB.x0);
  const X = (x) => (x - BB.x0) * S;
  const Y = (y) => (BB.y1 - y) * S;
  const L = pcbLayout();

  const PAL = {
    color: { mask: '#0b3a22', pour: '#0f4b2c', trace: '#1f7a47', pad: '#d9b65f', silk: '#eef1ea', hole: '#040504', via: '#1f7a47' },
    bump: { mask: '#000', pour: '#4a4a4a', trace: '#fff', pad: '#fff', silk: '#b0b0b0', hole: '#000', via: '#fff' },
    metal: { mask: '#000', pour: '#000', trace: '#000', pad: '#fff', silk: null, hole: '#000', via: '#000' },
  };

  const paint = (c, P, detail) => {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.fillStyle = P.mask;
    c.fillRect(0, 0, TW, TH);
    // plano de terra
    c.beginPath();
    scalePts(BOARD, 0.985, 0.975).forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
    c.closePath();
    c.fillStyle = P.pour;
    c.fill();
    if (detail) {
      const r = rand(11);
      for (let i = 0; i < 9000; i++) {
        c.fillStyle = `rgba(0,0,0,${r() * 0.08})`;
        c.fillRect(r() * TW, r() * TH, 2, 2);
      }
    }
    // folga ao redor de trilhas, ilhas e vias
    c.strokeStyle = P.mask;
    c.fillStyle = P.mask;
    for (const t of L.traces) {
      c.lineWidth = (t.w + 0.022) * S;
      c.beginPath();
      t.pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
      c.stroke();
    }
    for (const [x, y, w, h] of L.pads) c.fillRect(X(x - w / 2 - 0.011), Y(y + h / 2 + 0.011), (w + 0.022) * S, (h + 0.022) * S);
    for (const [x, y] of L.vias) {
      c.beginPath();
      c.arc(X(x), Y(y), 0.03 * S, 0, Math.PI * 2);
      c.fill();
    }
    for (const [x, y] of HOLES) {
      c.beginPath();
      c.arc(X(x), Y(y), 0.12 * S, 0, Math.PI * 2);
      c.fill();
    }
    // trilhas
    c.strokeStyle = P.trace;
    for (const t of L.traces) {
      c.lineWidth = t.w * S;
      c.beginPath();
      t.pts.forEach(([x, y], i) => (i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))));
      c.stroke();
    }
    // vias
    for (const [x, y] of L.vias) {
      c.fillStyle = P.via;
      c.beginPath();
      c.arc(X(x), Y(y), 0.019 * S, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = P.hole;
      c.beginPath();
      c.arc(X(x), Y(y), 0.008 * S, 0, Math.PI * 2);
      c.fill();
    }
    // ilhas douradas e furos de fixação
    c.fillStyle = P.pad;
    for (const [x, y, w, h] of L.pads) c.fillRect(X(x - w / 2), Y(y + h / 2), w * S, h * S);
    for (const [x, y] of HOLES) {
      c.fillStyle = P.pad;
      c.beginPath();
      c.arc(X(x), Y(y), 0.095 * S, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = P.hole;
      c.beginPath();
      c.arc(X(x), Y(y), 0.058 * S, 0, Math.PI * 2);
      c.fill();
    }
    // serigrafia
    if (!P.silk) return;
    c.strokeStyle = P.silk;
    c.fillStyle = P.silk;
    c.lineWidth = 0.006 * S;
    const box = (x, y, w, h) => c.strokeRect(X(x - w / 2), Y(y + h / 2), w * S, h * S);
    for (const u of [U1, U2]) {
      const h = u.s / 2 + 0.075;
      box(u.x, u.y, h * 2, h * 2);
      c.beginPath();
      c.arc(X(u.x - h + 0.04), Y(u.y + h - 0.04), 0.012 * S, 0, Math.PI * 2);
      c.fill();
    }
    box(XTAL.x, XTAL.y, 0.3, 0.12);
    CAPS.forEach((cp) => {
      c.beginPath();
      c.arc(X(cp.x), Y(cp.y), (cp.r + 0.018) * S, 0, Math.PI * 2);
      c.stroke();
      c.font = `700 ${0.05 * S}px monospace`;
      c.fillText('+', X(cp.x + cp.r + 0.03), Y(cp.y + cp.r * 0.4));
    });
    LEDS_BL.forEach(([x, y]) => box(x, y, 0.11, 0.08));
    c.font = `700 ${0.042 * S}px monospace`;
    c.textBaseline = 'middle';
    const lab = [
      ['U1', U1.x - 0.1, U1.y - 0.33], ['U2', U2.x - 0.1, U2.y - 0.37], ['Y1', XTAL.x - 0.04, XTAL.y - 0.12],
      ['Q1', REG.x - 0.03, REG.y - 0.19], ['C1', 1.41, 0.6], ['C2', 1.41, -0.06], ['C3', -1.49, -0.67],
      ['R1', -1.42, 0.12], ['C7', -1.62, 0.12], ['R20', 0.96, 0.2], ['LD1', -1.8, 0.78], ['LD7', 1.66, 0.78],
      ['TP1', -0.5, -0.82], ['TP2', 0.12, -0.6],
    ];
    lab.forEach(([t, x, y]) => c.fillText(t, X(x), Y(y)));
    c.font = `700 ${0.05 * S}px monospace`;
    c.fillText('PNL-DGT  REV 2.3', X(-1.62), Y(-0.995));
    c.fillText('94V-0  E347291', X(0.62), Y(-0.995));
  };

  const maps = {};
  for (const k of Object.keys(PAL)) {
    const cv = document.createElement('canvas');
    cv.width = TW;
    cv.height = TH;
    paint(cv.getContext('2d'), PAL[k], k === 'color');
    const t = canvasTex(cv, k === 'color');
    // UV da ExtrudeGeometry = coordenadas (x, y); ajusta para 0..1 dentro da placa
    t.repeat.set(1 / (BB.x1 - BB.x0), 1 / (BB.y1 - BB.y0));
    t.offset.set(-BB.x0 / (BB.x1 - BB.x0), -BB.y0 / (BB.y1 - BB.y0));
    t.anisotropy = 16;
    maps[k] = t;
  }
  return maps;
}

function chipTopTexture(lines) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = '#161618';
  c.fillRect(0, 0, 256, 256);
  c.fillStyle = 'rgba(190,192,196,0.75)';
  c.font = '600 30px monospace';
  c.textAlign = 'center';
  lines.forEach((t, i) => c.fillText(t, 128, 110 + i * 38));
  c.beginPath();
  c.arc(34, 34, 12, 0, Math.PI * 2);
  c.fillStyle = '#0c0c0d';
  c.fill();
  return canvasTex(cv);
}

function capSleeveTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#18233f';
  c.fillRect(0, 0, 256, 128);
  c.fillStyle = '#7f8ca8';
  c.fillRect(200, 0, 34, 128);
  c.fillStyle = '#18233f';
  c.font = '700 22px monospace';
  for (let y = 22; y < 128; y += 30) c.fillText('-', 210, y);
  c.fillStyle = 'rgba(220,226,240,0.8)';
  c.font = '600 16px monospace';
  c.fillText('100uF 16V', 40, 60);
  return canvasTex(cv);
}

function capTopTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = '#c4c8cc';
  c.fillRect(0, 0, 128, 128);
  c.strokeStyle = '#8a8f95';
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(64, 20);
  c.lineTo(64, 108);
  c.moveTo(64, 64);
  c.lineTo(26, 100);
  c.moveTo(64, 64);
  c.lineTo(102, 100);
  c.stroke();
  return canvasTex(cv);
}

// padrão de pontos da guia de luz (mais denso longe dos LEDs laterais)
function lightGuideTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const c = cv.getContext('2d');
  c.fillStyle = '#d9e1e6';
  c.fillRect(0, 0, 1024, 512);
  c.fillStyle = 'rgba(255,255,255,0.95)';
  for (let y = 10; y < 512; y += 16) {
    for (let x = 10; x < 1024; x += 16) {
      const d = Math.min(x, 1024 - x) / 512;
      c.beginPath();
      c.arc(x + ((y / 16) % 2) * 8, y, 1.2 + 3.6 * d, 0, Math.PI * 2);
      c.fill();
    }
  }
  return canvasTex(cv);
}

function zebraTexture() {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 16;
  const c = cv.getContext('2d');
  c.fillStyle = '#d9c3bf';
  c.fillRect(0, 0, 1024, 16);
  c.fillStyle = '#3a3133';
  for (let x = 0; x < 1024; x += 3) c.fillRect(x, 0, 1, 16);
  const t = canvasTex(cv);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

// trilhas transparentes (ITO) na borda de contato do vidro do LCD
function itoTexture() {
  const cv = document.createElement('canvas');
  cv.width = 2048;
  cv.height = 32;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(200,214,222,0.55)';
  for (let x = 4; x < 2048; x += 7) c.fillRect(x, 0, 3, 32);
  return canvasTex(cv);
}

function glowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  return canvasTex(cv);
}

/* =====================================================================
   Painel
   ===================================================================== */

export class Panel3D {
  constructor(lcd) {
    this.lcd = lcd;
    this.lamps = new Lamps();
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.layers = [];
    this.explode = 0;
    this.power = 0;
    this.active = -1;
    this.backlight = new THREE.Color('#d6f1ff');
    this.outlineMats = [];

    const grain = grainTexture();
    const M = {
      shell: new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.7, metalness: 0, bumpMap: grain, bumpScale: 0.6 }),
      shellIn: new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.75, metalness: 0 }),
      piano: new THREE.MeshPhysicalMaterial({ color: 0x020203, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.16, metalness: 1, envMapIntensity: 0.75 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0xd8ad00, roughness: 0.4, metalness: 0.2 }),
      chip: new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.5, metalness: 0.05 }),
      pin: new THREE.MeshStandardMaterial({ color: 0xd2d5da, roughness: 0.28, metalness: 1 }),
      tin: new THREE.MeshStandardMaterial({ color: 0xc5c9ce, roughness: 0.32, metalness: 1 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.9 }),
      white: new THREE.MeshStandardMaterial({ color: 0xc9cccf, roughness: 0.45 }),
      holder: new THREE.MeshStandardMaterial({ color: 0x0d0e0f, roughness: 0.6 }),
    };
    this.M = M;

    this.buildShell(M);
    this.buildBoard(M);
    this.buildDiffuser(M);
    this.buildZebra();
    this.buildLcd();
    this.buildPolarizer();
    this.buildBezel(M);
    this.buildLens();

    // brilho discreto da iluminação no ar, atrás do painel
    this.glowMat = new THREE.SpriteMaterial({
      map: glowTexture(), color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const glow = new THREE.Sprite(this.glowMat);
    glow.scale.set(9, 5.4, 1);
    glow.position.z = -1.4;
    this.root.add(glow);

    this.setBacklight('#d6f1ff');
  }

  /* ------------------------------------------------------------ carcaça */
  buildShell(M) {
    const g = new THREE.Group();
    const inner = scalePts(OUTLINE, 0.955, 0.93);
    const wall = roundedPath(OUTLINE, 0.14);
    wall.holes.push(roundedPath(inner, 0.1, THREE.Path));
    const wm = new THREE.Mesh(extrude(wall, 0.56, 0.025), M.shell);
    wm.position.z = -0.5;
    g.add(wm);
    const back = new THREE.Mesh(extrude(roundedPath(OUTLINE, 0.14), 0.06, 0.03), M.shell);
    back.position.z = -0.6;
    g.add(back);
    const floor = new THREE.Mesh(new THREE.ShapeGeometry(roundedPath(inner, 0.1)), M.shellIn);
    floor.position.z = -0.505;
    g.add(floor);
    // nervuras internas em grade
    for (let x = -1.6; x <= 1.61; x += 0.4) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.7, 0.09), M.shellIn);
      r.position.set(x, -0.05, -0.46);
      g.add(r);
    }
    for (const y of [-0.55, 0.0, 0.55]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.03, 0.09), M.shellIn);
      r.position.set(0, y, -0.46);
      g.add(r);
    }
    // torres de parafuso ocas
    const prof = [[0.05, 0], [0.11, 0], [0.11, 0.36], [0.1, 0.38], [0.05, 0.38], [0.05, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
    const bossG = new THREE.LatheGeometry(prof, 28);
    bossG.rotateX(Math.PI / 2);
    for (const [x, y] of HOLES) {
      const b = new THREE.Mesh(bossG, M.shellIn);
      b.position.set(x, y, -0.5);
      g.add(b);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), M.rubber);
      hole.position.set(x, y, -0.13);
      g.add(hole);
    }
    // conector traseiro, pinos de fixação com coxins e parafusos
    const plug = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.36, 0.3, 2, 0.03), M.shell);
    plug.position.set(0.7, -0.38, -0.78);
    g.add(plug);
    const plugHole = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.02), M.rubber);
    plugHole.position.set(0.7, -0.38, -0.935);
    g.add(plugHole);
    const pinG = new THREE.BoxGeometry(0.02, 0.02, 0.12);
    for (let i = 0; i < 8; i++) {
      for (const dy of [-0.05, 0.05]) {
        const p = new THREE.Mesh(pinG, M.tin);
        p.position.set(0.39 + i * 0.088, -0.38 + dy, -0.88);
        g.add(p);
      }
    }
    const studG = new THREE.CylinderGeometry(0.05, 0.05, 0.42, 16);
    studG.rotateX(Math.PI / 2);
    const grom = new THREE.TorusGeometry(0.1, 0.045, 12, 28);
    for (const [x, y] of [[-1.35, 0.55], [1.35, 0.55], [-0.7, -0.62]]) {
      const st = new THREE.Mesh(studG, M.tin);
      st.position.set(x, y, -0.84);
      const gr = new THREE.Mesh(grom, M.rubber);
      gr.position.set(x, y, -0.68);
      g.add(st, gr);
    }
    const screwG = new THREE.CylinderGeometry(0.07, 0.07, 0.03, 24);
    screwG.rotateX(Math.PI / 2);
    for (const [x, y] of HOLES) {
      const sc = new THREE.Mesh(screwG, M.tin);
      sc.position.set(x, y, -0.66);
      g.add(sc);
      for (const rz of [0, Math.PI / 2]) {
        const slot = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.012), M.rubber);
        slot.rotation.z = rz;
        slot.position.set(x, y, -0.68);
        g.add(slot);
      }
    }
    this.addLayer('carcaca', g, { explodeZ: -2.05, outline: OUTLINE, outlineZ: 0.1 });
  }

  /* ------------------------------------------------- placa eletrônica */
  buildBoard(M) {
    const g = new THREE.Group();
    const maps = pcbTextures();
    const front = new THREE.MeshStandardMaterial({
      map: maps.color, bumpMap: maps.bump, bumpScale: 1.4, metalnessMap: maps.metal, metalness: 1, roughness: 0.4,
    });
    const edge = new THREE.MeshStandardMaterial({ color: 0x8b8a5b, roughness: 0.7 });
    const board = new THREE.Mesh(extrude(roundedPath(BOARD, 0.1), 0.05, 0), [front, edge]);
    board.position.z = -0.025;
    g.add(board);
    const Z = 0.025; // face da frente
    const m = new THREE.Matrix4();
    const id = new THREE.Quaternion();
    const rot90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    const one = new THREE.Vector3(1, 1, 1);
    const v = new THREE.Vector3();

    // CIs QFP
    const pinGeo = new THREE.BoxGeometry(0.011, 0.05, 0.008);
    for (const u of [U1, U2]) {
      const body = new THREE.Mesh(new RoundedBoxGeometry(u.s, u.s, 0.045, 2, 0.006), M.chip);
      body.position.set(u.x, u.y, Z + 0.027);
      const top = new THREE.Mesh(
        new THREE.PlaneGeometry(u.s * 0.97, u.s * 0.97),
        new THREE.MeshStandardMaterial({ map: chipTopTexture(u.txt), roughness: 0.55 }),
      );
      top.position.set(u.x, u.y, Z + 0.0505);
      g.add(body, top);
      const im = new THREE.InstancedMesh(pinGeo, M.pin, u.n * 4);
      let k = 0;
      const h = u.s / 2 + 0.022;
      for (let j = 0; j < u.n; j++) {
        const o = (j - (u.n - 1) / 2) * u.p;
        for (const [x, y, r] of [[u.x + o, u.y + h, 0], [u.x + o, u.y - h, 0], [u.x + h, u.y + o, 1], [u.x - h, u.y + o, 1]]) {
          m.compose(v.set(x, y, Z + 0.007), r ? rot90 : id, one);
          im.setMatrixAt(k++, m);
        }
      }
      g.add(im);
    }

    // passivos SMD (instanciados)
    const bodies = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.034, 0.03, 0.018),
      new THREE.MeshStandardMaterial({ roughness: 0.55 }),
      PASSIVES.length,
    );
    const ends = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.031, 0.02), M.tin, PASSIVES.length * 2);
    const cR = new THREE.Color(0x141414);
    const cC = new THREE.Color(0x9a7a52);
    PASSIVES.forEach(([x, y, vert, kind], i) => {
      const q = vert ? rot90 : id;
      m.compose(v.set(x, y, Z + 0.01), q, one);
      bodies.setMatrixAt(i, m);
      bodies.setColorAt(i, kind === 'r' ? cR : cC);
      [-1, 1].forEach((s, e) => {
        m.compose(v.set(x + (vert ? 0 : s * 0.023), y + (vert ? s * 0.023 : 0), Z + 0.01), q, one);
        ends.setMatrixAt(i * 2 + e, m);
      });
    });
    g.add(bodies, ends);

    // capacitores eletrolíticos
    const sleeve = new THREE.MeshStandardMaterial({ map: capSleeveTexture(), roughness: 0.35 });
    const topM = new THREE.MeshStandardMaterial({ map: capTopTexture(), roughness: 0.3, metalness: 0.9 });
    for (const cp of CAPS) {
      const cg = new THREE.CylinderGeometry(cp.r, cp.r, cp.h, 32, 1);
      cg.rotateX(Math.PI / 2);
      const c = new THREE.Mesh(cg, [sleeve, topM, M.rubber]);
      c.position.set(cp.x, cp.y, Z + cp.h / 2 + 0.008);
      const base = new THREE.Mesh(new THREE.BoxGeometry(cp.r * 2.2, cp.r * 2.2, 0.012), M.rubber);
      base.position.set(cp.x, cp.y, Z + 0.006);
      g.add(base, c);
    }
    // cristal
    const xt = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.085, 0.05, 3, 0.02), M.tin);
    xt.position.set(XTAL.x, XTAL.y, Z + 0.025);
    g.add(xt);
    // regulador com aba metálica
    const reg = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.12, 0.035, 2, 0.006), M.chip);
    reg.position.set(REG.x, REG.y - 0.01, Z + 0.02);
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.008), M.tin);
    tab.position.set(REG.x, REG.y + 0.06, Z + 0.005);
    g.add(reg, tab);
    for (const dx of [-0.05, 0.05]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.008), M.pin);
      leg.position.set(REG.x + dx, REG.y - 0.09, Z + 0.006);
      g.add(leg);
    }

    // LEDs: laterais (iluminação do display) e das luzes-espia
    const ledBodyG = new THREE.BoxGeometry(0.07, 0.055, 0.03);
    const ledLensG = new THREE.CircleGeometry(0.02, 20);
    this.ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const ledBodies = new THREE.InstancedMesh(ledBodyG, M.white, LEDS_BL.length);
    const ledLenses = new THREE.InstancedMesh(ledLensG, this.ledMat, LEDS_BL.length);
    LEDS_BL.forEach(([x, y], i) => {
      m.compose(v.set(x, y, Z + 0.015), id, one);
      ledBodies.setMatrixAt(i, m);
      m.compose(v.set(x, y, Z + 0.0305), id, one);
      ledLenses.setMatrixAt(i, m);
    });
    g.add(ledBodies, ledLenses);
    this.lampLedMats = LAMP_X.map(() => new THREE.MeshBasicMaterial({ color: 0x222222 }));
    LAMP_X.forEach((x, i) => {
      const b = new THREE.Mesh(ledBodyG, M.white);
      b.position.set(x, LAMP_Y, Z + 0.015);
      const l = new THREE.Mesh(ledLensG, this.lampLedMats[i]);
      l.position.set(x, LAMP_Y, Z + 0.0305);
      g.add(b, l);
    });

    this.addLayer('placa', g, { baseZ: -0.3, explodeZ: -1.25, outline: BOARD, outlineZ: 0.03 });
  }

  /* ------------------------------------------- difusor / guia de luz */
  buildDiffuser(M) {
    const g = new THREE.Group();
    const frame = roundedPath(rectPts(0, LCD_Y, LCD_W + 0.2, LCD_H + 0.2), 0.04);
    frame.holes.push(roundedPath(rectPts(0, LCD_Y, LCD_W - 0.02, LCD_H - 0.02), 0.02, THREE.Path));
    const fm = new THREE.Mesh(extrude(frame, 0.07, 0.008, 2), M.holder);
    fm.position.z = -0.035;
    this.guideMat = new THREE.MeshStandardMaterial({ map: lightGuideTexture(), color: 0xb9c0c5, roughness: 0.45, emissive: 0x000000 });
    const plate = new THREE.Mesh(new THREE.BoxGeometry(LCD_W - 0.03, LCD_H - 0.03, 0.04), [
      M.white, M.white, M.white, M.white, this.guideMat, M.white,
    ]);
    plate.position.set(0, LCD_Y, 0);
    g.add(fm, plate);
    for (const x of [-1.2, 1.2]) {
      for (const s of [-1, 1]) {
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.1), M.holder);
        clip.position.set(x, LCD_Y + s * (LCD_H / 2 + 0.12), 0);
        g.add(clip);
      }
    }
    this.addLayer('leds', g, { baseZ: -0.16, explodeZ: -0.78, outline: rectPts(0, LCD_Y, LCD_W + 0.2, LCD_H + 0.2), outlineZ: 0.04 });
  }

  /* ------------------------------------------------ conectores zebra */
  buildZebra() {
    const g = new THREE.Group();
    const zm = new THREE.MeshStandardMaterial({ map: zebraTexture(), roughness: 0.75 });
    const zg = new THREE.BoxGeometry(3.35, 0.05, 0.09);
    for (const y of [PAD_TOP, PAD_BOT]) {
      const mesh = new THREE.Mesh(zg, zm);
      mesh.position.set(0, y, 0);
      g.add(mesh);
    }
    this.addLayer('zebra', g, {
      baseZ: -0.08, explodeZ: -0.4,
      outline: rectPts(0, (PAD_TOP + PAD_BOT) / 2, 3.45, PAD_TOP - PAD_BOT + 0.15), outlineZ: 0.05,
    });
  }

  /* ------------------------------------------------------ display LCD */
  buildLcd() {
    const g = new THREE.Group();
    const glassM = new THREE.MeshPhysicalMaterial({
      color: 0xb8c7cf, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.4, depthWrite: false,
    });
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(LCD_W + 0.04, LCD_H + 0.14, 0.014), glassM);
    bottom.position.set(0, LCD_Y, -0.014);
    const top = new THREE.Mesh(new THREE.BoxGeometry(LCD_W + 0.04, LCD_H, 0.014), glassM);
    top.position.set(0, LCD_Y, 0.001);
    g.add(bottom, top);
    const itoM = new THREE.MeshStandardMaterial({ map: itoTexture(), roughness: 0.3, transparent: true, depthWrite: false });
    for (const s of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(LCD_W - 0.1, 0.06), itoM);
      strip.position.set(0, LCD_Y + s * (LCD_H / 2 + 0.035), -0.0065);
      g.add(strip);
    }
    const seal = roundedPath(rectPts(0, LCD_Y, LCD_W - 0.02, LCD_H - 0.02), 0.02);
    seal.holes.push(roundedPath(rectPts(0, LCD_Y, LCD_W - 0.07, LCD_H - 0.07), 0.015, THREE.Path));
    const sm = new THREE.Mesh(new THREE.ShapeGeometry(seal), new THREE.MeshBasicMaterial({ color: 0x15130f }));
    sm.position.z = 0.0085;
    g.add(sm);

    this.lcdTex = new THREE.CanvasTexture(this.lcd.canvas);
    this.lcdTex.colorSpace = THREE.SRGBColorSpace;
    this.lcdTex.anisotropy = 16;
    this.screenMat = new THREE.MeshBasicMaterial({ map: this.lcdTex, color: 0x000000 });
    // viés de mipmap negativo: mantém números e traços finos nítidos mesmo reduzidos na tela
    this.screenMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        'diffuseColor *= texture2D( map, vMapUv, -0.7 );',
      );
    };
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(LCD_W - 0.07, LCD_H - 0.07), this.screenMat);
    screen.position.set(0, LCD_Y, 0.009);
    g.add(screen);
    this.screen = screen;
    this.addLayer('lcd', g, { explodeZ: 0, outline: rectPts(0, LCD_Y, LCD_W + 0.04, LCD_H + 0.14), outlineZ: 0.02 });
  }

  /* --------------------------------------------- película polarizada */
  buildPolarizer() {
    const g = new THREE.Group();
    this.polMat = new THREE.MeshPhysicalMaterial({
      color: 0x2e2a1c, roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.05,
      iridescence: 1, iridescenceIOR: 1.4, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 600,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const t = LCD_Y + LCD_H / 2;
    const b = LCD_Y - LCD_H / 2;
    const film = roundedPath(
      [[-LCD_W / 2, t], [LCD_W / 2 - 0.3, t], [LCD_W / 2 - 0.27, t + 0.1], [LCD_W / 2 - 0.05, t + 0.1], [LCD_W / 2, t],
        [LCD_W / 2, b], [-LCD_W / 2, b]],
      0.012,
    );
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(film), this.polMat);
    mesh.position.z = 0.03;
    g.add(mesh);
    this.addLayer('pelicula', g, { explodeZ: 0.62, outline: rectPts(0, LCD_Y, LCD_W, LCD_H), outlineZ: 0.03 });
  }

  /* ---------------------------------------------- moldura + espias */
  buildBezel(M) {
    const g = new THREE.Group();
    const sh = roundedPath(OUTLINE, 0.14);
    sh.holes.push(roundedPath(WIN, 0.05, THREE.Path));
    LAMP_X.forEach((x) => sh.holes.push(roundedPath(rectPts(x, LAMP_Y, 0.26, 0.15), 0.035, THREE.Path)));
    const bm = new THREE.Mesh(extrude(sh, 0.07, 0.015, 3), M.piano);
    bm.position.z = 0.1;
    g.add(bm);
    // túnel preto entre moldura e display: vista de lado, não aparece nada além da tela
    const shield = roundedPath(rectPts(0, LCD_Y, 3.9, 2.08), 0.08);
    shield.holes.push(roundedPath(WIN, 0.05, THREE.Path));
    const shm = new THREE.Mesh(extrude(shield, 0.065, 0), new THREE.MeshStandardMaterial({ color: 0x040405, roughness: 0.9 }));
    shm.position.z = 0.035;
    g.add(shm);
    // aro cromado fino
    const ring = roundedPath(scalePts(OUTLINE, 1.006, 1.01), 0.15);
    ring.holes.push(roundedPath(scalePts(OUTLINE, 0.992, 0.985), 0.14, THREE.Path));
    // o cromado reflete só o estúdio: o brilho pontual da luz principal virava uma barra estourada
    const chrome = M.chrome.clone();
    chrome.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0'),
      );
    };
    const rm = new THREE.Mesh(extrude(ring, 0.025, 0.008, 3), chrome);
    rm.position.z = 0.165;
    g.add(rm);
    // faixa amarela da marca
    const bar = new THREE.Shape();
    bar.moveTo(-1.62, -1.075);
    bar.lineTo(-0.32, -1.058);
    bar.lineTo(-0.35, -1.09);
    bar.lineTo(-1.64, -1.09);
    bar.closePath();
    const yb = new THREE.Mesh(new THREE.ShapeGeometry(bar), M.yellow);
    yb.position.z = 0.1875;
    g.add(yb);
    // placa de ícones das luzes-espia, atrás das janelas
    this.lampTex = canvasTex(this.lamps.canvas);
    this.lampMat = new THREE.MeshBasicMaterial({ map: this.lampTex });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(LAMP_STRIP.x1 - LAMP_STRIP.x0, LAMP_STRIP.h), this.lampMat);
    strip.position.set(0, LAMP_Y, 0.08);
    g.add(strip);
    this.addLayer('moldura', g, { explodeZ: 1.15, outline: OUTLINE, outlineZ: 0.19 });
  }

  /* ------------------------------------------------------------- lente */
  buildLens() {
    const g = new THREE.Group();
    // vidro sem refração: só os reflexos do estúdio somam sobre o display,
    // que continua nítido por baixo (transmissão real borra o que está atrás)
    this.lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x000000, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02,
      envMapIntensity: 1.4, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const m = new THREE.Mesh(extrude(roundedPath(scalePts(OUTLINE, 0.985, 0.975), 0.13), 0.03, 0.012, 4), this.lensMat);
    m.position.z = 0.205;
    g.add(m);
    this.addLayer('lente', g, { explodeZ: 1.7, outline: scalePts(OUTLINE, 0.985, 0.975), outlineZ: 0.25 });
  }

  /* ------------------------------------------------------- camadas */
  addLayer(key, group, { baseZ = 0, explodeZ = 0, outline, outlineZ = 0 }) {
    const pts = [];
    roundedPath(outline, 0.08).getPoints(6).forEach((p) => pts.push(p.x, p.y, outlineZ));
    pts.push(pts[0], pts[1], pts[2]);
    const geo = new LineGeometry();
    geo.setPositions(pts);
    const mat = new LineMaterial({ color: 0xf7c600, linewidth: 2, transparent: true, opacity: 0, depthTest: false });
    const line = new Line2(geo, mat);
    line.computeLineDistances();
    line.renderOrder = 20;
    group.add(line);
    this.outlineMats.push(mat);
    this.body.add(group);
    // materiais próprios da camada (os compartilhados são clonados) para poder esmaecê-la
    const shared = new Set(Object.values(this.M));
    const clones = new Map();
    const mats = new Map();
    const own = (mt) => {
      if (!shared.has(mt)) return mt;
      if (!clones.has(mt)) clones.set(mt, mt.clone());
      return clones.get(mt);
    };
    group.traverse((o) => {
      if (!o.isMesh || o.isLine2) return;
      o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
      for (const mt of [].concat(o.material)) {
        if (!mats.has(mt)) mats.set(mt, { transparent: mt.transparent, opacity: mt.opacity, depthWrite: mt.depthWrite });
      }
    });
    // âncora da linha-guia: canto superior direito da camada
    let best = outline[0];
    for (const p of outline) if (p[0] + p[1] * 0.6 > best[0] + best[1] * 0.6) best = p;
    this.layers.push({
      key, group, baseZ, explodeZ, outlineMat: mat, lift: 0, mats, fade: 1, faded: false,
      anchor: new THREE.Vector3(best[0] * 0.9, best[1] * 0.9, outlineZ),
    });
  }

  layer(key) {
    return this.layers.find((l) => l.key === key);
  }

  setResolution(w, h) {
    this.outlineMats.forEach((mat) => mat.resolution.set(w, h));
  }

  setBacklight(hex) {
    const [r, g, b] = hexToRgb(hex);
    this.backlight.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  }

  anchorWorld(key, out) {
    const l = this.layer(key);
    out.copy(l.anchor);
    l.group.localToWorld(out);
    return out;
  }

  // vidro mais leve para aparelhos fracos
  simplifyGlass() {
    this.lensMat.clearcoat = 0;
    this.lensMat.needsUpdate = true;
  }

  // camadas na frente da selecionada ficam translúcidas, para ela aparecer inteira
  applyFade(l) {
    const faded = l.fade < 1;
    if (faded !== l.faded) {
      l.faded = faded;
      for (const [mt, b] of l.mats) {
        mt.transparent = faded || b.transparent;
        mt.needsUpdate = true;
      }
    }
    for (const [mt, b] of l.mats) {
      mt.opacity = b.opacity * l.fade;
      // quase opaca, continua escrevendo profundidade (nada de trás "vaza" pela frente)
      mt.depthWrite = l.fade > 0.6 ? b.depthWrite : false;
    }
  }

  update(dt, t, ind, allOn) {
    const ex = this.explode;
    const activeL = this.active >= 0 ? this.layers[this.active] : null;
    const activeKey = activeL ? activeL.key : null;
    for (const l of this.layers) {
      const on = l === activeL;
      l.lift += ((on ? 1 : 0) - l.lift) * Math.min(1, dt * 6);
      l.group.position.z = l.baseZ + l.explodeZ * ex;
      l.group.position.y = l.lift * 0.16 * ex;
      l.outlineMat.opacity = (on ? 1 : 0) * ex * ex;
      const front = activeL && l.explodeZ > activeL.explodeZ;
      const target = front ? 0.1 : 1;
      if (l.fade !== target) {
        l.fade += (target - l.fade) * Math.min(1, dt * 6);
        if (Math.abs(target - l.fade) < 0.03) l.fade = target;
        this.applyFade(l);
      }
    }
    this.polMat.opacity = 0.05 + 0.45 * ex;

    const p = this.power;
    const bl = this.backlight;
    const ledFocus = activeKey === 'leds' ? 0.5 + 0.5 * Math.sin(t * 5) : 0;
    this.screenMat.color.setScalar(p);
    this.ledMat.color.copy(bl).multiplyScalar(0.15 + p * (1.8 + 2.5 * ledFocus));
    this.guideMat.emissive.copy(bl).multiplyScalar(p * (0.12 + 0.22 * ledFocus));
    this.glowMat.color.copy(bl);
    this.glowMat.opacity = 0.05 * p;

    const lampsOn = p > 0.2;
    if (this.lamps.render(lampsOn ? ind : LAMPS_OFF, lampsOn && allOn)) this.lampTex.needsUpdate = true;
    this.lampMat.color.setScalar(0.12 + 1.25 * p);
    const lampCols = [0x3cff78, 0x3cff78, 0x4696ff, 0xffaa14, 0xff3228, 0x3cff78];
    ['l', 'n', 'hi', 'fi', 'oil', 'r'].forEach((k, i) => {
      const lit = (allOn || ind[k]) && p > 0.2;
      this.lampLedMats[i].color.set(lit ? lampCols[i] : 0x1a1a1a).multiplyScalar(lit ? 2.2 : 1);
    });
  }
}

// ordem das camadas na lista "Por dentro" (da frente para trás)
export const LAYER_ORDER = ['lente', 'pelicula', 'lcd', 'zebra', 'leds', 'placa', 'carcaca'];
