// Funções pequenas usadas por todas as telas.
(function () {
  const I = {
    cam: '<path d="M4 8h3.5L9 5.500h6L16.500 8H20a1 1 0 0 1 1 1v9.500a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.500" r="3.600"/>', orc: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h7"/>',
    car: '<path d="M2 6h12v11H2zM14 10h4.500l3 3.500V17H14"/><circle cx="7" cy="18" r="2"/><circle cx="17.500" cy="18" r="2"/>', cx: '<path d="M3 8l9-4.500L21 8v9l-9 4.500L3 17z"/><path d="M3 8l9 4.500L21 8M12 12.500v9"/>',
    tmp: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4.200 4.200 0 1 1-4 0z"/><path d="M12 9v8"/>', ok: '<path d="M4.500 12.500l5 5L19.500 7"/>', back: '<path d="M15 5l-7 7 7 7"/>', go: '<path d="M9 5l7 7-7 7"/>', ed: '<path d="M4 20l1-4.500L16 4.500 19.500 8 8.500 19z"/>',
    lis: '<path d="M5 4h14v17H5z"/><path d="M9 2.500h6V6H9z"/><path d="M8.500 11.500h7M8.500 16h7"/>', img: '<rect x="3" y="4.500" width="18" height="15" rx="1.500"/><circle cx="8.500" cy="9.500" r="1.500"/><path d="M4 17.500l5-4.500 3 2.500 4-4 4.500 4.500"/>',
    tag: '<path d="M3.500 11V3.500H11L21 13.500 13.500 21z"/><circle cx="8" cy="8" r="1.500"/>', pasta: '<path d="M3 19.500V5h6l2 2.500h10v12z"/><path d="M3 11h18"/>', env: '<path d="M12 15V3.500M7.500 8L12 3.500 16.500 8M5 12v8.500h14V12"/>', cop: '<rect x="8" y="8" width="12" height="12.500" rx="1.500"/><path d="M16 8V3.500H4V16h4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', bus: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>', al: '<path d="M12 4l9.500 16.500h-19z"/><path d="M12 10v5M12 17.500v.500"/>', map: '<path d="M12 21.500s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z"/><circle cx="12" cy="9.500" r="2.500"/>'
  };
  const B = {
    ic: (n, s) => `<svg class="i" width="${s || 24}" height="${s || 24}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`,
    esc: t => String(t === null || t === undefined ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
    kg: x => (Number(x) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' kg',
    rs: x => 'R$ ' + (Number(x) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    r3: x => Math.round(Number(x) * 1000) / 1000, r2: x => Math.round((Number(x) + 1e-9) * 100) / 100,
    br: iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '',
    num: t => { const s = String(t || '').trim().replace(/[^\d,.\-]/g, ''); return s === '' ? NaN : Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); },
    hoje: () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); },
    hora: () => new Date().toTimeString().slice(0, 5),
    mais: (iso, n) => new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10),
    dias: iso => Math.round((new Date(iso + 'T12:00:00Z') - new Date(B.hoje() + 'T12:00:00Z')) / 864e5),
    novoId: () => Date.now().toString(36) + '-' + [...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join(''),
    sem: t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(),
    pl: (n, um, varios) => n + ' ' + (n === 1 ? um : varios),
    guarda(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('carnelo.' + k)); if (v === null) localStorage.removeItem('carnelo.' + k); else localStorage.setItem('carnelo.' + k, JSON.stringify(v)); } catch (e) { return null; } },
    aviso(t, ms) { const e = document.getElementById('aviso'); e.textContent = t; e.hidden = false; clearTimeout(B._t); B._t = setTimeout(() => { e.hidden = true; }, ms || 5000); },
    // Fala com o servidor. text/plain evita uma checagem do navegador que o Google não responde.
    // Se a resposta se perder no caminho, tenta de novo sozinho com o mesmo id: o servidor reconhece e não grava duas vezes.
    async pedir(acao, dados, id, ms, teste, comEstado) {
      for (let n = 1; ; n++) try { return await B.pedir1(acao, dados, id, ms, teste, comEstado); } catch (e) { if (!e.rede || e.demorou || acao === 'entrar' || n > 2 || !navigator.onLine) throw e; await new Promise(ok => setTimeout(ok, 1200 * n)); }
    },
    async pedir1(acao, dados, id, ms, teste, comEstado) {
      if (!CONFIG.SERVIDOR) throw Object.assign(new Error('O app ainda não foi ligado à planilha.'), { recusado: true });
      const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 60000); let j;
      try { const r = await fetch(CONFIG.SERVIDOR, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao, dados: dados || {}, id, teste: teste === undefined ? !!B.teste : !!teste, token: B.guarda('token') || '', como: B.guarda('como') || undefined, comEstado: comEstado || undefined }), signal: c.signal }); j = await r.json(); }
      catch (e) { throw Object.assign(new Error(navigator.onLine ? 'O servidor não respondeu. Tente de novo.' : 'Sem internet agora.'), { rede: true, demorou: c.signal.aborted }); } finally { clearTimeout(t); }
      // De vez em quando o Google troca o envio por uma visita simples e responde só "app no ar". Isso não é resposta: nada foi gravado, então tenta de novo.
      if (!j || typeof j !== 'object' || j.app) throw Object.assign(new Error('O servidor não respondeu. Tente de novo.'), { rede: true });
      if (!j.ok) throw Object.assign(new Error(j.erro || 'Não deu certo.'), j); return j;
    }
  };
  // Pergunta antes do que não se desfaz com facilidade. Devolve true só no "Sim"; o voltar do celular vale como "Não".
  B.certeza = (titulo, texto, sim) => new Promise(ok => {
    const e = document.createElement('div'), d = document.createElement('div'), p = document.createElement('p'), h = document.createElement('h2'), a = document.createElement('button'), b = document.createElement('button');
    const f = v => { e.remove(); removeEventListener('popstate', nao); removeEventListener('keydown', tecla); ok(v); }, nao = () => f(false), tecla = k => { if (k.key === 'Escape') nao(); };
    e.className = 'folha meio'; e.setAttribute('role', 'alertdialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', titulo); h.textContent = titulo; p.textContent = texto; a.className = 'b p'; a.textContent = sim; b.className = 'b s'; b.textContent = 'Não, voltar';
    a.onclick = () => f(true); b.onclick = nao; e.onclick = x => { if (x.target === e) nao(); }; addEventListener('popstate', nao); addEventListener('keydown', tecla); d.append(h, p, a, b); e.append(d); document.body.append(e); b.focus();
  });
  // Assinatura com o dedo, no app e no link do entregador. "riscou" avisa a cada traço.
  B.assinatura = (c, riscou) => {
    const k = devicePixelRatio || 1, x = c.getContext('2d'), p = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }; let on = false;
    c.width = c.clientWidth * k; c.height = c.clientHeight * k; x.scale(k, k); x.lineWidth = 2.5; x.lineCap = x.lineJoin = 'round';
    c.onpointerdown = e => { on = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...p(e)); if (document.activeElement) document.activeElement.blur(); }; c.onpointermove = e => { if (!on) return; x.lineTo(...p(e)); x.stroke(); riscou(); }; c.onpointerup = c.onpointercancel = () => { on = false; };
  };
  B.assinou = () => { const s = document.getElementById('sig'); if (!s) return ''; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 700; c.height = Math.round(700 * s.height / s.width); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(s, 0, 0, c.width, c.height); return c.toDataURL('image/png'); };
  B.confereEntrega = 'Peça para conferir as caixas e o peso antes de assinar. Se faltar algo ou vier diferente, anote no canhoto da nota e escreva na observação.';
  B.camposEntrega = (obs, tela) => `<label class="sec" for="obse">Observação</label><textarea class="in" id="obse" data-r="obs" maxlength="300" placeholder="Exemplo: faltou 1 caixa, vai na próxima entrega">${B.esc(obs)}</textarea>${tela ? '<div class="r"><span class="x"><div class="sec">Assinatura de quem recebeu</div></span><button class="link" data-a="limparSig">Limpar</button></div><canvas class="sig" id="sig" aria-label="Espaço para assinar com o dedo"></canvas>' : ''}`;
  // O celular só abre o WhatsApp logo depois de um toque. Se buscar o arquivo demorou, esta folha avisa que ele já está pronto e pede o toque que falta.
  function pronto_(fs) {
    const n = fs[0].name, [t, art] = fs.length > 1 ? ['Os arquivos estão prontos', 'os arquivos'] : /^Nota/.test(n) ? ['A nota está pronta', 'a nota'] : /^Orcamento/.test(n) ? ['O orçamento está pronto', 'o orçamento'] : /^Pedido/.test(n) ? ['O pedido está pronto', 'o pedido'] : /^Recibo/.test(n) ? ['O recibo está pronto', 'o recibo'] : /^Tabela/.test(n) ? ['A tabela está pronta', 'a tabela'] : ['O arquivo está pronto', 'o arquivo'], e = document.createElement('div');
    const sai = () => { e.remove(); removeEventListener('popstate', sai); removeEventListener('keydown', tecla); }, tecla = k => { if (k.key === 'Escape') sai(); };
    e.className = 'folha'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', t);
    e.innerHTML = `<div><div class="r"><h2 class="x">${t}</h2><button class="volta" aria-label="Fechar">${B.ic('x', 26)}</button></div><div class="fim"><p>Ainda não foi para o cliente. Toque abaixo e escolha a conversa no WhatsApp.</p><button class="b g">${B.ic('go')}Enviar ${art} agora</button></div></div>`;
    e.onclick = k => { const b = k.target.closest('button'); if (k.target === e || (b && b.classList.contains('volta'))) return sai(); if (b) { sai(); mandar(fs); } };
    addEventListener('popstate', sai); addEventListener('keydown', tecla); document.body.append(e); e.querySelector('.g').focus();
  }
  // Manda um ou mais arquivos pelo celular (WhatsApp, e-mail) ou baixa, no computador.
  async function mandar(f) {
    const fs = [].concat(f); if (navigator.canShare && navigator.canShare({ files: fs })) { try { await navigator.share({ files: fs }); } catch (e) { if (e.name === 'NotAllowedError') pronto_(fs); } }
    else fs.forEach(x => { const a = document.createElement('a'); a.href = URL.createObjectURL(x); a.download = x.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); });
  }
  B.mandar = mandar;
  window.B = B;
})();
