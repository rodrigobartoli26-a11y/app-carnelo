// Fila: o que foi feito vai primeiro para a memória do celular e é enviado quando houver internet, na ordem.
(function () {
  let db; const LIMITE = 5, preso = r => r.recusado || r.tentativas >= LIMITE;
  const abrir = () => db ? Promise.resolve(db) : new Promise((ok, no) => { const r = indexedDB.open('carnelo', 1); r.onupgradeneeded = () => r.result.createObjectStore('fila', { keyPath: 'n', autoIncrement: true }); r.onsuccess = () => ok(db = r.result); r.onerror = () => no(r.error); });
  const tx = (modo, fn) => abrir().then(d => new Promise((ok, no) => { const t = d.transaction('fila', modo), q = fn(t.objectStore('fila')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }));
  const Fila = {
    preso, itens: [], enviados: [], erro: '', enviando: false,
    async carregar() { Fila.itens = await tx('readonly', s => s.getAll()); Fila.barra(); },
    async por(acao, dados, id) { await tx('readwrite', s => s.add({ id: id || B.novoId(), acao, dados, teste: !!B.teste, tentativas: 0 })); await Fila.carregar(); document.dispatchEvent(new Event('fila')); Fila.enviar(); },
    async tirar(n) { await tx('readwrite', s => s.delete(n)); await Fila.carregar(); document.dispatchEvent(new Event('fila')); },
    async soltar(r) { r.recusado = false; r.tentativas = 0; await tx('readwrite', s => s.put(r)); await Fila.carregar(); Fila.enviar(); },
    async enviar() {
      if (Fila.enviando || !navigator.onLine || !B.guarda('token')) return Fila.barra();
      Fila.enviando = true; let foi = 0; const parados = [];
      try {
        for (const r of Fila.itens.slice()) {
          // O que não foi aceito fica guardado e não segura os outros, só o que depende dele.
          if (r.recusado || parados.some(id => JSON.stringify(r.dados).includes('"' + id + '"'))) { parados.push(r.id); continue; }
          try { const v = await B.pedir(r.acao, r.dados, r.id, 90000, !!r.teste); if (v.repetida) B.aviso('A caixa nº ' + v.repetida + ' já estava gravada. Não contei de novo.', 8000); await tx('readwrite', s => s.delete(r.n)); Fila.enviados.push(r); Fila.itens = Fila.itens.filter(x => x.n !== r.n); Fila.erro = ''; foi++; Fila.barra(); }
          catch (e) {
            Fila.erro = e.message; if (e.rede || e.sessao) break;
            r.erro = e.message; r.recusado = !!e.recusado; r.tentativas++; await tx('readwrite', s => s.put(r)); if (!preso(r)) break; parados.push(r.id);
          }
        }
      } finally { Fila.enviando = false; await Fila.carregar(); if (foi || parados.length) document.dispatchEvent(new Event('enviado')); }
      if (foi && Fila.itens.some(r => !preso(r))) Fila.enviar(); // chegou mais coisa enquanto enviava
    },
    barra() {
      const e = document.getElementById('fila'), n = Fila.itens.length, p = Fila.itens.filter(preso).length; e.hidden = !n || (!p && !Fila.erro && navigator.onLine && Fila.itens.every(r => /^(compra|resposta)/.test(r.acao))); // o pedido ao fornecedor se salva a toda hora e mostra isso na própria tela
      e.classList.toggle('ruim', !!p);
      e.textContent = p ? B.pl(p, 'registro não foi aceito', 'registros não foram aceitos') + '. Toque para ver.' : navigator.onLine ? (Fila.erro ? B.pl(n, 'registro guardado', 'registros guardados') + '. ' + Fila.erro : 'Enviando ' + B.pl(n, 'registro', 'registros')) : 'Sem internet. ' + B.pl(n, 'registro guardado', 'registros guardados') + ' no celular.'; document.documentElement.style.setProperty('--fila', e.hidden ? '0px' : e.offsetHeight + 'px');
    }
  };
  document.getElementById('fila').onclick = () => { if (Fila.itens.some(preso)) location.hash = '#/fila'; else Fila.enviar(); };
  addEventListener('online', () => Fila.enviar()); addEventListener('offline', () => Fila.barra()); setInterval(() => { if (Fila.itens.length) Fila.enviar(); }, 60000);
  window.Fila = Fila;
})();
