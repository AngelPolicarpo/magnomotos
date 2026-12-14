// Display do painel desenhado num canvas 2D e usado como textura no modelo 3D.
// Espaço virtual 1000 x 500. Grade:
//
//   y  40-86   relógio (esq.)            barras do conta-giros sobem para a direita
//   y 194      base das barras, faixa impressa e escala (x1000 r/min)
//   y 248      linha divisória
//   y 262-418  combustível | velocidade + km/h | caixa da marcha
//   y 434      linha divisória
//   y 446-476  TRIP (esq.)                                    ODO (dir.)
//
// Métricas do DSEG7 medidas no navegador: dígito = 0,816 em de avanço e 1,01 em de altura.

const VW = 1000;
const VH = 500;

export const RPM_MAX = 13000;
export const RPM_RED = 10500;

const BARS = 40;
const BX0 = 36;
const BX1 = 936;
const BBASE = 194;
const barH = (t) => 18 + 124 * Math.pow(t, 1.7);
const rpmX = (r) => BX0 + (r / RPM_MAX) * (BX1 - BX0);

const SEG7 = '"DSEG7", monospace';
const SEG14 = '"DSEG14", monospace';
const SANS = '"Archivo Variable", "Archivo", system-ui, sans-serif';

// colunas que somem quando o conector zebra perde contato
const DEAD_BANDS = [
  [118, 128], [262, 277], [409, 423], [529, 538], [801, 813], [897, 905],
];

function rand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
const mix = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));

const GREEN = [70, 236, 104];
const YELLOW = [255, 212, 38];
const ORANGE = [255, 140, 30];
const RED = [255, 46, 32];
const INK = [6, 10, 13];

function scaleColor(rpm) {
  if (rpm < 6000) return GREEN;
  if (rpm < 8500) return mix(GREEN, YELLOW, (rpm - 6000) / 2500);
  if (rpm < RPM_RED) return mix(YELLOW, ORANGE, (rpm - 8500) / 2000);
  return RED;
}

function para(c, x0, y0, x1, y1, sk) {
  // paralelogramo inclinado para a direita (itálico do LCD)
  c.beginPath();
  c.moveTo(x0, y1);
  c.lineTo(x1, y1);
  c.lineTo(x1 + sk, y0);
  c.lineTo(x0 + sk, y0);
  c.closePath();
  c.fill();
}

export class LCD {
  constructor(width = 2048) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = width / 2;
    this.ctx = this.canvas.getContext('2d');
    this.lit = document.createElement('canvas');
    this.lit.width = width;
    this.lit.height = width / 2;
    this.lctx = this.lit.getContext('2d');
    this.k = width / VW;
    this.sig = '';

    const r = rand(7);
    this.drops = Array.from({ length: 150 }, () => ({
      x: r() * VW,
      y: VH * (0.2 + 0.8 * Math.pow(r(), 0.55)),
      r: 1.5 + Math.pow(r(), 3) * 9,
    }));
    const r2 = rand(23);
    this.stains = Array.from({ length: 6 }, () => ({
      x: 80 + r2() * 840,
      y: 60 + r2() * 380,
      rx: 110 + r2() * 200,
      ry: 60 + r2() * 110,
      a: 0.6 + r2() * 0.35,
    }));
  }

  render(s, force = false) {
    const bars = s.defects.travado ? 0 : Math.min(BARS, Math.round((s.rpm / RPM_MAX) * BARS));
    const sig = [
      s.color, s.mode, s.scale, s.allOn ? 1 : 0, bars, Math.round(s.speed), s.gear, s.fuel, s.odo,
      s.trip.toFixed(1), s.clock,
      s.defects.segmentos ? 1 : 0, s.defects.escura ? 1 : 0, s.defects.embacado ? 1 : 0, s.defects.travado ? 1 : 0,
    ].join('|');
    if (!force && sig === this.sig) return false;
    this.sig = sig;
    this.draw(s, bars);
    return true;
  }

  draw(s, litBars) {
    const c = this.ctx;
    const l = this.lctx;
    const k = this.k;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const col = hexToRgb(s.color);
    const neg = s.mode === 'neg';

    // fundo
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.filter = 'none';
    if (neg) {
      c.fillStyle = '#040607';
      c.fillRect(0, 0, W, H);
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, rgba(col, 0.045));
      g.addColorStop(1, rgba(col, 0.015));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    } else {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, rgba(mix(col, [255, 255, 255], 0.28), 1));
      g.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.12), 1));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    c.setTransform(k, 0, 0, k, 0, 0);

    const o = {
      neg,
      col,
      all: s.allOn,
      litBars,
      ghost: neg ? rgba(col, 0.05) : 'rgba(0,0,0,0.065)',
      ink: neg ? rgba(col, 1) : rgba(INK, 0.92),
      print: neg ? rgba(col, 0.5) : rgba(INK, 0.62),
      faint: neg ? rgba(col, 0.2) : rgba(INK, 0.25),
    };

    // 1. segmentos-fantasma
    this.segments(c, s, { ...o, mode: 'ghost' });
    // 2. impressão fixa (escalas, rótulos, molduras)
    this.printed(c, s, o);

    // 3. segmentos acesos numa camada separada
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, W, H);
    l.setTransform(k, 0, 0, k, 0, 0);
    this.segments(l, s, { ...o, mode: 'lit' });
    if (s.defects.segmentos) {
      for (const [a, b] of DEAD_BANDS) l.clearRect(a, 0, b - a, VH);
    }

    c.setTransform(1, 0, 0, 1, 0, 0);
    if (neg) {
      // brilho do segmento aceso, contido
      c.save();
      c.filter = `blur(${Math.max(1, Math.round(1.6 * k))}px)`;
      c.globalAlpha = 0.3;
      c.globalCompositeOperation = 'lighter';
      c.drawImage(this.lit, 0, 0);
      c.restore();
    }
    c.drawImage(this.lit, 0, 0);
    c.setTransform(k, 0, 0, k, 0, 0);

    // 4. defeitos ópticos
    if (s.defects.escura) this.drawStains(c, neg);
    if (s.defects.embacado) this.drawFog(c);
  }

  /* ---------------------------------------------------------- segmentos */

  segments(c, s, o) {
    const ghost = o.mode === 'ghost';
    const all = o.all;

    // conta-giros
    const pitch = (BX1 - BX0) / BARS;
    const w = pitch * 0.64;
    for (let i = 0; i < BARS; i++) {
      const t = i / (BARS - 1);
      const h = barH(t);
      const x = BX0 + i * pitch;
      const lit = all || i < o.litBars;
      if (!ghost && !lit) continue;
      if (ghost) c.fillStyle = o.ghost;
      else if (!o.neg) c.fillStyle = o.ink;
      else {
        const rpmAt = ((i + 0.5) / BARS) * RPM_MAX;
        const sc = s.scale === 'magno' ? scaleColor(rpmAt) : rpmAt >= RPM_RED ? RED : o.col;
        c.fillStyle = rgba(sc, 1);
      }
      para(c, x, BBASE - h, x + w, BBASE, h * 0.2);
    }

    c.textBaseline = 'alphabetic';

    // relógio
    c.font = `44px ${SEG7}`;
    c.textAlign = 'left';
    c.fillStyle = ghost ? o.ghost : o.ink;
    c.fillText(ghost || all ? '88:88' : s.clock, 36, 86);

    // combustível (vertical, de baixo para cima)
    for (let i = 0; i < 6; i++) {
      const lit = all || i < s.fuel;
      if (!ghost && !lit) continue;
      c.fillStyle = ghost ? o.ghost : o.ink;
      const y1 = 418 - i * 25.4;
      para(c, 36, y1 - 19, 88, y1, 4);
    }

    // velocidade
    c.font = `150px ${SEG7}`;
    c.textAlign = 'right';
    c.fillStyle = ghost ? o.ghost : o.ink;
    let v;
    if (ghost || all) v = '888';
    else if (s.defects.travado) v = '---';
    else v = String(Math.max(0, Math.min(299, Math.round(s.speed)))).padStart(3, '!');
    c.fillText(v, 596, 418);

    // marcha
    c.font = `104px ${SEG14}`;
    c.textAlign = 'left';
    c.fillStyle = ghost ? o.ghost : o.ink;
    c.fillText(ghost || all ? '~' : String(s.gear), 795, 404);

    // TRIP e ODO
    c.font = `30px ${SEG7}`;
    c.textAlign = 'left';
    c.fillStyle = ghost ? o.ghost : o.ink;
    c.fillText(ghost || all ? '888.8' : s.trip.toFixed(1).padStart(5, '!'), 86, 476);
    c.textAlign = 'right';
    c.fillText(ghost || all ? '888888' : String(s.odo).padStart(6, '0'), 926, 476);
  }

  /* ----------------------------------------------------------- impressão */

  printed(c, s, o) {
    // faixa colorida sob as barras
    const g = c.createLinearGradient(BX0, 0, BX1, 0);
    if (s.scale === 'magno' && o.neg) {
      g.addColorStop(0, rgba(GREEN, 0.8));
      g.addColorStop(0.44, rgba(GREEN, 0.8));
      g.addColorStop(0.66, rgba(YELLOW, 0.85));
      g.addColorStop(0.79, rgba(ORANGE, 0.9));
      g.addColorStop(0.8, rgba(RED, 0.95));
      g.addColorStop(1, rgba(RED, 0.95));
    } else {
      const base = o.neg ? o.col : INK;
      const a = o.neg ? 0.5 : 0.6;
      g.addColorStop(0, rgba(base, a));
      g.addColorStop(0.805, rgba(base, a));
      g.addColorStop(0.806, rgba(RED, 0.95));
      g.addColorStop(1, rgba(RED, 0.95));
    }
    c.fillStyle = g;
    c.fillRect(BX0, BBASE + 8, BX1 - BX0 + 15, 4);

    // escala
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    c.font = `italic 600 14px ${SANS}`;
    c.fillStyle = o.print;
    c.fillText('x1000 r/min', BX0, BBASE + 38);
    c.textAlign = 'center';
    c.font = `italic 800 21px ${SANS}`;
    for (let n = 2; n <= 12; n += 2) {
      c.fillStyle = n * 1000 >= RPM_RED ? rgba(RED, 0.95) : o.print;
      c.fillText(String(n), rpmX(n * 1000) + 4, BBASE + 39);
    }

    // divisórias
    c.fillStyle = o.faint;
    c.fillRect(BX0, 248, 928, 1.5);
    c.fillRect(BX0, 434, 928, 1.5);

    // combustível: F, E e bomba
    c.fillStyle = o.print;
    c.textAlign = 'left';
    c.font = `italic 800 17px ${SANS}`;
    c.fillText('F', 100, 290);
    c.fillText('E', 100, 418);
    this.pump(c, 100, 334, o.print);

    // km/h
    c.font = `italic 800 28px ${SANS}`;
    c.fillText('km/h', 606, 418);

    // caixa da marcha
    c.strokeStyle = o.print;
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(728, 262);
    c.lineTo(964, 262);
    c.lineTo(950, 418);
    c.lineTo(714, 418);
    c.closePath();
    c.stroke();
    c.font = `italic 700 14px ${SANS}`;
    c.fillText('MARCHA', 740, 284);

    // TRIP / ODO
    c.font = `italic 800 15px ${SANS}`;
    c.fillText('TRIP', BX0, 476);
    c.fillText('km', 196, 476);
    c.fillText('ODO', 728, 476);
    c.fillText('km', 938, 476);
  }

  pump(c, x, y, fill) {
    c.save();
    c.fillStyle = fill;
    c.fillRect(x, y, 13, 22);
    c.clearRect(x + 3, y + 3, 7, 6);
    c.fillStyle = fill;
    c.fillRect(x + 13, y + 5, 5, 2.5);
    c.fillRect(x + 16, y + 5, 2.5, 13);
    c.restore();
  }

  /* ------------------------------------------------------------ defeitos */

  drawStains(c, neg) {
    c.save();
    c.fillStyle = neg ? 'rgba(0,0,0,0.3)' : 'rgba(34,20,6,0.3)';
    c.fillRect(0, 0, VW, VH);
    for (const st of this.stains) {
      c.save();
      c.translate(st.x, st.y);
      c.scale(st.rx / 100, st.ry / 100);
      const g = c.createRadialGradient(0, 0, 8, 0, 0, 100);
      const base = neg ? '0,0,0' : '30,17,4';
      g.addColorStop(0, `rgba(${base},${st.a})`);
      g.addColorStop(0.65, `rgba(${base},${st.a * 0.75})`);
      g.addColorStop(1, `rgba(${base},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 100, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    c.restore();
  }

  drawFog(c) {
    c.save();
    const g = c.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, 'rgba(205,218,228,0.08)');
    g.addColorStop(0.6, 'rgba(205,218,228,0.26)');
    g.addColorStop(1, 'rgba(205,218,228,0.5)');
    c.fillStyle = g;
    c.fillRect(0, 0, VW, VH);
    for (const d of this.drops) {
      const gr = c.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.3, 0, d.x, d.y, d.r);
      gr.addColorStop(0, 'rgba(255,255,255,0.6)');
      gr.addColorStop(0.7, 'rgba(200,214,226,0.22)');
      gr.addColorStop(1, 'rgba(40,50,60,0.35)');
      c.fillStyle = gr;
      c.beginPath();
      c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
}

/* ------------------------------------------------------------------------ */
// Luzes-espia: ficam na moldura, acima do display, cada uma na sua janela.

export const LAMP_X = [-1.5, -0.66, -0.22, 0.22, 0.66, 1.5];
export const LAMP_STRIP = { x0: -1.62, x1: 1.62, h: 0.18 };
const LAMPS = [
  { k: 'l', rgb: [60, 255, 120] },
  { k: 'n', rgb: [60, 255, 120] },
  { k: 'hi', rgb: [70, 150, 255] },
  { k: 'fi', rgb: [255, 170, 20] },
  { k: 'oil', rgb: [255, 50, 40] },
  { k: 'r', rgb: [60, 255, 120] },
];

export class Lamps {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1152;
    this.canvas.height = 64;
    this.ctx = this.canvas.getContext('2d');
    this.sig = '';
  }

  render(ind, all) {
    const sig = LAMPS.map((l) => (all || ind[l.k] ? 1 : 0)).join('');
    if (sig === this.sig) return false;
    this.sig = sig;
    const c = this.ctx;
    const W = this.canvas.width;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#020303';
    c.fillRect(0, 0, W, 64);
    const span = LAMP_STRIP.x1 - LAMP_STRIP.x0;
    LAMPS.forEach((lamp, i) => {
      const on = all || ind[lamp.k];
      const cx = ((LAMP_X[i] - LAMP_STRIP.x0) / span) * W;
      const fill = on ? rgba(lamp.rgb, 1) : 'rgba(64,70,76,0.75)';
      if (on) {
        c.save();
        c.filter = 'blur(6px)';
        c.globalAlpha = 0.8;
        this.icon(c, lamp.k, cx, 32, fill);
        c.restore();
      }
      this.icon(c, lamp.k, cx, 32, fill);
    });
    return true;
  }

  icon(c, k, x, y, fill) {
    c.fillStyle = fill;
    c.strokeStyle = fill;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    if (k === 'l' || k === 'r') {
      const d = k === 'l' ? -1 : 1;
      c.beginPath();
      c.moveTo(x + d * 22, y);
      c.lineTo(x + d * 2, y - 17);
      c.lineTo(x + d * 2, y - 7);
      c.lineTo(x - d * 20, y - 7);
      c.lineTo(x - d * 20, y + 7);
      c.lineTo(x + d * 2, y + 7);
      c.lineTo(x + d * 2, y + 17);
      c.closePath();
      c.fill();
    } else if (k === 'n') {
      c.font = `italic 900 36px ${SANS}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('N', x, y + 2);
    } else if (k === 'hi') {
      c.beginPath();
      c.ellipse(x + 8, y, 11, 15, 0, -Math.PI / 2, Math.PI / 2);
      c.closePath();
      c.fill();
      c.lineWidth = 4;
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.moveTo(x - 3, y + i * 9);
        c.lineTo(x - 20, y + i * 9);
        c.stroke();
      }
    } else if (k === 'fi') {
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x - 20, y - 3);
      c.lineTo(x - 14, y - 3);
      c.lineTo(x - 14, y - 11);
      c.lineTo(x + 6, y - 11);
      c.lineTo(x + 11, y - 5);
      c.lineTo(x + 19, y - 5);
      c.lineTo(x + 19, y + 13);
      c.lineTo(x - 14, y + 13);
      c.lineTo(x - 14, y + 5);
      c.lineTo(x - 20, y + 5);
      c.stroke();
    } else if (k === 'oil') {
      c.beginPath();
      c.moveTo(x - 22, y + 10);
      c.lineTo(x - 22, y - 2);
      c.lineTo(x - 5, y - 2);
      c.lineTo(x + 3, y - 10);
      c.lineTo(x + 18, y - 2);
      c.lineTo(x + 12, y + 10);
      c.closePath();
      c.fill();
      c.beginPath();
      c.arc(x + 23, y + 9, 3.2, 0, Math.PI * 2);
      c.fill();
    }
  }
}

// As fontes são declaradas no CSS (@font-face); aqui só garantimos que carregaram
// antes de desenhar no canvas.
export async function loadLcdFonts() {
  await Promise.all([
    document.fonts.load('40px "DSEG7"'),
    document.fonts.load('40px "DSEG14"'),
    document.fonts.load('italic 800 20px "Archivo Variable"'),
    document.fonts.load('italic 600 20px "Archivo Variable"'),
    document.fonts.load('italic 900 20px "Archivo Variable"'),
  ]).catch(() => null);
}
