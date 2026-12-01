/* =========================================================
   FUTEBOL DA TURMA — visão em 3D (primeira pessoa, atrás do
   jogador e câmera de TV). Usa o three.js já presente no site.
   Coordenadas: x do jogo → X, y do jogo → Z, altura → Y.
   ========================================================= */
import * as M from './motor.js';
const T = window.THREE;

const ALT_GOL = 2.4, PROF_GOL = 1.8;
const cache = new Map();
const mat = cor => { if (!cache.has(cor)) cache.set(cor, new T.MeshLambertMaterial({color:cor})); return cache.get(cor); };

function texCampo(F){
  const m = 6, s = Math.min(16, 2048 / (F.L + 2 * m)), w = Math.round((F.L + 2 * m) * s), h = Math.round((F.W + 2 * m) * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  M.desenharCampo(c.getContext('2d'), M.cam(s, m * s, m * s), F, w, h);
  const t = new T.CanvasTexture(c); t.anisotropy = 8;
  return {t, w:F.L + 2 * m, h:F.W + 2 * m, m};
}
function texTexto(txt, opt = {}){
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = opt.f || 64;
  x.font = `800 ${f}px "Baloo 2", system-ui, sans-serif`;
  const w = Math.ceil(x.measureText(txt).width + f * .8); c.width = opt.w || w; c.height = opt.h || Math.round(f * 1.35);
  x.font = `800 ${f}px "Baloo 2", system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (opt.fundo){ x.fillStyle = opt.fundo; x.beginPath(); x.roundRect(0, 0, c.width, c.height, c.height / 2); x.fill(); }
  x.fillStyle = opt.cor || '#fff'; x.fillText(txt, c.width / 2, c.height / 2 + 2);
  const t = new T.CanvasTexture(c); t.anisotropy = 4; return {t, ar:c.width / c.height};
}
function texBola(){
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#111';
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++){ const cx = i * 43 + (j % 2) * 21, cy = 20 + j * 44; x.beginPath();
    for (let k = 0; k < 5; k++){ const a = k / 5 * Math.PI * 2 - Math.PI / 2; x.lineTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11); } x.fill(); }
  return new T.CanvasTexture(c);
}
function sombra(){
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new T.MeshBasicMaterial({map:new T.CanvasTexture(c), transparent:true, depthWrite:false});
}
const caixa = (w, h, d, m) => new T.Mesh(new T.BoxGeometry(w, h, d), m);

/* ---------- boneco 3D (frente = +X) ---------- */
function boneco(o){
  const g = new T.Group(), pele = mat(M.PELE[o.av.pele]), cab = mat(M.COR_CAB[o.av.cc]), cam = mat(o.cor), cal = mat(o.calcao), mei = mat(o.cor), chu = mat(M.CHUTEIRA[o.av.ch]);
  const perna = lado => { const p = new T.Group(); p.position.set(0, .82, lado * .11);
    const coxa = caixa(.17, .42, .17, pele); coxa.position.y = -.21; p.add(coxa);
    const meia = caixa(.16, .38, .16, mei); meia.position.y = -.6; p.add(meia);
    const pe = caixa(.28, .1, .15, chu); pe.position.set(.05, -.79, 0); p.add(pe); g.add(p); return p; };
  const braco = lado => { const b = new T.Group(); b.position.set(0, 1.44, lado * .31);
    const m1 = caixa(.13, .2, .13, cam); m1.position.y = -.1; b.add(m1);
    const m2 = caixa(.11, .38, .11, pele); m2.position.y = -.38; b.add(m2); g.add(b); return b; };
  const pe1 = perna(-1), pe2 = perna(1), b1 = braco(-1), b2 = braco(1);
  const short = caixa(.28, .24, .44, cal); short.position.y = .86; g.add(short);
  const tronco = caixa(.28, .6, .5, cam); tronco.position.y = 1.18; g.add(tronco);
  const pesc = caixa(.12, .08, .12, pele); pesc.position.y = 1.51; g.add(pesc);
  const cabeca = new T.Mesh(new T.SphereGeometry(.17, 14, 10), pele); cabeca.position.y = 1.68; g.add(cabeca);
  /* olhos para mostrar a frente */
  [-1, 1].forEach(l => { const o2 = new T.Mesh(new T.SphereGeometry(.025, 6, 4), mat('#111')); o2.position.set(.155, 1.7, l * .06); g.add(o2); });
  /* cabelo */
  const capa = (esc = 1.07) => { const c = new T.Mesh(new T.SphereGeometry(.17 * esc, 14, 8, 0, Math.PI * 2, 0, Math.PI * .55), cab); c.position.y = 1.69; c.rotation.z = .25; g.add(c); return c; };
  const k = o.av.cab;
  if (k === 0) capa(1.03);
  else if (k === 1) capa(1.1);
  else if (k === 2){ const c = new T.Mesh(new T.SphereGeometry(.27, 14, 10), cab); c.position.set(-.04, 1.78, 0); g.add(c); }
  else if (k === 3){ capa(1.08); const r = new T.Mesh(new T.CylinderGeometry(.05, .03, .32, 8), cab); r.position.set(-.21, 1.6, 0); r.rotation.z = -.35; g.add(r); }
  else if (k === 4){ const m = caixa(.36, .1, .07, cab); m.position.y = 1.86; g.add(m); }
  else if (k === 5){ capa(1.08); for (let i = -2; i <= 2; i++){ const r = new T.Mesh(new T.CylinderGeometry(.025, .02, .34, 6), cab); r.position.set(-.15, 1.52, i * .06); g.add(r); } }
  /* número nas costas e no peito */
  const num = String(o.av.num ?? '');
  if (num){
    const tx = texTexto(num, {f:90, w:128, h:128, cor:M.claro(o.cor) ? '#1F2937' : '#fff'}), mn = new T.MeshBasicMaterial({map:tx.t, transparent:true});
    const tras = new T.Mesh(new T.PlaneGeometry(.38, .38), mn); tras.position.set(-.142, 1.2, 0); tras.rotation.y = -Math.PI / 2; g.add(tras);
    const frente = new T.Mesh(new T.PlaneGeometry(.16, .16), mn); frente.position.set(.142, 1.32, .12); frente.rotation.y = Math.PI / 2; g.add(frente);
  }
  if (o.gk){ [-1, 1].forEach(l => { const lu = caixa(.14, .12, .14, mat('#F5F5F5')); lu.position.set(0, 1.0, l * .31); g.add(lu); }); }
  /* nome em cima da cabeça */
  const tx = texTexto(o.nome, {f:44, fundo:o.eu ? 'rgba(253,224,71,.95)' : 'rgba(17,24,39,.72)', cor:o.eu ? '#111' : '#fff'});
  const et = new T.Sprite(new T.SpriteMaterial({map:tx.t, depthTest:false, transparent:true, sizeAttenuation:false})); et.scale.set(.04 * tx.ar, .04, 1); et.position.y = 2.25; et.renderOrder = 5; g.add(et);
  return {g, pe1, pe2, b1, b2, et};
}

export class Cena3D {
  constructor(canvas, F){
    this.F = F; this.cv = canvas;
    const r = this.r = new T.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
    r.setPixelRatio(Math.min(1.5, devicePixelRatio || 1)); r.setClearColor('#8EC9F0');
    const s = this.s = new T.Scene(); s.fog = new T.Fog('#8EC9F0', F.L * .9, F.L * 2.2);
    this.c = new T.PerspectiveCamera(70, 1, .1, 600);
    s.add(new T.HemisphereLight('#ffffff', '#3a6b35', .75)); const sol = new T.DirectionalLight('#fff', .55); sol.position.set(30, 60, 20); s.add(sol);
    /* gramado e campo */
    const tc = texCampo(F), chao = new T.Mesh(new T.PlaneGeometry(tc.w, tc.h), new T.MeshLambertMaterial({map:tc.t}));
    chao.rotation.x = -Math.PI / 2; chao.position.set(F.L / 2, 0, F.W / 2); s.add(chao);
    const fora = new T.Mesh(new T.PlaneGeometry(F.L * 6, F.W * 6), mat('#2a7a34')); fora.rotation.x = -Math.PI / 2; fora.position.set(F.L / 2, -.02, F.W / 2); s.add(fora);
    /* placas de publicidade e arquibancada simples */
    const placa = mat('#1E3A8A'), placa2 = mat('#F8FAFC'), arq = mat('#9CA3AF'), arq2 = mat('#6B7280');
    const mg = tc.m - .6;
    [[F.L / 2, -mg, F.L + 2 * mg, 0], [F.L / 2, F.W + mg, F.L + 2 * mg, 0], [-mg, F.W / 2, F.W + 2 * mg, 1], [F.L + mg, F.W / 2, F.W + 2 * mg, 1]].forEach(([x, z, comp, rot], i) => {
      const p = caixa(comp, .9, .12, i % 2 ? placa2 : placa); p.position.set(x, .45, z); p.rotation.y = rot ? Math.PI / 2 : 0; s.add(p);
      if (i === 1) return;   /* lado da câmera de TV fica sem arquibancada */
      for (let d = 0; d < 6; d++){ const a = caixa(rot ? comp : comp + d * 4, .9, 2, d % 2 ? arq : arq2); const off = 3 + d * 2, sinal = (i === 0 || i === 2) ? -1 : 1;
        a.position.set(rot ? x + sinal * off : x, .45 + d * .9, rot ? z : z + sinal * off); a.rotation.y = rot ? Math.PI / 2 : 0; s.add(a); }
    });
    /* traves */
    const branco = mat('#ffffff'), rede = new T.LineBasicMaterial({color:'#ffffff', transparent:true, opacity:.45});
    [0, F.L].forEach(gx => {
      const d = gx ? 1 : -1, z0 = F.W / 2 - F.gol / 2, z1 = F.W / 2 + F.gol / 2, g = new T.Group();
      const poste = (x, z) => { const m = new T.Mesh(new T.CylinderGeometry(.07, .07, ALT_GOL, 10), branco); m.position.set(x, ALT_GOL / 2, z); g.add(m); };
      poste(gx, z0); poste(gx, z1);
      const tv = new T.Mesh(new T.CylinderGeometry(.07, .07, F.gol + .14, 10), branco); tv.rotation.x = Math.PI / 2; tv.position.set(gx, ALT_GOL, F.W / 2); g.add(tv);
      const pts = [], fx = gx + d * PROF_GOL;
      for (let z = z0; z <= z1 + .01; z += .4){ pts.push(gx, ALT_GOL, z, fx, ALT_GOL * .7, z, fx, ALT_GOL * .7, z, fx, 0, z); }
      for (let y = 0; y <= ALT_GOL * .7 + .01; y += .4){ pts.push(fx, y, z0, fx, y, z1); }
      for (let x = 0; x <= PROF_GOL + .01; x += .4){ const yy = ALT_GOL - (ALT_GOL * .3) * x / PROF_GOL; pts.push(gx + d * x, 0, z0, gx + d * x, yy, z0, gx + d * x, 0, z1, gx + d * x, yy, z1, gx + d * x, yy, z0, gx + d * x, yy, z1); }
      for (let y = 0; y <= ALT_GOL; y += .4){ const xx = y > ALT_GOL * .7 ? PROF_GOL * (ALT_GOL - y) / (ALT_GOL * .3) : PROF_GOL; pts.push(gx, y, z0, gx + d * xx, y, z0, gx, y, z1, gx + d * xx, y, z1); }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); g.add(new T.LineSegments(geo, rede));
      s.add(g);
    });
    /* bola */
    this.bola = new T.Mesh(new T.SphereGeometry(.2, 18, 12), new T.MeshLambertMaterial({map:texBola()})); s.add(this.bola);
    this.matSombra = sombra();
    this.sBola = new T.Mesh(new T.PlaneGeometry(.6, .6), this.matSombra); this.sBola.rotation.x = -Math.PI / 2; this.sBola.position.y = .01; s.add(this.sBola);
    this.bonecos = []; this.chaves = [];
    this.ultBola = null;
  }
  /* jogadores: lista {cor, calcao, av, nome, gk, eu} por índice; recria só o que mudou */
  elenco(lista){
    lista.forEach((o, i) => {
      const k = o ? JSON.stringify(o) : '';
      if (this.chaves[i] === k) return;
      this.chaves[i] = k;
      if (this.bonecos[i]){ this.s.remove(this.bonecos[i].g); this.s.remove(this.bonecos[i].sb); }
      if (!o){ this.bonecos[i] = null; return; }
      const b = boneco(o); b.sb = new T.Mesh(new T.PlaneGeometry(1.1, 1.1), this.matSombra); b.sb.rotation.x = -Math.PI / 2; b.sb.position.y = .012;
      this.s.add(b.g); this.s.add(b.sb); this.bonecos[i] = b;
    });
  }
  /* E: estado interpolado; vista: {modo:'1p'|'atras'|'tv', eu, yaw, alvo} */
  desenhar(E, bola, vista, t){
    const w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (this.w !== w || this.h !== h){ this.w = w; this.h = h; this.r.setSize(w, h, false); this.c.aspect = w / h; this.c.fov = w < h ? 82 : 68; this.c.updateProjectionMatrix(); }
    E.jogs.forEach((p, i) => {
      const b = this.bonecos[i]; if (!b) return;
      b.g.visible = !!p && !(vista.modo === '1p' && i === vista.eu);
      b.sb.visible = !!p; if (!p) return;
      b.g.position.set(p.x, 0, p.y); b.g.rotation.y = -p.a; b.sb.position.set(p.x, .012, p.y);
      const vel = p.sprint ? 15 : 11, amp = p.corre ? (p.sprint ? .75 : .55) : 0, f = Math.sin(t * vel + i) * amp;
      b.pe1.rotation.z = p.chute ? 1.1 : f; b.pe2.rotation.z = p.chute ? -.3 : -f; b.b1.rotation.z = -f * .8; b.b2.rotation.z = f * .8;
      b.g.position.y = p.corre ? Math.abs(Math.cos(t * vel + i)) * .05 : 0;
    });
    /* bola girando */
    const bz = Math.max(0, bola.z);
    if (this.ultBola){ const dx = bola.x - this.ultBola.x, dy = bola.y - this.ultBola.y, d = Math.hypot(dx, dy); if (d > 0 && d < 3){ const eixo = new T.Vector3(dy, 0, -dx).normalize(); this.bola.rotateOnWorldAxis(eixo, d / .2); } }
    this.ultBola = {x:bola.x, y:bola.y};
    this.bola.position.set(bola.x, .2 + bz, bola.y); this.sBola.position.set(bola.x, .011, bola.y);
    const sc = Math.max(.4, 1 - bz * .08); this.sBola.scale.set(sc, sc, 1);
    /* câmera */
    const c = this.c;
    if (vista.modo === '1p' && vista.alvo){
      const a = vista.yaw, p = vista.alvo;
      c.position.set(p.x - Math.cos(a) * .3, 1.62 + (p.corre ? Math.abs(Math.sin(t * 11)) * .04 : 0), p.y - Math.sin(a) * .3);
      c.lookAt(c.position.x + Math.cos(a), 1.62 - .42, c.position.z + Math.sin(a));
    } else if (vista.modo === 'atras' && vista.alvo){
      const a = vista.yaw, p = vista.alvo;
      c.position.set(p.x - Math.cos(a) * 5.2, 3.1, p.y - Math.sin(a) * 5.2);
      c.lookAt(p.x + Math.cos(a) * 4, .6, p.y + Math.sin(a) * 4);
    } else {
      /* câmera de TV na lateral */
      const F = this.F, alvoX = Math.max(F.L * .18, Math.min(F.L * .82, bola.x));
      this.tvX = this.tvX === undefined ? alvoX : this.tvX + (alvoX - this.tvX) * .06;
      c.position.set(this.tvX, 8 + F.W * .3, F.W + 6 + F.W * .25);
      c.lookAt(this.tvX, 0, F.W * .42);
    }
    this.r.render(this.s, c);
  }
  /* posição da bola na tela (para a seta quando ela está fora da vista) */
  naTela(bola){
    const v = new T.Vector3(bola.x, .2 + Math.max(0, bola.z), bola.y).project(this.c);
    const atras = v.z > 1;
    return {x:(v.x + 1) / 2 * this.w, y:(1 - v.y) / 2 * this.h, atras, dentro:!atras && Math.abs(v.x) < 1 && Math.abs(v.y) < 1};
  }
  liberar(){ this.r.dispose(); }
}
