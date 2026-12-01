/* =========================================================
   FUTEBOL DA TURMA — tela do estudante
   Manda só os comandos (direção, chute, passe, corrida) e desenha
   o que o computador do professor calcula.
   ========================================================= */
import {conectar, TS} from '../quiz/rede.js';
import * as M from './motor.js';
import {Cena3D} from './tres.js';


const $ = s => document.querySelector(s), app = $('#app');
const P = new URLSearchParams(location.search), CH = 'futebol.aluno.v1';
let R, PIN = null, NOME = '', AV = lerAv(), FUT = null, MEU = null, ouvintes = [];
function lerAv(){ try { const a = JSON.parse(localStorage.getItem(CH + '.av')); if (a) return M.limparAv(a); } catch(e){} return M.avPadrao(); }
function gravarAv(){ try { localStorage.setItem(CH + '.av', JSON.stringify(AV)); } catch(e){} }
const calcao = cor => M.claro(cor) ? '#1F2937' : '#FFFFFF';
const calcaoGol = cor => M.claro(cor) ? '#1F2937' : (cor === '#EAB308' ? '#7C3AED' : '#EAB308');
const toast = m => { const t = document.createElement('div'); t.className = 'faixa'; t.style.cssText = 'top:auto;bottom:24px;font-size:18px;padding:10px 18px;position:fixed'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); };

/* ---------------- entrar ---------------- */
function telaEntrar(msg){
  pararTudo();
  app.className = 'pagina';
  app.innerHTML = `<section class="cartao" style="max-width:440px;margin:20px auto"><h2>Entrar na partida</h2>
    ${msg ? `<p class="erro">${M.esc(msg)}</p>` : ''}
    <label class="campo-f" style="margin-top:10px">Seu nome<input id="e-nome" maxlength="14" value="${M.esc(P.get('nome') || NOME || '')}" autocomplete="off"></label>
    <label class="campo-f" style="margin-top:10px">PIN da sala<input id="e-pin" inputmode="numeric" maxlength="7" value="${M.esc(P.get('pin') || '')}" style="font:800 24px var(--titulo);letter-spacing:.15em"></label>
    <p id="e-erro" class="erro"></p><button class="btn pri grande" id="e-ir" style="width:100%">Entrar ➔</button></section>`;
  $('#e-ir').onclick = entrar;
  [$('#e-nome'), $('#e-pin')].forEach(i => i.onkeydown = e => { if (e.key === 'Enter') entrar(); });
}
async function entrar(){
  const nome = $('#e-nome').value.replace(/\s+/g, ' ').trim().slice(0, 14), pin = $('#e-pin').value.replace(/\D/g, '');
  const erro = m => $('#e-erro').textContent = m;
  if (nome.length < 2) return erro('Digite seu nome.');
  if (pin.length !== 6) return erro('O PIN tem 6 números.');
  if (!R) return erro('Ainda conectando… tente de novo.');
  $('#e-ir').disabled = true;
  try {
    const sala = await R.get('salas/' + pin);
    if (!sala || !sala.dono) throw {msg:'Sala não encontrada. Confira o PIN na tela do professor.'};
    if (sala.tipo !== 'futebol'){ location.href = '../quiz/jogar.html?pin=' + pin + (P.has('teste') ? '&teste=1' : ''); return; }
    const igual = Object.entries(sala.entrada || {}).find(([u, j]) => u !== R.uid && String(j.nome).toLowerCase() === nome.toLowerCase());
    if (igual) throw {msg:'Já tem alguém com esse nome. Acrescente a inicial do sobrenome.'};
    const minha = (sala.entrada || {})[R.uid];
    await R.set('salas/' + pin + '/entrada/' + R.uid, {nome, em:TS, av:AV, pos:minha && minha.pos || '', pt:minha && minha.pt || 0});
    PIN = pin; NOME = nome;
    try { sessionStorage.setItem(CH, JSON.stringify({pin, nome})); } catch(e){}
    naSala();
  } catch(e){ $('#e-ir').disabled = false; erro(e.msg || 'Não consegui entrar. Verifique a internet.'); }
}
function pararTudo(){ ouvintes.forEach(f => { try { f(); } catch(e){} }); ouvintes = []; pararJogo(); }
function naSala(){
  pararTudo();
  ouvintes.push(R.on('salas/' + PIN + '/fut', v => { const antes = FUT; FUT = v; mudouFut(antes); }));
  ouvintes.push(R.on('salas/' + PIN + '/dono', v => { if (!v){ try { sessionStorage.removeItem(CH); } catch(e){} fim('O professor encerrou a sala. Valeu pelo jogo! 👋'); } }));
  ouvintes.push(R.on('salas/' + PIN + '/entrada/' + R.uid, v => { if (!v && PIN){ try { sessionStorage.removeItem(CH); } catch(e){} telaEntrar('Você saiu da sala. Entre de novo se quiser.'); } }));
}
function fim(msg){ pararTudo(); app.className = 'pagina'; $('#topo').classList.remove('hidden'); app.innerHTML = `<section class="cartao" style="max-width:440px;margin:20px auto;text-align:center"><div style="font-size:60px">🏁</div><h2>${M.esc(msg)}</h2><p><button class="btn pri" id="f-de">Entrar em outra sala</button></p></section>`; $('#f-de').onclick = () => { PIN = null; telaEntrar(); }; }

function meuSlot(){ if (!FUT || !FUT.slots) return null; return Object.keys(FUT.slots).find(s => FUT.slots[s] === R.uid) || null; }
function mudouFut(antes){
  if (!FUT) return;
  const slot = meuSlot(), noJogo = ['jogo', 'pausa', 'fim'].includes(FUT.fase);
  if (noJogo){
    if (slot){ if (!JG || JG.slot !== slot) return telaJogo(slot); return atualizarHud(antes); }
    if (JG && JG.slot){ pararJogo(); return telaVest(); }      /* o professor tirou da posição */
    if (JG) return atualizarHud(antes);                          /* assistindo */
  } else if (JG){ pararJogo(); return telaVest(); }
  if (!$('#vest')) return telaVest();
  desenharPosicoes(); desenharPrev();
}

/* ---------------- vestiário: personalizar e escolher posição ---------------- */
function telaVest(){
  $('#topo').classList.remove('hidden'); app.className = 'pagina';
  const chips = (k, lista) => lista.map((n, i) => `<button data-k="${k}" data-v="${i}" class="${AV[k] === i ? 'on' : ''}">${n}</button>`).join('');
  const cores = (k, lista) => lista.map((c, i) => `<button class="cor ${AV[k] === i ? 'on' : ''}" data-k="${k}" data-v="${i}" style="background:${c}"></button>`).join('');
  app.innerHTML = `<div class="vest" id="vest">
    <section class="cartao prev"><canvas id="prev" width="480" height="600"></canvas><p class="mini" id="eu-pos" style="margin-top:6px"></p>
      ${FUT && ['jogo', 'pausa', 'fim'].includes(FUT.fase) ? '<button class="btn" id="v-assistir">👀 Assistir a partida</button>' : ''}</section>
    <section class="cartao opcoes"><h2>Monte o seu jogador</h2>
      <h3>Cor da pele</h3><div class="chips">${cores('pele', M.PELE)}</div>
      <h3>Cabelo</h3><div class="chips">${chips('cab', M.CABELO)}</div>
      <h3>Cor do cabelo</h3><div class="chips">${cores('cc', M.COR_CAB)}</div>
      <h3>Chuteira</h3><div class="chips">${cores('ch', M.CHUTEIRA)}</div>
      <h3>Número da camisa</h3><div class="num"><button class="btn" data-num="-1">−</button><input id="v-num" type="number" min="0" max="99" value="${AV.num}"><button class="btn" data-num="1">+</button></div>
      <h2 style="margin-top:18px">Escolha a sua posição</h2><p class="mini">Toque numa posição livre. Quem escolhe primeiro fica com ela!</p>
      <div class="times" id="v-times"></div></section></div>`;
  app.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { AV[b.dataset.k] = +b.dataset.v; app.querySelectorAll(`[data-k="${b.dataset.k}"]`).forEach(x => x.classList.toggle('on', x === b)); mudouAv(); });
  app.querySelectorAll('[data-num]').forEach(b => b.onclick = () => { AV.num = Math.max(0, Math.min(99, AV.num + +b.dataset.num)); $('#v-num').value = AV.num; mudouAv(); });
  $('#v-num').oninput = e => { AV.num = Math.max(0, Math.min(99, +e.target.value || 0)); mudouAv(); };
  const va = $('#v-assistir'); if (va) va.onclick = () => telaJogo(null);
  desenharPosicoes(); desenharPrev();
}
let tAv = null, PEDIDO = null;
function mudouAv(){ gravarAv(); desenharPrev(); clearTimeout(tAv); tAv = setTimeout(() => R.update('salas/' + PIN + '/entrada/' + R.uid, {av:AV}).catch(() => {}), 300); }
function desenharPrev(){
  const c = $('#prev'); if (!c || !FUT) return;
  const slot = meuSlot(), T = slot ? FUT.times[slot[0]] : {cor:'#9CA3AF'};
  const gk = slot && M.infoSlot(FUT.n, slot).gk;
  M.desenharFrente(c.getContext('2d'), c.width, c.height, AV, gk ? calcaoGol(T.cor) : T.cor, calcao(T.cor), NOME);
  $('#eu-pos').innerHTML = slot ? `Você é <b>${M.infoSlot(FUT.n, slot).nome}</b> do <b>${M.esc(T.nome)}</b>.${FUT.fase === 'lobby' ? ' Aguarde o professor começar.' : ''}` : 'Escolha uma posição para jogar.';
}
function desenharPosicoes(){
  const el = $('#v-times'); if (!el || !FUT) return;
  if (PEDIDO && FUT.slots && FUT.slots[PEDIDO]){ if (FUT.slots[PEDIDO] !== R.uid){ const j = (FUT.jog || {})[PEDIDO]; toast(`${j ? j.nome : 'Alguém'} escolheu primeiro! Escolha outra posição.`); } PEDIDO = null; }
  const meu = meuSlot();
  const html = ['A', 'B'].map(t => { const T = FUT.times[t];
    return `<div class="time" style="--cor:${T.cor};--cor-t:${M.claro(T.cor) ? '#1F2937' : '#fff'};box-shadow:0 0 0 2px #0001"><h2 style="font-size:20px">${M.esc(T.nome)}</h2>
      ${M.FORM[FUT.n].pos.map((f, i) => { const s = t + i, j = (FUT.jog || {})[s], dono = (FUT.slots || {})[s];
        const cl = dono === R.uid ? 'meu' : dono ? 'ocupado' : 'pegar livre';
        return `<div class="slot ${cl}" ${dono ? '' : `data-pos="${s}" role="button" tabindex="0"`}><span class="sig">${f[0]}</span><span class="quem">${dono === R.uid ? '⭐ Você' : j ? M.esc(j.nome) : 'livre'}</span><span class="mini">${f[1]}</span></div>`; }).join('')}
      ${meu && meu[0] === t ? '<button class="btn peq" id="v-sair-pos" style="margin-top:4px">Deixar a posição</button>' : ''}</div>`; }).join('');
  if (html === el.dataset.html) return; el.dataset.html = html; el.innerHTML = html;
  el.querySelectorAll('[data-pos]').forEach(b => b.onclick = () => { PEDIDO = b.dataset.pos; R.update('salas/' + PIN + '/entrada/' + R.uid, {pos:b.dataset.pos, pt:TS}).catch(() => toast('Sem conexão.')); b.querySelector('.quem').textContent = 'pedindo…'; });
  const sp = $('#v-sair-pos'); if (sp) sp.onclick = () => R.update('salas/' + PIN + '/entrada/' + R.uid, {pos:'', pt:TS}).catch(() => {});
}

/* =========================================================
   PARTIDA
   Visões: '1p' primeira pessoa · 'atras' atrás do jogador ·
           'tv' câmera de TV · 'cima' visto de cima (2D)
   ========================================================= */
let JG = null;
const BUF = [];
let off = null, raf = null, cv, ctx, cena = null;
const ENT = {x:0, y:0, kc:0, kp:0, pc:0, sp:0, yaw:-1}, TECLAS = new Set(), STICK = {x:0, y:0};
let carga = null, ultEnv = '', ultEnvT = 0, YAW = 0, YAW_ALVO = null, tUlt = 0;
const VISTAS = {'1p':'1ª pessoa', atras:'Atrás do jogador', tv:'Câmera de TV', cima:'Visto de cima'};
let VISTA = (() => { try { return localStorage.getItem(CH + '.vista') || '1p'; } catch(e){ return '1p'; } })();
const tem3D = (() => { try { const c = document.createElement('canvas'); return !!window.THREE && !!(c.getContext('webgl') || c.getContext('experimental-webgl')); } catch(e){ return false; } })();
/* qualidade do gráfico: auto (ajusta sozinho), leve ou normal */
const QUALS = {auto:'Gráfico automático', leve:'Gráfico leve', normal:'Gráfico caprichado'};
let QUAL = (() => { try { return localStorage.getItem(CH + '.qual') || 'auto'; } catch(e){ return 'auto'; } })();
const fraco = (() => { try {
  if (matchMedia('(pointer:coarse)').matches) return true;
  if ((navigator.hardwareConcurrency || 4) <= 2 || (navigator.deviceMemory || 4) <= 2) return true;
  const c = document.createElement('canvas'), gl = c.getContext('webgl'); if (!gl) return true;
  const e = gl.getExtension('WEBGL_debug_renderer_info'), r = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '';
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|llvmpipe|softpipe|basic render|gma|atom|mali-[24t]|adreno.*[34]\d\d|powervr|(^|[^u])hd graphics|radeon.*(hd [2-6]|r[2-5])|geforce (6|7|8|9|g[0-9])/i.test(r);
} catch(e){ return true; } })();
const leveAgora = () => QUAL === 'leve' || (QUAL === 'auto' && fraco);
function trocarQual(){
  QUAL = {auto:'leve', leve:'normal', normal:'auto'}[QUAL]; try { localStorage.setItem(CH + '.qual', QUAL); } catch(e){}
  if (cena){ cena.liberar(); cena = null; }
  JG.fps = {n:0, t:performance.now(), ruins:0}; montarVista(); toastJogo('⚙ ' + QUALS[QUAL]); atualizarHud(null);
}
const relativa = () => JG && JG.slot && (JG.vista === '1p' || JG.vista === 'atras');
const angDif = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function vistaInicial(slot){
  let v = VISTA;
  if (!tem3D) v = 'cima';
  else if (!slot && (v === '1p' || v === 'atras')) v = 'tv';
  return v;
}
function trocarVista(){
  const ordem = (JG.slot ? ['1p', 'atras', 'tv', 'cima'] : ['tv', 'cima']).filter(v => tem3D || v === 'cima');
  JG.vista = ordem[(ordem.indexOf(JG.vista) + 1) % ordem.length];
  if (JG.slot){ VISTA = JG.vista; try { localStorage.setItem(CH + '.vista', VISTA); } catch(e){} }
  if (document.pointerLockElement) document.exitPointerLock();
  montarVista(); toastJogo('🎥 ' + VISTAS[JG.vista]);
}
function toastJogo(m){ const t = $('#tj'); if (!t) return; t.textContent = m; t.classList.remove('hidden'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.add('hidden'), 1600); }
function montarVista(){
  const em3D = JG.vista !== 'cima';
  if (em3D && !cena){ try { const v = $('#cv3'), nv = v.cloneNode(); v.replaceWith(nv); cena = new Cena3D(nv, JG.F, leveAgora()); JG.elencoSujo = true; } catch(e){ console.error(e); JG.vista = 'cima'; return montarVista(); } }
  $('#cv3').style.display = em3D ? 'block' : 'none'; cv.style.display = em3D ? 'none' : 'block';
  $('#mira').style.display = JG.vista === '1p' && JG.slot ? 'block' : 'none'; $('#seta').style.display = 'none';
  const aj = $('#ajuda'); if (aj) aj.innerHTML = ajudaTxt();
  const bo = $('#bt-olhar'); if (bo) bo.style.display = relativa() ? '' : 'none';
}
function ajudaTxt(){
  if (!JG.slot) return '👀 Assistindo · <button class="btn peq" id="v-volta" style="pointer-events:auto">Escolher posição</button>';
  if (matchMedia('(pointer:coarse)').matches) return relativa() ? 'Arraste a tela para olhar em volta' : '';
  return relativa()
    ? '<b>W/↑</b> frente · <b>S/↓</b> trás · <b>A D/← →</b> girar (ou clique e use o mouse) · <b>Espaço</b> chutar · <b>E</b> passar · <b>Shift</b> correr · <b>C</b> olhar a bola · <b>V</b> câmera'
    : 'Setas/WASD: mover · <b>Espaço</b>: chutar (segure = mais forte) · <b>E</b>: passar · <b>Shift</b>: correr · <b>V</b>: câmera';
}

function telaJogo(slot){
  pararJogo();
  const n = FUT.n;
  JG = {slot, idx:slot ? M.slotsDe(n).indexOf(slot) : -1, F:M.FORM[n], camX:null, camY:null, msgId:null, msgAte:0, ultBola:null, vista:vistaInicial(slot), elencoSujo:true, yawPronto:false, fps:{n:0, t:performance.now(), ruins:0}, tRender:0, tMini:0};
  YAW = slot && slot[0] === 'B' ? Math.PI : 0; YAW_ALVO = null;
  $('#topo').classList.add('hidden'); app.className = '';
  const toque = matchMedia('(pointer:coarse)').matches;
  app.innerHTML = `<div class="jogo"><div class="placar" id="pl"></div><div class="palco" id="palco"><canvas id="cv3"></canvas><canvas id="cv"></canvas><canvas id="mini" width="170" height="112"></canvas><div id="mira"></div><div id="seta"><b>▶</b><span>BOLA</span></div>
    <div class="ajuda" id="ajuda"></div>
    ${slot ? `<div class="folego"><i id="folego"></i></div><div class="forca" id="forca"><i></i></div>
    <div class="toque ${toque ? 'on' : ''}" id="toque"><button class="bt-olhar" id="bt-olhar">👀 BOLA</button><div class="stick" id="stick"><i></i></div><div class="bts"><button class="bt-passe" id="bt-passe">PASSE</button><button class="bt-chute" id="bt-chute">CHUTE</button><button class="bt-corre" id="bt-corre">CORRER</button></div></div>` : ''}
    <div id="tj" class="faixa hidden" style="top:auto;bottom:12%;font-size:18px;padding:8px 16px"></div>
    <div id="faixa" class="faixa hidden"></div></div></div>`;
  cv = $('#cv'); ctx = cv.getContext('2d');
  atualizarHud(null);
  montarVista();
  $('#palco').addEventListener('click', e => { if (e.target.id === 'v-volta'){ pararJogo(); telaVest(); } });
  if (slot) controles();
  BUF.length = 0; off = null;
  ouvintes.push(JG.offS = R.on('salas/' + PIN + '/s', v => { if (!v) return; const d = M.decodificar(v); if (!d) return; const agora = Date.now(), amostra = agora - d.t;
    off = off === null || amostra < off ? amostra : off + (amostra - off) * .02; BUF.push(d); while (BUF.length > 20) BUF.shift(); }));
  pedirTelaAcesa();
  tUlt = performance.now();
  raf = requestAnimationFrame(quadro);
}
function pararJogo(){
  cancelAnimationFrame(raf); raf = null;
  if (JG && JG.offS){ JG.offS(); ouvintes = ouvintes.filter(f => f !== JG.offS); }
  if (JG && JG.limpar) JG.limpar();
  if (cena){ cena.liberar(); cena = null; }
  if (document.pointerLockElement) document.exitPointerLock();
  JG = null;
}
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function atualizarHud(antes){
  const el = $('#pl'); if (!el || !FUT) return;
  const A = FUT.times.A, B = FUT.times.B, pl = FUT.placar || {A:0, B:0};
  el.innerHTML = `<span class="tm"><i style="background:${A.cor}"></i>${M.esc(A.nome)}</span><span class="gols">${pl.A} × ${pl.B}</span><span class="tm">${M.esc(B.nome)}<i style="background:${B.cor}"></i></span><span class="rel">${mmss(FUT.rel || 0)}</span>
    <span class="ctl"><button class="btn peq" id="j-vista" title="Trocar câmera (V)">🎥 Câmera</button><button class="btn peq" id="j-qual" title="${QUALS[QUAL]} (G)">⚙ ${{auto:'Auto', leve:'Leve', normal:'Caprichado'}[QUAL]}</button><button class="btn peq" id="j-tela">⛶</button></span>`;
  $('#j-tela').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };
  $('#j-vista').onclick = e => { e.currentTarget.blur(); trocarVista(); };
  $('#j-qual').onclick = e => { e.currentTarget.blur(); trocarQual(); };
  const m = FUT.msg;
  if (m && JG && m.id !== JG.msgId){ JG.msgId = m.id; JG.msg = m; JG.msgAte = performance.now() + (FUT.fase === 'fim' ? 1e9 : m.gol ? 3000 : 1500); if (antes) M.som(m.gol ? 'gol' : 'apito'); }
  if (FUT.fase === 'fim' && JG){ JG.msgAte = performance.now() + 1e9; if (antes && antes.fase !== 'fim') M.som('apito3'); }
  if (JG) JG.elencoSujo = true;
}
function elenco(){
  const slots = M.slotsDe(FUT.n);
  return slots.map((sl, i) => { const T = FUT.times[sl[0]], j = (FUT.jog || {})[sl], gk = M.infoSlot(FUT.n, sl).gk, c = sl.charCodeAt(1);
    return {cor:gk ? calcaoGol(T.cor) : T.cor, calcao:calcao(T.cor), gk, eu:i === JG.idx, av:j ? j.av : {pele:(c * 7) % 5, cab:(c * 3) % 6, cc:c % 4, ch:0, num:+sl.slice(1) + 1}, nome:j ? j.nome : M.infoSlot(FUT.n, sl).sig}; });
}

/* ----- controles ----- */
function enviarEntrada(forcar){
  const s = `${Math.round(ENT.x * 100)},${Math.round(ENT.y * 100)},${ENT.kc},${ENT.kp},${ENT.pc},${ENT.sp},${ENT.yaw}`, agora = performance.now();
  if (!forcar && s === ultEnv && agora - ultEnvT < 1500) return;
  if (!forcar && agora - ultEnvT < 70) return;
  ultEnv = s; ultEnvT = agora;
  R.update('salas/' + PIN + '/entrada/' + R.uid, {i:s}).catch(() => {});
}
const tecla = (...ks) => ks.some(k => TECLAS.has(k));
/* calcula a direção a cada quadro (a câmera pode estar girando) */
function lerControles(dt){
  if (!JG || !JG.slot) return;
  if (relativa()){
    let gira = (tecla('ArrowLeft', 'KeyA') ? -1 : 0) + (tecla('ArrowRight', 'KeyD') ? 1 : 0) + STICK.x;
    if (Math.abs(gira) > .05){ YAW += Math.max(-1, Math.min(1, gira)) * 2.7 * dt; YAW_ALVO = null; }
    if (YAW_ALVO !== null){ const d = angDif(YAW_ALVO, YAW), passo = 7 * dt; if (Math.abs(d) <= passo){ YAW = YAW_ALVO; YAW_ALVO = null; } else YAW += Math.sign(d) * passo; }
    YAW = angDif(YAW, 0);
    let frente = (tecla('ArrowUp', 'KeyW') ? 1 : 0) - (tecla('ArrowDown', 'KeyS') ? .7 : 0) - STICK.y;
    frente = Math.max(-.7, Math.min(1, frente));
    ENT.x = Math.cos(YAW) * frente; ENT.y = Math.sin(YAW) * frente;
    ENT.yaw = Math.round((YAW * 180 / Math.PI + 360) % 360);
  } else {
    let x = (tecla('ArrowLeft', 'KeyA') ? -1 : 0) + (tecla('ArrowRight', 'KeyD') ? 1 : 0), y = (tecla('ArrowUp', 'KeyW') ? -1 : 0) + (tecla('ArrowDown', 'KeyS') ? 1 : 0);
    const m = Math.hypot(x, y); if (m){ x /= m; y /= m; }
    if (STICK.x || STICK.y){ x = STICK.x; y = STICK.y; }
    ENT.x = x; ENT.y = y; ENT.yaw = -1;
  }
  enviarEntrada();
}
function olharBola(){
  const ult = BUF[BUF.length - 1]; if (!ult || JG.idx < 0 || !ult.jogs[JG.idx]) return;
  const p = ult.jogs[JG.idx]; YAW_ALVO = Math.atan2(ult.bola.y - p.y, ult.bola.x - p.x);
}
function iniciarCarga(){ if (carga === null) carga = performance.now(); }
function soltarChute(){ if (carga === null) return; const f = Math.min(1, (performance.now() - carga) / 900); carga = null; ENT.kc = (ENT.kc + 1) % 1000; ENT.kp = Math.round(f * 9); enviarEntrada(true); M.som('chute'); }
function passe(){ ENT.pc = (ENT.pc + 1) % 1000; enviarEntrada(true); }
function controles(){
  const kd = e => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    TECLAS.add(e.code);
    if (e.code === 'Space' || e.code === 'KeyK') iniciarCarga();
    if (e.code === 'KeyE' || e.code === 'KeyJ' || e.code === 'KeyX') passe();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL'){ ENT.sp = 1; enviarEntrada(true); }
    if (e.code === 'KeyC') olharBola();
    if (e.code === 'KeyV') trocarVista();
    if (e.code === 'KeyG') trocarQual();
  };
  const ku = e => {
    TECLAS.delete(e.code);
    if (e.code === 'Space' || e.code === 'KeyK') soltarChute();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyL'){ ENT.sp = 0; enviarEntrada(true); }
  };
  const blur = () => { TECLAS.clear(); STICK.x = STICK.y = 0; ENT.x = ENT.y = 0; ENT.sp = 0; carga = null; enviarEntrada(true); };
  addEventListener('keydown', kd); addEventListener('keyup', ku); addEventListener('blur', blur);
  /* mouse: clique na tela para girar com o mouse (1ª pessoa e atrás) */
  const palco = $('#palco'), toque = matchMedia('(pointer:coarse)').matches;
  const mm = e => { if (document.pointerLockElement === palco && relativa()){ YAW += e.movementX * .0032; YAW_ALVO = null; } };
  const clique = e => { if (!toque && relativa() && e.target.tagName === 'CANVAS' && !document.pointerLockElement) palco.requestPointerLock?.(); };
  document.addEventListener('mousemove', mm); palco.addEventListener('click', clique);
  /* toque: arrastar a tela gira a câmera */
  let idL = null, xL = 0;
  const ld = e => { if (e.target.tagName !== 'CANVAS' || !relativa() || e.pointerType === 'mouse') return; idL = e.pointerId; xL = e.clientX; };
  const lm = e => { if (e.pointerId !== idL) return; YAW += (e.clientX - xL) * .006; xL = e.clientX; YAW_ALVO = null; };
  const lu = e => { if (e.pointerId === idL) idL = null; };
  palco.addEventListener('pointerdown', ld); palco.addEventListener('pointermove', lm); palco.addEventListener('pointerup', lu); palco.addEventListener('pointercancel', lu);
  /* joystick */
  const st = $('#stick'), bola = st.querySelector('i'); let idS = null;
  const mover = e => { const r = st.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R0 = r.width / 2;
    let dx = (e.clientX - cx) / R0, dy = (e.clientY - cy) / R0; const m = Math.hypot(dx, dy); if (m > 1){ dx /= m; dy /= m; }
    bola.style.transform = `translate(${dx * R0 * .6}px,${dy * R0 * .6}px)`; const k = Math.hypot(dx, dy) < .18 ? 0 : 1; STICK.x = dx * k; STICK.y = dy * k; };
  st.addEventListener('pointerdown', e => { idS = e.pointerId; st.setPointerCapture(e.pointerId); mover(e); });
  st.addEventListener('pointermove', e => { if (e.pointerId === idS) mover(e); });
  const solta = e => { if (e.pointerId !== idS) return; idS = null; bola.style.transform = ''; STICK.x = STICK.y = 0; };
  st.addEventListener('pointerup', solta); st.addEventListener('pointercancel', solta);
  const bc = $('#bt-chute'), bp = $('#bt-passe'), br = $('#bt-corre'), bo = $('#bt-olhar');
  bc.addEventListener('pointerdown', e => { e.preventDefault(); bc.setPointerCapture(e.pointerId); iniciarCarga(); });
  bc.addEventListener('pointerup', e => { e.preventDefault(); soltarChute(); }); bc.addEventListener('pointercancel', () => soltarChute());
  bp.addEventListener('pointerdown', e => { e.preventDefault(); passe(); });
  bo.addEventListener('pointerdown', e => { e.preventDefault(); olharBola(); });
  br.addEventListener('pointerdown', e => { e.preventDefault(); br.setPointerCapture(e.pointerId); ENT.sp = 1; enviarEntrada(true); });
  const rs = () => { ENT.sp = 0; enviarEntrada(true); }; br.addEventListener('pointerup', rs); br.addEventListener('pointercancel', rs);
  const hb = setInterval(() => enviarEntrada(), 500);
  JG.limpar = () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); removeEventListener('blur', blur); document.removeEventListener('mousemove', mm);
    clearInterval(hb); TECLAS.clear(); STICK.x = STICK.y = 0; ENT.x = ENT.y = 0; ENT.sp = 0; ENT.yaw = -1; enviarEntrada(true); };
}
let wake = null;
async function pedirTelaAcesa(){ try { if ('wakeLock' in navigator && !wake) wake = await navigator.wakeLock.request('screen'); } catch(e){} }

/* ----- desenho com interpolação ----- */
function estadoEm(t){
  if (!BUF.length) return null;
  let a = BUF[0], b = null;
  for (let i = 0; i < BUF.length; i++){ if (BUF[i].t <= t) a = BUF[i]; else { b = BUF[i]; break; } }
  if (!b || a === b) return {...a, jogs:a.jogs.slice()};
  const k = Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t))), L = (x, y) => x + (y - x) * k;
  const la = (x, y) => x + angDif(y, x) * k;
  return {fase:b.fase, dono:k < .5 ? a.dono : b.dono, bola:{x:L(a.bola.x, b.bola.x), y:L(a.bola.y, b.bola.y), z:L(a.bola.z, b.bola.z)},
    jogs:b.jogs.map((q, i) => { const p = a.jogs[i]; if (!q || !p) return q; return {x:L(p.x, q.x), y:L(p.y, q.y), a:la(p.a, q.a), corre:q.corre, sprint:q.sprint, chute:q.chute}; })};
}
function quadro(){
  raf = requestAnimationFrame(quadro);
  if (!JG || !FUT) return;
  const agoraQ = performance.now();
  /* no gráfico leve desenha no máximo 30 quadros por segundo */
  if (leveAgora() && agoraQ - JG.tRender < 30) return;
  const dt = Math.min(.05, (agoraQ - tUlt) / 1000); tUlt = agoraQ; JG.tRender = agoraQ;
  lerControles(dt);
  medirFps(agoraQ);
  const em3D = JG.vista !== 'cima' && cena;
  const pal = $('#palco'), w = pal.clientWidth, h = pal.clientHeight, dpr = em3D ? 1 : (leveAgora() ? 1 : Math.min(1.5, devicePixelRatio || 1));
  if (!em3D && (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr))){ cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); JG.dpr = dpr;
  const F = JG.F, E = off === null ? null : estadoEm(Date.now() - off - 120);
  if (!E){ if (em3D){ cv.style.display = 'block'; cv.width = w; cv.height = h; JG.esperando = true; } ctx.fillStyle = '#1E5E2A'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; ctx.font = '700 18px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Esperando o apito…', w / 2, h / 2); return; }
  if (JG.esperando){ JG.esperando = false; cv.style.display = em3D ? 'none' : 'block'; }
  const ult = BUF[BUF.length - 1];
  /* na primeira foto da partida, olha para onde o jogador está virado */
  if (!JG.yawPronto && JG.idx >= 0 && ult.jogs[JG.idx]){ YAW = ult.jogs[JG.idx].a; JG.yawPronto = true; }
  /* meu jogador: mais perto do "agora" para responder rápido */
  let eu = null;
  if (JG.idx >= 0 && E.jogs[JG.idx] && ult.jogs[JG.idx]){
    const u = ult.jogs[JG.idx], parado = ult.fase !== 'jogo';
    const ext = parado ? 0 : .12, vel = (ENT.sp ? 8.3 : 6.2);
    const a = relativa() ? YAW : ((ENT.x || ENT.y) ? Math.atan2(ENT.y, ENT.x) : u.a);
    eu = {x:u.x + ENT.x * vel * ext, y:u.y + ENT.y * vel * ext, a, corre:u.corre || !!(ENT.x || ENT.y), sprint:u.sprint, chute:u.chute};
    JG.suave = JG.suave ? {x:JG.suave.x + (eu.x - JG.suave.x) * .3, y:JG.suave.y + (eu.y - JG.suave.y) * .3} : {x:eu.x, y:eu.y};
    eu.x = JG.suave.x; eu.y = JG.suave.y;
    E.jogs[JG.idx] = eu;
  }
  /* bola: se é minha, desenha junto do meu pé */
  let bola = E.bola;
  if (eu && ult.dono === JG.idx) bola = {x:eu.x + Math.cos(eu.a) * .85, y:eu.y + Math.sin(eu.a) * .85, z:0};
  if (JG.ultBola){ const v = Math.hypot(ult.bola.x - JG.ultBola.x, ult.bola.y - JG.ultBola.y); if (v > 1.6 && JG.ultBolaT !== ult.t && ult.dono < 0 && JG.ultDono >= 0) M.som('chute'); }
  if (JG.ultBolaT !== ult.t){ JG.ultBola = ult.bola; JG.ultBolaT = ult.t; JG.ultDono = ult.dono; }
  const t = performance.now() / 1000;
  if (em3D){
    if (JG.elencoSujo){ cena.elenco(elenco()); JG.elencoSujo = false; }
    cena.desenhar(E, bola, {modo:JG.vista, eu:JG.idx, yaw:YAW, alvo:eu}, t);
    setaBola3D(bola, eu, w, h);
  } else {
    desenhar2D(E, bola, eu, w, h, t);
  }
  if (agoraQ - JG.tMini > 90){ JG.tMini = agoraQ; minimapa(E, bola); }
  /* fôlego (estimativa local, igual à do juiz) */
  const fo = $('#folego'); if (fo && eu){
    const gasta = ENT.sp && (ENT.x || ENT.y) && ult.fase === 'jogo'; JG.fol = Math.max(0, Math.min(1, (JG.fol ?? 1) + (gasta ? -dt / 4.5 : dt / 9)));
    fo.style.width = JG.fol * 100 + '%'; fo.style.background = JG.fol < .25 ? '#F87171' : ''; }
  /* força do chute */
  const fz = $('#forca'); if (fz){ if (carga !== null){ fz.style.display = 'block'; fz.firstElementChild.style.width = Math.min(100, (performance.now() - carga) / 9) + '%'; } else fz.style.display = 'none'; }
  /* faixa */
  const fx = $('#faixa');
  if (ult.fase === 'pausa'){ fx.className = 'faixa'; fx.innerHTML = '⏸ Pausa'; }
  else if (JG.msg && performance.now() < JG.msgAte){ const [a, b] = String(JG.msg.txt).split('|'); fx.className = 'faixa' + (JG.msg.gol || FUT.fase === 'fim' ? ' gol' : ''); fx.innerHTML = M.esc(a) + (b ? `<small>${M.esc(b)}</small>` : ''); }
  else fx.className = 'faixa hidden';
  const rel = document.querySelector('#pl .rel'); if (rel) rel.textContent = mmss(FUT.rel || 0);
}
/* seta na borda indicando para que lado está a bola */
function setaBola3D(bola, eu, w, h){
  const el = $('#seta'); if (!relativa()){ el.style.display = 'none'; return; }
  const p = cena.naTela(bola); if (p.dentro){ el.style.display = 'none'; return; }
  const lado = eu ? Math.sign(angDif(Math.atan2(bola.y - eu.y, bola.x - eu.x), YAW)) || 1 : (p.x < w / 2 ? -1 : 1);
  const y = p.atras ? h * .32 : Math.max(70, Math.min(h * .42, p.y));
  el.style.display = 'block'; el.className = lado < 0 ? 'esq' : 'dir'; el.style.top = Math.round(y) + 'px';
}
function desenhar2D(E, bola, eu, w, h, t){
  const F = JG.F, deitado = w > h, vis = Math.min(F.L + 6, deitado ? 36 : 22), s = w / vis;
  const alvo = eu || bola, visH = h / s;
  let cx = alvo.x, cy = alvo.y;
  cx = F.L + 6 <= vis ? F.L / 2 : Math.max(vis / 2 - 3, Math.min(F.L + 3 - vis / 2, cx));
  cy = F.W + 6 <= visH ? F.W / 2 : Math.max(visH / 2 - 3, Math.min(F.W + 3 - visH / 2, cy));
  JG.camX = JG.camX === null ? cx : JG.camX + (cx - JG.camX) * .12; JG.camY = JG.camY === null ? cy : JG.camY + (cy - JG.camY) * .12;
  const C = M.cam(s, w / 2 - JG.camX * s, h / 2 - JG.camY * s);
  M.desenharCampoRapido(ctx, C, F, w, h, JG.dpr);
  const slots = M.slotsDe(FUT.n);
  E.jogs.map((p, i) => ({p, i})).filter(o => o.p).sort((a, b) => a.p.y - b.p.y).forEach(({p, i}) => {
    const sl = slots[i], T = FUT.times[sl[0]], j = (FUT.jog || {})[sl], gk = M.infoSlot(FUT.n, sl).gk;
    M.desenharJogador(ctx, C, p, {cor:gk ? calcaoGol(T.cor) : T.cor, gk, eu:i === JG.idx, av:j ? j.av : {pele:(sl.charCodeAt(1) * 7) % 5, cab:(sl.charCodeAt(1) * 3) % 6, cc:sl.charCodeAt(1) % 4, ch:0, num:+sl.slice(1) + 1}, nome:j ? j.nome : '🤖'}, t);
  });
  M.desenharBola(ctx, C, bola, t);
  const bx = C.X(bola.x), by = C.Y(bola.y);
  if (bx < 0 || bx > w || by < 0 || by > h){ const ang = Math.atan2(by - h / 2, bx - w / 2), r = Math.min(w, h) / 2 - 26;
    ctx.save(); ctx.translate(w / 2 + Math.cos(ang) * r, h / 2 + Math.sin(ang) * r); ctx.rotate(ang); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -10); ctx.lineTo(-8, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
}
function minimapa(E, bola){
  const c = $('#mini'); if (!c) return; const x = c.getContext('2d'), F = JG.F, mw = c.width - 6, s = mw / F.L, mh = F.W * s, x0 = 3, y0 = 3;
  if (c.height !== Math.round(mh + 6)) c.height = Math.round(mh + 6);
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1; x.strokeRect(x0, y0, mw, mh);
  x.beginPath(); x.moveTo(x0 + mw / 2, y0); x.lineTo(x0 + mw / 2, y0 + mh); x.stroke();
  const slots = M.slotsDe(FUT.n);
  E.jogs.forEach((p, i) => { if (!p) return; x.fillStyle = i === JG.idx ? '#FDE047' : FUT.times[slots[i][0]].cor; x.beginPath(); x.arc(x0 + p.x * s, y0 + p.y * s, i === JG.idx ? 4 : 3, 0, 7); x.fill(); });
  const eu = JG.idx >= 0 && E.jogs[JG.idx];
  if (eu && relativa()){ const ex = x0 + eu.x * s, ey = y0 + eu.y * s; x.fillStyle = 'rgba(253,224,71,.35)'; x.beginPath(); x.moveTo(ex, ey); x.arc(ex, ey, 22, YAW - .6, YAW + .6); x.closePath(); x.fill(); }
  x.fillStyle = '#fff'; x.beginPath(); x.arc(x0 + bola.x * s, y0 + bola.y * s, 2.5, 0, 7); x.fill();
}
/* mede a velocidade; no automático baixa a resolução (ou vai para a visão de cima) se estiver travando */
function medirFps(agora){
  const f = JG.fps; f.n++;
  if (agora - f.t < 2000) return;
  const fps = f.n * 1000 / (agora - f.t); f.n = 0; f.t = agora; JG.fpsAtual = fps; window.__fps = Math.round(fps) + (cena ? " esc " + cena.esc + (cena.leve ? " leve" : " normal") : " 2D");
  if (QUAL !== 'auto' || !cena || JG.vista === 'cima') return;
  const alvo = leveAgora() ? 26 : 40;
  if (fps < alvo * .85 && cena.esc > .5){ cena.esc = Math.max(.5, +(cena.esc - .15).toFixed(2)); f.ruins = 0; }
  else if (fps < 18 && cena.esc <= .5){ if (++f.ruins >= 2 && !JG.avisouLento){ JG.avisouLento = true; if (!cena.leve){ fraco_forcar(); } else { JG.vista = 'cima'; montarVista(); toastJogo('Computador lento: mudei para a visão de cima (V volta)'); } } }
  else if (fps > alvo * 1.4 && cena.esc < (cena.leve ? .85 : Math.min(1.25, devicePixelRatio || 1))) cena.esc = +(cena.esc + .1).toFixed(2);
}
function fraco_forcar(){ QUAL = 'leve'; try { localStorage.setItem(CH + '.qual', 'auto'); } catch(e){} if (cena){ cena.liberar(); cena = null; } JG.avisouLento = false; JG.fps.ruins = 0; montarVista(); atualizarHud(null); toastJogo('Gráfico leve ligado para ficar mais rápido'); }

/* ---------------- início ---------------- */
(async () => {
  telaEntrar();
  try {
    R = await conectar();
    R.aoConectar(v => { $('#con').textContent = v ? 'conectado' : 'reconectando…'; });
    let g = null; try { g = JSON.parse(sessionStorage.getItem(CH)); } catch(e){}
    if (g && g.pin){ const minha = await R.get('salas/' + g.pin + '/entrada/' + R.uid); if (minha){ PIN = g.pin; NOME = g.nome; if (minha.av) AV = M.limparAv(minha.av); return naSala(); } }
    if (P.get('pin') && P.get('nome')) entrar();
  } catch(e){ app.innerHTML = '<section class="cartao"><h2>Sem conexão</h2><p>Verifique a internet e recarregue a página.</p></section>'; }
})();
