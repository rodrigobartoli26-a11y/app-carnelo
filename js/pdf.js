// PDF do orçamento e do pedido no padrão da Carnelo (o mesmo do orçamento 7), feito no próprio celular. Medidas em px de uma folha A4 de 794 x 1123.
(function () {
  const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => no(new Error('Não consegui montar o PDF.')); document.head.append(s); });
  const b64 = async u => { const a = new Uint8Array(await (await fetch(u)).arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); };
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
    const pe = emp => { P.setDrawColor('#dddddd'); P.line(E, 1012, D, 1012); const r = { t: 12, c: '#444444' }; t(emp.fantasia + ' · ' + emp.nome + ' · ' + doc(emp.doc), E, 1034, r); t(emp.end + ', ' + emp.cid + cep(emp.cep), E, 1052, r); t([fone(emp.fone), emp.email].filter(Boolean).join(' · '), E, 1070, r); };
    return { P, V, E, D, t, pe };
  }
  // Tabela de preços por kg, para mandar ao cliente.
  async function tabela(d) {
    const { P, V, E, D, t, pe } = await folha(); t('Tabela de preços', D, 116, { b: 1, t: 28, c: V, d: 1 }); t(d.data, D, 142, { d: 1 }); let y = 236;
    const cab = () => { P.setFillColor(V); P.rect(E, y, 690, 40, 'F'); t('Corte', 64, y + 25, { b: 1, t: 13, c: '#ffffff' }); t('Preço por kg', 730, y + 25, { b: 1, t: 13, c: '#ffffff', d: 1 }); y += 40; };
    cab(); d.itens.forEach(i => { if (y > 920) { pe(d.emp); P.addPage(); y = 60; cab(); } t(i.nome, 64, y + 29, { t: 16 }); t(B.rs(i.preco), 730, y + 29, { t: 16, b: 1, d: 1 }); y += 46; P.setDrawColor('#dddddd'); P.line(E, y, D, y); });
    t('Preços podem mudar sem aviso.', E, y + 34, { t: 13, c: '#444444' }); pe(d.emp); return P.output('blob');
  }
  async function gerar(d) {
    const { P, V, E, D, t, pe } = await folha(); t((d.nota ? 'Nota de teste nº ' : d.venda ? 'Pedido de venda nº ' : 'Orçamento nº ') + d.orc, D, 116, { b: 1, t: 28, c: V, d: 1 }); t(d.data, D, 142, { d: 1 }); if (d.nota) t('SEM VALOR FISCAL. No uso de verdade, aqui vem a nota do e-Gestor.', D, 168, { d: 1, t: 13, c: V, b: 1, w: 440 });
    let y = t('Cliente', E, 250, { b: 1, t: 13, c: V }) + 3; y = t(d.cli.fantasia, E, y, { b: 1 }); y = t(d.cli.nome, E, y); if (doc(d.cli.doc)) y = t(doc(d.cli.doc), E, y); y = t(d.cli.end, E, y); y = t(d.cli.cid + cep(d.cli.cep), E, y);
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
