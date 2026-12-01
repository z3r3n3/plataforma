/* =========================================================
   FUTEBOL DA TURMA — peças comuns (campo, formações, desenho,
   codificação do estado que vai pela rede)
   ========================================================= */
export const FORM = {
  5:  {L:46,  W:30, gol:6, area:[7, 16],   peq:[2.5, 9],  circ:4.5,  pen:6,
       pos:[['GOL','Goleiro',.03,.5],['ZE','Zagueiro esquerdo',.2,.28],['ZD','Zagueiro direito',.2,.72],['MEI','Meio-campo',.33,.5],['ATA','Atacante',.44,.5]]},
  7:  {L:64,  W:42, gol:7, area:[10, 24],  peq:[3.5, 12], circ:6,    pen:8,
       pos:[['GOL','Goleiro',.03,.5],['LE','Lateral esquerdo',.2,.18],['ZAG','Zagueiro',.16,.5],['LD','Lateral direito',.2,.82],['ME','Meia esquerda',.32,.3],['MD','Meia direita',.32,.7],['ATA','Atacante',.45,.5]]},
  11: {L:100, W:64, gol:8, area:[16.5, 40],peq:[5.5, 18], circ:9.15, pen:11,
       pos:[['GOL','Goleiro',.03,.5],['LE','Lateral esquerdo',.2,.13],['ZE','Zagueiro esquerdo',.15,.37],['ZD','Zagueiro direito',.15,.63],['LD','Lateral direito',.2,.87],
            ['VOL','Volante',.26,.5],['ME','Meia esquerda',.33,.3],['MD','Meia direita',.33,.7],['PE','Ponta esquerda',.43,.16],['CA','Centroavante',.46,.5],['PD','Ponta direita',.43,.84]]},
};
export const slotsDe = n => [...Array(n).keys()].map(i => 'A' + i).concat([...Array(n).keys()].map(i => 'B' + i));
export const infoSlot = (n, slot) => { const f = FORM[n].pos[+slot.slice(1)]; return {sig:f[0], nome:f[1], time:slot[0], gk:f[0] === 'GOL'}; };
/* posição de origem em metros (o time A ataca para a direita) */
export function casa(n, slot){
  const F = FORM[n], f = F.pos[+slot.slice(1)];
  let x = f[2] * F.L, y = f[3] * F.W;
  if (slot[0] === 'B'){ x = F.L - x; y = F.W - y; }
  return {x, y};
}

export const PELE = ['#F6D2B5', '#E8B48E', '#C98E63', '#9B6440', '#6B4128'];
export const CABELO = ['Raspado', 'Curto', 'Black power', 'Rabo de cavalo', 'Moicano', 'Tranças', 'Careca'];
export const COR_CAB = ['#1B1B1B', '#4A2C17', '#8B5A2B', '#D4A24C', '#B03A1A', '#8A8A8A'];
export const CHUTEIRA = ['#111111', '#E11D48', '#2563EB', '#16A34A', '#F59E0B', '#F5F5F5'];
export const CORES_TIME = [
  ['Vermelho', '#DC2626'], ['Azul', '#2563EB'], ['Verde', '#16A34A'], ['Amarelo', '#EAB308'],
  ['Laranja', '#EA580C'], ['Roxo', '#7C3AED'], ['Preto', '#1F2937'], ['Branco', '#F8FAFC'], ['Rosa', '#DB2777'], ['Celeste', '#38BDF8']];
export const avPadrao = () => ({pele:Math.floor(Math.random() * 5), cab:Math.floor(Math.random() * 6), cc:Math.floor(Math.random() * 4), ch:Math.floor(Math.random() * 6), num:1 + Math.floor(Math.random() * 30)});
export const limparAv = a => ({pele:lim(a && a.pele, 0, 4), cab:lim(a && a.cab, 0, 6), cc:lim(a && a.cc, 0, 5), ch:lim(a && a.ch, 0, 5), num:lim(a && a.num, 0, 99)});
const lim = (v, a, b) => Math.max(a, Math.min(b, Math.round(+v || 0)));
export const claro = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 > 165; };
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));

/* ---------------- estado pela rede ----------------
   "t|fase|bx,by,bz,dono|x,y,a,f|x,y,a,f|..."  (posições em decímetros) */
const r10 = v => Math.round(v * 10);
export function codificar(t, fase, bola, dono, jogs){
  return [t, fase, `${r10(bola.x)},${r10(bola.y)},${r10(bola.z)},${dono}`,
    ...jogs.map(p => p ? `${r10(p.x)},${r10(p.y)},${Math.round(p.a * 57.2958)},${(p.corre ? 1 : 0) | (p.sprint ? 2 : 0) | (p.chuteAnim > 0 ? 4 : 0)}` : '_')].join('|');
}
export function decodificar(s){
  const p = String(s).split('|'); if (p.length < 3) return null;
  const b = p[2].split(',').map(Number);
  return {t:+p[0], fase:p[1], bola:{x:b[0] / 10, y:b[1] / 10, z:b[2] / 10}, dono:b[3],
    jogs:p.slice(3).map(q => { if (q === '_') return null; const v = q.split(',').map(Number); return {x:v[0] / 10, y:v[1] / 10, a:v[2] / 57.2958, corre:!!(v[3] & 1), sprint:!!(v[3] & 2), chute:!!(v[3] & 4)}; })};
}

/* ---------------- câmera ---------------- */
export const cam = (s, ox, oy) => ({s, ox, oy, X:x => ox + x * s, Y:y => oy + y * s});

/* ---------------- campo ---------------- */
/* campo desenhado uma vez numa imagem e só copiado a cada quadro (bem mais leve) */
const CACHE_CAMPO = {};
export function desenharCampoRapido(ctx, C, F, w, h, dpr = 1){
  const m = 6, sc = Math.min(C.s * dpr, 4000 / (F.L + 2 * m)), k = F.L + ':' + Math.round(sc * 4);
  let c = CACHE_CAMPO[k];
  if (!c){
    Object.keys(CACHE_CAMPO).forEach(x => delete CACHE_CAMPO[x]);
    c = document.createElement('canvas'); c.width = Math.round((F.L + 2 * m) * sc); c.height = Math.round((F.W + 2 * m) * sc);
    desenharCampo(c.getContext('2d'), cam(sc, m * sc, m * sc), F, c.width, c.height);
    CACHE_CAMPO[k] = c;
  }
  ctx.fillStyle = '#2E8B3A'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(c, C.X(-m), C.Y(-m), (F.L + 2 * m) * C.s, (F.W + 2 * m) * C.s);
}
export function desenharCampo(ctx, C, F, w, h){
  ctx.fillStyle = '#2E8B3A'; ctx.fillRect(0, 0, w, h);
  const faixas = 14, fw = F.L / faixas;
  for (let i = 0; i < faixas; i++){ ctx.fillStyle = i % 2 ? '#2F9440' : '#2A8537'; ctx.fillRect(C.X(i * fw), C.Y(-3), fw * C.s + 1, (F.W + 6) * C.s); }
  ctx.fillStyle = '#287A33'; ctx.fillRect(C.X(-6), C.Y(-6), 6 * C.s, (F.W + 12) * C.s); ctx.fillRect(C.X(F.L), C.Y(-6), 6 * C.s, (F.W + 12) * C.s);
  ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = Math.max(1.5, .13 * C.s); ctx.lineJoin = 'round';
  const ret = (x, y, ww, hh) => ctx.strokeRect(C.X(x), C.Y(y), ww * C.s, hh * C.s);
  ret(0, 0, F.L, F.W);
  ctx.beginPath(); ctx.moveTo(C.X(F.L / 2), C.Y(0)); ctx.lineTo(C.X(F.L / 2), C.Y(F.W)); ctx.stroke();
  ctx.beginPath(); ctx.arc(C.X(F.L / 2), C.Y(F.W / 2), F.circ * C.s, 0, 7); ctx.stroke();
  const pt = (x, y) => { ctx.beginPath(); ctx.arc(C.X(x), C.Y(y), Math.max(2, .22 * C.s), 0, 7); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill(); };
  pt(F.L / 2, F.W / 2);
  [0, 1].forEach(lado => {
    const x0 = lado ? F.L : 0, d = lado ? -1 : 1;
    ret(lado ? F.L - F.area[0] : 0, (F.W - F.area[1]) / 2, F.area[0], F.area[1]);
    ret(lado ? F.L - F.peq[0] : 0, (F.W - F.peq[1]) / 2, F.peq[0], F.peq[1]);
    pt(x0 + d * F.pen, F.W / 2);
    const ang = Math.acos(Math.min(1, (F.area[0] - F.pen) / (F.circ * .95)));
    ctx.beginPath(); ctx.arc(C.X(x0 + d * F.pen), C.Y(F.W / 2), F.circ * .95 * C.s, lado ? Math.PI - ang : -ang, lado ? Math.PI + ang : ang); ctx.stroke();
    [0, F.W].forEach(y => { ctx.beginPath(); ctx.arc(C.X(x0), C.Y(y), C.s, 0, 7); ctx.stroke(); });
    /* gol */
    const gx = lado ? F.L : -1.8, gy = (F.W - F.gol) / 2;
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(C.X(gx), C.Y(gy), 1.8 * C.s, F.gol * C.s);
    ctx.save(); ctx.beginPath(); ctx.rect(C.X(gx), C.Y(gy), 1.8 * C.s, F.gol * C.s); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
    for (let k = -F.gol; k < F.gol + 2; k += .45){ ctx.beginPath(); ctx.moveTo(C.X(gx), C.Y(gy + k)); ctx.lineTo(C.X(gx + 1.8), C.Y(gy + k + 1.8)); ctx.stroke(); ctx.beginPath(); ctx.moveTo(C.X(gx), C.Y(gy + k + 1.8)); ctx.lineTo(C.X(gx + 1.8), C.Y(gy + k)); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2.5, .22 * C.s);
    ctx.beginPath(); ctx.moveTo(C.X(x0), C.Y(gy)); ctx.lineTo(C.X(x0 - d * 1.8), C.Y(gy)); ctx.lineTo(C.X(x0 - d * 1.8), C.Y(gy + F.gol)); ctx.lineTo(C.X(x0), C.Y(gy + F.gol)); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = Math.max(1.5, .13 * C.s);
  });
}

/* ---------------- jogador visto de cima ---------------- */
export function desenharJogador(ctx, C, p, o, tempo){
  const s = C.s * (o.zoom || 1), x = C.X(p.x), y = C.Y(p.y), av = o.av || {}, k = Math.max(.75, s / 16);
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(.15 * s, .2 * s, .62 * s, .5 * s, 0, 0, 7); ctx.fill();
  if (o.eu){ ctx.strokeStyle = '#FDE047'; ctx.lineWidth = Math.max(2, .14 * s); ctx.beginPath(); ctx.arc(0, 0, .95 * s, 0, 7); ctx.stroke(); }
  ctx.rotate(p.a);
  /* pés */
  const passo = p.corre ? Math.sin(tempo * (p.sprint ? 22 : 16)) * .32 : 0;
  ctx.fillStyle = CHUTEIRA[av.ch || 0];
  [[-1, passo], [1, -passo]].forEach(([lado, d]) => { ctx.beginPath(); ctx.ellipse((d + (p.chute && lado > 0 ? .45 : 0)) * s, lado * .22 * s, .2 * s, .11 * s, 0, 0, 7); ctx.fill(); });
  /* ombros (camisa) */
  ctx.fillStyle = o.cor; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = Math.max(1, .06 * s);
  ctx.beginPath(); ctx.ellipse(-.05 * s, 0, .36 * s, .62 * s, 0, 0, 7); ctx.fill(); ctx.stroke();
  if (o.gk){ ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-.12 * s, -.55 * s, .1 * s, 1.1 * s); }
  ctx.fillStyle = PELE[av.pele || 0];
  [-1, 1].forEach(l => { ctx.beginPath(); ctx.arc(.02 * s, l * .66 * s, .13 * s, 0, 7); ctx.fill(); });
  /* cabeça e cabelo */
  const rc = .3 * s, cab = av.cab || 0, cc = COR_CAB[av.cc || 0];
  if (cab === 2){ ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(-.04 * s, 0, .43 * s, 0, 7); ctx.fill(); }
  if (cab === 3){ ctx.fillStyle = cc; ctx.beginPath(); ctx.ellipse(-.42 * s, 0, .2 * s, .09 * s, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = PELE[av.pele || 0]; ctx.beginPath(); ctx.arc(0, 0, rc, 0, 7); ctx.fill();
  ctx.fillStyle = cc;
  if (cab === 0){ ctx.globalAlpha = .55; ctx.beginPath(); ctx.arc(-.03 * s, 0, rc * .92, Math.PI * .55, Math.PI * 1.45); ctx.fill(); ctx.globalAlpha = 1; }
  if (cab === 1 || cab === 3){ ctx.beginPath(); ctx.arc(-.02 * s, 0, rc * 1.02, Math.PI * .4, Math.PI * 1.6); ctx.fill(); }
  if (cab === 2){ ctx.beginPath(); ctx.arc(-.06 * s, 0, rc * .98, Math.PI * .35, Math.PI * 1.65); ctx.fill(); }
  if (cab === 4){ ctx.fillRect(-rc, -.07 * s, rc * 1.8, .14 * s); }
  if (cab === 5){ ctx.strokeStyle = cc; ctx.lineWidth = Math.max(1, .06 * s); for (let i = -2; i <= 2; i++){ ctx.beginPath(); ctx.moveTo(.12 * s, i * .1 * s); ctx.lineTo(-.45 * s, i * .13 * s); ctx.stroke(); } }
  if (cab === 6){ ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(-.06 * s, -.08 * s, .07 * s, 0, 7); ctx.fill(); }
  ctx.restore();
  /* nome e número */
  if (o.rotulo !== false && s > 5){
    const txt = (av.num ? av.num + ' ' : '') + (o.nome || ''), fs = Math.round(Math.max(10, Math.min(15, .5 * s + 4)) * (o.eu ? 1.1 : 1));
    ctx.font = `700 ${fs}px "Atkinson Hyperlegible", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    const w = ctx.measureText(txt).width + 10, ty = y - .95 * s - 3 * k;
    ctx.fillStyle = o.eu ? '#FDE047' : 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.roundRect(x - w / 2, ty - fs - 4, w, fs + 6, 6); ctx.fill();
    ctx.fillStyle = o.eu ? '#1F2937' : '#fff'; ctx.fillText(txt, x, ty + 1);
  }
}
export function desenharBola(ctx, C, b, tempo, zoom){
  const s = C.s, z = Math.max(0, b.z), x = C.X(b.x), y = C.Y(b.y), r = (.24 + z * .03) * s * (zoom || 1);
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x + z * .25 * s, y + z * .35 * s, .24 * s, .17 * s, 0, 0, 7); ctx.fill();
  const yy = y - z * .55 * s;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = Math.max(1, .04 * s);
  ctx.beginPath(); ctx.arc(x, yy, Math.max(3, r), 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#111'; const rr = Math.max(3, r);
  [[0, 0, .38], [.62, .3, .22], [-.55, .38, .22], [.1, -.65, .22]].forEach(([dx, dy, q]) => { ctx.beginPath(); ctx.arc(x + dx * rr, yy + dy * rr, q * rr, 0, 7); ctx.fill(); });
}

/* ---------------- jogador de frente (vestiário) ---------------- */
export function desenharFrente(ctx, w, h, av, cor, calcao, nome){
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, u = Math.min(w, h * .8) / 10, pele = PELE[av.pele || 0], cc = COR_CAB[av.cc || 0], cab = av.cab || 0;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(cx, h - u * .5, u * 3, u * .45, 0, 0, 7); ctx.fill();
  /* pernas, meias e chuteiras */
  const pe = h - u * .9;
  [-1, 1].forEach(l => {
    ctx.fillStyle = pele; ctx.fillRect(cx + l * u * .9 - u * .45, pe - u * 3.2, u * .9, u * 1.4);
    ctx.fillStyle = cor; ctx.fillRect(cx + l * u * .9 - u * .5, pe - u * 1.9, u * 1, u * 1.5);
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(cx + l * u * .9 - u * .5, pe - u * 1.7, u, u * .18);
    ctx.fillStyle = CHUTEIRA[av.ch || 0]; ctx.beginPath(); ctx.ellipse(cx + l * u * 1.05, pe - u * .2, u * .8, u * .38, 0, 0, 7); ctx.fill();
  });
  /* calção */
  ctx.fillStyle = calcao; ctx.beginPath(); ctx.roundRect(cx - u * 1.7, pe - u * 4.6, u * 3.4, u * 1.7, u * .3); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2; ctx.stroke();
  /* braços */
  [-1, 1].forEach(l => { ctx.fillStyle = pele; ctx.beginPath(); ctx.roundRect(cx + l * u * 2.15 - u * .4, pe - u * 7.4, u * .8, u * 3, u * .4); ctx.fill(); });
  /* camisa */
  ctx.fillStyle = cor; ctx.beginPath();
  ctx.moveTo(cx - u * 1.8, pe - u * 4.4); ctx.lineTo(cx - u * 1.8, pe - u * 6.6); ctx.lineTo(cx - u * 2.7, pe - u * 6); ctx.lineTo(cx - u * 2.2, pe - u * 7.6);
  ctx.lineTo(cx - u * .7, pe - u * 8); ctx.lineTo(cx + u * .7, pe - u * 8); ctx.lineTo(cx + u * 2.2, pe - u * 7.6); ctx.lineTo(cx + u * 2.7, pe - u * 6); ctx.lineTo(cx + u * 1.8, pe - u * 6.6);
  ctx.lineTo(cx + u * 1.8, pe - u * 4.4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = claro(cor) ? '#1F2937' : '#fff'; ctx.font = `800 ${u * 1.7}px "Baloo 2", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(av.num ?? ''), cx, pe - u * 5.9);
  /* pescoço e cabeça */
  ctx.fillStyle = pele; ctx.fillRect(cx - u * .4, pe - u * 8.5, u * .8, u * .7);
  const hy = pe - u * 9.9, hr = u * 1.55;
  if (cab === 2){ ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(cx, hy - u * .3, hr * 1.45, 0, 7); ctx.fill(); }
  if (cab === 3){ ctx.fillStyle = cc; ctx.beginPath(); ctx.ellipse(cx + hr * 1.05, hy + u * .3, u * .45, u * 1.2, -.3, 0, 7); ctx.fill(); }
  if (cab === 5){ ctx.strokeStyle = cc; ctx.lineWidth = u * .28; [-1, 1].forEach(l => { ctx.beginPath(); ctx.moveTo(cx + l * hr * .85, hy - u * .2); ctx.lineTo(cx + l * hr * 1.05, hy + u * 1.8); ctx.stroke(); }); }
  ctx.fillStyle = pele; ctx.beginPath(); ctx.arc(cx, hy, hr, 0, 7); ctx.fill();
  [-1, 1].forEach(l => { ctx.beginPath(); ctx.arc(cx + l * hr, hy + u * .1, u * .3, 0, 7); ctx.fill(); });
  ctx.fillStyle = cc;
  if (cab === 0){ ctx.globalAlpha = .5; ctx.beginPath(); ctx.arc(cx, hy, hr, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); ctx.globalAlpha = 1; }
  if (cab === 1 || cab === 3 || cab === 5){ ctx.beginPath(); ctx.arc(cx, hy - u * .05, hr * 1.04, Math.PI * .95, Math.PI * 2.05); ctx.quadraticCurveTo(cx, hy - u * .9, cx - hr * 1.04, hy - u * .05); ctx.fill(); }
  if (cab === 2){ ctx.beginPath(); ctx.arc(cx, hy - u * .2, hr * 1.1, Math.PI * .98, Math.PI * 2.02); ctx.fill(); }
  if (cab === 4){ ctx.beginPath(); ctx.moveTo(cx - u * .35, hy - hr * .55); ctx.quadraticCurveTo(cx, hy - hr * 1.9, cx + u * .35, hy - hr * .55); ctx.fill(); }
  if (cab === 6){ ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(cx - u * .5, hy - u * .8, u * .25, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#1F2937'; [-1, 1].forEach(l => { ctx.beginPath(); ctx.arc(cx + l * u * .55, hy + u * .1, u * .17, 0, 7); ctx.fill(); });
  ctx.strokeStyle = '#7C2D12'; ctx.lineWidth = u * .14; ctx.beginPath(); ctx.arc(cx, hy + u * .45, u * .5, .2 * Math.PI, .8 * Math.PI); ctx.stroke();
  if (nome){ ctx.font = `800 ${u * .8}px "Baloo 2", system-ui, sans-serif`; ctx.textBaseline = 'middle'; const tw = ctx.measureText(nome).width + u * .8, ty = h - u * .75;
    ctx.fillStyle = 'rgba(31,41,55,.85)'; ctx.beginPath(); ctx.roundRect(cx - tw / 2, ty - u * .5, tw, u, u * .5); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(nome, cx, ty + 1); }
}

/* ---------------- sons ---------------- */
let AC = null;
export function som(tipo){
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime, g = AC.createGain(); g.connect(AC.destination);
    if (tipo === 'chute'){ const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(60, t + .12); g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + .14); o.connect(g); o.start(t); o.stop(t + .15); }
    if (tipo === 'apito' || tipo === 'apito3'){ const n = tipo === 'apito3' ? 3 : 1;
      for (let i = 0; i < n; i++){ const o = AC.createOscillator(), gg = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain(); const t0 = t + i * .45;
        o.type = 'sine'; o.frequency.value = 2600; lfo.frequency.value = 38; lg.gain.value = 180; lfo.connect(lg); lg.connect(o.frequency);
        gg.gain.setValueAtTime(0, t0); gg.gain.linearRampToValueAtTime(.18, t0 + .02); gg.gain.setValueAtTime(.18, t0 + (i === n - 1 ? .55 : .3)); gg.gain.linearRampToValueAtTime(0, t0 + (i === n - 1 ? .6 : .35));
        o.connect(gg); gg.connect(AC.destination); o.start(t0); lfo.start(t0); o.stop(t0 + .65); lfo.stop(t0 + .65); } }
    if (tipo === 'gol'){ const len = 2.2, buf = AC.createBuffer(1, AC.sampleRate * len, AC.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / (AC.sampleRate * .15)) * Math.max(0, 1 - i / d.length);
      const src = AC.createBufferSource(), f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = .6; src.buffer = buf; src.connect(f); f.connect(g); g.gain.value = .5; src.start(t); }
  } catch(e){}
}
