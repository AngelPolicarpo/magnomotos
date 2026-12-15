import * as THREE from 'three';
import { Stage } from './stage.js';
import { Panel3D, LAYER_ORDER } from './panel3d.js';
import { LCD, loadLcdFonts, RPM_MAX } from './lcd.js';
import { WHATSAPP_NUMBER, MODELOS, SINTOMAS, CORES, DISPLAYS, ESCALAS } from './config.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const range = (v, a, b) => clamp((v - a) / (b - a));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const IDLE = 1300;
const IGN_DUR = 4.4; // celular: duração do autoteste automático (s)
const CAMADA_SEG = 3.6; // celular: tempo de cada camada na troca automática (s)
// em desenvolvimento, ?hq desliga a redução automática de qualidade (para capturas de tela)
const semAdaptar = import.meta.env.DEV && new URLSearchParams(location.search).has('hq');

$('#ano').textContent = new Date().getFullYear();

/* ------------------------------------------------------------------ estado */

const ui = {
  modelo: '',
  sintomas: new Set(),
  hover: null,
  cor: CORES[0],
  display: 'neg',
  escala: 'magno',
};

/* ---------------------------------------------------------------- WhatsApp */

const zapLink = (msg) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
const MSG_GERAL = 'Olá, Magno! Vim pelo site e quero falar sobre o painel da minha moto.';

function msgDefeito() {
  const s = SINTOMAS.filter((x) => ui.sintomas.has(x.id)).map((x) => x.msg);
  return [
    'Olá, Magno! Vim pelo site e quero um orçamento.',
    `Moto: ${ui.modelo || '(vou informar)'}`,
    `Painel: ${s.length ? s.join(', ') : 'quero uma avaliação'}`,
  ].join('\n');
}

function msgMonte() {
  const d = DISPLAYS.find((x) => x.id === ui.display);
  const e = ESCALAS.find((x) => x.id === ui.escala);
  return [
    'Olá, Magno! Montei um painel no site:',
    `Moto: ${ui.modelo || '(vou informar)'}`,
    `Iluminação: ${ui.cor.nome.toLowerCase()}`,
    `Display: ${d.nome.toLowerCase()} (${d.desc})`,
    `Conta-giros: ${e.nome.toLowerCase()}`,
    'Quero saber valor e prazo.',
  ].join('\n');
}

$$('a[data-zap]').forEach((a) => {
  a.href = zapLink(MSG_GERAL);
});

function atualizaMensagens() {
  const md = msgDefeito();
  $('#msg-defeito').textContent = md;
  $('#zap-defeito').href = zapLink(md);
  $('#zap-monte').href = zapLink(msgMonte());
}

// eventos de conversão para quem usar Google Tag Manager / Meta Pixel
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-zap]');
  if (!a) return;
  const origem = a.dataset.zap;
  window.dataLayer?.push({ event: 'whatsapp_click', origem });
  if (typeof window.fbq === 'function') window.fbq('track', 'Contact', { origem });
});

/* ------------------------------------------------------------ formulários */

const chips = $('#sintomas');
for (const s of SINTOMAS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = `<span>${s.label}</span>`;
  b.addEventListener('click', () => {
    if (ui.sintomas.has(s.id)) ui.sintomas.delete(s.id);
    else ui.sintomas.add(s.id);
    b.setAttribute('aria-pressed', String(ui.sintomas.has(s.id)));
    atualizaMensagens();
  });
  const on = () => (ui.hover = s.id);
  const off = () => ui.hover === s.id && (ui.hover = null);
  b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && on());
  b.addEventListener('pointerleave', off);
  b.addEventListener('focus', on);
  b.addEventListener('blur', off);
  chips.append(b);
}

const dl = $('#lista-modelos');
MODELOS.forEach((m) => dl.append(new Option(m)));

const campos = [$('#modelo'), $('#modelo2')];
function setModelo(v, origem) {
  ui.modelo = v.trim();
  campos.forEach((c) => c !== origem && (c.value = v));
  atualizaMensagens();
}
campos.forEach((c) => c.addEventListener('input', () => setModelo(c.value, c)));

const rapidos = $('#modelos-rapidos');
MODELOS.slice(0, 11).forEach((m) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = m.replace(/^(Honda|Yamaha) /, '');
  b.addEventListener('click', () => setModelo(m, null));
  rapidos.append(b);
});

const coresEl = $('#cores');
CORES.forEach((c, i) => {
  const l = document.createElement('label');
  l.className = 'cor';
  l.style.setProperty('--c', c.hex);
  l.title = c.nome;
  l.innerHTML = `<input type="radio" name="cor" value="${c.id}" ${i === 0 ? 'checked' : ''}><span class="sw"></span><span class="sr">${c.nome}</span>`;
  coresEl.append(l);
});
coresEl.addEventListener('change', (e) => {
  ui.cor = CORES.find((c) => c.id === e.target.value);
  aplicaVisual();
});

function radios(el, name, list, valor) {
  list.forEach((o) => {
    const l = document.createElement('label');
    l.className = 'seg';
    l.innerHTML = `<input type="radio" name="${name}" value="${o.id}" ${o.id === valor ? 'checked' : ''}><span>${o.nome}${o.desc ? `<small>${o.desc}</small>` : ''}</span>`;
    el.append(l);
  });
}
radios($('#displays'), 'display', DISPLAYS, ui.display);
radios($('#escalas'), 'escala', ESCALAS, ui.escala);
$('#displays').addEventListener('change', (e) => {
  ui.display = e.target.value;
  aplicaVisual();
});
$('#escalas').addEventListener('change', (e) => {
  ui.escala = e.target.value;
  aplicaVisual();
});

/* ---------------------------------------------------------------- acelerador */

let throttle = 0;
let blipAte = 0;
const acel = $('#acelerar');
const rpmNum = $('#rpm-num');
const pisa = (v) => {
  throttle = v;
  acel.classList.toggle('pisando', v > 0);
};
acel.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  acel.setPointerCapture?.(e.pointerId);
  pisa(1);
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => acel.addEventListener(ev, () => pisa(0)));
acel.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
    e.preventDefault();
    pisa(1);
  }
});
acel.addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'Enter') pisa(0);
});
acel.addEventListener('contextmenu', (e) => e.preventDefault());

// passar o mouse no botão do WhatsApp dá uma acelerada no painel
$$('.btn-zap, .zap-fixo').forEach((b) =>
  b.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') blipAte = performance.now() / 1000 + 0.35;
  }),
);

/* -------------------------------------------------------------------- 3D */

let stage = null;
try {
  stage = new Stage($('#palco'));
} catch (err) {
  document.documentElement.classList.add('no-webgl');
}

const lcd = new LCD(Math.min(innerWidth, innerHeight) < 700 ? 1536 : 2048);
const L = {
  power: 0,
  allOn: false,
  rpm: 0,
  speed: 0,
  gear: 'N',
  fuel: 5,
  odo: 27486,
  trip: 124.6,
  clock: '00:00',
  ind: { l: false, r: false, n: true, hi: false, fi: false, oil: false },
  color: ui.cor.hex,
  mode: ui.display,
  scale: ui.escala,
  defects: { segmentos: false, escura: false, embacado: false, travado: false },
};

let panel = null;
if (stage) {
  panel = new Panel3D(lcd);
  stage.scene.add(panel.root);
  panel.setResolution(stage.w, stage.h);
}

function aplicaVisual() {
  L.color = ui.cor.hex;
  L.mode = ui.display;
  L.scale = ui.escala;
  panel?.setBacklight(ui.cor.hex);
  document.documentElement.style.setProperty('--lcd', ui.cor.hex);
  $('#cor-nome').textContent = ui.cor.nome;
  atualizaMensagens();
}
aplicaVisual();

const hhmm = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
L.clock = hhmm();
setInterval(() => (L.clock = hhmm()), 10000);

/* ------------------------------------------------------------- coreografia */

// posições: xf/yf são frações da metade da tela visível naquela profundidade
const P = (xf, yf, z, rx, ry, rz, s, ex = 0) => ({ xf, yf, z, rx, ry, rz, s, ex });
const POSES = {
  largo: {
    hero: P(0.41, -0.02, 0, 0.16, -0.62, 0.03, 0.95),
    ign: P(0, 0.16, 0.4, 0.02, 0, 0, 1),
    dentro: P(0.27, 0.04, -0.9, 0.34, -0.98, 0.05, 0.8, 1),
    defeito: P(0.4, 0, 0.2, 0.06, -0.42, 0, 0.9),
    monte: P(-0.4, 0.02, 0.3, 0.06, 0.44, 0, 0.92),
    como: P(0.56, 0.1, -2.2, 0.12, -0.7, 0, 0.84),
    final: P(0.4, 0.06, 0.2, 0.1, -0.42, 0, 1),
    fora: P(0.4, 2.06, 0.2, 0.1, -0.42, 0, 1),
  },
  alto: {
    hero: P(0, 0.44, 0, 0.16, -0.36, 0.02, 0.9),
    ign: P(0, 0.36, 0.6, 0.02, 0, 0, 1),
    dentro: P(0.06, 0.4, -0.3, 0.32, -0.92, 0.04, 0.74, 1),
    defeito: P(0, 0.56, 0, 0.06, -0.25, 0, 0.95),
    monte: P(0, 0.56, 0, 0.06, 0.25, 0, 0.95),
    como: P(0, 1.05, -3, 0.2, -0.5, 0, 0.7),
    final: P(0, 0.52, 0, 0.1, -0.3, 0, 1),
    fora: P(0, 2.52, 0, 0.1, -0.3, 0, 1),
  },
};
const KEYS = ['xf', 'yf', 'z', 'rx', 'ry', 'rz', 's', 'ex'];

let stops = [];
let sec = {};
let marchasTop = [];
let tall = false;
const vh = () => window.innerHeight;

function layout() {
  tall = innerWidth / innerHeight < 1;
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  for (const id of ['inicio', 'ignicao', 'por-dentro', 'defeito', 'monte', 'como', 'partida']) {
    const el = document.getElementById(id);
    sec[id] = { top: top(el), h: el.offsetHeight, end: top(el) + el.offsetHeight - vh() };
  }
  const H = vh();
  stops = [
    [0, 'hero'],
    [sec.ignicao.top, 'ign'],
    [sec.ignicao.end, 'ign'],
    [sec['por-dentro'].top, 'dentro'],
    [sec['por-dentro'].end, 'dentro'],
    [sec.defeito.top, 'defeito'],
    [Math.max(sec.defeito.top, sec.defeito.end), 'defeito'],
    [sec.monte.top, 'monte'],
    [Math.max(sec.monte.top, sec.monte.end), 'monte'],
    [sec.como.top - H * 0.2, 'como'],
    [Math.max(sec.como.top, sec.como.end), 'como'],
    [sec.partida.top, 'final'],
    [sec.partida.top + H, 'fora', 'lin'],
  ];
  marchasTop = $$('.marchas li').map((li) => top(li));
  // display em miniatura na resolução real da tela (antes ficava borrado no celular)
  for (const c of minis) {
    const w = Math.round(c.canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 3));
    if (w > 0 && c.canvas.width !== w) {
      c.canvas.width = w;
      c.canvas.height = Math.round(w / 2);
      miniPower = -1;
    }
  }
}

// celular: cada seção é uma tela; o painel vai até a pose da seção em que a tela parou
const ZONA_POSE = { hero: 'hero', ignicao: 'ign', 'por-dentro': 'dentro', defeito: 'defeito', monte: 'monte', como: 'como', partida: 'final' };
function poseCelular(y, zone) {
  // passou da última tela (rodapé entrando): o painel sai por cima
  if (y > sec.partida.top + 80) return POSES.alto.fora;
  return POSES.alto[ZONA_POSE[zone]];
}

function poseAt(y) {
  const set = tall ? POSES.alto : POSES.largo;
  if (y <= stops[0][0]) return set[stops[0][1]];
  for (let i = 0; i < stops.length - 1; i++) {
    const [ya, a] = stops[i];
    const [yb, b, ease] = stops[i + 1];
    if (y < yb) {
      const t = ease === 'lin' ? range(y, ya, yb) : smooth(range(y, ya, yb));
      const pa = set[a];
      const pb = set[b];
      const o = {};
      for (const k of KEYS) o[k] = lerp(pa[k], pb[k], t);
      return o;
    }
  }
  return set[stops[stops.length - 1][1]];
}

function zoneAt(y) {
  const c = y + vh() * 0.5;
  let z = 'hero';
  for (const id of ['ignicao', 'por-dentro', 'defeito', 'monte', 'como', 'partida']) {
    if (c >= sec[id].top) z = id;
  }
  return z;
}

const cur = { xf: 0.41, yf: -0.02, z: 0, rx: 0.16, ry: -0.62, rz: 0.03, s: 0.95, ex: 0 };
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener(
  'pointermove',
  (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = (e.clientY / innerHeight) * 2 - 1;
  },
  { passive: true },
);

/* -------------------------------------------------------- textos por rolagem */

const passos = $$('.ign-passo');
const barra = $('.ign-barra');
const camadas = $$('.camadas li');
// celular: as camadas viram botões numerados, que também trocam sozinhos até a pessoa tocar num deles
const dentro = { sel: 0, auto: true, prox: 0 };
const abas = camadas.map((li, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<span>${i + 1}</span>`;
  b.setAttribute('aria-label', li.querySelector('h3').textContent.trim());
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    dentro.sel = i;
    dentro.auto = false;
  });
  $('.camadas-nav').append(b);
  return b;
});
let ignInicio = -1;
const marchas = $$('.marchas li');
const guia = $('.guia');
const guiaLine = $('.guia line');
const guiaDot = $('.guia circle');
const topo = $('.topo');
const zapFixo = $('.zap-fixo');
let passoAtivo = -1;
let camadaAtiva = -1;
let marchaAtiva = -1;

function setAtivo(list, idx, prev) {
  if (idx === prev) return prev;
  list.forEach((el, i) => el.classList.toggle('ativo', i === idx));
  return idx;
}

/* ------------------------------------------------------- display em miniatura */

const minis = $$('.mini-lcd canvas').map((c) => c.getContext('2d'));
let miniPower = -1;
function desenhaMini(force) {
  if (!force && Math.abs(L.power - miniPower) < 0.01) return;
  miniPower = L.power;
  for (const c of minis) {
    const { width: w, height: h } = c.canvas;
    c.globalAlpha = 1;
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    c.globalAlpha = clamp(L.power * 1.05);
    c.imageSmoothingQuality = 'high';
    c.drawImage(lcd.canvas, 0, 0, w, h);
  }
}

/* ------------------------------------------------------------------ loop */

const ride = { speed: 0, rpm: IDLE, odoFrac: 0 };
const GEARS = [0, 330, 205, 150, 115, 88, 74];
const gearFor = (v) => (v < 1 ? 0 : v < 22 ? 1 : v < 38 ? 2 : v < 55 ? 3 : v < 72 ? 4 : v < 95 ? 5 : 6);
const tmp = new THREE.Vector3();
let last = performance.now();
const qual = { n: 0, soma: 0, nivel: 0 };

// reduz a qualidade em degraus, só se o aparelho estiver mesmo sofrendo
function reduzQualidade(nivel) {
  const dpr = stage.renderer.getPixelRatio();
  if (nivel === 1) stage.maxDpr = Math.min(dpr, 1.5);
  if (nivel === 2) {
    stage.maxDpr = Math.min(dpr, 1.25);
    panel.simplifyGlass();
  }
  if (nivel === 3) stage.bloom.enabled = false;
  stage.resize();
  panel.setResolution(stage.w, stage.h);
}

function frame(nowMs) {
  const t = nowMs / 1000;
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  const y = scrollY;
  const H = vh();
  const zone = zoneAt(y);

  // topo e botão fixo
  topo.classList.toggle('rolou', y > 30);
  zapFixo.classList.toggle('ver', y > H * 0.85 && zone !== 'partida');

  // ignição: no computador acompanha a rolagem; no celular roda sozinha quando a tela para na seção
  let pIgn;
  if (!tall) pIgn = range(y, sec.ignicao.top, sec.ignicao.end);
  else if (zone === 'ignicao') {
    if (ignInicio < 0) ignInicio = t + 0.5; // espera o painel chegar no lugar
    pIgn = reduced ? 1 : clamp((t - ignInicio) / IGN_DUR);
  } else {
    if (zone === 'hero') ignInicio = -1;
    pIgn = zone === 'hero' ? 0 : 1;
  }
  barra.style.setProperty('--p', pIgn.toFixed(4));
  passoAtivo = setAtivo(passos, pIgn < 0.3 ? 0 : pIgn < 0.68 ? 1 : 2, passoAtivo);

  // por dentro
  let idxCamada;
  if (!tall) {
    const pD = range(y, sec['por-dentro'].top, sec['por-dentro'].end);
    idxCamada = Math.min(camadas.length - 1, Math.floor(pD * camadas.length * 0.999));
  } else {
    if (zone === 'por-dentro' && dentro.auto && !reduced && cur.ex > 0.85) {
      if (!dentro.prox) dentro.prox = t + CAMADA_SEG;
      else if (t >= dentro.prox) {
        dentro.sel = (dentro.sel + 1) % camadas.length;
        dentro.prox = t + CAMADA_SEG;
      }
    } else if (zone !== 'por-dentro') dentro.prox = 0;
    idxCamada = dentro.sel;
  }
  const camadaAntes = camadaAtiva;
  camadaAtiva = setAtivo(camadas, idxCamada, camadaAtiva);
  if (camadaAtiva !== camadaAntes) abas.forEach((b, i) => b.setAttribute('aria-pressed', String(i === camadaAtiva)));

  // como funciona
  let m = 0;
  marchasTop.forEach((tp, i) => {
    if (y + H * 0.62 > tp) m = i;
  });
  marchaAtiva = setAtivo(marchas, zone === 'como' || zone === 'partida' ? m : -1, marchaAtiva);

  if (!stage) {
    // sem WebGL: mantém só o display em miniatura funcionando
    L.power = 1;
    const r = lcd.render(L);
    if (tall && (zone === 'defeito' || zone === 'monte')) desenhaMini(r);
    requestAnimationFrame(frame);
    return;
  }

  /* ---- estado do display */
  let power = 1;
  L.allOn = false;
  L.ind.fi = false;
  L.ind.hi = false;
  L.ind.l = L.ind.r = false;
  for (const k in L.defects) L.defects[k] = false;

  const naIgnicao = tall ? zone === 'hero' || zone === 'ignicao' : y < sec.ignicao.end + 1;
  if (naIgnicao) {
    // autoteste controlado pela rolagem
    const p = pIgn;
    power = smooth(range(p, 0.05, 0.15));
    // no topo, o painel "tenta" ligar de vez em quando e falha
    if (p === 0 && !reduced) {
      const c = t % 4.6;
      const pisca = (c > 3.6 && c < 3.68) || (c > 3.78 && c < 3.83) || (c > 3.9 && c < 4.02);
      if (pisca) {
        power = 0.35;
        L.defects.segmentos = true;
      }
    }
    L.allOn = p > 0.05 && p < 0.3;
    L.ind.fi = p > 0.05 && p < 0.55;
    let r;
    if (p < 0.3) r = 0;
    else if (p < 0.47) r = RPM_MAX * easeInOut(range(p, 0.3, 0.47));
    else if (p < 0.64) r = RPM_MAX * (1 - easeInOut(range(p, 0.47, 0.64)));
    else r = IDLE * smooth(range(p, 0.64, 0.74));
    ride.rpm = r;
    ride.speed = 0;
  } else {
    // marcha lenta, aceleração, rodagem
    let alvo = 0;
    if (zone === 'como') alvo = [0, 15, 30, 47, 63][Math.max(0, marchaAtiva)] ?? 0;
    if (zone === 'partida') alvo = reduced ? 63 : 85;
    const dv = alvo - ride.speed;
    ride.speed += clamp(dv, -40 * dt, 22 * dt);
    if (Math.abs(dv) < 0.05) ride.speed = alvo;
    const g = gearFor(ride.speed);
    let rpmAlvo = g === 0 ? IDLE : Math.max(IDLE, ride.speed * GEARS[g]);
    const th = Math.max(zone === 'monte' ? throttle : 0, t < blipAte ? 0.55 : 0);
    if (g === 0 && th > 0) rpmAlvo = IDLE + th * (RPM_MAX * 0.985 - IDLE);
    const rate = rpmAlvo > ride.rpm ? 4.2 : 2.4;
    ride.rpm += (rpmAlvo - ride.rpm) * (1 - Math.exp(-dt * rate));
    if (th > 0.9 && ride.rpm > 12300) ride.rpm -= 300 + Math.random() * 900; // corte de giro
    if (g === 0 && th === 0 && !reduced) ride.rpm += (Math.random() - 0.5) * 60;
    L.ind.hi = zone === 'partida';
    ride.odoFrac += (ride.speed / 3600) * dt;
    L.trip = (L.trip + (ride.speed / 3600) * dt) % 1000;
    if (ride.odoFrac >= 1) {
      L.odo += 1;
      ride.odoFrac -= 1;
    }
  }

  // simulação de defeitos na seção de orçamento
  if (zone === 'defeito') {
    const d = new Set(ui.sintomas);
    if (ui.hover) d.add(ui.hover);
    L.defects.segmentos = d.has('segmentos');
    L.defects.escura = d.has('escura');
    L.defects.embacado = d.has('embacado');
    L.defects.travado = d.has('travado');
    if (d.has('luz')) {
      const f = Math.sin(t * 31) * Math.sin(t * 7.3) + Math.sin(t * 2.1);
      power = 0.22 + 0.22 * clamp(f * 0.5 + 0.5) * (Math.random() > 0.06 ? 1 : 0.2);
    }
    if (d.has('apagado')) power = 0;
  }

  L.power += (power - L.power) * (1 - Math.exp(-dt * 12));
  L.rpm = clamp(ride.rpm, 0, RPM_MAX);
  L.speed = ride.speed;
  const g = gearFor(ride.speed);
  L.gear = g === 0 ? 'N' : String(g);
  L.ind.n = g === 0;

  const redesenhou = lcd.render(L);
  if (redesenhou) panel.lcdTex.needsUpdate = true;
  if (tall && (zone === 'defeito' || zone === 'monte')) desenhaMini(redesenhou);
  if (zone === 'monte' || throttle) {
    const v = (L.rpm / 1000).toFixed(1);
    rpmNum.textContent = v.length < 4 ? `!${v}` : v;
  }

  /* ---- pose */
  const target = tall ? poseCelular(y, zone) : poseAt(y);
  const k = reduced ? 1 : 1 - Math.exp(-dt * (tall ? 3.4 : 4.5));
  for (const key of KEYS) cur[key] += (target[key] - cur[key]) * k;

  const cam = stage.camera;
  const dist = cam.position.z - cur.z;
  const halfH = dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const halfW = halfH * cam.aspect;
  let s = cur.s;
  // retrato: o painel ocupa a largura toda; girado, a projeção fica mais estreita e ele pode crescer
  if (tall) s = Math.min(s, (halfW * 0.97) / (2.3 * Math.max(0.6, Math.cos(cur.ry))));
  else s *= clamp(cam.aspect / 1.7, 0.7, 1);

  pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 3));
  pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 3));
  const float = reduced ? 0 : 1;
  const root = panel.root;
  root.position.set(cur.xf * halfW, cur.yf * halfH + Math.sin(t * 0.9) * 0.035 * float, cur.z);
  root.rotation.set(
    cur.rx + pointer.sy * 0.07 * float,
    cur.ry + pointer.sx * 0.12 * float,
    cur.rz + Math.sin(t * 0.6) * 0.008 * float,
  );
  root.scale.setScalar(s);

  panel.explode = cur.ex;
  panel.power = L.power;
  panel.active = zone === 'por-dentro' && cur.ex > 0.5 ? panel.layers.indexOf(panel.layer(LAYER_ORDER[camadaAtiva])) : -1;
  panel.update(dt, t, L.ind, L.allOn);

  stage.render();

  // linha-guia da camada ativa
  const guiaOk = tall ? Math.abs(y - sec['por-dentro'].top) < H * 0.2 : y <= sec['por-dentro'].end + 10;
  const mostraGuia = zone === 'por-dentro' && guiaOk && cur.ex > 0.85 && camadaAtiva >= 0;
  guia.classList.toggle('ver', mostraGuia);
  if (mostraGuia) {
    panel.anchorWorld(LAYER_ORDER[camadaAtiva], tmp);
    tmp.project(cam);
    const ax = ((tmp.x + 1) / 2) * stage.w;
    const ay = ((1 - tmp.y) / 2) * stage.h;
    let sx;
    let sy;
    if (tall) {
      const r = abas[camadaAtiva].getBoundingClientRect();
      sx = r.left + r.width / 2;
      sy = r.top - 6;
    } else {
      const h3 = camadas[camadaAtiva].querySelector('h3').getBoundingClientRect();
      sx = h3.right + 16;
      sy = h3.top + h3.height / 2;
    }
    guiaLine.setAttribute('x1', sx);
    guiaLine.setAttribute('y1', sy);
    guiaLine.setAttribute('x2', ax);
    guiaLine.setAttribute('y2', ay);
    guiaDot.setAttribute('cx', ax);
    guiaDot.setAttribute('cy', ay);
  }

  // qualidade adaptativa: média de quadros por segundo em janelas de 2 s, depois do carregamento
  if (!semAdaptar && t > 3 && qual.nivel < 3 && document.visibilityState === 'visible') {
    qual.n++;
    qual.soma += dt;
    if (qual.soma >= 2) {
      const fps = qual.n / qual.soma;
      qual.n = 0;
      qual.soma = 0;
      if (fps < 24) reduzQualidade(++qual.nivel);
    }
  }

  requestAnimationFrame(frame);
}

/* ---------------------------------------------------------------- início */

layout();
atualizaMensagens();
addEventListener('resize', () => {
  // a barra de endereço do celular muda só a altura visível; o palco usa a altura grande (lvh)
  if (stage && (stage.w !== stage.canvas.clientWidth || stage.h !== stage.canvas.clientHeight)) {
    stage.resize();
    panel.setResolution(stage.w, stage.h);
    qual.n = 0;
    qual.soma = 0;
  }
  layout();
});
new ResizeObserver(() => layout()).observe(document.body);
addEventListener('load', layout);

loadLcdFonts().then(() => {
  lcd.sig = '';
  layout();
  document.documentElement.classList.add('pronto');
});
setTimeout(() => document.documentElement.classList.add('pronto'), 2500);

requestAnimationFrame(frame);

if (import.meta.env.DEV) window.__magno = { stage, panel, lcd, L, cur };
