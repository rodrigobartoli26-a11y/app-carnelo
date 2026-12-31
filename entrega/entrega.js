// Tela do entregador: abre pelo link, entra com a senha do dia e mostra só a rota dele. Sem preço e sem acesso ao resto do app.
// O que ele registra fica guardado no celular e vai quando houver sinal.
(function () {
  const { ic, esc, kg, br } = B, app = document.getElementById('app'), cod = location.hash.slice(1).replace(/[^0-9a-f]/g, ''), K = 'rota.' + cod;
  let S = B.guarda(K) || {}, R = {}, tela = '', passo = 0, enviando = false, ocupado = false; // S: { acesso, d: dados da rota, fila: [] }; R: rascunho da parada aberta
  S.fila = S.fila || [];
  const salvar = () => { try { localStorage.setItem('carnelo.' + K, JSON.stringify(S)); return true; } catch (e) { console.error(e); return false; } };
  Object.keys(localStorage).filter(k => k.startsWith('carnelo.rota.') && k !== 'carnelo.' + K).forEach(k => { try { const o = JSON.parse(localStorage.getItem(k)); if (o.d && o.d.dia < B.hoje() && !(o.fila || []).length) localStorage.removeItem(k); } catch (e) { localStorage.removeItem(k); } });

  // ---------------------------------------------------------------- dados
  const paradas = () => S.d.paradas.map(p => { const f = S.fila.filter(x => x.dados.pedido === p.id), e = f.find(x => x.acao === 'rotaEntregar'), b = f.find(x => x.acao === 'rotaProblema'); return e ? { ...p, sit: 'Entregue', recebeu: e.dados.recebeu, prob: '', espera: 1, erro: e.erro } : b ? { ...p, prob: b.dados.motivo, espera: 1 } : p; });
  const naRua = () => S.d.sit !== 'Pronta' || S.fila.some(x => x.acao === 'rotaSair');
  const falar = (acao, dados, id, ms) => B.pedir(acao, { ...dados, acesso: S.acesso }, id, ms || 90000, false);
  function acabou(e) { S.acesso = ''; S.aviso = e.message; salvar(); tela = ''; desenhar(); }
  async function atualizar() { if (!S.acesso || !navigator.onLine || S.fila.length) return; try { const r = await falar('rotaVer', {}); S.d = r; salvar(); if (!digitando()) desenhar(); } catch (e) { if (e.sessao) acabou(e); } }
  const digitando = () => { const f = document.activeElement; return f && app.contains(f) && /INPUT|TEXTAREA/.test(f.tagName); };
  function por(acao, dados) {
    S.fila.push({ id: B.novoId(), acao, dados }); if (salvar()) { enviar(); return true; }
    if (navigator.onLine) { enviar(); return true; } S.fila.pop(); B.aviso('O celular está sem espaço para guardar sem internet. Tente onde tiver sinal.', 9000); return false;
  }
  async function enviar() {
    if (enviando || !S.acesso) return barra(); enviando = true;
    try { while (S.fila.some(x => !x.erro) && navigator.onLine) { const x = S.fila.find(f => !f.erro); barra(); try { const r = await falar(x.acao, x.dados, x.id); S.fila = S.fila.filter(f => f !== x); S.d = r; } catch (e) { if (e.sessao) { acabou(e); break; } if (!e.recusado) break; x.erro = e.message; } salvar(); if (!digitando()) desenhar(); } } finally { enviando = false; barra(); }
  }
  function barra() {
    const e = document.getElementById('fila'), n = S.fila.length, ruim = S.fila.find(x => x.erro); e.hidden = !n; e.classList.toggle('ruim', !!ruim);
    e.textContent = ruim ? 'Um registro não foi aceito: ' + ruim.erro + ' Toque para tentar de novo.' : navigator.onLine ? 'Enviando ' + B.pl(n, 'registro', 'registros') : 'Sem internet. ' + B.pl(n, 'registro guardado', 'registros guardados') + ' no celular.'; document.documentElement.style.setProperty('--fila', e.hidden ? '0px' : e.offsetHeight + 'px');
  }

  // ---------------------------------------------------------------- telas
  const bt = (c, t, a, v, i, d) => `<button class="b ${c}" data-a="${a}" data-v="${esc(v || '')}" ${d ? 'disabled' : ''}>${i ? ic(i) : ''}${esc(t)}</button>`, tag = (c, t) => `<span class="t ${c}">${esc(t)}</span>`, al = (c, i, t) => `<div class="al ${c}">${ic(i, 22)}<span class="x">${esc(t)}</span></div>`;
  const sec = t => `<div class="sec">${esc(t)}</div>`;
  const capa = t => `<div class="capa"><img src="../icons/logo.png" alt="Carnelo Distribuidora de Carnes"></div>${t || ''}`, faixa = () => S.d && S.d.teste ? '<div class="faixa">MODO TESTE. Entrega de mentira.</div>' : '';
  const mapa = e => 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(e), num = f => { const n = f.replace(/\D/g, ''); return n.length <= 11 ? '55' + n : n; };
  const naLoja = () => { const e = paradas().filter(p => p.sit !== 'Entregue' && p.end).map(p => p.end); if (!e.length) return ''; return 'https://www.google.com/maps/dir/?api=1&travelmode=driving' + (naRua() ? '' : '&origin=' + encodeURIComponent(S.d.loja)) + '&destination=' + encodeURIComponent(e[e.length - 1]) + (e.length > 1 ? '&waypoints=' + encodeURIComponent(e.slice(0, -1).slice(0, 9).join('|')) : ''); };
  // O que está impresso na etiqueta, para achar a caixa certa.
  const caixa = c => { const e = c.etq || {}, l = (t, v, x) => v ? `<div class="${x || ''}"><span>${t}</span><b>${esc(v)}</b></div>` : ''; return `<div class="etq">${l('Nome na etiqueta', e.nome, 'todo')}${l('Lote', c.lote)}${l('Nº da caixa', c.num)}${l('Produção', c.fab && br(c.fab))}${l('Validade', br(c.val))}${l('Código do corte', e.cod)}</div>`; };
  const V = {
    entrar: () => capa(`<main class="m"><div class="big">Entregas de hoje</div>${S.aviso ? al('ta', 'al', S.aviso) : ''}${cod.length === 12 ? `<label class="sec" for="senha">Senha que a Carnelo mandou</label><input class="in" id="senha" inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="font-size:26px;letter-spacing:.2em">${bt('p', 'Entrar', 'entrar')}` : al('tr', 'al', 'O link veio incompleto. Abra de novo pela mensagem ou peça outro para a Carnelo.')}</main>`),
    rota() {
      const l = paradas(), prox = l.find(p => p.sit !== 'Entregue' && !p.prob) || l.find(p => p.sit !== 'Entregue'), feitas = l.filter(p => p.sit === 'Entregue').length, cx = l.reduce((s, p) => s + p.caixas.length, 0), tot = B.r3(l.reduce((s, p) => s + p.kg, 0)), rua = naRua();
      return `${faixa()}<header class="h" style="padding-left:18px"><h1>Rota de ${esc(S.d.entregador)}</h1><img src="../icons/emblema.png" alt="Carnelo"></header><main class="m">${feitas === l.length ? al('tv', 'ok', 'Todas as entregas foram feitas. Obrigado!') : `<div><div class="big">${rua ? `${feitas} de ${B.pl(l.length, 'entrega feita', 'entregas feitas')}` : B.pl(l.length, 'entrega', 'entregas') + ' em ' + br(S.d.dia)}</div><div class="k">${rua ? '' : `Confira antes de sair: ${B.pl(cx, 'caixa', 'caixas')}, ${kg(tot)}.`}</div></div>`}
        ${rua || feitas ? '' : al('tc', 'map', 'Saída: Carnelo, ' + S.d.loja)}
        ${l.map((p, i) => { const t = S.d.trechos[i]; const ok = p.sit === 'Entregue'; return `${ok ? '<div class="c">' : ''}<button class="${ok ? 'limpo' : 'c'} ${prox && p.id === prox.id ? 'foco' : ''}" data-a="abrir" data-v="${p.id}"><span class="r"><span class="num ${p.sit === 'Entregue' ? 'ok' : ''}">${p.sit === 'Entregue' ? ic('ok', 20) : i + 1}</span><span class="x"><b style="font-size:18px">${esc(p.cliente)}</b><br><span class="k">${esc(p.end || 'Endereço: pergunte à Carnelo')}</span><br><span class="k">${B.pl(p.caixas.length, 'caixa', 'caixas')}, ${kg(p.kg)}${t && p.sit !== 'Entregue' ? `, ${String(t.km).replace('.', ',')} km ${i ? 'da anterior' : 'da Carnelo'}` : ''}</span></span>${p.sit === 'Entregue' ? '' : p.prob ? tag('tr', 'Problema') : prox && p.id === prox.id ? tag('ta', rua ? 'Próxima' : 'Primeira') : ic('go', 22)}</span></button>${ok ? `<div class="r" style="margin-top:12px">${bt('s', 'Mandar o recibo', 'mandarRecibo', p.id, 'env')}</div></div>` : ''}`; }).join('')}
        ${naLoja() ? `<a class="b s" style="flex:none" target="_blank" rel="noopener" href="${esc(naLoja())}">${ic('map')}Ver a rota toda no mapa</a>` : ''}</main>${feitas === l.length ? '' : `<footer class="ft">${rua ? bt('p', 'Abrir a próxima entrega', 'abrir', prox.id, 'car') : bt('g', 'Tudo no carro, sair agora', 'sair', '', 'car')}</footer>`}`;
    },
    parada(id) {
      const l = paradas(), i = l.findIndex(p => p.id === id), p = l[i], feito = p.sit === 'Entregue', f = p.fones[0], prox = l.find(x => x.sit !== 'Entregue' && !x.prob) || l.find(x => x.sit !== 'Entregue');
      return `${faixa()}<header class="h"><button class="volta" data-a="voltar" aria-label="Voltar">${ic('back', 26)}</button><h1>Entrega ${i + 1} de ${l.length}</h1><img src="../icons/emblema.png" alt=""></header><main class="m"><div><div class="big">${esc(p.cliente)}</div><div style="margin-top:4px">${esc(p.end || 'Endereço: pergunte à Carnelo')}</div></div>
        ${feito ? al('tv', 'ok', 'Entregue. Recebeu: ' + p.recebeu + '.') : `${p.prob ? al('tr', 'al', p.prob) : ''}${p.end ? `<a class="b p" style="flex:none" target="_blank" rel="noopener" href="${esc(mapa(p.end))}">${ic('map')}Ir pelo mapa</a>` : ''}${f ? `<div class="r"><a class="b s" href="tel:+${num(f)}">Ligar</a><a class="b s" target="_blank" rel="noopener" href="https://wa.me/${num(f)}">WhatsApp</a></div>` : ''}`}
        <div class="c linhas"><div class="r"><b class="x">${B.pl(p.caixas.length, 'caixa', 'caixas')} ${feito ? (p.caixas.length === 1 ? 'entregue' : 'entregues') : 'para deixar aqui'}</b><b class="n">${kg(p.kg)}</b></div>${p.caixas.map(c => `<div class="cxe"><div class="r"><b class="x">${esc(c.prod)}</b><b class="n">${kg(c.kg)}</b></div>${caixa(c)}</div>`).join('')}</div>
        ${bt('s', 'Ver a nota fiscal', 'nota', id, 'orc')}${feito ? '' : R.problema ? `<label class="sec" for="motivo">O que aconteceu?</label><textarea class="in" id="motivo" data-r="motivo" placeholder="Exemplo: fechado, ninguém para receber">${esc(R.motivo)}</textarea>${bt('p', 'Avisar a Carnelo', 'avisarProblema', id)}<button class="link" data-a="problema">Voltar para a entrega</button>`
          : `<button class="link" data-a="problema">${ic('al', 20)}Não consegui entregar</button>`}</main>${feito ? `<footer class="ft col">${bt('p', 'Mandar o recibo ao cliente', 'mandarRecibo', id, 'env')}${bt('s', 'Ver o recibo', 'verRecibo', id)}${prox ? bt('s', 'Abrir a próxima entrega', 'proxima', prox.id, 'car') : bt('s', 'Voltar para a rota', 'voltar')}</footer>` : R.problema ? '' : `<footer class="ft">${bt('g', 'Entregar agora', 'entregar', id, 'cx')}</footer>`}`;
    },
    // Segunda tela da entrega: só o que se faz com o cliente na frente.
    confirma(id) {
      const p = paradas().find(x => x.id === id);
      return `${faixa()}<header class="h"><button class="volta" data-a="voltar" aria-label="Voltar">${ic('back', 26)}</button><h1>Na hora de entregar</h1><img src="../icons/emblema.png" alt=""></header><main class="m"><div><div class="big">${esc(p.cliente)}</div><div class="k">${B.pl(p.caixas.length, 'caixa', 'caixas')}, ${kg(p.kg)}</div></div><p class="k">${B.confereEntrega}</p><label class="sec" for="recebeu">Quem recebeu?</label><input class="in" id="recebeu" data-r="recebeu" autocomplete="off" maxlength="60" placeholder="Nome de quem assinou" value="${esc(R.recebeu)}"><label class="sec" for="docr">CPF ou RG</label><input class="in" id="docr" data-r="doc" autocomplete="off" maxlength="20" value="${esc(R.doc)}">${B.camposEntrega(R.obs, true)}${sec('Canhoto da nota assinado')}${R.foto ? `<img class="foto" src="${R.foto}" alt="Canhoto assinado">` : ''}${bt('s', R.foto ? 'Tirar outra foto' : 'Foto do canhoto assinado', 'foto', '', 'cam')}${R.foto ? '' : '<p class="k">Sem o canhoto? Peça para a pessoa assinar em uma folha, com nome e data, e fotografe.</p>'}${sec('Local da entrega')}${R.caixas ? `<img class="foto" src="${R.caixas}" alt="Local da entrega">` : ''}${bt('s', R.caixas ? 'Trocar a foto do local' : 'Foto do local da entrega', 'fotoCaixas', '', 'cam')}</main><footer class="ft">${bt('g', 'Confirmar entrega', 'confirmar', id, 'ok')}</footer>`;
    }
  };
  function desenhar() { const nome = !S.acesso || !S.d ? 'entrar' : tela && S.d.paradas.some(p => p.id === tela) ? passo && paradas().find(p => p.id === tela).sit !== 'Entregue' ? 'confirma' : 'parada' : 'rota'; if (nome === 'entrar' && document.getElementById('senha')) return; let h; try { h = V[nome](tela); } catch (e) { console.error(e); h = capa(`<main class="m">${al('ta', 'al', 'A tela não abriu. O que você registrou continua guardado.')}${bt('p', 'Abrir de novo', 'recarregar')}</main>`); } const antes = R.sig; app.innerHTML = h; const s = document.getElementById('sig'); if (s) { if (antes && R.assinou) s.replaceWith(antes); else { B.assinatura(s, () => { R.assinou = (R.assinou || 0) + 1; }); R.sig = s; } } barra(); }
  async function tirar(campo, titulo, dica, lado, q) { const aqui = R, f = await Ler.camera(titulo, dica, 'livre'); if (!f) return; const i = new Image(); await new Promise(ok => { i.onload = i.onerror = ok; i.src = f; }); const k = Math.min(1, lado / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = i.width * k; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); aqui[campo] = c.toDataURL('image/jpeg', q); if (R === aqui) desenhar(); }
  const ir = (id, p, troca) => { if (id !== tela) R = {}; tela = id; passo = p; history[troca ? 'replaceState' : 'pushState']({ id, passo }, ''); desenhar(); scrollTo(0, 0); }, abrir = id => ir(id, 0);
  // Recibo de entrega em PDF. Se a entrega ainda está indo para a Carnelo, espera ela chegar.
  const pdfJs = async () => { if (!window.Pdf) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '../js/pdf.js'; s.onload = ok; s.onerror = () => no(new Error('Sem sinal para montar o arquivo.')); document.head.append(s); }); }, recibos = {};
  async function recibo(id, b, fn) {
    const t = b.innerHTML; b.disabled = true; b.textContent = 'Montando o recibo';
    try {
      const indo = () => S.fila.find(x => x.acao === 'rotaEntregar' && x.dados.pedido === id); if (indo()) { enviar(); for (let i = 0; i < 300 && indo() && !indo().erro && navigator.onLine; i++) await new Promise(ok => setTimeout(ok, 200)); }
      if (!recibos[id]) { if (!navigator.onLine) throw new Error('Sem internet agora. O recibo fica aqui, na entrega feita. Mande quando o sinal voltar.'); if (indo()) throw new Error(indo().erro ? 'A entrega não foi aceita. Toque na faixa do alto.' : 'A entrega ainda está sendo enviada. Tente daqui a pouco.'); const r = await falar('rotaRecibo', { pedido: id }); await pdfJs(); recibos[id] = await Pdf.arquivoRecibo(r.recibo); }
      await fn(recibos[id]);
    } catch (e) { if (e.sessao) return acabou(e); B.aviso(e.message, 8000); } const n = [...document.querySelectorAll('[data-a="' + b.dataset.a + '"]')].find(x => x.dataset.v === id) || b; n.disabled = false; n.innerHTML = t;
  }
  const A = {
    recarregar: () => location.reload(), abrir, voltar: () => history.back(), problema: () => { R.problema = !R.problema; desenhar(); },
    async entrar(v, b) {
      const senha = document.getElementById('senha').value.trim(); if (!/^\d{6}$/.test(senha)) return B.aviso('A senha tem 6 números.'); b.disabled = true; b.textContent = 'Entrando';
      try { const r = await B.pedir('rotaEntrar', { codigo: cod, senha }); S.acesso = r.acesso; delete r.acesso; S.d = r; S.aviso = ''; document.getElementById('aviso').hidden = true; S.fila.forEach(x => { delete x.erro; }); salvar(); document.getElementById('senha').id = ''; desenhar(); enviar(); } catch (e) { B.aviso(e.message, 8000); b.disabled = false; b.textContent = 'Entrar'; }
    },
    entregar: id => ir(id, 1), proxima: id => ir(id, 0, true), mandarRecibo: (id, b) => recibo(id, b, B.mandar),
    verRecibo: (id, b) => recibo(id, b, f => { const u = URL.createObjectURL(f); setTimeout(() => URL.revokeObjectURL(u), 3e5); if (!window.open(u, '_blank')) B.aviso('Recibo pronto. Toque de novo para abrir.'); }),
    sair() { if (por('rotaSair', {})) { B.aviso('Boa rota!'); desenhar(); scrollTo(0, 0); } },
    foto: () => tirar('foto', 'Canhoto da nota', 'Mostre o canhoto inteiro, com a assinatura', 1280, 0.75), fotoCaixas: () => tirar('caixas', 'Local da entrega', 'Mostre as caixas no lugar onde ficaram', 1024, 0.65),
    limparSig: () => { R.assinou = 0; desenhar(); },
    confirmar(id) { if (!(R.recebeu || '').trim()) return B.aviso('Escreva o nome de quem recebeu.'); if (!R.foto) return B.aviso('Falta a foto do canhoto assinado.'); if (!R.caixas) return B.aviso('Falta a foto do local da entrega.'); if (por('rotaEntregar', { pedido: id, recebeu: R.recebeu.trim(), doc: (R.doc || '').trim(), obs: (R.obs || '').trim(), hora: B.hora(), assinatura: R.assinou > 5 ? B.assinou() : '', foto: R.foto, caixas: R.caixas })) history.back(); },
    avisarProblema(id) { if (!(R.motivo || '').trim()) return B.aviso('Escreva o que aconteceu.'); if (por('rotaProblema', { pedido: id, motivo: R.motivo.trim() })) { B.aviso('A Carnelo vai ver o aviso no app.'); history.back(); } },
    async nota(id, b) {
      const t = b.innerHTML; b.disabled = true; b.textContent = 'Abrindo a nota';
      try {
        const n = await falar('rotaNota', { pedido: id }); let f; if (n.pdf) f = await (await fetch(n.pdf)).blob(); else { await pdfJs(); f = await Pdf.gerar({ ...n.dados, nota: true }); }
        const u = URL.createObjectURL(f), a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; if (/iPhone|iPad|Android/.test(navigator.userAgent)) a.download = `Nota-${n.num}-Carnelo.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
      } catch (e) { if (e.sessao) return acabou(e); B.aviso(navigator.onLine ? e.message : 'Sem internet agora. Use a nota impressa.', 8000); } b.disabled = false; b.innerHTML = t;
    }
  };
  app.addEventListener('click', async e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled || ocupado) return; ocupado = true; try { await A[b.dataset.a](b.dataset.v, b); } finally { ocupado = false; } });
  app.addEventListener('input', e => { const r = e.target.dataset.r; if (r) R[r] = e.target.value; });
  app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'senha') app.querySelector('[data-a=entrar]').click(); });
  addEventListener('popstate', () => { if (document.querySelector('.cam')) return history.pushState({ id: tela, passo }, ''); const st = history.state || {}; if ((st.id || '') !== tela) R = {}; tela = st.id || ''; passo = st.passo || 0; desenhar(); scrollTo(0, 0); }); addEventListener('hashchange', () => { if (location.hash.slice(1) !== cod && /^#[0-9a-f]{12}$/.test(location.hash)) location.reload(); });
  document.getElementById('fila').onclick = () => { S.fila.forEach(x => { delete x.erro; }); enviar(); };
  addEventListener('online', enviar); addEventListener('offline', barra); document.addEventListener('visibilitychange', () => { if (!document.hidden) { enviar(); atualizar(); } }); setInterval(() => { if (S.fila.length) enviar(); }, 30000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
  history.replaceState({}, ''); desenhar(); enviar(); atualizar();
})();
