// Leitura da foto. O QR Code da etiqueta traz o corte e o número da caixa; o código de barras traz o peso. Funciona sem internet e sem custo.
// Validade, produção e lote saem do texto (leitura grátis do Google, com internet) ou da nota.
(function () {
  let motor;
  const carregar = () => motor || (motor = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/zxing.js'; s.onerror = () => { motor = null; no(new Error('leitor')); };
    s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, x) => p.endsWith('.wasm') ? new URL('vendor/' + p, document.baseURI).href : x + p } }); ok(ZXingWASM); }; document.head.append(s);
  }));
  const blob = d => fetch(d).then(r => r.blob());
  async function codigos(foto) { try { const z = await carregar(), r = await z.readBarcodes(await blob(foto), { tryHarder: true, tryRotate: true, tryInvert: false, tryDownscale: true, maxNumberOfSymbols: 12, formats: ['QRCode', 'Code128'] }); return r.filter(x => x.isValid !== false).map(x => x.text); } catch (e) { console.error(e); return []; } }
  function interpretar(textos) {
    const r = { etq: '', num: '', nums: [], ean: '', kg: 0, chave: '' };
    textos.forEach(t => {
      const q = t.match(/Prod:\s*(\d+)\s*-?\s*ID:\s*(\d+)/i); if (q) { r.etq = String(Number(q[1])); r.num = q[2]; if (!r.nums.includes(q[2])) r.nums.push(q[2]); }
      const s = t.replace(/[^\d]/g, ''), g = s.match(/^01(\d{14})310(\d)(\d{6})/); if (g) { r.ean = g[1]; r.kg = Number(g[3]) / 10 ** Number(g[2]); }
      if (/^\d{44}$/.test(s)) r.chave = s;
    });
    return r;
  }
  const mesmoEan = (gtin, ean) => gtin && ean && gtin.slice(-13, -1) === ean.slice(-13, -1);
  // Junta tudo. "duvida" lista o que a pessoa precisa conferir com mais cuidado.
  async function etiqueta(foto, est, itens) {
    const c = interpretar(await codigos(foto)); let o = {}, semTexto = '';
    if (navigator.onLine) { try { o = await B.pedir('lerEtiqueta', { foto }, undefined, 25000); } catch (e) { semTexto = e.sessao ? '' : 'Não consegui ler o texto da etiqueta.'; } } else semTexto = 'Sem internet, o app não lê o texto da etiqueta.';
    return juntar(c, o, est, itens, semTexto);
  }
  function juntar(c, o, est, itens, semTexto) {
    const d = {}, r = { etq: c.etq, num: c.num || o.num || '', lote: o.lote || '', fab: o.fab || '', val: o.val || '', kg: 0, codProd: '', duvida: d, aviso: semTexto || '' };
    const p = est.produtos.find(x => c.etq && x.etq === c.etq) || est.produtos.find(x => mesmoEan(c.ean, x.ean)) || est.produtos.find(x => x.cod === o.prod);
    r.codProd = p ? p.cod : ''; if (!p) d.codProd = 1;
    r.kg = c.kg || o.kg || 0; if (!r.kg || (c.kg && o.kg && Math.abs(c.kg - o.kg) > 0.0005)) d.kg = 1;
    const it = (itens || []).find(i => (c.etq && i.etq === c.etq) || (p && ((p.etq && i.etq === p.etq) || mesmoEan(i.ean, p.ean)))), vals = it ? (it.vals || []).filter(v => v.val) : [];
    if (vals.length) { const v = vals.find(x => x.val === r.val); if (!r.val && vals.length === 1) { r.val = vals[0].val; r.fab = r.fab || vals[0].fab; } else if (!v) d.val = 1; }
    if (!r.val || r.val < B.hoje()) d.val = 1; if (!r.lote) d.lote = 1;
    if (c.nums.length > 1) { r.aviso = 'Apareceram duas etiquetas na foto. Confira se é a caixa certa ou tire de novo.'; d.kg = d.codProd = 1; }
    if (itens && itens.length && p && !it) r.aviso = p.nome + ' não aparece nesta nota.';
    return r;
  }
  async function nota(foto) { const c = interpretar(await codigos(foto)); return B.pedir('lerNota', { foto, chave: c.chave }, undefined, 90000); }

  // Câmera com moldura. Sem permissão ou sem câmera, usa a câmera normal do celular.
  function reduzir(fonte, w, h, max) { const f = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f); c.getContext('2d').drawImage(fonte, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); }
  function doArquivo(max, galeria) {
    return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (!galeria) i.setAttribute('capture', 'environment'); i.hidden = true; i.id = 'arquivoFoto'; document.body.append(i);
      i.onchange = async () => { const f = i.files[0]; i.remove(); if (!f) return ok(null); try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }); ok(reduzir(b, b.width, b.height, max)); } catch (e) { B.aviso('Não consegui abrir essa foto. Tente de novo.'); ok(null); } }; i.oncancel = () => { i.remove(); ok(null); }; i.click(); });
  }
  function camera(titulo, dica, tipo) {
    const max = tipo === 'nota' ? 2400 : 2000;
    return new Promise(ok => {
      const e = document.createElement('div'); let fluxo, vivo = true; e.className = 'cam'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', titulo);
      e.innerHTML = `<div class="r"><button class="volta" aria-label="Fechar">${B.ic('x', 28)}</button><b class="x" style="font-size:19px">${B.esc(titulo)}</b></div><div class="vis"><video playsinline muted autoplay></video>${tipo === 'livre' ? '' : `<div class="mold ${tipo === 'nota' ? 'nota' : ''}"></div>`}</div><p>${B.esc(dica)}</p><button class="disp" aria-label="Tirar foto"></button><div class="r outras"><button class="link gal">${B.ic('img')}Galeria</button><button class="link cel">${B.ic('cam')}Câmera do celular</button></div>`;
      const fim = v => { if (!vivo) return; vivo = false; if (fluxo) fluxo.getTracks().forEach(t => t.stop()); removeEventListener('popstate', sai); e.remove(); ok(v); }, sai = () => fim(null), v = e.querySelector('video');
      e.querySelector('.volta').onclick = sai; addEventListener('popstate', sai); const arq = g => async () => { const f = await doArquivo(max, g); if (f) fim(f); }; e.querySelector('.gal').onclick = arq(true); e.querySelector('.cel').onclick = arq(false);
      e.querySelector('.disp').onclick = async () => { if (!v.videoWidth) return e.querySelector('.cel').click(); fim(reduzir(v, v.videoWidth, v.videoHeight, max)); };
      document.body.append(e);
      (navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } }) : Promise.reject())
        .then(s => { if (!vivo) return s.getTracks().forEach(t => t.stop()); fluxo = s; v.srcObject = s; }).catch(() => { const p = e.querySelector('p'); p.textContent = 'Não consegui abrir a câmera aqui. Toque em "Câmera do celular" ou escolha uma foto da galeria.'; });
    });
  }
  window.Ler = { etiqueta, nota, camera, codigos, interpretar, juntar };
})();
