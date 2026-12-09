/* =========================================================
   AVALIAÇÃO SAEB — gera a prova em Word (.docx) para editar
   Sem bibliotecas: monta o XML do Word e empacota num .zip.
   Abre no Word, no LibreOffice Writer e no Google Docs.
   ========================================================= */
import { imgSrc, DISC, descTexto } from './comum.js';

/* ---------- zip simples (sem compressão) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(arquivos){
  const enc = new TextEncoder(), partes = [], central = []; let off = 0;
  for (const [nome, dados0] of arquivos){
    const dados = typeof dados0 === 'string' ? enc.encode(dados0) : dados0, n = enc.encode(nome), crc = crc32(dados);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, dados.length, true); h.setUint32(22, dados.length, true);
    h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
    partes.push(new Uint8Array(h.buffer), n, dados);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, dados.length, true); c.setUint32(24, dados.length, true);
    c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + dados.length;
  }
  const tamC = central.reduce((s, x) => s + x.length, 0), fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true); fim.setUint32(12, tamC, true); fim.setUint32(16, off, true);
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)], {type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}

/* ---------- XML do Word ---------- */
const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function run(txt, o = {}){
  const pr = `${o.b ? '<w:b/>' : ''}${o.u ? '<w:u w:val="single"/>' : ''}${o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''}${o.cor ? `<w:color w:val="${o.cor}"/>` : ''}`;
  return String(txt).split('\n').map((l, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join('');
}
function para(conteudo, o = {}){
  const pr = `${o.estilo ? `<w:pStyle w:val="${o.estilo}"/>` : ''}${o.junto ? '<w:keepNext/>' : ''}${o.quebra ? '<w:pageBreakBefore/>' : ''}${o.borda ? '<w:pBdr><w:top w:val="single" w:sz="8" w:space="4" w:color="333333"/><w:left w:val="single" w:sz="8" w:space="4" w:color="333333"/><w:bottom w:val="single" w:sz="8" w:space="4" w:color="333333"/><w:right w:val="single" w:sz="8" w:space="4" w:color="333333"/></w:pBdr>' : ''}<w:spacing w:before="${o.antes || 0}" w:after="${o.depois ?? 100}"/>${o.recuo ? `<w:ind w:left="${o.recuo}" w:hanging="${o.recuo}"/>` : ''}${o.centro ? '<w:jc w:val="center"/>' : ''}`;
  return `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${conteudo}</w:p>`;
}
let NIMG = 0;
function figura(rid, w, h){
  const id = ++NIMG, cx = Math.round(w * 9525), cy = Math.round(h * 9525);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figura ${id}"/>
<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
<pic:nvPicPr><pic:cNvPr id="${id}" name="figura${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

/* ---------- imagens: converte para JPEG (o Word não abre WebP) ---------- */
async function carregarImg(src){
  const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src;
  await im.decode();
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .9));
  return {dados:new Uint8Array(await blob.arrayBuffer()), w:c.width, h:c.height};
}

/* gera o documento. p = {titulo, disc, ano, turma, qs:[questão], gab:[letra], qd:[descritor]}; comGab: inclui a página de gabarito */
export async function baixarWord(p, comGab){
  NIMG = 0;
  const midias = [], rels = [], cache = new Map();
  const imagem = async (s, maxW, maxH) => {
    const src = imgSrc(s); if (!src) return '';
    let m = cache.get(src);
    if (!m){
      try { m = await carregarImg(src); } catch(e){ return run('[imagem não carregada]', {cor:'999999'}); }
      m.rid = 'rIdImg' + (midias.length + 1); m.arq = `media/imagem${midias.length + 1}.jpg`;
      midias.push(m); rels.push(`<Relationship Id="${m.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.arq}"/>`);
      cache.set(src, m);
    }
    let w = m.w, h = m.h; const k = Math.min(1, maxW / w, maxH / h); w *= k; h *= k;
    return figura(m.rid, w, h);
  };
  /* um parágrafo da questão (texto, imagem ou tabela) */
  const paragrafo = async (seg, o = {}) => {
    if (seg && seg.t){
      const linhas = [];
      for (const l of seg.t){ const cels = [];
        for (const c of l){ let cont = ''; for (const q of c) cont += await paragrafo(q, {depois:0}); cels.push(`<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${cont || '<w:p/>'}</w:tc>`); }
        linhas.push(`<w:tr>${cels.join('')}</w:tr>`); }
      return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:jc w:val="center"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="555555"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>${linhas.join('')}</w:tbl>${para('', {depois:60})}`;
    }
    let cont = '', temImg = false;
    for (const s of seg || []){
      if (typeof s === 'string') cont += run(s);
      else if (s.b != null || s.s != null) cont += run(s.b ?? s.s, {b:true, u:s.s != null});
      else { temImg = true; cont += await imagem(s, o.maxW || 560, o.maxH || 380); }
    }
    return para(cont, {...o, centro:temImg && !o.recuo});
  };

  let corpo = '';
  corpo += para(run(p.titulo, {b:true, sz:30}), {borda:true, depois:0});
  corpo += para(run(`${DISC[p.disc] || ''} · ${p.ano}º ano${p.turma ? ' · ' + p.turma : ''}`), {borda:true, depois:0});
  corpo += para(run('Nome: ____________________________________________________   Data: ____/____/______'), {borda:true, depois:240});
  for (let i = 0; i < p.qs.length; i++){
    const q = p.qs[i]; if (!q) continue;
    corpo += para(run(`Questão ${i + 1}`, {b:true, sz:24}), {junto:true, antes:200, depois:80});
    /* só o último parágrafo do enunciado fica preso às alternativas (textos longos podem quebrar de página) */
    const ps = q.p || [];
    for (let k = 0; k < ps.length; k++) corpo += await paragrafo(ps[k], {junto:k === ps.length - 1 || (ps.length > 1 && k === 0 && typeof (ps[0] || [])[0] !== 'string')});
    for (const L of 'ABCD'){
      const segs = (q.o && q.o[L]) || [[]];
      for (let k = 0; k < segs.length; k++){
        const seg = segs[k];
        if (seg && seg.t){ corpo += await paragrafo(seg); continue; }
        const pre = k === 0 ? run(`(${L}) `, {b:true}) : '';
        let cont = '';
        for (const s of seg || []) cont += typeof s === 'string' ? run(s) : (s.b != null || s.s != null) ? run(s.b ?? s.s, {b:true, u:s.s != null}) : await imagem(s, 300, 220);
        corpo += para(pre + cont, {recuo:426, depois:60, junto:L !== 'D' || k < segs.length - 1});
      }
    }
  }
  if (comGab){
    corpo += para(run('Gabarito (página do professor — apague antes de imprimir para os estudantes)', {b:true, sz:24}), {quebra:true});
    const LG = [1100, 1300, 7500], cel = (t, b, k) => `<w:tc><w:tcPr><w:tcW w:w="${LG[k]}" w:type="dxa"/></w:tcPr>${para(run(t, {b}), {depois:0, centro:k < 2})}</w:tc>`;
    corpo += `<w:tbl><w:tblPr><w:tblW w:w="9900" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="555555"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${LG.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>
      <w:tr>${cel('Questão', true, 0)}${cel('Resposta', true, 1)}${cel('Descritor', true, 2)}</w:tr>
      ${p.qs.map((_, i) => `<w:tr>${cel(String(i + 1), false, 0)}${cel(p.gab[i] || '', true, 1)}${cel(`${p.qd[i] || ''} – ${descTexto(p.disc, p.ano, p.qd[i] || '')}`, false, 2)}</w:tr>`).join('')}</w:tbl>${para('')}`;
  }

  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
<w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/></w:style></w:styles>`;
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
  const raiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdEstilos" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${rels.join('')}</Relationships>`;
  const blob = zip([['[Content_Types].xml', tipos], ['_rels/.rels', raiz], ['word/document.xml', doc], ['word/styles.xml', estilos], ['word/_rels/document.xml.rels', docRels], ...midias.map(m => ['word/' + m.arq, m.dados])]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = (p.titulo || 'prova').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '_').replace(/^_|_$/g, '').slice(0, 60) + (comGab ? '_com_gabarito' : '') + '.docx';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
