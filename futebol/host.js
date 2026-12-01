/* =========================================================
   FUTEBOL DA TURMA — computador do professor
   Este computador é o "juiz": calcula a partida (física, robôs,
   gols) e manda o estado para os estudantes 10 vezes por segundo.
   ========================================================= */
import {conectar, TS} from '../quiz/rede.js';
import * as M from './motor.js';

const $ = s => document.querySelector(s), app = $('#app');
const LS = 'futebol.prof.v1';
let R, PIN = null;
const CFG = Object.assign({n:5, dur:6, bots:true, A:{nome:'Vermelho', cor:'#DC2626'}, B:{nome:'Azul', cor:'#2563EB'}}, ler());
let SLOTS = {}, JOG = {}, ENT = {}, FASE = 'config', PLACAR = {A:0, B:0};
let ouvintes = [];
function ler(){ try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch(e){ return {}; } }
function gravar(){ try { localStorage.setItem(LS, JSON.stringify({n:CFG.n, dur:CFG.dur, bots:CFG.bots, A:CFG.A, B:CFG.B})); } catch(e){} }
const calcao = cor => M.claro(cor) ? '#1F2937' : '#FFFFFF';
const urlSite = () => new URL('../', location.href).href.replace(/^https?:\/\//, '').replace(/\/$/, '');

/* =========================================================
   1. CONFIGURAÇÃO E SALA
   ========================================================= */
function telaConfig(){
  FASE = 'config';
  const cores = t => `<div class="cores">${M.CORES_TIME.map(([n, c]) => `<button title="${n}" data-cor="${t}:${c}" class="${CFG[t].cor === c ? 'on' : ''}" style="background:${c}"></button>`).join('')}</div>`;
  app.innerHTML = `<section class="cartao"><h2>Montar a partida</h2>
    <p class="mini">Este computador vai comandar o jogo e deve ficar com esta aba aberta (de preferência no projetor). Os estudantes entram pelo celular ou computador com o PIN da sala.</p>
    <div class="linha" style="margin-top:12px">
      <label class="campo-f">Formato<select id="c-n"><option value="5">5 contra 5 (campo pequeno)</option><option value="7">7 contra 7 (society)</option><option value="11">11 contra 11 (campo oficial)</option></select></label>
      <label class="campo-f">Duração<select id="c-dur">${[3, 4, 6, 8, 10, 15].map(m => `<option value="${m}">${m} minutos</option>`).join('')}</select></label>
      <label class="campo-f">Posições sem estudante<select id="c-bots"><option value="1">o computador joga (robô)</option><option value="0">ficam vazias</option></select></label></div>
    <div class="linha" style="margin-top:12px">${['A', 'B'].map(t => `<div><label class="campo-f">Nome do time ${t === 'A' ? '1' : '2'}<input id="c-nome-${t}" maxlength="16" value="${M.esc(CFG[t].nome)}"></label><p class="mini" style="margin:8px 0 4px">Cor da camisa</p>${cores(t)}</div>`).join('')}</div>
    <p id="c-erro" class="erro"></p>
    <div style="margin-top:14px"><button class="btn pri grande" id="c-criar">Criar sala ➔</button></div></section>`;
  $('#c-n').value = CFG.n; $('#c-dur').value = CFG.dur; $('#c-bots').value = CFG.bots ? '1' : '0';
  app.querySelectorAll('[data-cor]').forEach(b => b.onclick = () => { const [t, c] = b.dataset.cor.split(':'); CFG[t].cor = c; app.querySelectorAll(`[data-cor^="${t}:"]`).forEach(x => x.classList.toggle('on', x === b)); });
  $('#c-criar').onclick = criarSala;
}
function lerConfig(){
  CFG.n = +$('#c-n').value; CFG.dur = +$('#c-dur').value; CFG.bots = $('#c-bots').value === '1';
  ['A', 'B'].forEach(t => CFG[t].nome = ($(`#c-nome-${t}`).value.trim() || (t === 'A' ? 'Time 1' : 'Time 2')).slice(0, 16));
  gravar();
}
async function criarSala(){
  lerConfig();
  if (CFG.A.cor === CFG.B.cor) return $('#c-erro').textContent = 'Escolha cores diferentes para os dois times.';
  $('#c-criar').disabled = true;
  try {
    let pin, t = 0; do { pin = String(100000 + Math.floor(Math.random() * 900000)); t++; } while (await R.get('salas/' + pin + '/dono') && t < 8);
    PIN = pin; SLOTS = {}; JOG = {}; PLACAR = {A:0, B:0};
    await R.set('salas/' + PIN, {dono:R.uid, criadaEm:TS, titulo:'Futebol da Turma', tipo:'futebol', fut:futBase('lobby')});
    if (R.salasVelhas) R.salasVelhas(86400000).then(ks => ks.forEach(k => R.remove('salas/' + k).catch(() => {})));
    try { sessionStorage.setItem(LS + '.pin', PIN); } catch(e){}
    ouvir(); telaLobby();
  } catch(e){ console.error(e); $('#c-criar').disabled = false; $('#c-erro').textContent = 'Não consegui criar a sala. Verifique a internet.'; }
}
const futBase = fase => ({fase, n:CFG.n, dur:CFG.dur, bots:CFG.bots, times:{A:CFG.A, B:CFG.B}, slots:SLOTS, jog:JOG, placar:PLACAR, rel:CFG.dur * 60});
function ouvir(){
  ouvintes.forEach(f => f()); ouvintes = [];
  ouvintes.push(R.on('salas/' + PIN + '/entrada', v => { ENT = v || {}; processarEntrada(); }));
}

/* ----- escolha de posições: quem pediu primeiro fica ----- */
let ultSlots = '', ultJog = '';
function processarEntrada(){
  const slots = M.slotsDe(CFG.n);
  /* quem saiu da sala libera a posição */
  Object.keys(SLOTS).forEach(s => { if (SLOTS[s] && !ENT[SLOTS[s]]) delete SLOTS[s]; });
  const pedidos = Object.entries(ENT).filter(([u, e]) => e && e.pos !== undefined).sort((a, b) => (a[1].pt || 0) - (b[1].pt || 0));
  for (const [u, e] of pedidos){
    const atual = Object.keys(SLOTS).find(s => SLOTS[s] === u);
    if (!e.pos){ if (atual) delete SLOTS[atual]; continue; }
    if (e.pos === atual || !slots.includes(e.pos)) continue;
    if (!SLOTS[e.pos]){ if (atual) delete SLOTS[atual]; SLOTS[e.pos] = u; }
  }
  JOG = {}; Object.entries(SLOTS).forEach(([s, u]) => { const e = ENT[u]; JOG[s] = {nome:String(e.nome || '').slice(0, 14), av:M.limparAv(e.av)}; });
  const js = JSON.stringify(SLOTS), jj = JSON.stringify(JOG);
  if (js !== ultSlots || jj !== ultJog){ ultSlots = js; ultJog = jj; R.update('salas/' + PIN + '/fut', {slots:SLOTS, jog:JOG}).catch(() => {}); if (FASE === 'lobby') desenharLobby(); if (JOGO) atualizarHumanos(); }
  else if (FASE === 'lobby') contarSala();
  /* comandos dos estudantes durante a partida */
  if (JOGO) lerComandos();
}

/* =========================================================
   2. LOBBY
   ========================================================= */
function telaLobby(){
  FASE = 'lobby';
  app.innerHTML = `<div class="linha" style="align-items:stretch">
      <div class="pin-grande" style="flex:0 0 auto"><div class="mini">Entre em <b>${M.esc(urlSite())}</b> e digite o PIN</div><div class="pin">${PIN.slice(0, 3)} ${PIN.slice(3)}</div><div class="mini" id="l-cont"></div></div>
      <div class="cartao" style="flex:1"><h2>Escolham as posições!</h2>
        <p class="mini">Cada estudante personaliza o jogador e toca numa posição livre. Quem escolhe primeiro fica com ela. ${CFG.bots ? 'As posições vazias serão jogadas pelo computador.' : 'As posições vazias ficam sem jogador.'}</p>
        <div class="linha" style="margin-top:8px">
          <label class="campo-f">Duração<select id="l-dur">${[3, 4, 6, 8, 10, 15].map(m => `<option value="${m}" ${CFG.dur === m ? 'selected' : ''}>${m} minutos</option>`).join('')}</select></label>
          <label class="campo-f">Posições vazias<select id="l-bots"><option value="1" ${CFG.bots ? 'selected' : ''}>robô joga</option><option value="0" ${CFG.bots ? '' : 'selected'}>ficam vazias</option></select></label>
          <button class="btn pri grande" id="l-ir" style="flex:0 0 auto">▶ Começar partida</button></div>
        <p class="mini" style="margin-top:6px">Dica: deixe esta tela no projetor. Cada estudante joga em <b>1ª pessoa</b>: <b>W</b> anda, <b>A/D</b> (ou o mouse) gira, <b>Espaço</b> chuta (segure para mais força), <b>E</b> passa, <b>Shift</b> corre, <b>C</b> vira para a bola e <b>V</b> troca a câmera (atrás do jogador, TV ou de cima). No celular aparecem botões e é só arrastar a tela para olhar em volta.</p></div></div>
    <div class="times" id="l-times"></div>
    <p style="margin-top:14px"><button class="btn" id="l-fechar">Encerrar sala</button> <button class="btn" id="l-novo">Mudar formato ou times</button></p>`;
  $('#l-dur').onchange = e => { CFG.dur = +e.target.value; gravar(); R.update('salas/' + PIN + '/fut', {dur:CFG.dur, rel:CFG.dur * 60}).catch(() => {}); };
  $('#l-bots').onchange = e => { CFG.bots = e.target.value === '1'; gravar(); R.update('salas/' + PIN + '/fut', {bots:CFG.bots}).catch(() => {}); telaLobby(); };
  $('#l-ir').onclick = comecar;
  $('#l-fechar').onclick = encerrarSala;
  $('#l-novo').onclick = async () => { if (!confirm('Voltar para a configuração? Os estudantes vão precisar escolher a posição de novo.')) return; await limparPosicoes(); telaConfigDaSala(); };
  desenharLobby();
}
function contarSala(){ const el = $('#l-cont'); if (el) el.textContent = `${Object.keys(ENT).length} na sala · ${Object.keys(SLOTS).length} com posição`; }
function desenharLobby(){
  const el = $('#l-times'); if (!el) return;
  el.innerHTML = ['A', 'B'].map(t => { const T = CFG[t];
    return `<div class="time" style="--cor:${T.cor};--cor-t:${M.claro(T.cor) ? '#1F2937' : '#fff'}"><h2><span style="width:20px;height:20px;border-radius:6px;background:${T.cor};border:2px solid #0002;display:inline-block"></span>${M.esc(T.nome)}</h2>
      ${M.FORM[CFG.n].pos.map((f, i) => { const s = t + i, j = JOG[s];
        return `<div class="slot ${j ? '' : 'livre'}"><span class="sig">${f[0]}</span>${j ? `<canvas data-av="${s}" width="56" height="68"></canvas>` : ''}<span class="quem">${j ? `${j.av.num ? j.av.num + ' · ' : ''}${M.esc(j.nome)}` : (CFG.bots ? 'livre · 🤖 robô' : 'livre')}</span><span class="mini">${f[1]}</span>${j ? `<button title="Tirar da posição" data-tirar="${s}">✕</button>` : ''}</div>`; }).join('')}</div>`; }).join('');
  el.querySelectorAll('[data-av]').forEach(c => { const s = c.dataset.av, T = CFG[s[0]]; M.desenharFrente(c.getContext('2d'), c.width, c.height, JOG[s].av, T.cor, calcao(T.cor)); });
  el.querySelectorAll('[data-tirar]').forEach(b => b.onclick = () => { const u = SLOTS[b.dataset.tirar]; if (u) R.update('salas/' + PIN + '/entrada/' + u, {pos:''}).catch(() => {}); });
  contarSala();
}
async function limparPosicoes(){
  const upd = {}; Object.keys(ENT).forEach(u => upd['entrada/' + u + '/pos'] = ''); SLOTS = {}; JOG = {};
  upd['fut/slots'] = {}; upd['fut/jog'] = {};
  await R.update('salas/' + PIN, upd).catch(() => {});
}
function telaConfigDaSala(){
  telaConfig();
  const b = $('#c-criar'); b.textContent = 'Salvar e voltar para a sala ➔';
  b.onclick = async () => { lerConfig(); if (CFG.A.cor === CFG.B.cor) return $('#c-erro').textContent = 'Escolha cores diferentes para os dois times.'; PLACAR = {A:0, B:0}; await R.set('salas/' + PIN + '/fut', futBase('lobby')); telaLobby(); };
}
async function encerrarSala(){
  if (!confirm('Encerrar a sala? Os estudantes serão desconectados.')) return;
  pararJogo(); ouvintes.forEach(f => f()); ouvintes = [];
  try { await R.remove('salas/' + PIN); } catch(e){}
  try { sessionStorage.removeItem(LS + '.pin'); } catch(e){}
  PIN = null; telaConfig();
}

/* =========================================================
   3. PARTIDA (física e robôs)
   ========================================================= */
let JOGO = null;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDif = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function comecar(){
  const F = M.FORM[CFG.n], slots = M.slotsDe(CFG.n);
  PLACAR = {A:0, B:0};
  const jogs = slots.map(s => {
    const c = M.casa(CFG.n, s), info = M.infoSlot(CFG.n, s);
    return {slot:s, time:s[0], gk:info.gk, x:c.x, y:c.y, hx:c.x, hy:c.y, vx:0, vy:0, a:s[0] === 'A' ? 0 : Math.PI, folego:1, uid:null,
      cdCtrl:0, cdDes:0, chuteAnim:0, ix:0, iy:0, sprint:false, corre:false, kc:null, pc:null, ia:{t:0}, ativo:true};
  });
  JOGO = {F, jogs, bola:{x:F.L / 2, y:F.W / 2, z:0, vx:0, vy:0, vz:0}, dono:null, ultToque:null, ultChutador:null,
    fase:'parado', faseT:1.5, rel:CFG.dur * 60, relEnviado:-1, t0:performance.now(), envT:0, pausa:false, msg:null, ultimo:performance.now()};
  atualizarHumanos();
  saida('A');
  R.update('salas/' + PIN + '/fut', {fase:'jogo', placar:PLACAR, rel:JOGO.rel, msg:null, dur:CFG.dur}).catch(() => {});
  telaJogo(); M.som('apito');
  JOGO.timer = setInterval(passo, 1000 / 60);
}
function atualizarHumanos(){
  if (!JOGO) return;
  JOGO.jogs.forEach(p => { const u = SLOTS[p.slot] || null; if (u !== p.uid){ p.uid = u; p.kc = null; p.pc = null; p.ix = p.iy = 0; p.yaw = null; } p.ativo = !!u || CFG.bots; });
  desenharPlacarNomes();
}
function lerComandos(){
  JOGO.jogs.forEach(p => {
    if (!p.uid) return; const e = ENT[p.uid]; if (!e || typeof e.i !== 'string') return;
    const v = e.i.split(',').map(Number); if (v.length < 6) return;
    let ix = (v[0] || 0) / 100, iy = (v[1] || 0) / 100; const m = Math.hypot(ix, iy); if (m > 1){ ix /= m; iy /= m; }
    p.ix = ix; p.iy = iy; p.sprint = !!v[5];
    p.yaw = v.length > 6 && v[6] >= 0 ? v[6] * Math.PI / 180 : null;   /* 1ª pessoa: o jogador olha para onde a câmera aponta */
    if (p.kc === null) p.kc = v[2]; else if (v[2] !== p.kc){ p.kc = v[2]; p.querChutar = Math.max(0, Math.min(9, v[3])) / 9; }
    if (p.pc === null) p.pc = v[4]; else if (v[4] !== p.pc){ p.pc = v[4]; p.querPassar = true; }
  });
}
function pararJogo(){ if (JOGO){ clearInterval(JOGO.timer); JOGO = null; } }

/* reposicionar para saída de bola (após gol ou no começo) */
function saida(time){
  const J = JOGO, F = J.F;
  J.jogs.forEach(p => { p.x = p.hx; p.y = p.hy; p.vx = p.vy = 0; p.a = p.time === 'A' ? 0 : Math.PI;
    if (p.time === 'A') p.x = Math.min(p.x, F.L / 2 - 1.2); else p.x = Math.max(p.x, F.L / 2 + 1.2); });
  const b = J.bola; b.x = F.L / 2; b.y = F.W / 2; b.z = b.vx = b.vy = b.vz = 0;
  const cand = J.jogs.filter(p => p.time === time && p.ativo && !p.gk).sort((a, c) => dist(a, b) - dist(c, b))[0];
  J.dono = null;
  if (cand){ cand.x = F.L / 2 + (time === 'A' ? -.9 : .9); cand.y = F.W / 2; J.dono = cand; }
  J.jogs.forEach(p => { if (p.time !== time && dist(p, b) < F.circ + .5){ const d = dist(p, b) || 1; p.x = b.x + (p.x - b.x) / d * (F.circ + .6); p.y = b.y + (p.y - b.y) / d * (F.circ + .6); } });
  J.fase = 'parado'; J.faseT = 1.2;
}
/* bola parada: lateral, escanteio, tiro de meta */
function bolaParada(tipo, time, x, y){
  const J = JOGO, F = J.F, b = J.bola;
  b.x = x; b.y = y; b.z = b.vx = b.vy = b.vz = 0;
  let quem = J.jogs.filter(p => p.time === time && p.ativo && (tipo === 'meta' ? p.gk : !p.gk)).sort((a, c) => dist(a, b) - dist(c, b))[0];
  if (!quem) quem = J.jogs.filter(p => p.time === time && p.ativo).sort((a, c) => dist(a, b) - dist(c, b))[0];
  J.dono = null;
  if (quem){ const cx = F.L / 2 - x, cy = F.W / 2 - y, d = Math.hypot(cx, cy) || 1; quem.x = x - cx / d * .8; quem.y = y - cy / d * .8; quem.a = Math.atan2(cy, cx); quem.vx = quem.vy = 0; J.dono = quem; quem.cdCtrl = 0; }
  const raio = tipo === 'lateral' ? 4 : 7;
  J.jogs.forEach(p => { if (p.time !== time && dist(p, b) < raio){ const d = dist(p, b) || 1; p.x = b.x + (p.x - b.x) / d * raio; p.y = b.y + (p.y - b.y) / d * raio; } });
  J.fase = 'parado'; J.faseT = .9;
  aviso({lateral:'Lateral', escanteio:'Escanteio', meta:'Tiro de meta'}[tipo] + ' · ' + CFG[time].nome, 1400);
  M.som('apito');
}
function aviso(txt, ms, gol){ (window.__log = window.__log || []).push(Math.round(JOGO.rel) + 's ' + txt); JOGO.msg = {txt, ate:performance.now() + ms, gol:!!gol}; R.update('salas/' + PIN + '/fut', {msg:{txt, gol:!!gol, id:Date.now()}}).catch(() => {}); }

function chutar(p, forca, ang){
  const J = JOGO, b = J.bola;
  const perto = J.dono === p || (dist(p, b) < 1.6 && b.z < 1.2 && p.cdCtrl <= 0);
  if (!perto) return false;
  ang = ang ?? p.a;
  const v = 11 + 17 * forca;
  b.vx = Math.cos(ang) * v + p.vx * .25; b.vy = Math.sin(ang) * v + p.vy * .25;
  b.vz = forca > .55 ? (forca - .55) * 15 : .6;
  J.dono = null; p.cdCtrl = .3; J.ultToque = p.time; J.ultChutador = p; p.chuteAnim = .25;
  return true;
}
function melhorCompanheiro(p, soFrente){
  const J = JOGO, dirX = p.time === 'A' ? 1 : -1;
  let best = null, bs = 1e9;
  J.jogs.forEach(q => {
    if (q === p || q.time !== p.time || !q.ativo) return;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d < 3 || d > 40) return;
    const da = Math.abs(angDif(Math.atan2(dy, dx), p.a));
    if (soFrente && dx * dirX < -2) return;
    let sc = d * .5 + da * 9 - dx * dirX * .15;
    J.jogs.forEach(o => { if (o.time === p.time || !o.ativo) return; const t = Math.max(0, Math.min(1, ((o.x - p.x) * dx + (o.y - p.y) * dy) / (d * d))); const px = p.x + dx * t, py = p.y + dy * t; if (Math.hypot(o.x - px, o.y - py) < 1.8) sc += 12; });
    if (sc < bs){ bs = sc; best = q; }
  });
  return best;
}
function passar(p, soFrente){
  const J = JOGO, b = J.bola;
  if (!(J.dono === p || (dist(p, b) < 1.6 && b.z < 1.2 && p.cdCtrl <= 0))) return false;
  const q = melhorCompanheiro(p, soFrente);
  if (!q){ if (soFrente) return false; return chutar(p, .3); }
  const tx = q.x + q.vx * .45, ty = q.y + q.vy * .45, d = Math.hypot(tx - b.x, ty - b.y);
  const v = Math.max(9, Math.min(23, Math.sqrt(2 * 3.2 * d) + 3.5)), ang = Math.atan2(ty - b.y, tx - b.x);
  b.vx = Math.cos(ang) * v; b.vy = Math.sin(ang) * v; b.vz = d > 24 ? 5 : 0;
  J.dono = null; p.cdCtrl = .3; J.ultToque = p.time; J.ultChutador = p; p.chuteAnim = .2; p.a = ang;
  return true;
}
const naArea = (p, F) => p.time === 'A' ? (p.x < F.area[0] && Math.abs(p.y - F.W / 2) < F.area[1] / 2) : (p.x > F.L - F.area[0] && Math.abs(p.y - F.W / 2) < F.area[1] / 2);

/* ----- inteligência dos robôs ----- */
function pensarRobos(dt){
  const J = JOGO, F = J.F, b = J.bola, prev = {x:b.x + b.vx * .35, y:b.y + b.vy * .35};
  ['A', 'B'].forEach(t => {
    const meus = J.jogs.filter(p => p.time === t && p.ativo), dirX = t === 'A' ? 1 : -1, golX = t === 'A' ? F.L : 0, meuGolX = t === 'A' ? 0 : F.L;
    const comBola = J.dono && J.dono.time === t, adv = J.dono && J.dono.time !== t;
    const linha = meus.filter(p => !p.gk).sort((a, c) => dist(a, prev) - dist(c, prev));
    /* se um estudante do time está perto da bola, o robô não "rouba" a jogada dele: vira apoio */
    const robos = linha.filter(p => !p.uid), humPerto = linha.some(p => p.uid && dist(p, prev) < 3.5);
    const cacador = comBola ? J.dono : (humPerto ? null : robos[0]), ajudante = adv ? (humPerto ? robos[0] : robos[1]) : null;
    meus.forEach(p => {
      if (p.uid) return;
      p.ia.t -= dt; if (p.ia.t > 0) return; p.ia.t = .1 + Math.random() * .05;
      let tx, ty, corre = false;
      if (J.dono === p){
        /* com a bola */
        p.ia.seg = (p.ia.seg || 0) + .12;
        if (p.gk){ if (p.ia.seg > .8){ const q = melhorCompanheiro(p, true); if (q) passar(p); else chutar(p, .85, Math.atan2(F.W / 2 - p.y, golX - p.x)); } p.ix = p.iy = 0; return; }
        const dGol = Math.hypot(golX - p.x, F.W / 2 - p.y), alcance = Math.min(24, F.L * .3);
        const pressao = J.jogs.some(o => o.time !== t && o.ativo && dist(o, p) < 3.4 && (o.x - p.x) * dirX > -1);
        if (dGol < alcance && Math.random() < .5){ const alvoY = F.W / 2 + (Math.random() < .5 ? -1 : 1) * (F.gol / 2 - .6) * (.45 + .55 * Math.random()); chutar(p, .6 + Math.random() * .35, Math.atan2(alvoY - p.y, golX - p.x)); return; }
        if (pressao && Math.random() < .5){ if (passar(p, true) || (Math.random() < .4 && passar(p))) return; }
        else if (Math.random() < .02 && passar(p, true)) return;
        tx = golX; ty = F.W / 2 + (p.y - F.W / 2) * .5;
        const o = J.jogs.filter(o => o.time !== t && o.ativo).sort((a, c) => dist(a, p) - dist(c, p))[0];
        if (o && dist(o, p) < 5){ ty += (p.y - o.y > 0 ? 1 : -1) * 6; }
        corre = dGol > 15;
      } else if (p.gk){
        p.ia.seg = 0;
        const perigo = Math.abs(b.x - meuGolX) < Math.min(14, F.L * .2) && (!J.dono || J.dono.time !== t) && Math.abs(b.y - F.W / 2) < F.area[1] / 2;
        if (perigo && (!J.dono || dist(J.dono, p) < 6) && Math.hypot(b.vx, b.vy) < 9){ tx = prev.x; ty = prev.y; corre = true; }
        else { const ang = Math.atan2(b.y - F.W / 2, (b.x - meuGolX) * dirX); tx = meuGolX + dirX * (1 + Math.cos(ang) * 1.4); ty = F.W / 2 + Math.max(-F.gol / 2 + .4, Math.min(F.gol / 2 - .4, Math.sin(ang) * 2.4 + (b.y - F.W / 2) * .12)); }
      } else if (p === cacador || p === ajudante){
        p.ia.seg = 0;
        if (p === ajudante){ tx = (b.x + meuGolX) / 2 * .4 + b.x * .6 - dirX * 3; ty = b.y + (F.W / 2 - b.y) * .3; }
        else { tx = prev.x; ty = prev.y; }
        corre = dist(p, b) > 5;
      } else {
        p.ia.seg = 0;
        tx = p.hx + (b.x - F.L / 2) * .55 + (comBola ? dirX * F.L * .1 : 0);
        ty = p.hy + (b.y - F.W / 2) * .3;
        tx = Math.max(2, Math.min(F.L - 2, tx));
      }
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d < .8){ p.ix = p.iy = 0; p.sprint = false; return; }
      const f = Math.min(1, d / 2.5); p.ix = dx / d * f; p.iy = dy / d * f; p.sprint = corre && p.folego > .3;
    });
  });
}

/* ----- passo da física ----- */
function passo(){
  const J = JOGO; if (!J) return;
  const agora = performance.now(), dt = Math.min(.05, (agora - J.ultimo) / 1000); J.ultimo = agora;
  fisica(dt); enviar(agora);
}
/* modo de teste: ?teste=1 permite simular a partida acelerada pelo console */
if (new URLSearchParams(location.search).has('teste')){ window.__sim = seg => { for (let i = 0; i < seg * 60 && JOGO; i++) fisica(1 / 60); return {placar:{...PLACAR}, log:window.__log || []}; }; window.__J = () => JOGO; }
function fisica(dt){
  const J = JOGO;
  if (J.pausa) return;
  const F = J.F, b = J.bola;
  if (J.fase === 'gol'){ J.faseT -= dt; if (J.faseT <= 0) saida(J.saidaDe); return; }
  if (J.fase === 'fim') return;
  if (J.fase === 'parado'){ J.faseT -= dt; if (J.faseT <= 0) J.fase = 'jogo'; }
  /* relógio */
  J.rel -= dt;
  if (J.rel <= 0){ J.rel = 0; fimDeJogo(); return; }
  if (Math.ceil(J.rel) !== J.relEnviado){ J.relEnviado = Math.ceil(J.rel); R.update('salas/' + PIN + '/fut', {rel:J.relEnviado}).catch(() => {}); }
  pensarRobos(dt);
  const parado = J.fase === 'parado';
  /* ações dos humanos */
  J.jogs.forEach(p => {
    if (p.querChutar !== undefined){ if (!parado || J.dono === p) chutar(p, p.querChutar); if (J.dono !== p) p.ultTentativa = .35; delete p.querChutar; }
    if (p.querPassar){ if (!parado || J.dono === p) passar(p); delete p.querPassar; }
  });
  /* movimento */
  J.jogs.forEach(p => {
    if (!p.ativo) return;
    p.cdCtrl = Math.max(0, p.cdCtrl - dt); p.cdDes = Math.max(0, p.cdDes - dt); p.chuteAnim = Math.max(0, p.chuteAnim - dt); p.ultTentativa = Math.max(0, (p.ultTentativa || 0) - dt);
    let ix = p.ix, iy = p.iy;
    if (parado && J.dono !== p){ ix = iy = 0; }
    const m = Math.hypot(ix, iy), spr = p.sprint && p.folego > .05 && m > .3;
    const vmax = (spr ? 8.3 : 6.2) * (J.dono === p ? .9 : 1) * (p.uid ? 1 : .9);
    const k = Math.min(1, dt * 7);
    p.vx += (ix * vmax - p.vx) * k; p.vy += (iy * vmax - p.vy) * k;
    p.folego = Math.max(0, Math.min(1, p.folego + (spr ? -dt / 4.5 : dt / 9)));
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = Math.max(-1, Math.min(F.L + 1, p.x)); p.y = Math.max(-1.2, Math.min(F.W + 1.2, p.y));
    if (p.uid && p.yaw != null) p.a = p.yaw;
    else if (m > .12){ const alvo = Math.atan2(iy, ix), d = angDif(alvo, p.a); p.a += Math.max(-14 * dt, Math.min(14 * dt, d)); }
    p.corre = Math.hypot(p.vx, p.vy) > .8; p.sprintV = spr;
  });
  /* encontrão entre jogadores */
  const js = J.jogs.filter(p => p.ativo);
  for (let i = 0; i < js.length; i++) for (let k = i + 1; k < js.length; k++){
    const p = js[i], q = js[k], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 1.3){ const e = (1.3 - d) / 2; p.x -= dx / d * e; p.y -= dy / d * e; q.x += dx / d * e; q.y += dy / d * e; }
  }
  /* bola */
  if (J.dono){
    const p = J.dono, tx = p.x + Math.cos(p.a) * .85, ty = p.y + Math.sin(p.a) * .85, k = Math.min(1, dt * 16);
    b.x += (tx - b.x) * k; b.y += (ty - b.y) * k; b.z = 0; b.vx = p.vx; b.vy = p.vy; b.vz = 0;
    /* desarme */
    js.forEach(q => {
      if (q.time === p.time || q.cdDes > 0 || q.cdCtrl > 0 || dist(q, b) > 1.35) return;
      q.cdDes = .35;
      let chance = .34 + (q.ultTentativa > 0 ? .25 : 0) - (p.gk && naArea(p, F) ? .3 : 0) + (q.uid ? .06 : 0);
      if (Math.random() < chance){ p.cdCtrl = .8; J.dono = q; J.ultToque = q.time; q.ia.seg = 0; }
    });
  } else {
    b.vz -= 9.8 * dt; b.z += b.vz * dt;
    if (b.z <= 0){ b.z = 0; b.vz = Math.abs(b.vz) > 1.6 ? -b.vz * .45 : 0; }
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0){ const novo = b.z > 0 ? sp * (1 - .08 * dt) : Math.max(0, sp - (1.6 + .28 * sp) * dt); b.vx *= novo / sp; b.vy *= novo / sp; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    /* domínio da bola */
    if (J.fase === 'jogo'){
      const perto = js.filter(p => p.cdCtrl <= 0).map(p => ({p, d:dist(p, b)})).sort((a, c) => a.d - c.d);
      for (const {p, d} of perto){
        const gkA = p.gk && naArea(p, F), alc = gkA ? 1.9 : 1.05, zmax = gkA ? 2.6 : .95;
        if (d > alc) break;
        if (b.z > zmax) continue;
        const rel = Math.hypot(b.vx - p.vx, b.vy - p.vy);
        if (gkA && rel > 15 && Math.random() > Math.max(.45, .85 - (rel - 15) * .03)){ p.cdCtrl = .5; b.vx *= .8; b.vy *= .8; break; }  /* chute forte passou pelo goleiro */
        if (rel < 17 || gkA || Math.random() < .35){ J.dono = p; J.ultToque = p.time; p.ia.seg = 0; if (gkA && rel > 12) aviso('Defesa! 🧤', 1100); break; }
        const nx = (b.x - p.x) / (d || 1), ny = (b.y - p.y) / (d || 1), dot = b.vx * nx + b.vy * ny;
        if (dot < 0){ b.vx = (b.vx - 2 * dot * nx) * .45; b.vy = (b.vy - 2 * dot * ny) * .45; }
        p.cdCtrl = .25; J.ultToque = p.time; break;
      }
    }
  }
  /* trave e rede */
  [0, F.L].forEach(gx => [F.W / 2 - F.gol / 2, F.W / 2 + F.gol / 2].forEach(gy => {
    const dx = b.x - gx, dy = b.y - gy, d = Math.hypot(dx, dy);
    if (d < .35 && !J.dono){ const nx = dx / (d || 1), ny = dy / (d || 1), dot = b.vx * nx + b.vy * ny; if (dot < 0){ b.vx -= 1.7 * dot * nx; b.vy -= 1.7 * dot * ny; b.x = gx + nx * .36; b.y = gy + ny * .36; M.som('chute'); } }
  }));
  /* saiu? */
  if (J.fase === 'jogo'){
    const naBoca = Math.abs(b.y - F.W / 2) < F.gol / 2 - .1 && b.z < 2.4;
    if ((b.x < -.15 || b.x > F.L + .15) && naBoca){ gol(b.x < 0 ? 'B' : 'A'); }
    else if (b.y < -.25 || b.y > F.W + .25){ bolaParada('lateral', J.ultToque === 'A' ? 'B' : 'A', Math.max(.5, Math.min(F.L - .5, b.x)), b.y < 0 ? .3 : F.W - .3); }
    else if (b.x < -.25 || b.x > F.L + .25){
      const lado = b.x < 0 ? 'A' : 'B';           /* time que defende esse gol */
      if (J.ultToque === lado) bolaParada('escanteio', lado === 'A' ? 'B' : 'A', b.x < 0 ? .4 : F.L - .4, b.y < F.W / 2 ? .4 : F.W - .4);
      else bolaParada('meta', lado, b.x < 0 ? F.peq[0] : F.L - F.peq[0], F.W / 2 + (b.y < F.W / 2 ? -2 : 2));
    }
  }
}
function gol(time){
  const J = JOGO; PLACAR[time]++;
  const k = J.ultChutador, contra = k && k.time !== time;
  const autor = k ? (k.uid && JOG[k.slot] ? JOG[k.slot].nome : 'Robô ' + M.infoSlot(CFG.n, k.slot).sig) : '';
  J.fase = 'gol'; J.faseT = 3.2; J.saidaDe = time === 'A' ? 'B' : 'A'; J.dono = null;
  J.bola.vx *= .2; J.bola.vy *= .2;
  aviso(`GOL! ${CFG[time].nome}|${contra ? 'Gol contra de ' + autor : autor}`, 3000, true);
  R.update('salas/' + PIN + '/fut', {placar:PLACAR}).catch(() => {});
  M.som('gol'); setTimeout(() => M.som('apito'), 600);
  desenharPlacarNomes();
}
function fimDeJogo(){
  const J = JOGO; J.fase = 'fim';
  const v = PLACAR.A === PLACAR.B ? 'Empate!' : `Vitória do ${PLACAR.A > PLACAR.B ? CFG.A.nome : CFG.B.nome}!`;
  aviso(`Fim de jogo|${v} ${PLACAR.A} × ${PLACAR.B}`, 1e9);
  R.update('salas/' + PIN + '/fut', {fase:'fim', rel:0, placar:PLACAR}).catch(() => {});
  M.som('apito3'); desenharPlacarNomes();
}
function enviar(agora){
  const J = JOGO; if (agora - J.envT < 95) return; J.envT = agora;
  const fase = J.pausa ? 'pausa' : J.fase;
  const s = M.codificar(Date.now(), fase, J.bola, J.dono ? J.jogs.indexOf(J.dono) : -1, J.jogs.map(p => p.ativo ? {x:p.x, y:p.y, a:p.a, corre:p.corre, sprint:p.sprintV, chuteAnim:p.chuteAnim} : null));
  R.set('salas/' + PIN + '/s', s).catch(() => {});
}

/* =========================================================
   4. TELA DA PARTIDA NO PROJETOR
   ========================================================= */
let cv, ctx, raf;
function telaJogo(){
  FASE = 'jogo'; $('#topo').classList.add('hidden');
  app.className = ''; app.innerHTML = `<div class="jogo"><div class="placar" id="pl"></div><div class="palco"><canvas id="cv"></canvas><div id="faixa" class="faixa hidden"></div></div></div>`;
  cv = $('#cv'); ctx = cv.getContext('2d');
  desenharPlacarNomes();
  cancelAnimationFrame(raf); raf = requestAnimationFrame(quadro);
}
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function desenharPlacarNomes(){
  const el = $('#pl'); if (!el || !JOGO) return;
  el.innerHTML = `<span class="tm"><i style="background:${CFG.A.cor}"></i>${M.esc(CFG.A.nome)}</span><span class="gols" id="pl-g">${PLACAR.A} × ${PLACAR.B}</span><span class="tm">${M.esc(CFG.B.nome)}<i style="background:${CFG.B.cor}"></i></span><span class="rel" id="pl-rel"></span>
    <span class="mini" style="color:#cfe">PIN <b>${PIN}</b></span>
    <span class="ctl">${JOGO.fase === 'fim' ? `<button class="btn peq ipe" id="j-rev">↻ Revanche</button>` : `<button class="btn peq" id="j-pausa">${JOGO.pausa ? '▶ Continuar' : '⏸ Pausar'}</button>`}<button class="btn peq" id="j-sair">Encerrar partida</button><button class="btn peq" id="j-tela">⛶</button></span>`;
  const bp = $('#j-pausa'); if (bp) bp.onclick = () => { JOGO.pausa = !JOGO.pausa; JOGO.ultimo = performance.now(); R.update('salas/' + PIN + '/fut', {fase:JOGO.pausa ? 'pausa' : 'jogo'}).catch(() => {}); desenharPlacarNomes(); };
  const br = $('#j-rev'); if (br) br.onclick = () => { pararJogo(); comecar(); };
  $('#j-sair').onclick = () => { if (JOGO.fase !== 'fim' && !confirm('Encerrar a partida e voltar para a escolha de posições?')) return; pararJogo(); cancelAnimationFrame(raf); $('#topo').classList.remove('hidden'); app.className = 'pagina'; R.update('salas/' + PIN + '/fut', {fase:'lobby', msg:null}).catch(() => {}); telaLobby(); };
  $('#j-tela').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
}
function quadro(){
  raf = requestAnimationFrame(quadro);
  const J = JOGO; if (!J) return;
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(1.5, devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr)){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const F = J.F, s = Math.min(w / (F.L + 6), h / (F.W + 5)), C = M.cam(s, (w - F.L * s) / 2, (h - F.W * s) / 2 + s * .6);
  M.desenharCampoRapido(ctx, C, F, w, h, dpr);
  const t = performance.now() / 1000, zoom = Math.max(1, Math.min(1.9, 26 / s));
  [...J.jogs].filter(p => p.ativo).sort((a, c) => a.y - c.y).forEach(p => {
    const T = CFG[p.time], j = JOG[p.slot];
    M.desenharJogador(ctx, C, {x:p.x, y:p.y, a:p.a, corre:p.corre, sprint:p.sprintV, chute:p.chuteAnim > 0},
      {cor:p.gk ? calcaoGol(T.cor) : T.cor, gk:p.gk, av:j ? j.av : {pele:(p.slot.charCodeAt(1) * 7) % 5, cab:(p.slot.charCodeAt(1) * 3) % 6, cc:(p.slot.charCodeAt(1)) % 4, ch:0, num:+p.slot.slice(1) + 1}, nome:j ? j.nome : '🤖', zoom}, t);
  });
  M.desenharBola(ctx, C, J.bola, t, zoom);
  const r = $('#pl-rel'); if (r) r.textContent = mmss(Math.ceil(J.rel));
  const g = $('#pl-g'); if (g) g.textContent = `${PLACAR.A} × ${PLACAR.B}`;
  const fx = $('#faixa');
  if (J.pausa){ fx.className = 'faixa'; fx.innerHTML = '⏸ Pausa'; }
  else if (J.msg && performance.now() < J.msg.ate){ const [a, b2] = J.msg.txt.split('|'); fx.className = 'faixa' + (J.msg.gol ? ' gol' : ''); fx.innerHTML = M.esc(a) + (b2 ? `<small>${M.esc(b2)}</small>` : ''); }
  else fx.className = 'faixa hidden';
}
const calcaoGol = cor => M.claro(cor) ? '#1F2937' : (cor === '#EAB308' ? '#7C3AED' : '#EAB308');

/* =========================================================
   início
   ========================================================= */
(async () => {
  try { R = await conectar(); }
  catch(e){ app.innerHTML = `<section class="cartao"><h2>Sem conexão</h2><p>${e.message === 'sem-config' ? 'A configuração do servidor não foi encontrada.' : 'Verifique a internet e recarregue a página.'}</p></section>`; return; }
  R.aoConectar(v => { $('#con').textContent = v ? (R.tipo === 'teste' ? 'modo teste' : 'conectado') : 'reconectando…'; });
  let pin = null; try { pin = sessionStorage.getItem(LS + '.pin'); } catch(e){}
  if (pin){
    const sala = await R.get('salas/' + pin).catch(() => null);
    if (sala && sala.dono === R.uid && sala.tipo === 'futebol' && sala.fut){
      PIN = pin; const f = sala.fut; Object.assign(CFG, {n:f.n, dur:f.dur, bots:f.bots, A:f.times.A, B:f.times.B});
      SLOTS = f.slots || {}; JOG = f.jog || {}; PLACAR = {A:0, B:0};
      if (f.fase !== 'lobby') await R.update('salas/' + pin + '/fut', {fase:'lobby', msg:null}).catch(() => {});
      ouvir(); return telaLobby();
    }
  }
  telaConfig();
})();
window.addEventListener('beforeunload', e => { if (JOGO && JOGO.fase !== 'fim'){ e.preventDefault(); e.returnValue = ''; } });
