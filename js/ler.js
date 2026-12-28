// Leitura da foto. O QR Code da etiqueta traz o corte e o número da caixa; o código de barras traz o peso. Funciona sem internet e sem custo.
// Validade, produção e lote saem do texto (leitura grátis do Google, com internet) ou da nota.
(function () {
  let motor;
  const carregar = () => motor || (motor = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/zxing.js'; s.onerror = () => { motor = null; no(new Error('leitor')); };
    s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, x) => p.endsWith('.wasm') ? new URL('vendor/' + p, document.baseURI).href : x + p } }); ok(ZXingWASM); }; document.head.append(s);
  }));
  const blob = d => fetch(d).then(r => r.blob());
  const ler = async (b, tipos) => { const z = await carregar(); return (await z.readBarcodes(b, { tryHarder: true, tryRotate: true, tryInvert: false, tryDownscale: true, maxNumberOfSymbols: 20, formats: tipos || ['QRCode', 'Code128'] })).filter(x => x.isValid !== false); };
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }, pontos = c => c.getContext('2d').getImageData(0, 0, c.width, c.height);
  async function codigos(foto) { try { return (await ler(await blob(foto))).map(x => x.text); } catch (e) { console.error(e); return []; } }
  // Acha cada etiqueta pelo QR Code dela e recorta uma por uma (caixas empilhadas). O QR fica deitado: o lado TR-BR aponta para a direita da etiqueta e TR-TL para baixo.
  // Medidas em "lados do QR", tiradas da etiqueta do Rio Maria. "texto" é só a parte escrita; "inteira" inclui o carimbo do SIF.
  const AREA = { texto: [1.08, -3.1, 6.25, 1.45], inteira: [-2.7, -3.3, 7.4, 1.7] };
  function recortar(img, p, area, larg) {
    const [x0, y0, x1, y1] = area, dir = { x: (p.bottomRight.x - p.topRight.x + p.bottomLeft.x - p.topLeft.x) / 2, y: (p.bottomRight.y - p.topRight.y + p.bottomLeft.y - p.topLeft.y) / 2 }, lado = Math.hypot(dir.x, dir.y);
    const alt = (Math.hypot(p.topLeft.x - p.topRight.x, p.topLeft.y - p.topRight.y) + Math.hypot(p.bottomLeft.x - p.bottomRight.x, p.bottomLeft.y - p.bottomRight.y)) / 2, k = Math.min(4, larg / ((x1 - x0) * lado)), c = tela((x1 - x0) * lado * k, (y1 - y0) * alt * k), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.scale(k, k); g.translate(-x0 * lado, -y0 * alt); g.rotate(-Math.atan2(dir.y, dir.x)); g.translate(-p.topRight.x, -p.topRight.y); g.drawImage(img, 0, 0); return c;
  }
  async function separar(foto) {
    const b = await blob(foto), img = await createImageBitmap(b), qrs = [], menor = reduzir(img, img.width, img.height, 2200); let s = await ler(b);
    // Procura de novo por faixas ampliadas: pega a etiqueta menor ou mais longe da câmera.
    const h = img.height * 0.44, ampl = Math.min(3, Math.max(1, 3200 / Math.max(img.width, h)));
    for (const k of [ampl, ampl * 0.8]) for (const y0 of [0, 0.28, 0.56].map(v => v * img.height)) { const c = tela(img.width * k, h * k), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, y0, img.width, h, 0, 0, c.width, c.height);
      s = s.concat((await ler(pontos(c), ['QRCode'])).map(x => ({ text: x.text, position: Object.fromEntries(['topLeft', 'topRight', 'bottomLeft', 'bottomRight'].map(q => [q, { x: x.position[q].x / k, y: x.position[q].y / k + y0 }])) }))); }
    s.forEach(x => { const r = interpretar([x.text]); if (r.num && !qrs.some(q => q.num === r.num)) qrs.push({ num: r.num, texto: x.text, p: x.position }); });
    qrs.sort((a, z) => a.p.topRight.y - z.p.topRight.y);
    const out = []; for (const q of qrs) { const t = recortar(img, q.p, AREA.texto, 1800), barras = (await ler(pontos(t), ['Code128'])).map(x => x.text); out.push({ codigos: [q.texto, ...barras], texto: t.toDataURL('image/jpeg', 0.9), foto: qrs.length > 1 ? recortar(img, q.p, AREA.inteira, 1500).toDataURL('image/jpeg', 0.85) : menor }); }
    return out.length ? out : [{ codigos: s.map(x => x.text), texto: menor, foto: menor }];
  }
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
  async function etiquetas(foto, est, itens, avisa) {
    let ps; try { ps = await separar(foto); } catch (e) { console.error(e); ps = [{ codigos: [], texto: foto, foto }]; }
    if (ps.length > 1 && avisa) avisa(ps.length);
    return Promise.all(ps.map(async p => {
      const c = interpretar(p.codigos); let o = {}, semTexto = '';
      if (navigator.onLine) { try { o = await B.pedir('lerEtiqueta', { foto: p.texto }, undefined, 40000); } catch (e) { semTexto = e.sessao ? '' : 'Não consegui ler o texto da etiqueta.'; } } else semTexto = 'Sem internet, o app não lê o texto da etiqueta.';
      return Object.assign(juntar(c, o, est, itens, semTexto), { foto: p.foto });
    }));
  }
  function juntar(c, o, est, itens, semTexto) {
    const d = {}, r = { etq: c.etq, num: c.num || o.num || '', lote: o.lote || '', fab: o.fab || '', val: o.val || '', kg: 0, codProd: '', duvida: d, aviso: semTexto || '' };
    const p = est.produtos.find(x => c.etq && x.etq === c.etq) || est.produtos.find(x => mesmoEan(c.ean, x.ean)) || est.produtos.find(x => x.cod === o.prod);
    r.codProd = p ? p.cod : ''; if (!p) d.codProd = 1;
    r.kg = c.kg || o.kg || 0; if (!r.kg || (!c.kg && !o.kgOk) || (c.kg && o.kg && o.kgOk && Math.abs(c.kg - o.kg) > 0.0005)) d.kg = 1;
    const it = (itens || []).find(i => (c.etq && i.etq === c.etq) || (p && ((p.etq && i.etq === p.etq) || mesmoEan(i.ean, p.ean)))), vals = it ? (it.vals || []).filter(v => v.val) : [];
    if (vals.length) { const v = vals.find(x => x.val === r.val); if (!r.val && vals.length === 1) { r.val = vals[0].val; r.fab = r.fab || vals[0].fab; } else if (!v) { d.val = 1; const c = vals.find(x => x.fab && x.fab === r.fab) || (vals.length === 1 && vals[0]), dif = c ? [...c.val].filter((k, i) => k !== r.val[i]).length : 9; if (dif === 1) { r.aviso = r.aviso || 'Li a validade ' + B.br(r.val) + ', mas na nota é ' + B.br(c.val) + '. Usei a da nota: confira na etiqueta.'; r.val = c.val; r.fab = c.fab || r.fab; } } else if (v.fab) r.fab = v.fab; } else if (r.val && !o.valOk) d.val = 1;
    if (!r.val || r.val < B.hoje()) d.val = 1; if (!r.lote) d.lote = 1;
    if (c.nums.length > 1) { r.aviso = 'Apareceram duas etiquetas na foto. Confira se é a caixa certa ou tire de novo.'; d.kg = d.codProd = 1; }
    if (itens && itens.length && p && !it) r.aviso = p.nome + ' não aparece nesta nota.';
    return r;
  }
  // Código de barras da nota (44 números). Se não ler de primeira, procura de novo por faixas ampliadas da metade de cima.
  async function chave(foto) {
    try {
      const b = await blob(foto); let c = interpretar((await ler(b)).map(x => x.text)); if (c.chave || c.num) return c;
      const img = await createImageBitmap(b), h = img.height * 0.22; for (const alvo of [3000, 4200]) for (const y0 of [0.08, 0, 0.2, 0.32]) { const k = Math.min(4, Math.max(1, alvo / img.width)), t = tela(img.width * k, h * k), g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, y0 * img.height, img.width, h, 0, 0, t.width, t.height); const n = interpretar((await ler(pontos(t), ['Code128'])).map(x => x.text)); if (n.chave) return n; }
      return c;
    } catch (e) { console.error(e); return interpretar([]); }
  }
  async function nota(foto) {
    const c = await chave(foto); if (c.num && !c.chave) return { nota: { itens: [] }, origem: 'Foto', vazia: true, etiqueta: true, chegaram: ((await B.pedir('notas', {}, undefined, 90000)) || {}).notas.slice(0, 5) };
    return B.pedir('lerNota', { foto, chave: c.chave }, undefined, 90000);
  }

  // Câmera com moldura. Sem permissão ou sem câmera, usa a câmera normal do celular.
  function reduzir(fonte, w, h, max, marca) { const f = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f); const x = c.getContext('2d'); x.drawImage(fonte, 0, 0, c.width, c.height); if (marca) carimbar(x, c.width, c.height, marca()); return c.toDataURL('image/jpeg', 0.85); }
  // Data e hora por cima da foto, no momento em que ela é tirada.
  function carimbar(x, w, h, t) {
    const k = Math.round(Math.max(w, h) / 30), a = Math.round(k * 2.9), corta = (s, tam, peso) => { do { x.font = peso + ' ' + tam + 'px Montserrat, sans-serif'; tam--; } while (x.measureText(s).width > w - k * 1.4 && tam > 8); return s; };
    x.fillStyle = 'rgba(27,23,22,.78)'; x.fillRect(0, h - a, w, a); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(corta(t[0], Math.round(k * 1.2), '700'), k * .7, h - a * .67); x.fillText(corta(t[1], Math.round(k * .72), '500'), k * .7, h - a * .25);
  }
  function doArquivo(max, galeria, marca, varias) {
    return new Promise(ok => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; if (!galeria) i.setAttribute('capture', 'environment'); else if (varias) i.multiple = true; i.hidden = true; i.id = 'arquivoFoto'; document.body.append(i);
      i.onchange = async () => { if (varias) { const l = []; let ruins = 0; for (const f of [...i.files].slice(0, varias)) try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }); l.push(reduzir(b, b.width, b.height, max)); b.close(); } catch (e) { ruins++; } if (i.files.length > varias) B.aviso('Peguei as ' + varias + ' primeiras. Depois de guardar, mande as outras.', 8000); else if (ruins) B.aviso(B.pl(ruins, 'foto não abriu', 'fotos não abriram') + '. Tente de novo.', 8000); i.remove(); return ok(l.length ? l : null); } const f = i.files[0]; i.remove(); if (!f) return ok(null); if (marca && Math.abs(Date.now() - f.lastModified) > 3e5) { B.aviso('Essa foto não é de agora. Tire uma na hora.'); return ok(null); } try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }); ok(reduzir(b, b.width, b.height, max, marca)); } catch (e) { B.aviso('Não consegui abrir essa foto. Tente de novo.'); ok(null); } }; i.oncancel = () => { i.remove(); ok(null); }; i.click(); });
  }
  // Com "marca", a foto só pode ser tirada na hora (sem galeria) e sai com data e hora.
  // Com "varias" (quantas no máximo), tira ou escolhe várias em sequência e devolve a lista quando a pessoa toca em "Pronto".
  function camera(titulo, dica, tipo, marca, varias) {
    const max = marca ? 1600 : tipo === 'nota' ? 3200 : tipo === 'caixa' ? 4000 : 2000; // a foto das caixas vai grande para o app achar cada etiqueta
    return new Promise(ok => {
      const e = document.createElement('div'); const fotos = []; let fluxo, vivo = true, largar = 0; e.className = 'cam'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', titulo);
      e.innerHTML = `<div class="r"><button class="volta" aria-label="Fechar">${B.ic('x', 28)}</button><b class="x" style="font-size:19px">${B.esc(titulo)}</b></div><div class="vis"><video playsinline muted autoplay></video>${tipo === 'livre' ? '' : `<div class="mold nota"></div>`}</div><p>${B.esc(dica)}</p><button class="disp" aria-label="Tirar foto"></button>${varias ? '<div class="tiras" aria-live="polite"></div>' : ''}<div class="r outras">${marca ? '' : `<button class="link gal">${B.ic('img')}${varias ? 'Várias da galeria' : 'Galeria'}</button>`}<button class="link cel">${B.ic('cam')}Câmera do celular</button></div>${varias ? '<button class="b g fimfotos" hidden></button>' : ''}`;
      const fim = v => { if (!vivo) return; vivo = false; if (fluxo) fluxo.getTracks().forEach(t => t.stop()); removeEventListener('popstate', sai); e.remove(); ok(v); }, sai = () => fim(null), v = e.querySelector('video');
      e.querySelector('.volta').onclick = () => { if (fotos.length && !largar) { largar = 1; return B.aviso('Toque de novo no X para sair sem usar ' + (fotos.length > 1 ? 'as ' + fotos.length + ' fotos.' : 'a foto.')); } sai(); }; addEventListener('popstate', sai); const mostra = () => { e.querySelector('.tiras').innerHTML = fotos.map((f, i) => `<button data-t="${i}" aria-label="Tirar a foto ${i + 1} da lista"><img src="${f}" alt=""><i>${B.ic('x', 16)}</i></button>`).join(''); const t = e.querySelector('.tiras'); t.scrollLeft = t.scrollWidth; const p = e.querySelector('.fimfotos'); p.hidden = !fotos.length; p.innerHTML = B.ic('ok') + 'Pronto, ler ' + B.pl(fotos.length, 'foto', 'fotos'); };
      const pega = f => { if (!varias) return fim(f); largar = 0; for (const x of [].concat(f)) if (fotos.length < varias) fotos.push(x); else { B.aviso('São até ' + varias + ' fotos por vez. Toque em Pronto e depois tire as outras.'); break; } mostra(); e.querySelector('.disp').disabled = false; const c = e.querySelector('.vis'); c.classList.remove('pisca'); void c.offsetWidth; c.classList.add('pisca'); };
      if (varias) { e.querySelector('.tiras').onclick = k => { const b = k.target.closest('[data-t]'); if (b) { fotos.splice(Number(b.dataset.t), 1); mostra(); } }; e.querySelector('.fimfotos').onclick = () => fim(fotos); }
      const arq = g => async () => { const f = await doArquivo(max, g, marca, varias && g ? varias - fotos.length || 1 : 0); if (f) pega(f); }; if (!marca) e.querySelector('.gal').onclick = arq(true); e.querySelector('.cel').onclick = arq(false);
      e.querySelector('.disp').onclick = async k => { if (!v.videoWidth) return e.querySelector('.cel').click(); k.currentTarget.disabled = true;
        if ((tipo === 'caixa' || tipo === 'nota') && window.ImageCapture) { // foto na resolução cheia da câmera; se demorar, usa a imagem da tela
          try { const f = await Promise.race([new ImageCapture(fluxo.getVideoTracks()[0]).takePhoto(), new Promise((o, no) => setTimeout(() => no(new Error('demorou')), 4000))]), i = await createImageBitmap(f, { imageOrientation: 'from-image' }); if (i.width * i.height > v.videoWidth * v.videoHeight) return pega(reduzir(i, i.width, i.height, max)); } catch (x) { console.warn(x); }
        }
        pega(reduzir(v, v.videoWidth, v.videoHeight, max, marca)); };
      document.body.append(e); const av = document.getElementById('aviso'); if (av) av.hidden = true; // o aviso não pode cobrir o botão da foto
      (navigator.mediaDevices && navigator.mediaDevices.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: tipo === 'caixa' || tipo === 'nota' ? 3840 : 2560 }, height: { ideal: tipo === 'caixa' || tipo === 'nota' ? 2160 : 1440 } } }) : Promise.reject())
        .then(s => { if (!vivo) return s.getTracks().forEach(t => t.stop()); fluxo = s; v.srcObject = s; }).catch(() => { const p = e.querySelector('p'); p.textContent = 'Não consegui abrir a câmera aqui. Toque em "Câmera do celular"' + (marca ? '.' : ' ou escolha uma foto da galeria.'); });
    });
  }
  window.Ler = { separar, etiquetas, nota, chave, camera, codigos, interpretar, juntar };
})();
