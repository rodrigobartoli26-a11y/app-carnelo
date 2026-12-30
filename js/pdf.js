// PDF do orçamento e do pedido no padrão da Carnelo (o mesmo do orçamento 7), feito no próprio celular. Medidas em px de uma folha A4 de 794 x 1123.
(function () {
  const RAIZ = /\/entrega\/$/.test(location.pathname.replace(/index\.html$/, '')) ? '../' : ''; // a tela do entregador fica uma pasta abaixo
  const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = RAIZ + u; s.onload = ok; s.onerror = () => no(new Error('Não consegui montar o PDF.')); document.head.append(s); });
  const b64 = async u => { const a = new Uint8Array(await (await fetch(RAIZ + u)).arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
  const doc = x => x.length === 14 ? `CNPJ ${x.slice(0, 2)}.${x.slice(2, 5)}.${x.slice(5, 8)}/${x.slice(8, 12)}-${x.slice(12)}` : x.length === 11 ? `CPF ${x.slice(0, 3)}.${x.slice(3, 6)}.${x.slice(6, 9)}-${x.slice(9)}` : '';
  const cep = x => { const n = String(x).replace(/\D/g, ''); return n ? ', CEP ' + n.padStart(8, '0').replace(/(\d{5})(\d{3})/, '$1-$2') : ''; };
  const fone = x => { const n = String(x).replace(/\D/g, ''); return n.length === 10 || n.length === 11 ? `(${n.slice(0, 2)}) ${n.slice(2, -4)}-${n.slice(-4)}` : String(x); };
  async function folha() {
    if (!window.jspdf) await script('vendor/jspdf.js');
    const [f5, f7, logo] = await Promise.all([b64('fonts/m500.ttf'), b64('fonts/m700.ttf'), b64('icons/logo.png')]);
    const P = new jspdf.jsPDF({ unit: 'px', format: [794, 1123], hotfixes: ['px_scaling'], compress: true }), V = '#8E0F16', E = 52, D = 742;
    P.addFileToVFS('m5.ttf', f5); P.addFont('m5.ttf', 'M', 'normal'); P.addFileToVFS('m7.ttf', f7); P.addFont('m7.ttf', 'M', 'bold');
    const t = (s, x, y, o) => { o = o || {}; P.setFont('M', o.b ? 'bold' : 'normal'); P.setFontSize((o.t || 15) * 0.75); P.setTextColor(o.c || '#1a1a1a'); const l = P.splitTextToSize(String(s), o.w || 690); P.text(l, x, y, { align: o.d ? 'right' : 'left', lineHeightFactor: 1.5 }); return y + l.length * (o.t || 15) * 1.5; };
    P.addImage('data:image/png;base64,' + logo, 'PNG', E, 48, 230, 136); P.setFillColor(V); P.rect(E, 206, 690, 3, 'F');
    const pe = emp => { P.setDrawColor('#dddddd'); P.line(E, 1012, D, 1012); const r = { t: 12, c: '#444444' }; t(emp.fantasia + ' · ' + emp.nome + ' · ' + doc(emp.doc), E, 1034, r); t(emp.end + ', ' + emp.cid + cep(emp.cep), E, 1052, r); t([fone(emp.fone), ...(emp.outros || []).map(o => o.nome + ' ' + fone(o.fone)), emp.email].filter(Boolean).join(' · '), E, 1070, r); };
    return { P, V, E, D, t, pe };
  }
  // Tabela de preços no padrão da Carnelo (o mesmo do Drive): página de cortes do dia a dia, com uma coluna por marca, e página de cortes especiais. A altura da página acompanha a lista.
  async function tabela(d) {
    if (!window.jspdf) await script('vendor/jspdf.js');
    const [f5, f7, f9, f8, topo] = await Promise.all(['fonts/m500.ttf', 'fonts/m700.ttf', 'fonts/m900.ttf', 'fonts/m800i.ttf', 'icons/tabela-topo.jpg'].map(b64)), L = 810, V = '#8E0F16', O = '#C9A240', num = v => v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.');
    const agrupa = (l, chave) => { const m = new Map(); l.forEach(x => { const k = chave(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; }, dia = d.itens.filter(x => !x.esp), esp = d.itens.filter(x => x.esp); let P = null;
    const pagina = (itens, especial) => {
      const marcas = especial ? [] : ['Frigotil', 'Rio Maria'].concat([...new Set(itens.map(x => x.marca).filter(m => m && !['Frigotil', 'Rio Maria'].includes(m)))], '').filter(m => itens.some(x => x.marca === m)), secs = [...agrupa(itens, x => x.sec)].map(([n, l]) => [n, especial ? l.map(x => [x]) : [...agrupa(l, x => x.linha).values()]]), linhas = secs.reduce((s, x) => s + 1 + x[1].length, 0);
      const topoY = 265 + 92 + (especial ? 66 : 0), alt = topoY + 20 + 40 + linhas * 30 + 100 + 54, tam = [L, alt], ori = alt > L ? 'p' : 'l';
      if (!P) { P = new jspdf.jsPDF({ unit: 'px', format: tam, orientation: ori, hotfixes: ['px_scaling'], compress: true }); [['m5', f5, 'normal', 'M'], ['m7', f7, 'bold', 'M'], ['m9', f9, 'normal', 'N'], ['m8', f8, 'normal', 'I']].forEach(x => { P.addFileToVFS(x[0] + '.ttf', x[1]); P.addFont(x[0] + '.ttf', x[3], x[2]); }); } else P.addPage(tam, ori);
      const t = (s, x, y, z, c, f, a) => { P.setFont(f === 'b' ? 'M' : f || 'M', f === 'b' ? 'bold' : 'normal'); P.setFontSize(z * 0.75); P.setTextColor(c); P.text(String(s), x, y, { align: a || 'left' }); }, cx = (x, y, w, h, c) => { P.setFillColor(c); P.rect(x, y, w, h, 'F'); };
      P.addImage('data:image/jpeg;base64,' + topo, 'JPEG', 0, 0, L, 265); for (let i = 0; i < 23; i++) { const k = i / 22, m = (a, b) => Math.round(a + (b - a) * k); P.setFillColor(m(142, 106), m(15, 10), m(22, 16)); P.rect(0, 265 + i * 4, L, 4.5, 'F'); } cx(0, 265, L, 3, O);
      const nomes = marcas.filter(Boolean).map(m => m.toUpperCase()).join(' x '); t('TABELA DE PREÇOS', L / 2, 312, 34, '#ffffff', 'N', 'center'); if (especial) t('VÁLIDA A PARTIR DE ' + d.data, L / 2, 337, 13, '#F3D27A', 'b', 'center'); else { t(nomes + ' · CORTES DO DIA A DIA', L / 2, 335, 12.5, '#F3D27A', 'b', 'center'); t('VÁLIDA A PARTIR DE ' + d.data, L / 2, 351, 12.5, '#F3D27A', 'b', 'center'); }
      if (especial) { cx(0, 357, L, 66, '#141414'); t('CORTES ESPECIAIS', L / 2, 404, 38, '#E9B949', 'N', 'center'); }
      const E = 22, D = L - 22, W = D - E, cw = especial ? 150 : marcas.length > 3 ? 105 : marcas.length > 2 ? 125 : marcas.length > 1 ? 150 : 180, X = i => D - (marcas.length - i) * cw; let y = topoY + 20; const y0 = y;
      cx(E, y, W, 40, '#1f1f1f'); t('CORTE', E + 12, y + 25, 12, '#E9B949', 'b'); if (especial) { t('EMB.', 520, y + 25, 12, '#E9B949', 'b'); cx(D - cw, y, cw, 40, V); t('PREÇO KG', D - 12, y + 25, 12, '#ffffff', 'b', 'right'); } else marcas.forEach((m, i) => { cx(X(i), y, cw, 40, V); t((m || 'Preço').toUpperCase(), X(i) + cw - 12, y + 19, 12, '#ffffff', 'b', 'right'); t('preço por kg', X(i) + cw - 12, y + 32, 9.5, '#eeeeee', '', 'right'); }); y += 40;
      secs.forEach(([n, ls]) => { cx(E, y, W, 30, V); t(n, E + 12, y + 20, 13, '#ffffff', 'b'); y += 30; ls.forEach((l, k) => { cx(E, y, W, 30, k % 2 ? '#FAF6EF' : '#ffffff'); t(l[0].linha, E + 12, y + 20, 13.5, '#1a1a1a', 'b');
        if (especial) { t(l[0].emb, 520, y + 20, 13, '#333333'); t(num(l[0].preco), D - 12, y + 20.5, 15, '#7A0E12', 'b', 'right'); } else { const vs = marcas.map(m => (l.find(x => x.marca === m) || {}).preco), menor = Math.min(...vs.filter(Boolean)), dois = vs.filter(Boolean).length > 1; marcas.forEach((m, i) => { const v = vs[i], g = dois && v && v <= menor + 0.004; if (g) cx(X(i), y, cw, 30, '#DDF1DD'); t(v ? num(v) : '–', X(i) + cw - 12, y + 20.5, 15, g ? '#1E6B34' : '#7A0E12', 'b', 'right'); }); }
        P.setDrawColor('#eeeeee'); P.setLineWidth(1); P.line(E, y + 30, D, y + 30); y += 30; }); });
      P.setDrawColor(O); P.setLineWidth(1.5); P.roundedRect(E, y0, W, y - y0, 6, 6, 'S'); y += 26;
      const nota = x => { t(x, E + 2, y, 11.5, '#333333'); y += 17; }, linhasEsp = ['Bella Black Angus', 'Reserva do Pasto'].filter(m => d.itens.some(x => x.marca === m)).join(' e ');
      if (marcas.length > 1) { t('Verde: melhor preço do corte.', E + 2, y, 11.5, '#1E6B34', 'b'); y += 17; } if (especial) nota('Emb.: peso médio da caixa.');
      nota('Entrega inclusa no preço por kg. Pedidos: toda terça-feira até as 12h. Pedido mínimo: 5 caixas.'); if (linhasEsp) nota((d.itens.some(x => x.marca === 'Frigotil Premium') ? 'Frigotil Premium: linha premium da Frigotil. ' : '') + linhasEsp + ': linhas especiais do Rio Maria.');
      nota('Atendimento: segunda a sexta, das 8h às 18h. Preços sujeitos a alteração sem aviso prévio e à disponibilidade de estoque.');
      cx(0, alt - 54, L, 54, V); cx(0, alt - 54, L, 3, O); const a = 'Carnelo, a força que abastece o ', b = 'seu negócio!'; P.setFont('I', 'normal'); P.setFontSize(17 * 0.75); const wa = P.getTextWidth(a), ini = (L - wa - P.getTextWidth(b)) / 2; t(a, ini, alt - 20, 17, '#ffffff', 'I'); t(b, ini + wa, alt - 20, 17, '#F3D27A', 'I');
    };
    if (dia.length) pagina(dia, false); if (esp.length) pagina(esp, true); return P.output('blob');
  }
  async function gerar(d) {
    const { P, V, E, D, t, pe } = await folha(); t((d.nota ? 'Nota de teste nº ' : d.venda ? 'Pedido de venda nº ' : 'Orçamento nº ') + d.orc, D, 116, { b: 1, t: 28, c: V, d: 1 }); t(d.data, D, 142, { d: 1 }); if (d.nota) t('SEM VALOR FISCAL. No uso de verdade, aqui vem a nota do e-Gestor.', D, 168, { d: 1, t: 13, c: V, b: 1, w: 440 });
    let y = t('Cliente', E, 250, { b: 1, t: 13, c: V }) + 3; y = t(d.cli.fantasia, E, y, { b: 1 }); if (B.sem(d.cli.nome).trim() !== B.sem(d.cli.fantasia).trim()) y = t(d.cli.nome, E, y); // nome igual ao fantasia sai uma vez só
    if (doc(d.cli.doc)) y = t(doc(d.cli.doc), E, y); y = t(d.cli.end, E, y); y = t(d.cli.cid + cep(d.cli.cep), E, y);
    const C = [64, 460, 590, 730]; y += 14;
    const cab = () => { P.setFillColor(V); P.rect(E, y, 690, 40, 'F'); ['Produto', 'Peso líquido', 'Preço por kg', 'Total'].forEach((s, i) => t(s, C[i], y + 25, { b: 1, t: 13, c: '#ffffff', d: i > 0 })); y += 40; };
    cab(); d.itens.forEach(i => { if (y > 960) { P.addPage(); y = 60; cab(); } const n = t(i.nome, C[0], y + 28, { w: 280 }); t(B.kg(i.kg), C[1], y + 28, { d: 1 }); t(B.rs(i.preco), C[2], y + 28, { d: 1 }); t(B.rs(i.total), C[3], y + 28, { d: 1 }); y = Math.max(y + 48, n - 2); P.setDrawColor('#dddddd'); P.line(E, y, D, y); });
    if (y > 860) { P.addPage(); y = 50; }
    if (d.frete) { t('Frete', 560, y + 28, { d: 1 }); t(B.rs(d.frete), C[3], y + 28, { d: 1 }); y += 30; }
    t('Total', 550, y + 42, { b: 1, t: 23, d: 1 }); t(B.rs(d.total), C[3], y + 42, { b: 1, t: 23, d: 1 }); y += 96;
    t('Pagamento', E, y, { b: 1, t: 13, c: V }); t(d.pagamento, E, y + 23, { w: 380 }); t('Frete', 460, y, { b: 1, t: 13, c: V }); t(d.frete ? B.rs(d.frete) : d.incluso ? 'Incluso no preço' : 'Sem frete', 460, y + 23);
    pe(d.emp);
    return P.output('blob');
  }
  window.Pdf = { gerar, tabela };
})();
