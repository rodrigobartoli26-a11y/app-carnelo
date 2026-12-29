// Telas do app da Carnelo. O estado vem do servidor, fica guardado no celular e recebe por cima o que ainda está na fila.
(function () {
  const { ic, esc, kg, rs, br } = B, $ = s => document.querySelector(s), app = document.getElementById('app');
  const inteiro = b => b && b.eu && ['pedidos', 'recebimentos', 'caixas', 'clientes', 'produtos', 'antigos'].every(k => Array.isArray(b[k])) ? b : null; // dado pela metade não entra: o app busca de novo
  let base = inteiro(B.guarda('estado')), E = null, eu = B.guarda('eu') || null, R = {}, carregando = false, denovo = false, fresco = 0, ocupado = false, T = {}; // R: rascunho da tela atual; T: ids de envios diretos ainda sem resposta
  const gestao = () => eu && eu.papel === 'Gestão', ir = h => { location.hash = '#/' + h; }, trocar = h => { location.replace('#/' + h); };

  // ---------------------------------------------------------------- estado
  function montar() {
    B.teste = !!(base && base.teste); if (!base) { E = null; return; }
    E = JSON.parse(JSON.stringify(base));
    Fila.enviados.concat(Fila.itens).forEach(f => { // enviados: já gravados, mas ainda fora do último estado lido
      const d = f.dados, rec = E.recebimentos.find(r => r.id === d.rec), ped = E.pedidos.find(p => p.id === d.pedido);
      if (f.acao === 'recebimento') { if (!E.recebimentos.some(r => r.id === f.id)) E.recebimentos.push({ id: f.id, tipo: d.tipo, forn: d.forn, nota: d.nota, itens: d.itens || [], vol: d.vol || 0, caixas: [], erro: Fila.preso(f) ? f.erro : '' }); }
      if (f.acao === 'caixa' && rec && !rec.caixas.some(c => c.id === f.id)) rec.caixas.push({ id: f.id, rec: d.rec, codProd: d.codProd, prod: (E.produtos.find(p => p.cod === d.codProd) || {}).nome || '', kg: d.kg, val: d.val, lote: d.lote, num: d.num, sit: 'Recebendo', erro: Fila.preso(f) ? f.erro : '' });
      if (f.acao === 'caixaApagar') E.recebimentos.forEach(r => { r.caixas = r.caixas.filter(c => c.id !== d.caixa); });
      if (f.acao === 'fecharRecebimento' && !Fila.preso(f)) E.recebimentos = E.recebimentos.filter(r => r.id !== d.rec);
      if (f.acao === 'separar' && ped && !Fila.preso(f)) { ped.caixas.forEach(c => { if (c.id === d.caixa) c.conf = true; }); if (ped.caixas.every(c => c.conf)) ped.sit = 'Separado'; }
      if (f.acao === 'entregar' && ped && !Fila.preso(f)) { ped.sit = 'Entregue'; ped.entregue = d.dia; }
      if (f.acao === 'sair' && ped && !Fila.preso(f)) { ped.sit = 'Saiu'; ped.entregador = d.entregador; ped.saiu = B.hoje() + ' ' + B.hora(); }
      if (/^compra(Item|Recado|Forn)$/.test(f.acao) && !Fila.preso(f)) {
        E.compras = E.compras || []; let c = compraDe(); if (!c && f.acao === 'compraItem' && !d.item.apagar) { c = { id: '', forn: '', sit: 'Montando', em: B.hoje(), itens: [], recado: '', rev: 0 }; E.compras.unshift(c); }
        if (c && f.acao === 'compraRecado') c.recado = d.recado; else if (c && f.acao === 'compraForn') c.itens.forEach(x => { if (x.id in d.forns) x.forn = d.forns[x.id]; });
        else if (c) { const i = c.itens.findIndex(x => x.id === d.item.id), v = c.itens[i]; if (d.item.apagar) { if (v) c.itens.splice(i, 1); } else if (v) c.itens[i] = { ...d.item, quem: v.quem, forn: d.item.forn === undefined ? v.forn : d.item.forn }; else if (d.item.novo) c.itens.push({ ...d.item, quem: eu.nome, forn: d.item.forn || '' }); }
      }
      if (f.acao === 'respostaVista') { if (ped) ped.resp = ''; E.respCad = (E.respCad || []).filter(c => c.id !== d.cadastro); }
      if (f.acao === 'apelido') E.clientes.forEach(c => { if (c.cod === d.cod) c.apelido = d.apelido; });
      if (f.acao === 'freezer' && !Fila.preso(f)) { if (d.temp !== '') E.freezer.ultima = { data: d.dia, hora: d.hora, temp: d.temp, quem: eu.nome }; E.freezer.rotinas.forEach(r => { if (d.rotinas.includes(r.nome)) { r.ultima = d.dia; r.proxima = B.mais(d.dia, r.dias); } }); }
    });
  }
  const digitando = () => { const f = document.activeElement; if (document.querySelector('.folha')) return true; return E && f && app.contains(f) && /INPUT|SELECT|TEXTAREA/.test(f.tagName); }; // não redesenha por baixo de quem está escrevendo
  let vez = 0, falhou = false, dormiu = 0, relogio = 0; // vez: só a consulta mais nova vale; falhou: a última não teve resposta
  function receber(n, foram) { n.em = Date.now(); base = n; Fila.enviados = Fila.enviados.filter(x => !foram.includes(x)); B.guarda('estado', base); eu = base.eu; B.guarda('eu', eu); falhou = false; montar(); if (!digitando()) desenhar(); avisarNovidade(); }
  async function atualizar(quieto) {
    if (!B.guarda('token')) return; if (fresco && Date.now() - fresco < 4000) { fresco = 0; if (!digitando()) desenhar(); return; } if (carregando) { denovo = true; return; } carregando = Date.now(); const minha = ++vez, foram = Fila.enviados.slice(); clearTimeout(relogio); relogio = setTimeout(idade, 1200);
    try { const n = await B.pedir('estado'); if (minha !== vez) return; if (!inteiro(n)) throw Object.assign(new Error('Os dados vieram pela metade. Tente de novo.'), { rede: true }); if (n.aviso && !quieto) B.aviso(n.aviso); receber(n, foram); verNovos(); }
    catch (e) { if (minha !== vez) return; if (e.sessao) sair(true); else { falhou = true; if (!quieto || !base) { B.aviso(e.message); if (!base) desenhar(); } } } finally { if (minha === vez) { carregando = false; idade(); if (denovo) { denovo = false; atualizar(true); } } }
  }
  // Diz quando a tela ainda mostra dados antigos: enquanto busca os novos, ou se o servidor não respondeu.
  function idade() {
    const e = document.getElementById('idade'), velho = base && B.guarda('token') && Date.now() - (base.em || 0) > 45000, h = velho && base.em ? new Date(base.em) : null, quando = !h ? '' : h.toDateString() === new Date().toDateString() ? 'das ' + h.toTimeString().slice(0, 5) : 'de ' + h.toLocaleDateString('pt-BR').slice(0, 5);
    e.hidden = !velho || !(carregando || falhou); e.className = 'idade' + (carregando ? '' : ' parou'); e.disabled = !!carregando; e.textContent = carregando ? 'Atualizando' : 'Dados ' + (quando || 'antigos') + '. Toque para atualizar.';
  }
  document.getElementById('idade').onclick = () => atualizar(false);
  // Com o app aberto, pergunta a cada meio minuto se algo mudou. O que o outro mandou aparece sozinho, em qualquer tela.
  let vistos = null, avisei = 0;
  const topos = () => E ? listaAvisos().filter(x => x.includes(' topo"')).map(x => x.replace(/<svg.*?<\/svg>/gs, '').replace(/<[^>]+>/g, '').trim()) : [];
  function avisarNovidade() {
    const l = topos(), n = vistos && l.filter(x => !vistos.includes(x)); vistos = l; if (!n || !n.length) return;
    const t = document.createElement('textarea'); t.innerHTML = n[0]; if (location.hash.replace(/^#\/?/, '')) { B.aviso(t.value + (n.length > 1 ? ' E mais ' + B.pl(n.length - 1, 'aviso', 'avisos') + ' na tela inicial.' : ''), 9000); avisei = 1; }
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(200);
  }
  async function olhar() {
    if (document.hidden || !navigator.onLine || !base || !base.sinal || !B.guarda('token') || carregando || ocupado || Fila.itens.some(f => !Fila.preso(f)) || document.querySelector('.cam')) return;
    const antes = base, foram = Fila.enviados.slice(); try { const r = await B.pedir('sinal', { tem: base.sinal }); if (base !== antes || ocupado || carregando) return; if (r.sinal === base.sinal) { base.em = Date.now(); falhou = false; idade(); } else if (inteiro(r.estado)) { receber(r.estado, foram); idade(); } else { fresco = 0; atualizar(true); } } catch (e) { if (e.sessao) sair(true); }
  }
  // Envio que precisa de resposta na hora. Repete com o mesmo id se a internet cair, para nunca gravar duas vezes.
  async function direto(botao, acao, dados, chave) {
    const k = chave || acao; T[k] = T[k] || B.novoId(); const txt = botao && botao.innerHTML; if (botao) { botao.disabled = true; botao.textContent = 'Enviando'; }
    try { const foram = Fila.enviados.slice(), r = await B.pedir(acao, dados, T[k], 90000, undefined, true); delete T[k]; if (inteiro(r.estado)) { base = r.estado; base.em = Date.now(); falhou = false; vez++; carregando = false; idade(); Fila.enviados = Fila.enviados.filter(x => !foram.includes(x)); B.guarda('estado', base); eu = base.eu; B.guarda('eu', eu); montar(); fresco = Date.now(); } return r; } catch (e) { if (!e.rede) delete T[k]; if (e.sessao) sair(true); B.aviso(e.message, 8000); return null; } finally { if (botao) { botao.disabled = false; botao.innerHTML = txt; } }
  }
  // Cobre a tela enquanto o servidor responde, para ninguém tocar duas vezes.
  const ESPERA = { naoEntregue: 'Salvando', rotaOrdem: 'Procurando o melhor caminho', levaEntregador: 'Procurando o caminho', rotaCriar: 'Criando a rota', rotaSenha: 'Gerando a senha', rotaEncerrar: 'Encerrando', entrar: 'Entrando', enviarPedido: 'Criando o orçamento', concluirOrc: 'Concluindo', virarPedido: 'Enviando o pedido', cancelar: 'Cancelando', aprovar: 'Aprovando o pedido', devolver: 'Devolvendo', pdf: 'Montando o PDF', buscarNota: 'Buscando a nota', conferirNota: 'Conferindo os dados', emitirNota: 'Emitindo. Não feche o app', mandarNota: 'Preparando a nota para enviar', nf: 'Salvando', pedirCadastro: 'Cadastrando', recusarCadastro: 'Recusando', estoqueTeste: 'Criando o estoque', verComo: 'Trocando', liberarPreco: 'Liberando o preço', precosOk: 'Atualizando os preços', salvarAjustes: 'Salvando', custoCarro: 'Salvando', notaTeste: 'Criando a nota', compraEnviar: 'Mandando para o Rodrigo', compraVoltar: 'Abrindo o pedido', compraFeita: 'Salvando', tabelaPdf: 'Montando a tabela', abrirDoc: 'Buscando o arquivo', mandarDoc: 'Buscando o arquivo', mandarTudo: 'Buscando os arquivos', mandarXml: 'Buscando o arquivo' };
  async function ocupar(texto, promessa) {
    ocupado = true; const e = document.createElement('div'); e.className = 'ocupado'; e.setAttribute('role', 'status'); e.innerHTML = `<div><i></i><b>${esc(texto)}</b><span>Aguarde, não precisa tocar de novo.</span></div>`;
    const t = setTimeout(() => document.body.append(e), 80); try { await promessa; } finally { clearTimeout(t); e.remove(); ocupado = false; }
  }
  // O celular só abre o WhatsApp logo depois de um toque. Se buscar o arquivo demorou, esta folha avisa que ele já está pronto e pede o toque que falta.
  function pronto_(fs) {
    const n = fs[0].name, [t, art] = fs.length > 1 ? ['Os arquivos estão prontos', 'os arquivos'] : /^Nota/.test(n) ? ['A nota está pronta', 'a nota'] : /^Orcamento/.test(n) ? ['O orçamento está pronto', 'o orçamento'] : /^Pedido/.test(n) ? ['O pedido está pronto', 'o pedido'] : /^Tabela/.test(n) ? ['A tabela está pronta', 'a tabela'] : ['O arquivo está pronto', 'o arquivo'], e = document.createElement('div');
    const sai = () => { e.remove(); removeEventListener('popstate', sai); removeEventListener('keydown', tecla); }, tecla = k => { if (k.key === 'Escape') sai(); };
    e.className = 'folha'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', t);
    e.innerHTML = `<div><div class="r"><h2 class="x">${t}</h2><button class="volta" aria-label="Fechar">${ic('x', 26)}</button></div><div class="fim"><p>Ainda não foi para o cliente. Toque abaixo e escolha a conversa no WhatsApp.</p><button class="b g">${ic('go')}Enviar ${art} agora</button></div></div>`;
    e.onclick = k => { const b = k.target.closest('button'); if (k.target === e || (b && b.classList.contains('volta'))) return sai(); if (b) { sai(); mandar(fs); } };
    addEventListener('popstate', sai); addEventListener('keydown', tecla); document.body.append(e); e.querySelector('.g').focus();
  }
  // Manda um ou mais arquivos pelo celular (WhatsApp, e-mail) ou baixa, no computador.
  async function mandar(f) {
    const fs = [].concat(f); if (navigator.canShare && navigator.canShare({ files: fs })) { try { await navigator.share({ files: fs }); } catch (e) { if (e.name === 'NotAllowedError') pronto_(fs); } }
    else fs.forEach(x => { const a = document.createElement('a'); a.href = URL.createObjectURL(x); a.download = x.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); });
  }
  async function copiar(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { /* sem permissão */ } a.remove(); return ok; }
  }
  // Preços que esperam o Rodrigo: o servidor olha as notas que chegaram no e-mail. No máximo uma vez a cada 10 minutos.
  let novos = [], novosEm = 0;
  async function verNovos(ja) {
    if (!gestao()) { novos = []; return; } if (!ja && Date.now() - novosEm < 6e5) return; novosEm = Date.now();
    try { novos = (await B.pedir('precosNovos', {}, undefined, 120000)).notas; if (!digitando()) desenhar(); } catch (e) { novosEm = 0; console.warn(e.message); }
  }
  function sair(venceu) { B.guarda('token', null); B.guarda('como', null); if (!venceu) { B.guarda('estado', null); B.guarda('eu', null); B.guarda('docs', null); docs = null; novos = []; novosEm = 0; vistos = null; base = E = eu = null; Fila.enviados = []; } R = {}; trocar('entrar'); desenhar(); }

  // ---------------------------------------------------------------- pedaços de tela
  const head = (t, v) => `<header class="h"><button class="volta" data-a="ir" data-v="${v || ''}" aria-label="Voltar">${ic('back', 26)}</button><h1>${esc(t)}</h1><img src="icons/emblema.png" alt=""></header>`;
  const tag = (c, t) => `<span class="t ${c}">${esc(t)}</span>`, al = (c, i, t, a, v) => a ? `<button class="al ${c}" data-a="${a}" data-v="${esc(v)}">${ic(i, 22)}<span class="x">${esc(t)}</span></button>` : `<div class="al ${c}">${ic(i, 22)}<span class="x">${esc(t)}</span></div>`;
  const bt = (c, t, a, v, i, d) => `<button class="b ${c}" data-a="${a}" data-v="${esc(v || '')}" ${d ? 'disabled' : ''}>${i ? ic(i) : ''}${esc(t)}</button>`;
  const item = (a, b, d, ac, v, pre) => `<${ac ? 'button' : 'div'} class="c" ${ac ? `data-a="${ac}" data-v="${esc(v)}"` : ''}><span class="r">${pre || ''}<span class="x"><b>${esc(a)}</b><br><span class="k">${esc(b)}</span></span>${d || ''}</span></${ac ? 'button' : 'div'}>`;
  const ck = on => `<span class="ck ${on ? 'on' : ''}">${ic('ok', 20)}</span>`, peso = x => `<b class="n">${kg(x)}</b>`, sec = t => `<h2 class="sec">${esc(t)}</h2>`, esp = t => `<div class="esp">${esc(t)}</div>`;
  const prazo = v => { const d = B.dias(v); return d < 0 ? tag('tr', 'Vencida') : tag(d <= 10 ? 'tr' : d <= 30 ? 'ta' : 'tv', d === 0 ? 'Vence hoje' : B.pl(d, 'dia', 'dias')); };
  const porVal = (a, b) => a.val.localeCompare(b.val) || a.prod.localeCompare(b.prod), livres = () => E.caixas.filter(c => c.sit === 'Estoque').sort(porVal);
  const nomeCli = c => c.apelido || c.fantasia || c.nome, soma = cs => B.r3(cs.reduce((s, c) => s + c.kg, 0)), sn = (a, v) => `<span class="sn"><button data-a="${a}" data-v="1" class="${v === true ? 'on' : ''}" aria-pressed="${v === true}">Sim</button><button data-a="${a}" data-v="0" class="${v === false ? 'on nao' : ''}" aria-pressed="${v === false}">Não</button></span>`;
  const itensPed = (cs, pr) => { const m = {}; cs.forEach(c => { const p = E.produtos.find(x => x.cod === c.codProd) || { preco: 0 }; m[c.codProd] = m[c.codProd] || { cod: c.codProd, nome: c.prod, preco: (pr || {})[c.codProd] || p.preco, tabela: p.preco, min: p.min, custo: p.custo, kg: 0, val: c.val }; m[c.codProd].kg = B.r3(m[c.codProd].kg + c.kg); if (c.val < m[c.codProd].val) m[c.codProd].val = c.val; }); return Object.values(m).map(i => ({ ...i, total: B.r2(i.kg * i.preco) })); };

  // ---------------------------------------------------------------- telas
  const V = {
    entrar() {
      if (!R.nomes) { R.nomes = B.guarda('nomes') || []; B.pedir('equipe').then(r => { R.nomes = r.nomes; B.guarda('nomes', r.nomes); desenhar(); }).catch(e => { if (!R.nomes.length) { R.falha = e.message; desenhar(); } }); }
      const lista = R.nomes.map(n => item(n, '', ic('go', 22), 'quem', n)).join('') || (R.falha ? al('ta', 'al', R.falha) + bt('s', 'Tentar de novo', 'recarregar') : esp('Abrindo'));
      return `<div class="capa"><img src="icons/logo.png" alt="Carnelo Distribuidora de Carnes"></div><main class="m">${!R.nome ? `<div class="big">Quem está usando?</div>${lista}` : `<div class="big">Olá, ${esc(R.nome)}</div>
        ${R.ativar ? `<label class="sec" for="cod">Código de ativação</label><input class="in" id="cod" data-r="codigo" autocapitalize="characters" autocomplete="off" value="${esc(R.codigo)}"><div class="k">Está na planilha, aba App Equipe.</div>` : ''}
        <label class="sec" for="pin">${R.ativar ? 'Crie um PIN de 6 números' : 'PIN de 6 números'}</label><input class="in" id="pin" data-r="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off">
        ${bt('p', 'Entrar', 'entrar')}<button class="link" data-a="ativar">${R.ativar ? 'Já tenho PIN' : 'Primeiro acesso ou esqueci o PIN'}</button><button class="link" data-a="quem" data-v="">Não sou eu</button>`}</main>`;
    },
    inicio() {
      const a = listaAvisos(), m = (i, t, v, w) => `<button class="${w || ''}" data-a="ir" data-v="${v}">${ic(i, 30)}<span>${t}</span></button>`;
      return `<div class="capa canto"><img src="icons/logo.png" alt="Carnelo Distribuidora de Carnes"><div class="oi"><b>Olá, ${esc(eu.nome)}</b><button class="link" data-a="sair">Trocar pessoa</button></div></div><main class="m casa">
        <nav class="menu">${m('orc', 'Orçamento', 'orcamento', 'w')}${m('lis', 'Pedir ao fornecedor', 'compra')}${m('cam', 'Receber carne', 'receber')}${m('car', 'Pedidos e entregas', 'entregas')}${m('cx', 'Estoque', 'estoque')}${m('tmp', 'Freezer', 'freezer')}${m('pasta', 'Documentos', 'docs')}${m('tag', 'Preços', 'precos')}</nav><section class="avisos" aria-label="Avisos"><h2>Avisos${a.length ? `<span class="qt">${a.length}</span>` : ''}</h2>${a.join('') || al('tc', 'ok', 'Nenhum aviso agora.')}<button class="link mais" data-a="ir" data-v="avisos" hidden></button></section></main>`;
    },
    avisos() { return head('Avisos') + `<main class="m">${listaAvisos().join('') || '<p class="k">Nenhum aviso agora.</p>'}</main>`; },
    // Pedido ao fornecedor: um só, aberto, montado aos poucos, já com o fornecedor de cada corte e o preço da última tabela. O Rodrigo confere e pode trocar.
    compra() {
      const c = compraDe(), it = c ? c.itens : [], dono = gestao(), env = c && c.sit === 'Enviado', preso = env && !dono, feitos = (E.compras || []).filter(x => x.sit === 'Pedido'), semF = it.filter(x => !x.forn);
      const info = x => { const p = naTab(x, x.forn).preco; return `<span class="r"><span class="x"><b>${esc(x.forn ? nomeForn(x) : nomeCorte(x))}</b><br><span class="k">${p ? rs(p) + ' o kg. ' : ''}${esc(x.cliente ? 'Para ' + x.cliente : 'Para o estoque')}${x.quem ? ', por ' + esc(x.quem) : ''}</span></span><b class="n">${qtdC(x)}</b></span>`; };
      const troca = x => x.forn ? tem(x).concat(tem(x).length ? [] : FORNS).filter(f => f !== x.forn).map(f => `<button class="link troca" data-a="fornC" data-v="${x.id}|${f}">Trocar para ${f}${naTab(x, f).preco ? ', ' + rs(naTab(x, f).preco) : ''}</button>`).join('') : `<div class="fil dois" role="group" aria-label="Fornecedor de ${esc(nomeCorte(x))}">${(tem(x).length ? tem(x) : FORNS).map(f => botaoF(x, f, 'fornC', x.id + '|' + f)).join('')}</div>`;
      const linha = x => preso ? `<div class="ln">${info(x)}</div>` : `<div class="ln"><button class="limpo" data-a="ir" data-v="compraitem/${x.id}">${info(x)}</button>${troca(x)}</div>`;
      const quadro = f => { const l = it.filter(x => x.forn === f); return !l.length ? '' : `<section class="et ${dono && !semF.length ? 'fazer' : 'espera'}"><h2>${ic('env', 22)}<span class="x">${f}</span><span class="qt">${l.length}</span></h2>${l.map(linha).join('')}<div class="ln">${somaC(l)}<div class="acoes" style="display:grid;gap:10px">${minimoC(f, l)}${dono ? bt('p', 'Copiar para o WhatsApp', 'copiarCompra', f, 'cop') + bt('s', R.certeza === f ? 'Toque de novo: já mandei' : 'Já pedi ao ' + f, 'compraFeita', f, 'ok') : ''}</div></div></section>`; };
      const mins = !dono ? '' : R.mins ? `<div class="c">${FORNS.map((f, i) => `<label class="sec" for="min${i}" style="margin-top:${i ? 14 : 0}px">Mínimo do ${f}</label><div class="r" style="gap:10px"><input class="in" id="min${i}" inputmode="numeric" autocomplete="off" style="flex:1;min-width:0" value="${numQ(R.mins[f].qtd)}"><span class="sn">${[['cx', 'Caixas'], ['kg', 'Quilos']].map(u => `<button data-a="unMin" data-v="${f}|${u[0]}" class="${R.mins[f].un === u[0] ? 'on' : ''}" aria-pressed="${R.mins[f].un === u[0]}">${u[1]}</button>`).join('')}</span></div>`).join('')}<div class="acoes" style="margin-top:14px">${bt('p', 'Salvar os mínimos', 'salvarMin', '', 'ok')}</div></div>` : `<button class="link" data-a="mudaMin">${ic('ed', 20)}Mudar o pedido mínimo</button>`;
      return head('Pedir ao fornecedor') + `<main class="m">${!it.length ? al('tc', 'lis', 'Nenhum corte no pedido. Vá colocando nos dias que precisar. Tudo fica salvo sozinho.') : `${env ? al(dono ? 'ta' : 'tv', dono ? 'al' : 'ok', dono ? 'Pedido terminado. Confira, copie e mande a cada fornecedor.' : 'Já está com o Rodrigo.') : ''}${preso ? '' : `<div class="r">${selo()}<span class="k">Aberto desde ${br(c.em)}</span></div>`}
        ${semF.length ? `<section class="et fazer"><h2>${ic('lis', 22)}<span class="x">Falta escolher o fornecedor</span><span class="qt">${semF.length}</span></h2>${semF.map(linha).join('')}</section>` : ''}${FORNS.map(quadro).join('')}
        ${dono && it.length > 1 ? `<div class="c"><b>Pedir tudo ao:</b><div class="fil dois">${FORNS.map(f => { const on = it.every(x => x.forn === f); return `<button data-a="tudoC" data-v="${f}" class="${on ? 'on' : ''}" aria-pressed="${on}">${f}</button>`; }).join('')}</div></div>` : ''}${datasC()}<p class="k">Os quilos são uma conta de 25 kg por caixa, ou o peso que está na tabela.</p>`}
        ${preso ? '' : bt('s', it.length ? 'Pôr mais um corte' : 'Pôr o primeiro corte', 'ir', 'compraitem', 'lis')}
        ${it.length ? `<label class="sec" for="recado">Recado para o fornecedor (se quiser)</label><textarea class="in" id="recado" data-r="recado" data-sal="1" ${preso ? 'disabled' : ''} placeholder="Exemplo: entregar na sexta de manhã">${esc(R.recado === undefined ? c.recado : R.recado)}</textarea>` : ''}${mins}
        ${feitos.length ? sec('Já pedidos') + feitos.map(x => `<div class="c"><b>${esc(x.forn)}, ${br(x.pedido)}</b><br><span class="k">${esc(textoItens(x.itens).join('; '))}</span>${dono ? `<div class="r duas"><button class="link" data-a="copiarCompra" data-v="${x.id}">${ic('cop', 20)}Copiar</button><button class="link" data-a="compraVoltar" data-v="${x.id}">${ic('ed', 20)}Reabrir</button></div>` : ''}</div>`).join('') : ''}</main>${!it.length || dono ? '' : `<footer class="ft col">${preso ? bt('s', 'Mudar o pedido', 'compraVoltar', c.id, 'ed') : '<p class="k">Só mande quando terminar. Até lá, pode sair do app e voltar outro dia.</p>' + bt('p', 'Terminei, mandar para o Rodrigo', 'compraEnviar', '', 'env')}</footer>`}`;
    },
    compraitem(id) {
      const c = compraDe(), velho = id && c && c.itens.find(x => x.id === id); if (id && !velho && !R.it) return trocar('compra');
      if (velho && !R.it) { R.it = { ...velho }; R.qtd = numQ(velho.qtd); R.cliente = velho.cliente; } const i = R.it;
      if (!i) {
        const q = B.sem(R.q), l = (E.cortes || []).map((x, n) => ({ ...x, n })).filter(x => !q || B.sem([x.nome, x.marca, x.sec].concat(Object.values(x.tab || {}).map(t => t.nome + ' ' + t.cod)).join(' ')).includes(q)); let s = '';
        return head('Qual corte?', 'compra') + `<main class="m"><div class="busca">${ic('bus')}<input class="in" data-r="q" data-vivo="1" id="q" autocomplete="off" placeholder="Buscar corte" value="${esc(R.q)}" aria-label="Buscar corte"></div><p class="k"><b>Toque no fornecedor para pôr no pedido.</b></p>${datasC()}${l.length ? `<div class="c linhas">${l.map(x => { const t = x.sec !== s ? `<div class="secao">${esc(x.sec)}</div>` : '', k = { corte: x.nome, marca: x.marca }; s = x.sec; return t + `<div class="esc"><b>${esc(x.nome)}</b>${x.esp ? ` ${tag('ta', 'Corte especial')}<br><span class="k">${esc(x.marca)}</span>` : ''}<div class="fil dois">${FORNS.filter(f => x.forns.includes(f)).map(f => botaoF(k, f, 'corteC', x.n + '|' + f)).join('')}</div></div>`; }).join('')}</div>` : '<p class="k">Nenhum corte com esse nome.</p>'}</main>`;
      }
      const un = i.un || 'cx', clis = [...new Set(E.clientes.map(nomeCli))].sort((a, b) => a.localeCompare(b)), fs = tem(i).length ? FORNS.filter(f => tem(i).includes(f)) : FORNS;
      return head('Quanto?', 'compra') + `<main class="m"><div class="r"><div class="big x">${esc(i.forn ? nomeForn(i) : nomeCorte(i))}</div>${selo()}</div><div class="fil dois" role="group" aria-label="Fornecedor" style="margin-top:0">${fs.map(f => botaoF(i, f, 'fornIt', f, i.forn === f)).join('')}</div>
        <div class="c" style="text-align:center"><div class="fil" style="justify-content:center">${[['cx', 'Caixas'], ['kg', 'Quilos']].map(x => `<button data-a="unC" data-v="${x[0]}" class="${un === x[0] ? 'on' : ''}" aria-pressed="${un === x[0]}">${x[1]}</button>`).join('')}</div><div class="temp"><button data-a="qtdC" data-v="-1" aria-label="Diminuir">−</button><input id="qtd" data-r="qtd" data-sal="1" inputmode="decimal" autocomplete="off" aria-label="Quantidade" placeholder="0" value="${esc(R.qtd)}"><button data-a="qtdC" data-v="1" aria-label="Aumentar">+</button></div></div>
        <div id="resC" style="display:grid;gap:10px">${resumoC()}</div>
        <label class="sec" for="cliente">Para qual cliente? (se quiser)</label><input class="in" id="cliente" data-r="cliente" data-sal="1" list="clis" autocomplete="off" placeholder="Em branco: para o estoque" value="${esc(R.cliente)}"><datalist id="clis">${clis.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
        <button class="link" data-a="tirarItemC">${ic('x', 20)}Tirar este corte do pedido</button></main><footer class="ft col">${bt('p', 'Pôr outro corte', 'trocar', 'compraitem', 'lis')}${bt('s', 'Ver o pedido', 'trocar', 'compra')}</footer>`;
    },
    estoque() {
      const q = B.sem(R.q), f = c => !q || B.sem([c.prod, c.marca, c.lote, c.num].join(' ')).includes(q), l = livres().filter(f), res = E.caixas.filter(c => ['Pedido', 'Reservado'].includes(c.sit)).filter(f).sort(porVal);
      const cli = c => (E.pedidos.find(p => p.id === c.pedido) || {}).cliente || '', an = E.antigos.filter(a => !q || B.sem(a.prod + ' ' + (a.marca || '')).includes(q));
      // Um quadro por corte e marca (fornecedor), o que vence antes em cima. A etiqueta de prazo fica no título, então aparece mesmo com o quadro fechado.
      const lado = (kgs, v) => `<span class="lado">${peso(kgs)}${prazo(v)}</span>`, quadros = (cs, linha, k, un) => { const m = new Map(), v1 = {}; cs.forEach(c => { const g = c.prod + '|' + (c.marca || ''); if (!m.has(g)) m.set(g, []); m.get(g).push(c); if (!v1[c.prod]) v1[c.prod] = c.val; }); return [...m.values()].sort((a, b) => v1[a[0].prod].localeCompare(v1[b[0].prod]) || a[0].prod.localeCompare(b[0].prod) || a[0].val.localeCompare(b[0].val)).map(xs => { const { prod, marca } = xs[0], id = k + prod + '|' + (marca || ''), ab = !!q || (R.ab || []).includes(id); return `<section class="et corte"><button class="cab" data-a="abreCorte" data-v="${esc(id)}" aria-expanded="${ab}"><span class="r"><span class="x"><b>${esc(prod)}</b>${marca ? `<br><b class="marca">${esc(marca)}</b>` : ''}<br><span class="k">${un ? 'Vence ' + br(xs[0].val) : B.pl(xs.length, 'caixa', 'caixas')}</span></span>${lado(soma(xs), xs[0].val)}<span class="seta ${ab ? 'on' : ''}">${ic('go', 20)}</span></span></button>${ab ? xs.map(c => `<div class="ln"><span class="r"><span class="x"><span class="k">${linha(c)}</span></span>${lado(c.kg, c.val)}</span></div>`).join('') : ''}</section>`; }).join(''); };
      return head('Estoque') + `<main class="m"><div class="busca">${ic('bus')}<input class="in" data-r="q" data-vivo="1" id="q" placeholder="Buscar corte ou lote" value="${esc(R.q)}" aria-label="Buscar corte ou lote"></div>
        <div><span class="big n">${kg(soma(l))}</span><div class="k">livres para vender, em ${B.pl(l.length, 'caixa', 'caixas')}</div></div>
        ${l.length && !q ? '<p class="k">Toque no corte para ver cada caixa.</p>' : ''}${quadros(l, c => 'Vence ' + br(c.val) + (c.lote ? '<br>Lote ' + esc(c.lote) : ''), 'l:') || (q ? '<p class="k">Nada encontrado.</p>' : '')}
        ${an.length ? sec('No freezer, ainda sem foto no app') + quadros(an.slice().sort(porVal), a => 'Vence ' + br(a.val), 'a:', 1) + `<button class="link" data-a="freezerCaixas">${ic('cam')}Fotografar essas caixas</button>` : ''}
        ${E.teste ? bt('s', l.length ? 'Pôr mais caixas de teste' : 'Criar estoque de teste', 'estoqueTeste', '', 'cx') : ''}
        ${res.length ? sec('Reservado para clientes') + quadros(res, c => esc(cli(c)) + '<br>Vence ' + br(c.val), 'r:') : ''}</main>`;
    },
    freezer() {
      const L = E.freezer.limite, t = B.num(R.temp), fora = !isNaN(t) && (t < L.min || t > L.max), u = E.freezer.ultima, h = B.hoje(); R.rot = R.rot || {};
      const lim = `${L.min} a ${L.max} °C`, rs2 = E.freezer.rotinas.filter(r => !/temperatura/i.test(r.nome)).sort((a, b) => (a.proxima || '0').localeCompare(b.proxima || '0'));
      const quando = r => (r.dias === 1 ? 'Todo dia' : r.dias === 7 ? 'Toda semana' : 'A cada ' + r.dias + ' dias') + (r.ultima === h ? ', feito hoje' : !r.ultima ? ', ainda sem registro' : r.proxima <= h ? (r.proxima < h ? ', atrasado' : ', vence hoje') : ', próximo ' + br(r.proxima));
      return head('Freezer') + `<main class="m"><div class="c" style="text-align:center"><label class="k" for="temp">Temperatura no termômetro</label><div class="temp"><button data-a="temp" data-v="-0.1" aria-label="Diminuir">−</button><input id="temp" data-r="temp" data-vivo="1" inputmode="text" autocomplete="off" placeholder="0,0" value="${esc(R.temp)}"><b class="big">°C</b><button data-a="temp" data-v="0.1" aria-label="Aumentar">+</button></div>${isNaN(t) ? tag('tc', 'Limite: ' + lim) : fora ? tag('tr', 'Fora do limite: ' + lim) : tag('tv', 'Dentro do limite: ' + lim)}</div>
        ${R.fotoT ? `<img class="foto" src="${R.fotoT.foto}" alt="Foto do termômetro">` : ''}${bt('s', R.fotoT ? 'Tirar outra foto' : 'Foto do termômetro', 'fotoTemp', '', 'cam')}${R.fotoT ? '' : '<p class="k">A foto sai com a data e a hora e fica guardada na planilha, na linha da medição.</p>'}
        ${fora ? `<label class="sec" for="feito">O que foi feito?</label><textarea class="in" id="feito" data-r="feito" placeholder="Exemplo: ajustei o botão e vou medir de novo em 1 hora">${esc(R.feito)}</textarea>` : ''}
        ${sec('Limpeza e conferência')}<p class="k">Toque no que você fez. Não precisa de foto.</p>${rs2.map(r => { const f = R.rot[r.nome]; return item(r.nome, f ? 'Feito agora. Toque para desmarcar.' : quando(r), '', 'rot', r.nome, ck(f || r.ultima === h)); }).join('')}
        ${u ? sec('Última medição') + `<div class="r"><span class="x k">${br(u.data)}, ${esc(u.hora)}, ${esc(u.quem)}</span><b class="n">${String(u.temp).replace('.', ',')} °C</b>${u.temp < L.min || u.temp > L.max ? tag('tr', 'Fora') : tag('tv', 'OK')}</div>` : ''}</main><footer class="ft">${bt('p', 'Salvar', 'salvarFreezer', '', 'ok')}</footer>`;
    },
    receber() {
      return head('Receber carne') + `<main class="m">${E.recebimentos.filter(r => !r.erro).map(r => item(r.tipo === 'Nota' ? 'Continuar a nota ' + r.nota : 'Continuar as caixas do freezer', B.pl(r.caixas.length, 'caixa fotografada', 'caixas fotografadas'), ic('go', 22), 'ir', 'rec/' + r.id)).join('')}
        <div class="big">Chegou carne nova?</div>${bt('p', 'Fotografar a nota', 'fotoNota', '', 'cam')}<p class="k">O app compara as caixas com a nota e guarda a foto dela.</p>
        ${R.lendo ? esp(R.lendo) : R.notas ? sec('Notas que chegaram no e-mail') + (R.notas.map((n, i) => item('Nota ' + n.nota, n.forn + ', ' + br(n.data) + (n.vol ? ', ' + B.pl(n.vol, 'caixa', 'caixas') : ''), n.feita ? tag('tc', 'Já lançada') : ic('go', 22), 'usarNota', i)).join('') || '<p class="k">Nenhuma nota nos últimos 45 dias.</p>') : `<button class="link" data-a="buscarNotas">${ic('bus')}Procurar a nota no e-mail</button>`}
        <button class="link" data-a="notaMao">${ic('ed')}Digitar a nota</button>${E.antigos.length ? `<button class="link" data-a="freezerCaixas">${ic('cx')}Caixas que já estão no freezer</button>` : ''}</main>`;
    },
    nota() {
      const n = R.n; if (!n) return trocar('receber');
      const op = c => `<option value="">Escolher corte</option>` + E.produtos.map(p => `<option value="${p.cod}" ${p.cod === c ? 'selected' : ''}>${esc(p.nome)}</option>`).join('');
      return head('Confira a nota', 'receber') + `<main class="m">${R.foto ? `<img class="foto" src="${R.foto}" alt="Foto da nota">` : ''}${n.feita ? al('tr', 'al', JA) : ''}${n.origem === 'XML' ? al('tv', 'ok', 'Achei o arquivo da nota no e-mail. Os números abaixo são exatos.' + (n.por === 'número' ? ' Confira só se o número é o da sua nota.' : '')) : al('ta', 'al', R.falha || 'Compare com a nota de papel e corrija o que estiver diferente.')}${R.foto && n.origem === 'Foto' ? bt('s', 'Tirar outra foto', 'fotoNota', '', 'cam') : ''}${(R.notas || []).length ? sec('É uma destas? Toque para usar') + R.notas.map((x, i) => item('Nota ' + x.nota, x.forn + ', ' + br(x.data) + (x.vol ? ', ' + B.pl(x.vol, 'caixa', 'caixas') : ''), x.feita ? tag('tc', 'Já lançada') : ic('go', 22), 'usarNota', i)).join('') + sec('Se não for, digite') : ''}
        <div class="c linhas">${[['forn', 'Fornecedor', 'text'], ['nota', 'Número', 'numeric'], ['vol', 'Caixas', 'numeric']].map(c => `<label class="r"><span>${c[1]}</span><input data-n="${c[0]}" inputmode="${c[2]}" value="${esc(n[c[0]] || '')}"></label>`).join('')}</div>
        ${sec('Itens da nota')}${n.origem === 'XML' ? n.itens.map(i => item(i.nome, i.vals.map(v => 'Vence ' + br(v.val)).join(', ') || 'Sem validade na nota', peso(i.kg))).join('') : n.itens.map((i, k) => `<div class="c linhas"><label class="r"><span>Corte</span><select data-i="${k}" data-c="cod">${op(i.cod)}</select></label><label class="r"><span>Peso (kg)</span><input data-i="${k}" data-c="kg" inputmode="decimal" value="${esc(i.kg)}"></label><button class="link" data-a="tirarItem" data-v="${k}">Tirar este item</button></div>`).join('') + `<button class="link" data-a="maisItem">+ Mais um item</button>`}</main><footer class="ft">${bt('g', 'OK, fotografar as caixas', 'abrirNota', '', 'ok', n.feita)}</footer>`;
    },
    rec(id) {
      const r = E.recebimentos.find(x => x.id === id); if (!r) return trocar('receber');
      if (r.erro) return head(r.tipo === 'Nota' ? 'Nota ' + r.nota : 'Caixas do freezer', 'receber') + `<main class="m">${al('tr', 'al', r.erro)}<p class="k">Este recebimento não foi aberto. Apague o registro para começar de novo.</p>${bt('s', 'Ver o registro', 'ir', 'fila')}</main>`;
      const m = {}; r.caixas.forEach(c => { m[c.codProd] = B.r3((m[c.codProd] || 0) + c.kg); });
      const linhas = r.itens.map(i => { const p = prodDoItem(i), tem = p ? m[p.cod] || 0 : 0, dif = B.r3(tem - i.kg); if (p) delete m[p.cod]; return { nome: p ? p.nome : i.nome, kgNota: i.kg, tem, dif, ok: !i.kg || Math.abs(dif) <= 0.0205 }; });
      const fora = r.itens.length ? Object.keys(m).map(k => (E.produtos.find(p => p.cod === k) || {}).nome) : [], falta = r.vol ? r.vol - r.caixas.length : 0, tudo = linhas.every(l => l.ok) && !fora.length && !falta;
      return head(r.tipo === 'Nota' ? 'Nota ' + r.nota : 'Caixas do freezer', 'receber') + `<main class="m"><div class="r"><div class="x"><b>${esc(r.tipo === 'Nota' ? r.forn : 'Caixas que já estavam aqui')}</b><br><span class="k">${r.caixas.length}${r.vol ? ' de ' + r.vol : ''} ${r.caixas.length === 1 && !r.vol ? 'caixa fotografada' : 'caixas fotografadas'}</span></div>${r.tipo === 'Nota' && r.caixas.length ? (falta > 0 ? tag('tr', (falta === 1 ? 'Falta 1 caixa' : 'Faltam ' + falta + ' caixas')) : tudo ? tag('tv', 'Tudo certo') : tag('ta', 'Confira')) : ''}</div>
        ${linhas.map(l => `<div class="c ${!l.ok && r.caixas.length ? 'foco' : ''}"><div class="r">${l.ok && l.kgNota ? ck(1) : `<span style="color:var(--v)">${ic('al', 30)}</span>`}<div class="x"><b>${esc(l.nome)}</b><br><span class="k">${l.kgNota ? 'Nota: ' + kg(l.kgNota) : 'Nota sem peso'}</span></div>${peso(l.tem)}</div>${!l.ok && r.caixas.length ? `<div style="color:#8a0c14;font-weight:700;margin-top:8px">${l.dif < 0 ? 'Faltam ' : 'Sobram '}${kg(Math.abs(l.dif))}</div>` : ''}</div>`).join('')}
        ${fora.map(n => al('ta', 'al', n + ' não está na nota.')).join('')}
        ${r.caixas.length ? sec('Caixas') + r.caixas.map(c => item(c.prod + (c.erro ? ' (não aceita)' : ''), c.erro || 'Vence ' + br(c.val) + (c.lote ? ', lote ' + c.lote : ''), peso(c.kg) + (c.sit === 'Recebendo' ? `<span style="color:var(--k)">${ic('x', 20)}</span>` : ''), c.sit === 'Recebendo' ? 'tirarCaixa' : '', c.id)).join('') : ''}
        ${r.tipo === 'Nota' && r.caixas.length ? sec('Na chegada') + `<div class="c linhas"><label class="r"><span style="width:auto;flex:1;color:inherit;font-size:16px">Temperatura da carne (°C)</span><input data-r="temp" inputmode="text" style="flex:none;width:92px" value="${esc(R.temp)}"></label><div class="r"><span class="x">Embalagens inteiras?</span>${sn('emb', R.emb)}</div></div>` : ''}</main>
        <footer class="ft col">${bt(tudo && r.caixas.length ? 's' : 'p', r.caixas.length ? 'Fotografar mais caixas' : 'Fotografar as caixas', 'fotoCaixa', id, 'cam')}${r.caixas.length ? bt(tudo || r.tipo !== 'Nota' ? 'g' : 's', tudo || r.tipo !== 'Nota' ? 'Fechar recebimento' : 'Fechar assim e avisar o Rodrigo', 'fecharRec', id, 'ok') : ''}</footer>`;
    },
    caixa(id) {
      const r = E.recebimentos.find(x => x.id === id), cs = R.cs; if (!r) return trocar('receber'); if (!R.foto) return trocar('rec/' + id);
      if (!cs) return head(R.fotos.length > 1 ? 'Lendo as fotos' : 'Lendo a foto', 'rec/' + id) + `<main class="m"><img class="foto" src="${R.foto}" alt="Foto das etiquetas">${esp(R.fotos.length > 1 ? `Foto ${Math.min(R.lidas + 1, R.fotos.length)} de ${R.fotos.length}. ${R.achou ? 'Achei ' + B.pl(R.achou, 'etiqueta', 'etiquetas') : 'Procurando as etiquetas'}` : R.achou ? 'Achei ' + R.achou + ' etiquetas. Lendo todas' : 'Procurando as etiquetas')}</main>`;
      const varias = cs.length > 1, novas = cs.filter(c => !c.ja).length;
      return head(varias ? 'Confira ' + (novas > 1 ? 'as ' + novas + ' caixas' : 'as caixas') : 'Confira a caixa ' + (r.caixas.length + 1) + (r.vol ? ' de ' + r.vol : ''), 'rec/' + id) + `<main class="m">${varias ? `<p class="k">Achei ${B.pl(cs.length - R.vazias, 'etiqueta', 'etiquetas')} ${R.fotos.length > 1 ? 'nas ' + R.fotos.length + ' fotos' : 'nesta foto'}. Faltou alguma? Fotografe mais: estas ficam na lista.</p>` : ''}${R.vazias ? al('ta', 'al', `Em ${B.pl(R.vazias, 'foto', 'fotos')} não achei etiqueta. Veja abaixo e tire de novo mais perto.`) : ''}${cs.map((c, i) => varias && c.ja ? '' : ficha(c, i, varias)).join('')}${varias && novas < cs.length ? al('tc', 'ok', (cs.length - novas > 1 ? 'Já estavam fotografadas e não vou contar de novo: nº ' : 'Já estava fotografada e não vou contar de novo: nº ') + cs.filter(c => c.ja).map(c => c.num).join(', ') + '.') : ''}
        ${novas ? `<button class="link" data-a="fotoCaixa" data-v="${id}">${ic('cam')}Fotografar mais caixas</button>` : ''}</main>
        <footer class="ft">${varias || cs[0].editar || cs[0].ja ? '' : bt('s', 'Editar', 'editarCaixa', 0, 'ed')}${novas ? bt('g', novas > 1 ? 'OK, guardar ' + novas + ' caixas' : 'OK', 'okCaixa', id, 'ok') : bt('p', 'Fotografar outras caixas', 'fotoCaixa', id, 'cam')}</footer>`;
    },
    orcamento() {
      const q = B.sem(R.q), dig = String(R.q || '').replace(/\D/g, ''), cs = E.clientes, ult = [...new Set(E.pedidos.slice().reverse().map(p => p.codCli))].map(c => cs.find(x => x.cod === c)).filter(Boolean).slice(0, 5);
      const ach = q ? cs.filter(c => B.sem([c.apelido, c.fantasia, c.nome].join(' ')).includes(q) || (dig.length >= 3 && (c.fones.replace(/\D/g, '').includes(dig) || c.doc.includes(dig)))) : [], ln = c => item(nomeCli(c), nomeCli(c) === c.nome ? c.fones : c.nome, ic('go', 22), 'cliente', c.cod);
      return head('Novo orçamento') + `<main class="m"><label class="sec" for="q">Para qual cliente?</label><div class="busca">${ic('bus')}<input class="in" id="q" data-r="q" data-vivo="1" autocomplete="off" placeholder="Apelido, nome ou telefone" value="${esc(R.q)}"></div>
        ${q ? ach.map(ln).join('') || '<p class="k">Nenhum cliente encontrado.</p>' : (ult.length ? sec('Últimos clientes') + ult.map(ln).join('') : '') + sec('Todos') + cs.filter(c => !ult.includes(c)).sort((a, b) => nomeCli(a).localeCompare(nomeCli(b))).map(ln).join('')}</main><footer class="ft">${bt('s', 'Cliente novo', 'ir', 'clientenovo')}</footer>`;
    },
    clientenovo(id) {
      const reg = id && CAD().find(c => c.id === id), dono = gestao(); if (id && (!reg || !dono)) return trocar('');
      if (!R.f) R.f = { ...{ doc: '', nome: '', fantasia: '', contato: '', fone: '', email: '', cep: '', rua: '', num: '', compl: '', bairro: '', cidade: '' }, ...(reg ? { ...reg.ficha, outra: !!(reg.ficha.e_rua || reg.ficha.e_cep) } : {}) };
      const f = R.f, ln = l => `<div class="c linhas">${l.map(c => `<label class="r"><span>${c[1]}</span><input data-f="${c[0]}" id="f_${c[0]}" inputmode="${c[2] || 'text'}" autocomplete="off" maxlength="${c[0] === 'email' ? 100 : 60}" value="${esc(f[c[0]] || '')}"></label>`).join('')}</div>`;
      const fim = p => [[p + 'cep', 'CEP', 'numeric'], [p + 'rua', 'Rua'], [p + 'num', 'Número'], [p + 'compl', 'Complem.'], [p + 'bairro', 'Bairro'], [p + 'cidade', 'Cidade']];
      return head(id ? 'Conferir cliente novo' : 'Cliente novo', id ? '' : 'orcamento') + `<main class="m">${R.lendo ? esp(R.lendo) : id ? `<p class="k">${esc(reg.quem)} pediu em ${br(reg.em)}, ${esc(reg.em.slice(11))}. Confira e toque no botão para cadastrar.</p>` : `${bt('s', 'Foto ou print com os dados', 'fotoCliente', '', 'cam')}
        <label class="sec" for="texto">Ou cole aqui tudo o que o cliente mandou</label><textarea class="in" id="texto" data-r="texto" rows="4" placeholder="Nome, CNPJ ou CPF, telefone, endereço, em qualquer ordem">${esc(R.texto || '')}</textarea>${bt('s', 'Preencher com o texto', 'lerTexto', '', 'ed')}`}
        ${R.lido ? al('tv', 'ok', 'Preenchi o que encontrei. Confira antes de seguir.') : ''}${(R.avisos || []).map(t => al('ta', 'al', t)).join('')}${R.ja && !id ? bt('p', 'Fazer orçamento para ele', 'usarCliente', R.ja, 'orc') : ''}
        <h2 class="sec" id="ficha" style="scroll-margin-top:110px">Dados do cliente</h2>${ln([['doc', 'CNPJ/CPF']])}${bt('s', 'Completar pelo CNPJ', 'buscarCnpj', '', 'bus')}${ln([['nome', 'Nome'], ['fantasia', 'Fantasia'], ['contato', 'Contato'], ['fone', 'Telefone', 'tel'], ['email', 'E-mail', 'email'], ['ie', 'Insc. estadual', 'numeric']])}<p class="k">Se a empresa tem inscrição estadual, preencha. Sem ela a Sefaz recusa a nota.</p>
        ${sec('Endereço da nota fiscal')}${ln(fim(''))}
        ${f.outra ? sec('Endereço da entrega') + ln(fim('e_').concat([['e_ref', 'Procurar'], ['e_fone', 'Telefone', 'tel']])) + `<button class="link" data-a="mesmaEntrega">${ic('x', 20)}Entregar no mesmo endereço</button>` : `<button class="link" data-a="outraEntrega">${ic('map', 20)}Entregar em outro endereço</button>`}</main>
        <footer class="ft col">${bt(dono ? 'g' : 'p', dono ? (E.teste ? 'OK, cadastrar (teste)' : 'OK, cadastrar no e-Gestor') : 'Mandar para o Rodrigo', 'pedirCadastro', id || '', dono ? 'ok' : 'go', R.lendo)}${id && reg.sit !== 'Enviando' ? bt('s', 'Recusar', 'recusarCadastro', id) : ''}</footer>`;
    },
    pedido(id) {
      const velho = E.pedidos.find(p => p.id === id); if (id && !velho) return trocar('');
      if (velho && !['Devolvido', 'Orçado', 'Preço'].includes(velho.sit)) return trocar('pronto/' + id); if (velho && !R.sel) { R.cli = velho.codCli; R.sel = velho.caixas.map(c => c.id); R.pag = velho.pag; R.venc = velho.venc; R.frete = velho.frete ? String(velho.frete).replace('.', ',') : ''; Object.keys(velho.precos || {}).forEach(k => { const t = (E.produtos.find(x => x.cod === k) || {}).preco; if (Math.abs(t - velho.precos[k]) > 0.004) (R.pr = R.pr || {})[k] = velho.precos[k].toFixed(2).replace('.', ','); }); } R.pag = R.pag || 'Boleto'; if (!R.cli) return trocar('orcamento'); R.sel = R.sel || []; const freteDentro = R.sel.some(i => { const c = E.caixas.find(x => x.id === i); return c && (E.produtos.find(p => p.cod === c.codProd) || {}).fi; }); if (freteDentro) R.frete = '';
      const cli = E.clientes.find(c => c.cod === R.cli) || { nome: velho && velho.cliente, apelido: '' }, disp = livres().concat(velho ? velho.caixas : []).sort(porVal); R.sel = R.sel.filter(i => disp.some(c => c.id === i));
      const sel = R.sel.map(i => disp.find(c => c.id === i)), cx = disp.filter(c => c.codProd === R.prod), it = itensPed(sel, meusPrecos()), total = B.r2(it.reduce((s, i) => s + i.total, 0) + (B.num(R.frete) || 0));
      return head(nomeCli(cli), velho ? '' : 'orcamento') + `<main class="m">${velho && velho.motivo ? al('ta', 'al', 'Devolvido: ' + velho.motivo) : ''}
        ${R.ap !== undefined ? `<label class="sec" for="ap">Apelido para achar rápido</label><input class="in" id="ap" data-r="ap" value="${esc(R.ap)}">${bt('s', 'Salvar apelido', 'salvarApelido')}` : `<button class="link" data-a="apelido">${ic('ed', 20)}${cli.apelido ? 'Mudar apelido' : 'Dar um apelido'}</button>`}
        ${sel.length ? sec('Itens do pedido') + sel.map(c => item(c.prod, (c.marca ? c.marca + ', vence ' : 'Vence ') + br(c.val) + ', ' + rs((it.find(i => i.cod === c.codProd) || {}).preco) + ' o kg', peso(c.kg) + `<span style="color:var(--k)">${ic('x', 20)}</span>`, 'marcar', c.id)).join('') : ''}
        <label class="sec" for="prod">${sel.length ? 'Mais um corte' : 'Qual corte?'}</label><span class="sel"><select class="in" id="prod" data-a="prod"><option value="">Escolher corte</option>${E.produtos.map(p => { const n = disp.filter(c => c.codProd === p.cod).length; return `<option value="${p.cod}" ${n ? '' : 'disabled'} ${p.cod === R.prod ? 'selected' : ''}>${esc(p.nome)} (${n ? B.pl(n, 'caixa', 'caixas') : 'sem estoque'})</option>`; }).join('')}</select></span>
        ${cx.length ? sec('Quais caixas?') + cx.map((c, i) => item(kg(c.kg), (c.marca ? c.marca + ', vence ' : 'Vence ') + br(c.val), i === 0 && cx.length > 1 ? tag('tv', 'Sai primeiro') : '', 'marcar', c.id, ck(R.sel.includes(c.id)))).join('') : ''}
        ${!disp.length ? al('ta', 'cx', 'Nenhuma caixa livre no app. ' + (E.teste ? 'Crie um estoque de mentira para testar.' : 'Fotografe as caixas em Receber carne.')) + (E.teste ? bt('s', 'Criar estoque de teste', 'estoqueTeste', '', 'cx') : '') : ''}<div class="r" style="margin-top:8px"><span class="x">Total: ${B.pl(sel.length, 'caixa', 'caixas')}</span><b class="n big">${kg(soma(sel))}</b></div>${sel.length ? sec('Preço por kg') + it.map(i => `<div class="c"><label class="r"><span class="x"><b>${esc(i.nome)}</b><br><span class="k">Tabela ${rs(i.tabela)}</span></span><input class="in preco" id="pr${i.cod}" data-pr="${i.cod}" inputmode="decimal" autocomplete="off" aria-label="Preço por kg de ${esc(i.nome)}" value="${esc((R.pr || {})[i.cod] === undefined ? i.tabela.toFixed(2).replace('.', ',') : R.pr[i.cod])}"></label>${i.preco < i.min - 0.004 ? `<div class="k aviso-preco">${gestao() ? 'Abaixo do limite de ' + rs(i.min) + '.' : 'Abaixo do limite. O Rodrigo precisa liberar.'}</div>` : ''}</div>`).join('') + `<div class="c linhas"><label class="r"><span>Pagamento</span><select data-r="pag">${['Boleto', 'Pix', 'Dinheiro'].map(x => `<option ${x === R.pag ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label class="r"><span>Vencimento</span><input type="date" data-r="venc" min="${B.hoje()}" value="${esc(R.venc)}"></label>${freteDentro ? '<div class="r"><span class="x k">Frete</span><b>Incluso no preço</b></div>' : `<label class="r"><span>Frete (R$)</span><input inputmode="decimal" data-r="frete" data-vivo="1" id="frete" placeholder="Sem frete" value="${esc(R.frete)}"></label>`}</div><div class="r"><span class="x">Valor</span><b class="n big" id="total">${rs(total)}</b></div>` : ''}</main>
        <footer class="ft ${velho ? 'col' : ''}">${bt('p', !gestao() && it.some(i => i.preco < i.min - 0.004) ? 'Pedir o OK do Rodrigo' : velho && velho.orc ? 'Refazer o orçamento' : 'Criar orçamento', 'enviarPedido', id || '', 'go', !sel.length)}${velho ? bt('s', velho.orc ? 'Cliente desistiu' : 'Cancelar', 'cancelar', id) : ''}</footer>`;
    },
    aprovar(id) {
      const p = E.pedidos.find(x => x.id === id); if (!p || !gestao()) return trocar(''); if (!['Aguardando', 'Aprovando'].includes(p.sit)) return trocar('pronto/' + id); const meio = p.sit === 'Aprovando';
      return head('Aprovar pedido') + `<main class="m"><div><span class="big">${esc(p.cliente)}</span><div class="k">Orçamento ${esc(p.orc)}, montado por ${esc(p.quem)} em ${br(p.em)}, ${esc(p.em.slice(11))}</div></div>
        ${meio ? al('ta', 'al', 'A resposta do e-Gestor não chegou. Toque em Concluir para terminar.') : al('tv', 'ok', 'O cliente fechou este orçamento.')}${itensOrc(p)}
        ${al('tc', 'orc', E.teste ? 'Modo teste: ao aprovar, nada vai para o e-Gestor.' : 'Ao aprovar, a venda e a conta a receber entram no e-Gestor e o pedido vai para a separação.')}${R.dev ? `<label class="sec" for="mot">Por que está devolvendo?</label><textarea class="in" id="mot" data-r="motivo">${esc(R.motivo)}</textarea>` : ''}</main>
        <footer class="ft">${meio ? '' : bt('s', 'Devolver', 'devolver', id)}${R.dev ? '' : bt('g', meio ? 'Concluir' : 'Aprovar', 'aprovar', id, 'ok')}</footer>`;
    },
    pronto(id) {
      const p = E.pedidos.find(x => x.id === id), dono = gestao(); if (!p) return trocar(''); if (dono && ['Aguardando', 'Aprovando'].includes(p.sit)) return trocar('aprovar/' + id); if (p.sit === 'Devolvido') return trocar('pedido/' + id);
      if (p.sit === 'Enviando') return head(p.cliente) + `<main class="m">${al('tr', 'al', 'A resposta do e-Gestor não chegou. Ao tocar em Concluir, o app procura o orçamento antes de criar outro.')}</main><footer class="ft">${bt('g', 'Concluir', 'concluirOrc', id, 'ok')}</footer>`;
      if (p.sit === 'Preço') return head(dono ? 'Liberar preço' : 'Orçamento', 'entregas') + `<main class="m"><div><span class="big">${esc(p.cliente)}</span><div class="k">Montado por ${esc(p.quem)} em ${br(p.em)}, ${esc(p.em.slice(11))}</div></div>${al('ta', 'tag', dono ? 'O preço pedido está abaixo do limite.' : 'Esperando o Rodrigo liberar o preço. O orçamento só é criado depois.')}
        ${itensPed(p.caixas, p.precos).map(i => `<div class="c ${i.preco < i.min - 0.004 ? 'foco' : ''}"><div class="r"><b class="x">${esc(i.nome)}</b><b class="n" style="font-size:19px">${rs(i.preco)}</b></div><div class="k">Tabela ${rs(i.tabela)}, ${kg(i.kg)}</div>${dono && i.custo ? `<div class="k">Custo ${rs(i.custo)}, ganho de ${(((i.preco - (p.fretes[i.cod] || 0)) / i.custo - 1) * 100).toFixed(1).replace('.', ',')}%${p.fretes[i.cod] ? ', fora o frete de ' + rs(p.fretes[i.cod]) : ''}</div>` : ''}</div>`).join('')}<div class="r"><span class="x">Total${p.frete ? ' com frete de ' + rs(p.frete) : ''}</span><b class="big n">${rs(p.total)}</b></div><div class="k">${esc(p.pag)}, vencimento ${br(p.venc)}</div>
        ${R.dev ? `<label class="sec" for="mot">Por que está devolvendo?</label><textarea class="in" id="mot" data-r="motivo">${esc(R.motivo)}</textarea>` : ''}${dono ? '' : `<div class="r"><button class="link x" data-a="ir" data-v="pedido/${id}">${ic('ed', 20)}Mudar</button><button class="link" data-a="cancelar" data-v="${id}">${ic('x', 20)}Desistir</button></div>`}</main>${dono ? `<footer class="ft">${bt('s', 'Devolver', 'devolver', id)}${R.dev ? '' : bt('g', 'Liberar', 'liberarPreco', id, 'ok')}</footer>` : ''}`;
      const orcado = p.sit === 'Orçado', fechado = ['Aprovado', 'Separado', 'Saiu', 'Entregue'].includes(p.sit), comBol = p.pag === 'Boleto', oque = comBol ? 'nota e boleto' : 'nota', nota = !fechado ? '' : sec(comBol ? 'Nota fiscal e boleto' : 'Nota fiscal')
        + (p.nf ? al('tv', 'ok', `${E.teste ? 'Nota de exemplo criada' : 'Nota emitida'}. O pedido pode sair.`) + (p.semBol ? al('tr', 'al', 'O boleto ainda não saiu.') + (E.emite ? bt('p', 'Emitir o boleto', 'conferirNota', id, 'orc') : '') : '') + '<p class="k"><b>Passo 2 de 2: enviar.</b> O botão abre o WhatsApp para você escolher o cliente. O app não manda nada sozinho.</p>' + bt(p.semBol ? 's' : 'p', !E.teste && comBol && !p.semBol ? 'Mandar nota e boleto' : 'Mandar a nota para o cliente', 'mandarNota', id, 'go')
          : !dono ? al('tc', 'orc', 'O Rodrigo emite a nota. O pedido só sai depois dela.')
          : E.emite ? `<p class="k"><b>Passo 1 de 2: emitir.</b> Primeiro você confere tudo em uma tela. ${E.teste ? 'Modo teste: sai só uma nota de exemplo, sem valor.' : 'Nada vai para o cliente ainda.'}</p>` + bt('p', 'Emitir ' + oque, 'conferirNota', id, 'orc') + (E.teste ? '' : `<button class="link" data-a="buscarNota" data-v="${id}">${ic('bus', 20)}Já emiti no e-Gestor, buscar</button>`)
          : `<p class="k"><b>Passo 1 de 2: emitir a nota.</b> Emita a nota no e-Gestor, na venda ${esc(p.orc)}. Depois toque aqui e o app traz o PDF dela. O pedido só sai com a nota. Nada vai para o cliente ainda.</p>` + bt('p', 'Buscar a nota no e-Gestor', 'buscarNota', id, 'orc'))
        + (dono && !p.nf && R.semNota ? `<button class="link" data-a="nf" data-v="${id}">${ic('ok', 20)}Já emiti, liberar sem o PDF</button>` : '');
      return head((fechado ? 'Pedido ' : 'Orçamento ') + p.orc, 'entregas') + `<main class="m"><div><span class="big">${esc(p.cliente)}</span><div class="k">${B.pl(p.caixas.length, 'caixa', 'caixas')}, ${kg(p.kg)}</div></div>${R.resp ? al('tv topo', 'ok', R.resp[0].toUpperCase() + R.resp.slice(1)) : ''}${R.avisoOrc ? al('tr', 'al', R.avisoOrc) : orcado ? al('tv', 'ok', E.teste ? 'Orçamento de teste pronto. Nada foi criado no e-Gestor.' : 'Orçamento gravado no e-Gestor. As caixas estão guardadas para ele.') : fechado ? al('tv', 'ok', E.teste ? 'Pedido aprovado. No teste a venda é de mentira: nada mudou no e-Gestor.' : 'Pedido aprovado. A venda ' + p.orc + ' está no e-Gestor, com a conta a receber.') : al('ta', 'orc', 'Esperando o Rodrigo aprovar o pedido.')}
        ${itensOrc(p)}${bt(orcado ? 'p' : 's', fechado ? 'Mandar o pedido (PDF)' : 'Mandar o orçamento (PDF)', 'pdf', id, 'orc')}${orcado ? `<div class="r"><button class="link x" data-a="ir" data-v="pedido/${id}">${ic('ed', 20)}Mudar</button><button class="link" data-a="cancelar" data-v="${id}">${ic('x', 20)}Cliente desistiu</button></div>` : ''}${nota}</main>${orcado ? `<footer class="ft">${bt('g', 'Cliente fechou: virar pedido', 'virarPedido', id, 'ok')}</footer>` : p.sit === 'Aprovado' ? `<footer class="ft">${bt('p', 'Separar', 'ir', 'separar/' + id, 'cx')}</footer>` : p.sit === 'Separado' && p.nf ? `<footer class="ft">${rotaDe(id) ? bt('s', 'Ver a rota', 'ir', 'rota/' + rotaDe(id).id, 'map') : bt('p', 'Entregar', 'ir', 'entregar/' + id, 'car')}</footer>` : ''}`;
    },
    // Última conferência antes da nota: o que está aqui é o que vai para a Sefaz e para o banco.
    emitir(id) {
      const p = E.pedidos.find(x => x.id === id), c = R.nc; if (!p || !c || !gestao()) return trocar(p ? 'pronto/' + id : 'entregas');
      const bol = c.pag === 'Boleto', tudo = c.nota && (!bol || c.boleto), oque = c.nota ? 'o boleto' : bol ? 'nota e boleto' : 'a nota', ln = (k, v) => `<div class="r"><span class="k x">${k}</span><b class="n" style="text-align:right">${esc(v)}</b></div>`, para = !E.teste && c.probs.length;
      return head('Conferir e emitir', 'pronto/' + id) + `<main class="m">${E.teste ? al('ta', 'al', 'Modo teste: sai uma nota de exemplo, sem valor. Nenhum boleto é criado.') : c.nota ? al('tv', 'ok', 'A nota ' + c.nota + ' já está autorizada. ' + (tudo ? 'Toque em Concluir para seguir.' : 'Falta só o boleto.')) : al('ta', 'al', 'Nota emitida não se apaga, só se cancela. Confira antes.')}${c.probs.map(t => al('tr', 'al', t)).join('')}${c.avisos.map(t => al('ta', 'al', t)).join('')}
        ${sec('Cliente')}<div class="c"><b>${esc(c.cli.nome)}</b><div class="k">${esc(c.cli.doc)}${c.cli.ie ? ', inscrição estadual ' + esc(c.cli.ie) : ''}</div><div class="k">${esc(c.cli.end)}, ${esc(c.cli.cid)}</div></div>
        ${sec('Itens')}${c.itens.map(i => `<div class="c"><div class="r"><b class="x">${esc(i.nome)}</b><b class="n">${rs(i.total)}</b></div><div class="k n">${kg(i.kg)} x ${rs(i.preco)}</div></div>`).join('')}
        <div class="r"><span class="x">Total${c.frete ? ' com frete de ' + rs(c.frete) : ''}</span><b class="big n">${rs(c.total)}</b></div>
        ${sec(bol ? 'Boleto' : 'Pagamento')}<div class="c">${bol ? ln('Vencimento', br(c.venc)) + ln('Valor', rs(c.total)) : ln(esc(c.pag), rs(c.total))}</div></main>
        <footer class="ft">${para ? bt('s', 'Conferir de novo', 'conferirNota', id) : bt('g', E.teste ? 'Criar nota de exemplo' : tudo ? 'Concluir' : 'Emitir ' + oque, 'emitirNota', id, 'ok')}</footer>`;
    },
    entregas() {
      const P = E.pedidos.slice().reverse(), g = s => P.filter(p => s.includes(p.sit)), info = p => (p.orc ? 'Nº ' + p.orc + ', ' : '') + B.pl(p.caixas.length, 'caixa', 'caixas') + ', ' + kg(p.kg), comVal = p => info(p) + ', ' + rs(p.total), dono = gestao();
      // Cada etapa é um quadro com título próprio: vermelho = tem algo para fazer; cinza = esperando alguém; verde = terminado.
      // O que pede ação já vem aberto; o resto fica recolhido e abre com um toque.
      // Dentro de cada quadro, um separador por dia, do mais novo para o mais antigo: dia da entrega, da saída ou de quando o pedido foi feito.
      const diaDe = p => ((p.sit === 'Entregue' ? p.entregue : p.sit === 'Saiu' ? p.saiu : '') || p.em || '').slice(0, 10), nomeDia = d => !d ? 'Sem data' : d === B.hoje() ? 'Hoje, ' + br(d) : d === B.mais(B.hoje(), -1) ? 'Ontem, ' + br(d) : br(d);
      const titDia = (p, d) => { const n = nomeDia(d), o = p.sit === 'Entregue' ? '' : p.sit === 'Saiu' ? 'Saiu: ' : ['Preço', 'Orçado', 'Enviando'].includes(p.sit) ? 'Orçamento: ' : 'Pedido: '; return o ? o + n[0].toLowerCase() + n.slice(1) : n; };
      const porDia = (l, f) => { let d0 = null; return l.map((p, i) => [p, i]).sort((a, b) => diaDe(b[0]).localeCompare(diaDe(a[0])) || a[1] - b[1]).map(([p]) => { const d = diaDe(p), t = d === d0 ? '' : `<h3 class="dia">${titDia(p, d)}</h3>`; d0 = d; return t + f(p); }).join(''); };
      const etapa = (cor, i, t, l, f) => { if (!l.length) return ''; const ab = (cor === 'fazer') !== (R.ab || []).includes(t); return `<section class="et ${cor}"><h2><button data-a="abreCorte" data-v="${t}" aria-expanded="${ab}">${ic(i, 22)}<span class="x">${t}</span><span class="qt">${l.length}</span><span class="seta ${ab ? 'on' : ''}">${ic('go', 20)}</span></button></h2>${ab ? porDia(l, f) : ''}</section>`; };
      const lin = (p, sub, d, para) => `<${para ? 'button' : 'div'} class="ln" ${para ? `data-a="ir" data-v="${para}"` : ''}><span class="r"><span class="x"><b>${esc(p.cliente)}</b><br><span class="k">${esc(sub)}</span></span>${d || ''}</span></${para ? 'button' : 'div'}>`;
      const cartao = (p, ped, bot) => `<div class="ln"><div><b>${esc(p.cliente)}</b><br><span class="k">${esc(info(p))}</span></div>${p.nf ? '' : `<div class="k falta">${dono ? 'Falta emitir a nota fiscal.' : 'Falta o Rodrigo emitir a nota fiscal.'}</div>`}<div class="acoes">${bot}<div class="r duas"><button class="link" data-a="ir" data-v="pronto/${p.id}">${ic('orc', 20)}${dono && !p.nf && !ped ? 'Emitir a nota' : 'Ver pedido'}</button>${ped && p.end ? `<a class="link" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(p.end)}">${ic('map', 20)}Ver no mapa</a>` : ''}</div></div></div>`;
      const vai = g(['Aprovado', 'Separado']), kv = B.r3(vai.reduce((t, p) => t + p.kg, 0));
      const rotas = fim => (E.rotas || []).filter(r => (r.sit === 'Concluída') === fim).map(r => { // a rota terminada vai para o fim da tela
        const n = r.pedidos.filter(id => (E.pedidos.find(p => p.id === id) || {}).sit === 'Entregue').length, pr = Object.keys(r.prob).length; return al(pr ? 'tr' : n === r.pedidos.length ? 'tv' : 'tc', 'car', `Rota de ${r.entregador}, ${br(r.dia)}: ${n} de ${B.pl(r.pedidos.length, 'entrega feita', 'entregas feitas')}.${pr ? ' Tem problema para ver.' : ''}`, 'ir', 'rota/' + r.id); }).join('');
      return head('Pedidos e entregas') + `<main class="m">${rotas(false)}${vai.length ? al(kv > E.menor ? 'ta' : 'tc', 'car', `Para entregar: ${kg(kv)}. ` + (kv > E.menor ? `Passa dos ${E.menor} kg do carro menor.` : `Cabe no carro menor, até ${E.menor} kg.`)) : ''}
        ${etapa('fazer', 'al', 'Não entregue', g(['Saiu']).filter(p => probDe(p.id)), p => lin(p, info(p) + '. Motivo: ' + probDe(p.id), tag('tr', 'Resolver'), 'entregar/' + p.id))}
        ${etapa('fazer', 'tag', 'Preço para liberar', g(['Preço']), p => lin(p, comVal(p), dono ? tag('tr', 'Liberar') : ic('go', 22), 'pronto/' + p.id))}
        ${etapa(dono ? 'fazer' : 'espera', 'ok', dono ? 'Para você aprovar' : 'Esperando o Rodrigo aprovar', g(['Aguardando', 'Aprovando']), p => lin(p, comVal(p), dono ? tag('tr', 'Aprovar') : ic('go', 22), 'pronto/' + p.id))}
        ${etapa('fazer', 'cx', 'Para separar', g(['Aprovado']), p => cartao(p, false, bt('p', 'Separar', 'ir', 'separar/' + p.id, 'cx')))}
        ${etapa('fazer', 'car', 'Pronto para entregar', g(['Separado']), p => { const rt = rotaDe(p.id); return cartao(p, true, rt ? `<div class="k" style="margin-bottom:8px">Na rota de ${esc(rt.entregador)}. Ainda não saiu.</div>` + bt('s', 'Ver a rota', 'ir', 'rota/' + rt.id, 'map') : p.nf ? bt('p', 'Entregar', 'ir', 'entregar/' + p.id, 'car') : dono ? bt('p', 'Emitir a nota', E.emite ? 'conferirNota' : 'ir', E.emite ? p.id : 'pronto/' + p.id, 'orc') : ''); })}
        ${etapa('espera', 'car', 'Na rua com o entregador', g(['Saiu']).filter(p => emRota(p.id) && !probDe(p.id)), p => lin(p, info(p) + ', com ' + p.entregador, ic('go', 22), 'entregar/' + p.id))}
        ${etapa('espera', 'car', 'Saiu, falta o canhoto', g(['Saiu']).filter(p => !emRota(p.id)), p => lin(p, info(p) + ', com ' + p.entregador, ic('go', 22), 'entregar/' + p.id))}
        ${etapa('espera', 'orc', 'Orçamentos com o cliente', g(['Orçado', 'Enviando']), p => lin(p, comVal(p), ic('go', 22), 'pronto/' + p.id))}
        ${etapa('feito', 'ok', 'Entregues', g(['Entregue']), p => lin(p, info(p), dono ? ic('go', 22) : '', dono ? 'pronto/' + p.id : ''))}
        ${rotas(true)}${dono && (E.cargas || []).length ? `<button class="link" data-a="ir" data-v="fretes">${ic('car', 20)}Quanto paguei de carro nas entregas</button>` : ''}
        ${!P.length ? '<p class="k">Nenhum pedido ainda. Comece pelo botão Orçamento.</p>' : ''}</main>`;
    },
    separar(id) {
      const p = E.pedidos.find(x => x.id === id); if (!p) return trocar('entregas'); const falta = p.caixas.filter(c => !c.conf);
      return head('Separar pedido', 'entregas') + `<main class="m"><div><span class="big">${esc(p.cliente)}</span><div class="k">Pegue ${p.caixas.length === 1 ? 'esta caixa' : 'estas ' + p.caixas.length + ' caixas'} no freezer</div></div>${R.resp ? al('tv topo', 'ok', R.resp[0].toUpperCase() + R.resp.slice(1)) : ''}${R.lendo ? esp(R.lendo) : ''}${R.erro ? al('tr', 'al', R.erro) : ''}
        ${p.caixas.map(c => `<div class="c ${c.conf ? '' : 'foco'}"><div class="r">${ck(c.conf)}<div class="x"><b>${esc(c.prod)}</b></div>${peso(c.kg)}</div><div class="k" style="margin:8px 0 0 42px">Vence ${br(c.val)}${c.lote ? ', lote ' + esc(c.lote) : ''}${c.num ? '<br>Caixa nº ' + esc(c.num) : ''}</div>${c.conf ? '<div style="margin:8px 0 0 42px;color:#14522b;font-weight:700">Etiqueta confere</div>' : ''}</div>`).join('')}
        ${falta.length ? al('tc', 'al', 'Se a caixa for outra, o app avisa antes de ela sair com o cliente errado.') : al('tv', 'ok', p.nf ? 'Tudo separado. Já pode entregar.' : 'Tudo separado. Falta só a nota fiscal.')}${falta.length && R.mao ? sec('Conferir no olho') + falta.map(c => item(c.prod + ', ' + kg(c.kg), 'Toque se o peso e a validade da etiqueta são estes', '', 'confereMao', c.id)).join('') : ''}${falta.length && !R.mao ? `<button class="link" data-a="mao">A etiqueta não lê? Conferir no olho</button>` : ''}</main>
        <footer class="ft">${falta.length ? bt('p', 'Fotografar a etiqueta', 'fotoSeparar', id, 'cam') : p.nf ? bt('p', 'Entregar', 'ir', 'entregar/' + id, 'car') : gestao() ? bt('p', 'Emitir a nota', E.emite ? 'conferirNota' : 'ir', E.emite ? id : 'pronto/' + id, 'orc') : bt('s', 'Voltar aos pedidos', 'ir', 'entregas')}</footer>`;
    },
    entregar(id) {
      const p = E.pedidos.find(x => x.id === id); if (!p || !['Separado', 'Saiu'].includes(p.sit)) return trocar('entregas'); const saiu = p.sit === 'Saiu', cab = `<div><span class="big">${esc(p.cliente)}</span><div class="k">${B.pl(p.caixas.length, 'caixa', 'caixas')}, ${kg(p.kg)}: ${esc([...new Set(p.caixas.map(c => c.prod))].join(', '))}</div></div>`, tmp = `<div class="c linhas"><label class="r"><span style="width:auto;flex:1;color:inherit;font-size:16px">Temperatura na saída (°C)</span><input data-r="temp" inputmode="text" style="flex:none;width:92px" value="${esc(R.temp)}"></label></div>`;
const opc = (t, d, a, v, i) => item(t, d, ic('go', 22), a, v, `<span style="color:var(--v)">${ic(i, 28)}</span>`), quem = `<button class="link" data-a="quemLeva" data-v="">${ic('back', 20)}Trocar quem leva</button>`;
      if (!saiu && !p.nf) return trocar('pronto/' + id); if (!saiu && rotaDe(id)) return trocar('rota/' + rotaDe(id).id);
      // Um caminho só: primeiro quem leva, depois a tela de cada caso.
      if (!saiu && !R.levaQuem) return head('Entregar pedido', 'entregas') + `<main class="m">${cab}<div class="big" style="font-size:20px;margin-top:8px">Quem vai levar?</div>${opc('Nós mesmos', 'Entregar agora e pegar a assinatura', 'quemLeva', 'nos', 'ok')}${opc('Entregador', 'Montar a rota e mandar o link com a senha do dia', 'levaEntregador', id, 'map')}${opc('Entregador sem celular', 'Leva a nota impressa e traz o canhoto assinado', 'quemLeva', 'papel', 'orc')}</main>`;
      if (R.levaQuem === 'papel' && !saiu) return head('Entregar pedido', 'entregas') + `<main class="m">${cab}${quem}<label class="sec" for="entregador">Entregador</label><input class="in" id="entregador" data-r="entregador" autocomplete="off" maxlength="80" placeholder="Nome, telefone ou placa" value="${esc(R.entregador)}">${tmp}${al('ta', 'orc', 'Mande a nota impressa com ele. O cliente assina o canhoto e o entregador manda a foto para você.')}</main><footer class="ft">${bt('p', 'Saiu para entrega', 'saiuEntrega', id, 'car')}</footer>`;
      const motivo = saiu && probDe(id), volta = `<button class="link" data-a="naoEntregue" data-v="${id}">${ic('back', 20)}${R.certeza ? 'Toque de novo para confirmar que voltou' : 'Não foi entregue, a caixa voltou'}</button>`;
      // Em rota, quem confirma é o entregador. Se ele avisou que não conseguiu, primeiro o que aconteceu e o que fazer; o canhoto só aparece se a pessoa disser que foi entregue.
      if (motivo && !R.levaQuem) return head('Não entregue', 'entregas') + `<main class="m">${cab}${al('tr', 'al', `${p.entregador} não conseguiu entregar. Motivo: ${motivo}`)}<div class="big" style="font-size:20px;margin-top:8px">O que fazer?</div>${opc('A caixa voltou', R.certeza ? 'Toque de novo para confirmar' : 'O pedido volta para Pronto para entregar e sai em outra viagem', 'naoEntregue', id, 'cx')}${opc('Foi entregue depois', 'Pôr quem recebeu e a foto do canhoto', 'quemLeva', 'canhoto', 'ok')}<p class="k">O entregador ainda pode tentar de novo hoje pelo link dele. Se o cliente desistiu, guarde a caixa e não apague nada: a nota já emitida precisa ser cancelada no e-Gestor.</p></main>`;
      if (saiu && emRota(id) && !R.levaQuem) return head('Na rua', 'entregas') + `<main class="m">${cab}${al('tc', 'car', `Saiu com ${p.entregador} em ${br(p.saiu)}, ${p.saiu.slice(11)}. Ele confirma a entrega pelo link.`)}${bt('p', 'Ver a rota', 'ir', 'rota/' + emRota(id).id, 'map')}<button class="link" data-a="quemLeva" data-v="canhoto">${ic('ok', 20)}Já foi entregue, eu confirmo</button>${volta}</main>`;
      if (saiu) return head('Confirmar entrega', 'entregas') + `<main class="m">${cab}${al('tc', 'car', `Saiu com ${p.entregador} em ${br(p.saiu)}, ${p.saiu.slice(11)}.`)}<label class="sec" for="recebeu">Quem recebeu?</label><input class="in" id="recebeu" data-r="recebeu" autocomplete="off" placeholder="Nome que está no canhoto" value="${esc(R.recebeu)}">${R.foto ? `<img class="foto" src="${R.foto}" alt="Canhoto assinado">` : ''}${bt('s', R.foto ? 'Trocar a foto' : 'Foto do canhoto assinado', 'fotoComp', '', 'cam')}${motivo ? '' : volta}</main><footer class="ft">${bt('g', 'Confirmar entrega', 'confirmarEntrega', id, 'ok')}</footer>`;
      return head('Entregar pedido', 'entregas') + `<main class="m">${cab}${quem}
        <label class="sec" for="recebeu">Quem recebeu?</label><input class="in" id="recebeu" data-r="recebeu" autocomplete="off" placeholder="Nome de quem assinou" value="${esc(R.recebeu)}">
        ${R.foto ? sec('Foto do comprovante') + `<img class="foto" src="${R.foto}" alt="Comprovante">` : `<div class="r"><span class="x">${sec('Assinatura na tela')}</span><button class="link" data-a="limparSig">Limpar</button></div><canvas class="sig" id="sig" aria-label="Espaço para assinar com o dedo"></canvas><div class="k" style="text-align:center">ou</div>`}
        ${bt('s', R.foto ? 'Tirar outra foto' : 'Foto do comprovante', 'fotoComp', '', 'cam')}${tmp}${al('tc', 'ok', 'Sem internet? O app guarda e envia quando o sinal voltar.')}</main><footer class="ft">${bt('g', 'Confirmar entrega', 'confirmarEntrega', id, 'ok')}</footer>`;
    },
    // Rota do entregador: escolher os pedidos prontos, deixar o Google pôr na melhor ordem, ajustar se quiser e mandar o link com a senha do dia.
    rota(id) {
      if (id) {
        const r = (E.rotas || []).find(x => x.id === id); if (!r) return trocar('entregas'); const fim = r.sit === 'Concluída';
        return head('Rota de ' + r.entregador, 'entregas') + `<main class="m">${R.senha ? `<div class="c"><b>Mande para ${esc(r.entregador)}</b><p class="k">O link abre só esta rota. A senha vale só em ${br(r.dia)}.</p><div class="r" style="margin:10px 0"><span class="x">Senha do dia</span><b class="n" style="font-size:26px">${R.senha}</b></div><div class="acoes" style="display:grid;gap:10px">${bt('p', 'Mandar pelo WhatsApp', 'rotaZap', id, 'go')}${bt('s', 'Copiar a mensagem', 'rotaCopiar', id, 'cop')}</div></div>${al('ta', 'al', 'Mande agora: a senha não aparece de novo. Se perder, é só gerar outra.')}` : al(fim ? 'tv' : 'tc', fim ? 'ok' : 'car', fim ? 'Todas as entregas foram feitas.' : r.saiu ? `Saiu em ${br(r.saiu)}, ${r.saiu.slice(11)}.` : `Rota de ${br(r.dia)}. O entregador ainda não saiu.`)}
          ${r.pedidos.map((k, i) => { const p = E.pedidos.find(x => x.id === k) || { cliente: 'Pedido', caixas: [], sit: '' }, t = r.trechos[i]; return `<div class="c ${r.prob[k] ? 'foco' : ''}"><div class="r"><span class="num">${i + 1}</span><div class="x"><b>${esc(p.cliente)}</b><br><span class="k">${B.pl(p.caixas.length, 'caixa', 'caixas')}, ${kg(p.kg)}${t ? `, ${String(t.km).replace('.', ',')} km` : ''}</span></div>${p.sit === 'Entregue' ? tag('tv', 'Entregue') : r.prob[k] ? tag('tr', 'Problema') : p.sit === 'Saiu' ? tag('ta', 'Na rua') : ''}</div>${p.sit === 'Entregue' && p.recebeu ? `<div class="k" style="margin-top:6px">Recebeu: ${esc(p.recebeu)}</div>` : r.prob[k] ? `<p style="margin:8px 0;color:#8a0c14;font-weight:700">${esc(r.prob[k])}</p>${bt('s', 'Resolver', 'ir', 'entregar/' + k)}` : ''}</div>`; }).join('')}
          ${fim ? '' : `${R.senha ? '' : bt('s', 'Gerar outra senha e mandar', 'rotaSenha', id, 'go')}<button class="link" data-a="rotaEncerrar" data-v="${id}">${ic('x', 20)}${R.certeza ? 'Toque de novo para encerrar' : 'Encerrar a rota e cortar o acesso'}</button>`}</main>`;
      }
      const l = paraRota(), pega = R.ped || (R.ped = l.map(p => p.id)), fora = E.pedidos.filter(p => ['Aprovado', 'Separado'].includes(p.sit) && !l.includes(p) && !naRota(p.id)), dono = gestao(); if (!l.length && !fora.length) return trocar('entregas');
      if (!R.ordem) return head('Montar a rota', 'entregas') + `<main class="m">${l.length ? `<div class="big">Quais pedidos vão?</div>` : al('ta', 'al', 'A rota só abre com pedido separado e com nota. Resolva os pedidos abaixo e volte aqui.')}${l.map(p => item(p.cliente, `${B.pl(p.caixas.length, 'caixa', 'caixas')}, ${kg(p.kg)}. ${p.end || 'Sem endereço no cadastro'}`, '', 'rotaPed', p.id, ck(pega.includes(p.id)))).join('')}${fora.length ? sec('Ainda não podem ir') + fora.map(p => { const sep = p.sit === 'Aprovado'; return item(p.cliente, sep ? 'Falta separar as caixas' : dono ? 'Falta a nota. Toque para emitir' : 'Falta o Rodrigo emitir a nota', sep || dono ? tag('tr', sep ? 'Separar' : 'Emitir nota') : '', sep || dono && !E.emite ? 'ir' : dono ? 'conferirNota' : '', sep ? 'separar/' + p.id : E.emite ? p.id : 'pronto/' + p.id); }).join('') : ''}</main>${l.length ? `<footer class="ft">${bt('p', 'Achar a melhor ordem', 'rotaOrdem', '', 'map', !pega.length)}</footer>` : ''}`;
      const kgs = B.r3(R.ordem.reduce((s, k) => s + E.pedidos.find(p => p.id === k).kg, 0)), T = R.trechos, amanha = B.mais(B.hoje(), 1);
      return head('Montar a rota', 'entregas') + `<main class="m">${R.achou ? al('tv', 'ok', `${R.ordem.length > 1 ? 'Ordem mais curta saindo' : 'Caminho saindo'} da Carnelo: ${T.reduce((s, t) => s + t.km, 0).toFixed(0)} km, cerca de ${T.reduce((s, t) => s + t.min, 0)} minutos na rua.`) : al('ta', 'al', R.mexeu ? 'Você mudou a ordem.' : 'O Google Mapas não achou o caminho. Ponha na ordem certa pelas setas.')}
        ${R.ordem.map((k, i) => { const p = E.pedidos.find(x => x.id === k), t = T[i]; return `<div class="c"><div class="r"><span class="num">${i + 1}</span><div class="x"><b>${esc(p.cliente)}</b><br><span class="k">${esc(p.end || 'Sem endereço no cadastro')}</span><br><span class="k">${B.pl(p.caixas.length, 'caixa', 'caixas')}, ${kg(p.kg)}${t ? `. ${String(t.km).replace('.', ',')} km ${i ? 'da anterior' : 'da Carnelo'}` : ''}</span></div>${R.ordem.length > 1 ? `<span class="setas"><button data-a="rotaMove" data-v="${i}|-1" aria-label="Subir ${esc(p.cliente)}" ${i ? '' : 'disabled'}>${ic('back', 24)}</button><button data-a="rotaMove" data-v="${i}|1" aria-label="Descer ${esc(p.cliente)}" ${i < R.ordem.length - 1 ? '' : 'disabled'}>${ic('go', 24)}</button></span>` : ''}</div></div>`; }).join('')}
        <div class="k">Total na rota: ${kg(kgs)}.</div><label class="sec" for="entregador">Nome do entregador</label><input class="in" id="entregador" data-r="entregador" autocomplete="off" maxlength="60" value="${esc(R.entregador)}">
        <div class="sec">Dia da entrega</div><div class="fil dois" style="margin-top:0">${[[B.hoje(), 'Hoje, ' + br(B.hoje()).slice(0, 5)], [amanha, 'Amanhã, ' + br(amanha).slice(0, 5)]].map(d => `<button data-a="rotaDia" data-v="${d[0]}" class="${(R.dia || B.hoje()) === d[0] ? 'on' : ''}" aria-pressed="${(R.dia || B.hoje()) === d[0]}">${d[1]}</button>`).join('')}</div><p class="k">O entregador não vê preço no app. Os valores só aparecem na nota fiscal.</p></main><footer class="ft">${bt('g', 'Criar o link e a senha', 'rotaCriar', '', 'ok')}</footer>`;
    },
    fretes() {
      const l = E.cargas || []; if (!gestao()) return trocar('entregas');
      return head('Custo do carro', 'entregas') + `<main class="m"><p class="k">Depois de cada entrega, anote quanto pagou no carro. O app compara com o frete que já estava no preço da carne. Só você vê.</p>${l.map(c => item('Entrega de ' + br(c.dia), kg(c.kg) + ', ' + c.clientes.join(', '), c.custo === null ? tag('ta', 'Pôr o custo') : tag(c.embutido >= c.custo ? 'tv' : 'tr', (c.embutido >= c.custo ? 'Sobrou ' : 'Faltou ') + rs(Math.abs(c.embutido - c.custo))), 'ir', 'carga/' + c.dia)).join('') || '<p class="k">Nenhuma entrega ainda.</p>'}</main>`;
    },
    carga(dia) {
      const c = (E.cargas || []).find(x => x.dia === dia); if (!gestao() || !c) return trocar('entregas'); const dif = c.custo === null ? 0 : B.r2(c.embutido - c.custo), ln = (t, v) => `<div class="r"><span class="x">${t}</span><b class="n">${v}</b></div>`, porKg = v => rs(v / c.kg) + ' por kg';
      return head('Frete da entrega', 'entregas') + `<main class="m"><div><span class="big">${br(c.dia)}</span><div class="k">${esc(c.clientes.join(', '))}</div></div><div class="c linhas">${ln('Quilos levados', kg(c.kg))}${ln('Frete que veio nos preços', rs(c.embutido))}${c.custo === null ? '' : ln('Custo do carro', rs(c.custo)) + ln('Custo real', porKg(c.custo))}</div>
        ${c.custo === null ? '' : dif >= 0 ? al('tv', 'ok', `O frete cobriu o carro. Sobrou ${rs(dif)}.`) : al('tr', 'al', `O frete não cobriu o carro. Faltou ${rs(-dif)}, que sai do lucro.`)}
        ${c.custo === null || R.mudar ? `<label class="sec" for="custo">Quanto o carro custou? (R$)</label><input class="in" id="custo" data-r="custo" inputmode="decimal" autocomplete="off" value="${esc(R.custo)}">` : `<button class="link" data-a="mudarCusto">${ic('ed', 20)}Mudar o custo do carro</button>`}</main>${c.custo === null || R.mudar ? `<footer class="ft">${bt('g', 'Salvar', 'custoCarro', dia, 'ok')}</footer>` : ''}`;
    },
    precos() {
      const q = B.sem(R.q), dono = gestao(), fr = dono ? R.fr = R.fr || { ...E.ajustes.frete } : null, marcas = [...new Set(tabela().map(p => p.marca).filter(Boolean))], l = tabela().filter(p => (!R.marca || p.marca === R.marca) && (!q || B.sem(comMarca(p) + ' ' + p.sec).includes(q))); R.m = R.m || []; const n = R.m.length; let sc = '';
      return head('Preços') + `<main class="m">${dono ? novos.map(x => al('tr', 'tag', `Nota ${x.nota}: preços para você conferir.`, 'ir', 'conferir/' + x.chave)).join('') : ''}<div class="busca">${ic('bus')}<input class="in" data-r="q" data-vivo="1" id="q" autocomplete="off" placeholder="Buscar corte ou marca" value="${esc(R.q)}" aria-label="Buscar corte ou marca"></div>${marcas.length > 1 ? `<div class="fil">${[['', 'Todas as marcas']].concat(marcas.map(m => [m, m])).map(x => `<button data-a="filtraMarca" data-v="${esc(x[0])}" class="${(R.marca || '') === x[0] ? 'on' : ''}" aria-pressed="${(R.marca || '') === x[0]}">${esc(x[1])}</button>`).join('')}</div>` : ''}
        <p class="k">Preço por kg em ${br(E.hoje)}. Marque as carnes que o cliente pediu.</p>
        <div class="c linhas lp">${l.map(p => { const s = grande() && p.sec !== sc ? `<div class="secao">${esc(p.sec)}</div>` : ''; sc = p.sec; return s + `<button class="r" data-a="marcarPreco" data-v="${p.id}" aria-pressed="${R.m.includes(p.id)}">${ck(R.m.includes(p.id))}<span class="x">${esc(p.nome)}${p.marca ? `<br><span class="k">${esc(p.marca)}</span>` : ''}</span><b class="n">${rs(p.preco)}</b></button>`; }).join('') || '<p class="k">Nada encontrado.</p>'}</div>
        ${n && q ? `<p class="k">Marcadas: ${esc(tabela().filter(p => R.m.includes(p.id)).map(comMarca).join(', '))}.</p>` : ''}
        ${dono ? sec('Só você vê') + `<p class="k">Quando chega uma nota de fornecedor, o app calcula o preço novo e espera o seu OK.</p><div class="c linhas"><label class="r"><span style="width:auto;flex:1">Margem sobre o custo (%)</span><input data-r="margem" inputmode="decimal" style="flex:none;width:92px" value="${esc(R.margem === undefined ? String(E.ajustes.margem).replace('.', ',') : R.margem)}"></label><label class="r"><span style="width:auto;flex:1">Menor ganho que o Nicolas pode dar sem o seu OK (%)</span><input data-r="limite" inputmode="decimal" style="flex:none;width:92px" value="${esc(R.limite === undefined ? String(E.ajustes.limite).replace('.', ',') : R.limite)}"></label></div>${sec('Frete da semana')}<div class="r"><span class="x">Somar o frete nos preços novos?</span>${sn('freteNoPreco', fr.ligado)}</div><div class="c linhas"><div class="r"><span class="x k">Valor do carro (R$)</span><span class="sn">${[500, 700].map(v => `<button data-a="carro" data-v="${v}" class="${B.num(fr.valor) === v ? 'on' : ''}" aria-pressed="${B.num(fr.valor) === v}">${v}</button>`).join('')}</span><input data-fr="valor" id="frv" aria-label="Valor do carro" inputmode="decimal" style="flex:none;width:84px" value="${esc(String(fr.valor).replace('.', ','))}"></div><label class="r"><span style="width:auto;flex:1">Quilos previstos na entrega</span><input data-fr="kg" id="frk" inputmode="decimal" style="flex:none;width:92px" value="${esc(String(fr.kg).replace('.', ','))}"></label><label class="r"><span style="width:auto;flex:1">Quanto cabe no carro menor (kg)</span><input data-fr="menor" id="frm" inputmode="decimal" style="flex:none;width:92px" value="${esc(String(fr.menor).replace('.', ','))}"></label></div><p class="k">${B.num(fr.valor) > 0 && B.num(fr.kg) > 0 ? `Dá <b>${rs(B.num(fr.valor) / B.num(fr.kg))} por kg</b>. ${fr.ligado ? 'Entra só quando chegar uma nota de fornecedor. Os preços de hoje não mudam.' : 'Desligado: os preços novos saem sem frete.'}` : 'Confira os números do frete.'}</p>${bt('s', 'Salvar', 'salvarAjustes')}${E.teste ? `<button class="link" data-a="notaTeste">${ic('orc', 20)}Simular a chegada de uma nota</button>` : ''}` : ''}</main>
        <footer class="ft col">${n ? bt('g', 'Copiar ' + B.pl(n, 'carne marcada', 'carnes marcadas'), 'copiarPrecos', '1', 'cop') + bt('s', 'Desmarcar', 'desmarcar') : bt('p', 'Mandar a tabela em PDF', 'tabelaPdf', '', 'env') + bt('s', 'Copiar a lista inteira', 'copiarPrecos', '', 'cop')}</footer>`;
    },
    conferir(ch) {
      const n = novos.find(x => x.chave === ch); if (!gestao() || !n) return trocar('precos'); const its = n.itens.filter(i => !i.feito), muda = i => Math.abs(i.novo - i.preco) > 0.004;
      if (!R.it) { R.it = {}; its.forEach(i => { R.it[i.cod] = { on: muda(i) && !i.fica, preco: (i.fica ? i.preco : i.novo).toFixed(2).replace('.', ',') }; }); }
      const fk = E.ajustes.freteKg, on = its.filter(i => R.it[i.cod].on).length;
      return head('Conferir preços', 'precos') + `<main class="m"><div><b>${esc(n.forn)}</b><div class="k">Nota ${esc(n.nota)}, de ${br(n.data)}. Margem de ${String(E.ajustes.margem).replace('.', ',')}% sobre o custo${fk ? `, mais ${rs(fk)} de frete por kg` : ''}.</div></div>
        ${its.map(i => { const r = R.it[i.cod], v = B.num(r.preco); return `<div class="c"><button class="r limpo" data-a="marcarNovo" data-v="${i.cod}" aria-pressed="${r.on}">${ck(r.on)}<span class="x"><b>${esc(i.nome)}</b><br><span class="k">Custo ${i.antes ? rs(i.antes).slice(3) + ' → ' : ''}${rs(i.custo).slice(3)}</span></span><span style="text-align:right">${Math.abs(v - i.preco) > 0.004 ? `<s class="k n">${rs(i.preco)}</s><br>` : ''}<b class="n" style="font-size:19px;color:${v > i.preco ? 'var(--v)' : v < i.preco ? 'var(--g)' : 'inherit'}">${rs(v)}</b></span></button>${R.mao ? `<label class="r" style="margin-top:10px"><span class="x k">Preço por kg</span><input class="in preco" id="nv${i.cod}" data-novo="${i.cod}" inputmode="decimal" value="${esc(r.preco)}"></label>` : ''}${!r.on ? `<div class="k" style="margin-top:8px">${i.fica ? `Você decidiu manter. Pela conta seria ${rs(i.novo)}.` : muda(i) ? `Continua em ${rs(i.preco)}.` : 'O preço já está certo.'}</div>` : ''}</div>`; }).join('')}
        ${n.soltos.length ? al('ta', 'al', 'Não achei no cadastro: ' + n.soltos.join(', ') + '. Cadastre no e-Gestor.') : ''}<button class="link" data-a="precoMao">${ic('ed', 20)}${R.mao ? 'Pronto' : 'Mudar um preço à mão'}</button>
        ${al('tc', 'orc', E.teste ? 'Modo teste: o preço muda só aqui no app, não no e-Gestor.' : 'O preço muda no e-Gestor e vale para os próximos orçamentos. Os já feitos não mudam.')}</main>
        <footer class="ft">${bt('s', 'Agora não', 'ir', 'precos')}${bt('g', on ? 'Atualizar ' + on : 'Manter todos', 'precosOk', ch, 'ok')}</footer>`;
    },
    docs() {
      if (!R.leu) { R.leu = 1; lerDocs(); }
      const q = B.sem(R.q), f = R.filtro || 'venda', h = B.hoje(), menos = n => { const d = new Date(h + 'T12:00:00'); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv'); };
      const per = R.per || '', de = per === 'hoje' ? h : per === '7' ? menos(6) : per === '30' ? menos(29) : per === 'mes' ? h.slice(0, 8) + '01' : per === 'datas' ? R.de || '' : '', ate = per === 'datas' ? R.ate || '' : '', noDia = d => (!de || d >= de) && (!ate || d <= ate), acha = (...x) => !q || B.sem(x.join(' ')).includes(q), D = docs ? docs.docs : [];
      // Cada aba mostra uma coisa só: venda, nota, boleto ou orçamento ainda em aberto. Nada aparece em duas linhas na mesma aba.
      const abas = { venda: ['Vendas', () => D.filter(d => d.venda).map(d => ({ data: d.data, t: d.cliente, k: 'Venda ' + d.cod, v: d.total, para: 'doc/' + d.cod, tem: [d.notas.length ? (d.notas[0].teste ? 'Nota de teste' : 'Nota ' + d.notas.map(n => n.num).join(', ')) : 'Sem nota', d.boletos.length ? 'Boleto' : '', d.comp ? 'Comprovante' : ''].filter(Boolean).join(' · ') }))],
        nota: ['Notas', () => D.flatMap(d => d.notas.map(n => ({ data: n.data || d.data, t: n.teste ? 'Nota de teste' : 'Nota ' + n.num, k: d.cliente + ', venda ' + d.cod, v: d.total, para: 'doc/' + d.cod })))],
        bol: ['Boletos', () => D.flatMap(d => d.boletos.map(b => ({ data: d.data, t: d.cliente, k: 'Vence ' + br(b.venc) + ', venda ' + d.cod, v: b.valor || d.total, para: 'doc/' + d.cod, tag: b.pago ? tag('tv', 'Pago') : b.venc < h ? tag('tr', 'Vencido') : tag('ta', 'A receber') })))],
        orc: ['Orçamentos', () => D.filter(d => !d.venda).map(d => ({ data: d.data, t: d.cliente, k: 'Orçamento ' + d.cod + ', em aberto', v: d.total, para: 'doc/' + d.cod }))] };
      if (gestao()) abas.forn = ['Fornecedores', () => (docs && docs.forn || []).map(n => ({ data: n.data, t: n.forn, k: 'Nota ' + n.nota, v: n.total, para: 'forn/' + n.chave }))];
      const todos = abas[f][1]().filter(x => noDia(x.data) && acha(x.t, x.k, x.tem, br(x.data))).sort((a, b) => b.data.localeCompare(a.data)), l = todos.slice(0, R.max || 40), dias = []; l.forEach(x => { if (!dias.length || dias[dias.length - 1][0] !== x.data) dias.push([x.data, []]); dias[dias.length - 1][1].push(x); });
      const titulo = d => d === h ? 'Hoje, ' + br(d) : d === menos(1) ? 'Ontem, ' + br(d) : br(d);
      return head('Documentos') + `<main class="m"><div class="fil">${Object.keys(abas).map(k => `<button data-a="filtro" data-v="${k}" class="${f === k ? 'on' : ''}" aria-pressed="${f === k}">${abas[k][0]}</button>`).join('')}</div>
        <div class="busca">${ic('bus')}<input class="in" data-r="q" data-vivo="1" id="q" autocomplete="off" placeholder="Cliente ou número" value="${esc(R.q)}" aria-label="Cliente ou número"></div>
        <div class="c linhas"><label class="r"><span>Data</span><select data-r="per" data-vivo="1" id="per">${[['', 'Todas as datas'], ['hoje', 'Hoje'], ['7', 'Últimos 7 dias'], ['mes', 'Este mês'], ['30', 'Últimos 30 dias'], ['datas', 'Escolher as datas']].map(x => `<option value="${x[0] || 'todas'}" ${per === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label>${per === 'datas' ? `<label class="r"><span>De</span><input type="date" id="de" data-r="de" data-vivo="1" value="${esc(R.de)}"></label><label class="r"><span>Até</span><input type="date" id="ate" data-r="ate" data-vivo="1" value="${esc(R.ate)}"></label>` : ''}</div>${R.erro ? al('ta', 'al', R.erro) : ''}
        ${!docs ? (R.erro ? bt('s', 'Tentar de novo', 'relerDocs') : esp('Buscando no e-Gestor')) : `${de || ate || q ? `<p class="k">${todos.length ? B.pl(todos.length, 'resultado', 'resultados') + ', total de ' + rs(todos.reduce((s, x) => s + x.v, 0)) + '.' : 'Nada encontrado com esse filtro.'}</p>` : todos.length ? '' : '<p class="k">Nada por aqui ainda.</p>'}${dias.map(([d, xs]) => `<section class="et"><h2>${ic('orc', 20)}<span class="x">${titulo(d)}</span></h2>${xs.map(x => `<button class="ln" data-a="ir" data-v="${esc(x.para)}"><span class="r"><span class="x"><b>${esc(x.t)}</b><br><span class="k">${esc(x.k)}</span>${x.tem ? `<br><span class="k">${esc(x.tem)}</span>` : ''}</span><span style="text-align:right"><b class="n">${rs(x.v)}</b>${x.tag ? '<br><span style="display:inline-block;margin-top:6px">' + x.tag + '</span>' : ''}</span></span></button>`).join('')}</section>`).join('')}`}
        ${todos.length > l.length ? bt('s', 'Mostrar mais', 'maisDocs') : ''}</main>`;
    },
    doc(cod) {
      const d = docs && docs.docs.find(x => x.cod === cod); if (!d) return trocar('docs');
      const ln = (t, k, a, extra) => `<div class="c r"><button class="r x limpo" data-a="abrirDoc" data-v="${a}"><span style="color:var(--v)">${ic('orc')}</span><span class="x"><b>${esc(t)}</b><br><span class="k">${esc(k)}</span></span>${extra || ''}</button><button class="volta" data-a="mandarDoc" data-v="${a}" aria-label="Mandar ${esc(t)}" style="color:var(--v)">${ic('env')}</button></div>`;
      const venc = b => b.pago ? tag('tv', 'Pago') : b.venc < B.hoje() ? tag('tr', 'Vencido') : tag('ta', 'A receber');
      return head(d.cliente, 'docs') + `<main class="m"><div><span class="big n">${rs(d.total)}</span><div class="k">${d.venda ? 'Venda' : 'Orçamento'} ${esc(d.cod)}, de ${br(d.data)}</div></div>
        ${ln(d.venda ? 'Pedido de venda ' + d.cod : 'Orçamento ' + d.cod, 'PDF no padrão da Carnelo', 'pdf')}${d.notas.map((n, i) => ln(n.teste ? 'Nota de teste' : 'Nota fiscal ' + n.num, n.teste ? 'Sem valor fiscal' : 'PDF da nota (DANFE)', 'nota:' + i)).join('')}${d.boletos.map((b, i) => ln('Boleto', 'Vence ' + br(b.venc), 'boleto:' + i, venc(b))).join('')}${d.comp ? ln('Comprovante de entrega', 'Assinatura ou foto do canhoto', 'comprovante') : ''}${d.ass ? ln('Assinatura na tela', 'Com nome, dia e hora', 'assinatura') : ''}${d.cxs ? ln('Foto das caixas', 'No local da entrega', 'caixas') : ''}
        ${d.venda && !d.notas.length ? al('tc', 'orc', 'Esta venda ainda não tem nota fiscal autorizada.') : ''}${/^TESTE/.test(d.cod) ? '' : al('tc', 'pasta', 'Uma cópia de cada PDF fica no Drive da Carnelo, na pasta do cliente.')}</main>${d.notas.length && d.boletos.length ? `<footer class="ft">${bt('p', 'Mandar nota e boleto', 'mandarTudo', '', 'env')}</footer>` : ''}`;
    },
    forn(ch) {
      const n = docs && (docs.forn || []).find(x => x.chave === ch); if (!gestao() || !n) return trocar('docs');
      if (!R.x && !R.erro) B.pedir('notaForn', { chave: ch }).then(((r) => x => { r.x = x; if (R === r) desenhar(); })(R)).catch(((r) => x => { r.erro = x.message; if (R === r) desenhar(); })(R));
      return head('Nota ' + n.nota, 'docs') + `<main class="m"><div><b>${esc(n.forn)}</b><div class="k">${br(n.data)}, total ${rs(n.total)}</div></div>${R.erro ? al('ta', 'al', R.erro) : !R.x ? esp('Abrindo') : R.x.nota.itens.map(i => item(i.nome, kg(i.kg) + ' x ' + rs(i.custo), `<b class="n">${rs(i.kg * i.custo)}</b>`)).join('')}</main>${R.x ? `<footer class="ft">${bt('p', 'Mandar o XML', 'mandarXml', n.nota, 'env')}</footer>` : ''}`;
    },
    fila() {
      const N = { recebimento: 'Nota de fornecedor', caixa: 'Caixa', caixaApagar: 'Caixa retirada', fecharRecebimento: 'Fechamento do recebimento', freezer: 'Freezer', separar: 'Separação', entregar: 'Entrega', apelido: 'Apelido' }, l = Fila.itens.filter(Fila.preso); if (!l.length) return trocar('');
      return head('Registros não aceitos') + `<main class="m">${l.map(r => `<div class="c"><b>${N[r.acao] || r.acao}</b><p class="k">${esc(r.erro)}</p><div class="r" style="margin-top:10px">${bt('s', 'Tentar de novo', 'filaDeNovo', r.n)}${bt('s', R.certeza === r.n ? 'Apagar mesmo' : 'Apagar', 'filaApagar', r.n)}</div></div>`).join('')}</main>`;
    }
  };
  const emRota = id => (E.rotas || []).find(r => r.sit !== 'Concluída' && r.pedidos.includes(id)), probDe = id => (emRota(id) || { prob: {} }).prob[id] || '';
  const rotaDe = id => (E.rotas || []).find(r => r.sit !== 'Concluída' && r.dia >= B.hoje() && r.pedidos.includes(id)), naRota = id => !!rotaDe(id), paraRota = () => E.pedidos.filter(p => p.sit === 'Separado' && p.nf && !naRota(p.id));
  const msgRota = r => `Olá, ${r.entregador}! Rota de entregas da Carnelo, ${br(r.dia)}: ${B.pl(r.pedidos.length, 'entrega', 'entregas')}.\n\nAbra o link: ${new URL('entrega/', document.baseURI.split('#')[0]).href}#${r.codigo}\nSenha: ${R.senha}\n\nA senha vale só neste dia.`;
  // Uma etiqueta lida. Com várias na mesma foto, mostra o resumo; só abre os campos quando falta algo ou a pessoa toca em Editar.
  function ficha(c, i, varias) {
    const p = E.produtos.find(x => x.cod === c.codProd), ed = c.editar, cf = k => c.duvida[k] ? tag('ta', 'Confira') : '', img = `<img class="foto ${varias ? 'tira' : ''}" src="${c.foto}" alt="Foto da etiqueta ${i + 1}">`;
    if (c.ja) return `<section class="c">${img}<div class="fx">${al('tc', 'ok', 'A caixa nº ' + c.num + ' já foi fotografada. Não vou guardar de novo.')}</div></section>`;
    const NOME = { codProd: 'corte', kg: 'peso', val: 'validade', lote: 'lote' }, duv = Object.keys(c.duvida).map(k => NOME[k]).filter(Boolean), nota = c.aviso ? al('ta', 'al', c.aviso) : '';
    if (varias && !ed) return `<section class="c" id="cx${i}">${img}<div class="r fx"><b class="x" style="font-size:18px">${esc(p.nome)}</b><b class="n" style="font-size:18px">${kg(c.kg)}</b></div><div class="k">Vence ${br(c.val)}${c.lote ? ', lote ' + esc(c.lote) : ', sem lote'}</div>${duv.length ? al('ta', 'al', 'Confira na foto: ' + duv.join(', ') + '.') : ''}${nota}<div class="r"><button class="link x" data-a="editarCaixa" data-v="${i}">${ic('ed', 20)}Editar</button><button class="link" data-a="tirarFicha" data-v="${i}">${ic('x', 20)}Tirar</button></div></section>`;
    const ln = (k, nome, val, campo) => `<label class="r"><span>${nome}</span>${ed ? campo : `<span class="val">${val ? esc(val) : 'Não deu para ler'}</span>`}${cf(k)}</label>`, at = k => `data-k="${k}" data-b="${i}"`;
    const linhas = ln('codProd', 'Corte', p && p.nome, `<select ${at('codProd')} aria-label="Corte"><option value="">Escolher</option>${E.produtos.map(x => `<option value="${x.cod}" ${x.cod === c.codProd ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>`) + ln('kg', 'Peso líquido', c.kg && kg(c.kg), `<input ${at('kg')} inputmode="decimal" value="${c.kg ? String(c.kg.toFixed ? c.kg.toFixed(3) : c.kg).replace('.', ',') : ''}" placeholder="0,000">`)
      + ln('val', 'Validade', br(c.val), `<input ${at('val')} type="date" value="${esc(c.val)}">`) + ln('lote', 'Lote', c.lote, `<input ${at('lote')} inputmode="numeric" value="${esc(c.lote)}">`) + ln('fab', 'Produção', br(c.fab), `<input ${at('fab')} type="date" value="${esc(c.fab)}">`);
    const resto = `${c.num ? `<div class="k">Caixa nº ${esc(c.num)}</div>` : ''}${nota}${duv.length ? al('ta', 'al', 'Compare com a etiqueta o que está marcado antes de dar OK.') : ''}`;
    return varias ? `<section class="c foco" id="cx${i}">${img}<div class="linhas" style="padding:0">${linhas}</div>${resto}<button class="link" data-a="tirarFicha" data-v="${i}">${ic('x', 20)}Tirar esta caixa</button></section>` : `<div id="cx0">${img}</div><div class="c linhas">${linhas}</div>${resto}`;
  }
  const CAD = () => E.cadastros || [], meusPrecos = () => { const o = {}; Object.keys(R.pr || {}).forEach(k => { const v = B.num(R.pr[k]), t = (E.produtos.find(p => p.cod === k) || {}).preco; if (v > 0 && Math.abs(v - t) > 0.004) o[k] = B.r2(v); }); return o; };
  // Itens e total de um orçamento já criado. O total é o do e-Gestor; se o preço do cadastro mudou depois, avisa.
  function itensOrc(p) {
    const it = itensPed(p.caixas, p.precos), certo = Math.abs(B.r2(it.reduce((s, i) => s + i.total, 0) + p.frete) - p.total) < 0.005;
    return it.map(i => `<div class="c"><div class="r"><b class="x">${esc(i.nome)}</b>${certo ? `<b class="n">${rs(i.total)}</b>` : peso(i.kg)}</div>${certo ? `<div class="k n">${kg(i.kg)} x ${rs(i.preco)}${i.tabela && Math.abs(i.tabela - i.preco) > 0.004 ? ' (tabela ' + rs(i.tabela) + ')' : ''}</div>` : ''}<div class="k">Vence ${br(i.val)}</div></div>`).join('') + `<div class="r"><span class="x">Total${p.frete ? ' com frete de ' + rs(p.frete) : ''}</span><b class="big n">${rs(p.total)}</b></div><div class="k">${esc(p.pag)}, vencimento ${br(p.venc)}</div>${certo ? '' : al('ta', 'al', 'O preço do cadastro mudou depois. Vale o total do orçamento.')}`;
  }
  const JA = 'Esta nota já foi lançada antes do app. Para cadastrar as caixas dela, use "Caixas que já estão no freezer".';
  const prodDoItem = i => E.produtos.find(p => (i.cod && p.cod === i.cod) || (i.etq && p.etq === i.etq) || (i.ean && p.ean && p.ean.slice(0, 12) === i.ean.slice(0, 12)));

  // ---------------------------------------------------------------- documentos e preços
  // Poucos cortes: do mais caro para o mais barato. Tabela completa dos fornecedores: na ordem dela, por seção.
  const grande = () => (E.tabela || []).length > 14, tabela = () => { const l = (E.tabela || E.produtos.filter(p => p.preco > 0).map(p => ({ ...p, id: p.cod, linha: p.nome, sec: 'CORTES' }))).slice(); return grande() ? l : l.sort((a, b) => b.preco - a.preco || a.nome.localeCompare(b.nome)); }, comMarca = p => p.nome + (p.marca ? ` (${p.marca})` : '');
  const textoPrecos = l => `*Carnelo Distribuidora de Carnes*\nPreços de ${br(E.hoje)}, por kg\n\n${l.map(p => comMarca(p.desc ? { nome: p.desc, marca: p.marca } : p) + ': *' + rs(p.preco) + '*').join('\n')}\n\nPreços podem mudar sem aviso.`;
  let docs = B.guarda('docs'), guardando = false;
  async function lerDocs() {
    const aqui = R; try { docs = await B.pedir('docs', {}, undefined, 120000); B.guarda('docs', docs); aqui.erro = ''; } catch (e) { if (e.sessao) return sair(true); aqui.erro = e.message + (docs ? ' Mostrando a última lista.' : ''); }
    if (/^#\/docs?(\/|$)/.test(location.hash) && !ocupado) desenhar(); if (!aqui.erro) guardarCopias();
  }
  const paraUrl = f => new Promise(ok => { const l = new FileReader(); l.onload = () => ok(l.result); l.readAsDataURL(f); });
  // Com a lista aberta, vai guardando no Drive o que ainda não tem cópia, um de cada vez e sem atrapalhar.
  async function guardarCopias() {
    if (guardando) return; guardando = true; let n = 12;
    try {
      for (const d of docs.docs.filter(x => !/^TESTE/.test(x.cod))) {
        for (const [tipo, l] of [['nota', d.notas], ['boleto', d.boletos]]) for (const x of l) if (!x.salvo && n-- > 0) { await B.pedir('doc', { tipo, cod: x.cod, venda: d.cod, soGuardar: true }, undefined, 90000); x.salvo = true; }
        if (!d.salvo && n-- > 0) { await B.pedir('guardarPdf', { cod: d.cod, pdf: await paraUrl(await fazerPdf(d.cod)) }, B.novoId(), 90000); d.salvo = true; }
      }
    } catch (e) { console.warn(e.message); } finally { guardando = false; B.guarda('docs', docs); }
  }
  async function fazerPdf(cod, nota) { const d = await B.pedir('pdf', { venda: cod }); return new File([await Pdf.gerar({ ...d, nota })], `${nota ? 'Nota' : d.venda ? 'Pedido' : 'Orcamento'}-${d.orc}-Carnelo.pdf`, { type: 'application/pdf' }); }
  // Arquivo de um documento: "pdf", "nota:0", "boleto:0" ou "comprovante".
  async function arquivo(v) {
    const d = docs.docs.find(x => x.cod === tela.split('/')[1]), [tipo, i] = v.split(':'), aqui = R; aqui.arqs = aqui.arqs || {}; if (aqui.arqs[v]) return aqui.arqs[v]; let f;
    if (tipo === 'pdf') { f = await fazerPdf(d.cod); if (!d.salvo && !/^TESTE/.test(d.cod)) paraUrl(f).then(pdf => B.pedir('guardarPdf', { cod: d.cod, pdf }, B.novoId(), 90000)).then(() => { d.salvo = true; }).catch(e => console.warn(e.message)); }
    else if (tipo === 'nota' && d.notas[i].teste) f = await fazerPdf(d.cod, true);
    else { const x = tipo === 'nota' ? d.notas[i] : tipo === 'boleto' ? d.boletos[i] : { cod: d.cod }, b = await (await fetch((await B.pedir('doc', { tipo, cod: x.cod, venda: d.cod }, undefined, 90000)).arq)).blob(); f = new File([b], (tipo === 'nota' ? 'Nota-' + x.num : tipo === 'boleto' ? 'Boleto-venda-' + d.cod : (tipo === 'assinatura' ? 'Assinatura' : tipo === 'caixas' ? 'Caixas' : 'Comprovante') + '-venda-' + d.cod) + '-Carnelo.' + (b.type === 'application/pdf' ? 'pdf' : b.type === 'image/png' ? 'png' : 'jpg'), { type: b.type }); }
    return aqui.arqs[v] = f;
  }
  const comErro = async fn => { try { await fn(); } catch (e) { if (e.sessao) sair(true); B.aviso(e.message, 8000); } };

  // Pedido ao fornecedor. O texto junta o mesmo corte de vários clientes e não leva nome de cliente nem preço.
  const FORNS = ['Rio Maria', 'Frigotil'], compraDe = () => (E.compras || []).find(c => c.sit === 'Montando' || c.sit === 'Enviado'), numQ = q => String(q).replace('.', ','), corDe = x => (E.cortes || []).find(k => k.nome === x.corte && (k.marca || '') === (x.marca || '')) || { forns: [] }, tem = x => corDe(x).forns, naTab = (x, f) => (corDe(x).tab || {})[f] || {}, fornDe = f => (E.forns || []).find(x => x.nome === f) || { data: '', min: { qtd: 0, un: 'cx' } };
  const nomeCorte = x => x.corte + (x.marca ? ` (${x.marca})` : ''), qtdC = x => x.un === 'kg' ? numQ(x.qtd) + ' kg' : B.pl(x.qtd, 'caixa', 'caixas'), pesoC = l => l.reduce((s, x) => s + (x.un === 'kg' ? x.qtd : x.qtd * (x.cx || 25)), 0);
  const totalC = l => { const cx = l.filter(x => x.un !== 'kg').reduce((s, x) => s + x.qtd, 0), q = B.r3(l.filter(x => x.un === 'kg').reduce((s, x) => s + x.qtd, 0)); return [cx ? B.pl(cx, 'caixa', 'caixas') : '', q ? numQ(q) + ' kg' : ''].filter(Boolean).join(' e '); };
  // Nome do corte como está na tabela do fornecedor escolhido, com a marca quando é corte especial.
  const nomeForn = (x, f) => { const t = naTab(x, f || x.forn); return t.nome ? t.nome + (x.marca ? ` (${x.marca})` : '') : nomeCorte(x); }, comCod = (x, f) => nomeForn(x, f) + (naTab(x, f || x.forn).cod ? ` (cód. ${naTab(x, f || x.forn).cod})` : '');
  // Botão de fornecedor com o preço da tabela dele e, se for diferente, o nome que ele usa.
  const botaoF = (x, f, a, v, on) => { const t = naTab(x, f), n = (t.nome || '').replace(/ cry\b/i, ''); return `<button class="fp ${on ? 'on' : ''}" data-a="${a}" data-v="${esc(v)}" ${on === undefined ? '' : `aria-pressed="${on}"`}><span>${f}</span>${t.preco ? `<b>${rs(t.preco)}</b>` : ''}${n && B.sem(n) !== B.sem(x.corte) ? `<i>${esc(n)}</i>` : ''}</button>`; };
  const valorC = l => l.reduce((s, x) => s + pesoC([x]) * (naTab(x, x.forn).preco || 0), 0), reais0 = v => 'R$ ' + Math.round(v).toLocaleString('pt-BR');
  // Quanto já tem para esse fornecedor e quanto falta para o pedido mínimo.
  function minimoC(f, l) {
    const m = fornDe(f).min; if (!(m.qtd > 0) || !l.length) return ''; const n = m.un === 'kg' ? pesoC(l) : l.reduce((s, x) => s + (x.un === 'kg' ? x.qtd / (x.cx || 25) : x.qtd), 0), falta = Math.ceil(m.qtd - n - 0.001), aprox = l.some(x => (x.un === 'kg') !== (m.un === 'kg')) ? 'cerca de ' : '', un = q => m.un === 'kg' ? q + ' kg' : B.pl(q, 'caixa', 'caixas');
    return falta > 0 ? al('ta', 'al', `Pedido mínimo de ${un(m.qtd)}. ${falta === 1 && m.un !== 'kg' ? 'Falta' : 'Faltam'} ${aprox}${un(falta)}.`) : al('tv', 'ok', `Passou do mínimo de ${un(m.qtd)}.`);
  }
  const somaC = l => `<b>${esc(totalC(l))}</b><br><span class="k">Cerca de ${Math.round(pesoC(l))} kg${valorC(l) ? ` e ${reais0(valorC(l))} pela tabela${l.some(x => !naTab(x, x.forn).preco) ? ', fora o que está sem preço' : ''}` : ''}</span>`;
  const datasC = () => { const l = (E.forns || []).filter(f => f.data); return l.length ? `<p class="k">Preço por kg da última tabela: ${l.map(f => f.nome + ' de ' + br(f.data).slice(0, 5)).join(', ')}. No Rio Maria, some 3% de imposto de entrada.</p>` : ''; };
  const resumoC = () => { const c = compraDe(), n = itemC(), f = R.it.forn; if (!f) return al('ta', 'al', 'Escolha o fornecedor.'); const l = (c ? c.itens : []).map(x => n && x.id === n.id ? { ...x, ...n, forn: f } : x).filter(x => x.forn === f); return `<section class="et espera"><h2>${ic('lis', 22)}<span class="x">Já no pedido do ${f}</span></h2><div class="ln">${somaC(l)}</div></section>${minimoC(f, l)}`; };
  const textoItens = l => { const m = new Map(); l.forEach(x => { const k = comCod(x) + '|' + x.un, o = m.get(k) || { ...x, qtd: 0 }; o.qtd = B.r3(o.qtd + x.qtd); m.set(k, o); }); return [...m.values()].map(x => comCod(x) + ': ' + qtdC(x)); };
  const textoCompra = (c, recado) => `*Pedido da Carnelo Distribuidora de Carnes*\n${br(B.hoje())}\n\n${textoItens(c.itens).map(x => '- ' + x).join('\n')}\n\nTotal: ${totalC(c.itens)}${recado ? '\n\n' + recado : ''}\n\nPode confirmar o que tem disponível, o preço e o dia da entrega?`;
  // O pedido se salva sozinho: cada mudança vai para a fila do celular (vale sem internet) pouco depois da última tecla, ou na hora em que a pessoa sai da tela.
  let salvarC = null, relogioC = 0;
  const filaC = () => Fila.itens.filter(f => /^compra/.test(f.acao)), itemC = () => { const q = B.num(R.qtd), i = R.it; return i && q > 0 && (i.un === 'kg' || q % 1 === 0) ? { id: i.id, corte: i.corte, marca: i.marca, cx: i.cx, un: i.un || 'cx', qtd: B.r3(q), cliente: (R.cliente || '').trim() } : null; };
  function selo(so) {
    const f = filaC(), falta = R.it && !itemC(), x = f.some(Fila.preso) ? ['tr', 'Não foi salvo'] : falta ? ['ta', R.it.un !== 'kg' && B.num(R.qtd) > 0 ? 'Caixas: número inteiro' : 'Falta a quantidade'] : salvarC || (f.length && navigator.onLine && !Fila.erro) ? ['tc', 'Salvando'] : f.length ? ['ta', 'Salvo no celular'] : ['tv', 'Salvo'];
    if (!so) return `<span class="t ${x[0]}" id="salvoC" role="status">${x[1]}</span>`; const e = document.getElementById('salvoC'); if (e) { e.className = 't ' + x[0]; e.textContent = x[1]; }
  }
  async function guardarC() { clearTimeout(relogioC); const f = salvarC; salvarC = null; if (f) await Fila.por(...f); selo(1); }
  function mudouC() {
    const c = compraDe(); let f = null;
    if (R.it) { const n = itemC(), v = c && c.itens.find(x => x.id === n?.id); if (n && v && (v.qtd !== n.qtd || v.un !== n.un || (v.cliente || '') !== n.cliente)) f = ['compraItem', { item: n }]; } else if (c && R.recado !== undefined && R.recado.trim() !== c.recado) f = ['compraRecado', { recado: R.recado.trim() }];
    salvarC = f; clearTimeout(relogioC); if (f) relogioC = setTimeout(guardarC, 800); selo(1); const e = R.it && document.getElementById('resC'); if (e) e.innerHTML = resumoC();
  }
  // Antes de mandar: espera tudo o que está na fila chegar à planilha e relê o pedido.
  async function assentarC() {
    await guardarC(); Fila.enviar(); for (let i = 0; i < 100 && filaC().length && navigator.onLine && !filaC().some(Fila.preso); i++) await new Promise(ok => setTimeout(ok, 200));
    if (filaC().length) { B.aviso(filaC().some(Fila.preso) ? 'Uma mudança não foi aceita. Toque na faixa vermelha para ver.' : 'Sem internet agora. O pedido está salvo no celular. Mande quando a internet voltar.', 8000); return false; }
    try { const foram = Fila.enviados.slice(), n = await B.pedir('estado'); base = n; base.em = Date.now(); Fila.enviados = Fila.enviados.filter(x => !foram.includes(x)); B.guarda('estado', base); montar(); return true; } catch (e) { B.aviso(e.message, 8000); return false; }
  }

  // Avisos da tela inicial. Em cima, com cor forte, o que um está esperando do outro ou acabou de responder; depois os vermelhos.
  function listaAvisos() {
    const h = B.hoje(), a = [], P = E.pedidos, dono = gestao(), minha = p => p.quem === eu.nome;
    if (dono) P.filter(p => p.sit === 'Preço').forEach(p => a.push(al('tr topo', 'tag', `${p.cliente}: ${p.quem === eu.nome ? '' : p.quem + ' pediu '}preço abaixo do limite para liberar.`, 'ir', 'pronto/' + p.id)));
    if (dono) P.filter(p => p.sit === 'Aguardando').forEach(p => a.push(al('tr topo', 'orc', `${p.cliente}: pedido para aprovar.`, 'ir', 'aprovar/' + p.id)));
    if (dono) novos.forEach(n => a.push(al('tr', 'tag', `Chegou a nota ${n.nota}: preços para você conferir.`, 'ir', 'conferir/' + n.chave)));
    if (dono) CAD().forEach(c => a.push(al('tr topo', 'ed', `${c.ficha.fantasia || c.nome}: cliente novo para ${c.sit === 'Enviando' ? 'terminar de cadastrar' : 'conferir'}.`, 'ir', 'clientenovo/' + c.id)));
    if (dono && (compraDe() || {}).sit === 'Enviado') a.push(al('tr topo', 'lis', 'Pedido ao fornecedor pronto para você conferir.', 'ir', 'compra'));
    P.filter(p => p.sit === 'Enviando').forEach(p => a.push(al('tr', 'al', `${p.cliente}: o envio ao e-Gestor não terminou.`, 'ir', 'pronto/' + p.id)));
    if (dono) P.filter(p => p.sit === 'Aprovando').forEach(p => a.push(al('tr', 'al', `${p.cliente}: a aprovação não terminou.`, 'ir', 'aprovar/' + p.id)));
    if (dono) P.filter(p => ['Aprovado', 'Separado'].includes(p.sit) && !p.nf).forEach(p => a.push(al('tr', 'orc', `${p.cliente}: falta emitir a nota fiscal.`, 'ir', 'pronto/' + p.id)));
    const esp_ = P.filter(p => p.sit === 'Orçado'); if (esp_.length) a.push(al('ta', 'orc', B.pl(esp_.length, 'orçamento esperando', 'orçamentos esperando') + ' o cliente.', 'ir', esp_.length > 1 ? 'entregas' : 'pronto/' + esp_[0].id));
    (E.rotas || []).forEach(r => { const n = r.pedidos.filter(k => (P.find(p => p.id === k) || {}).sit === 'Entregue').length; r.pedidos.filter(k => r.prob[k]).forEach(k => a.push(al('tr topo', 'car', `${(P.find(p => p.id === k) || {}).cliente || 'Entrega'}: ${r.entregador} não conseguiu entregar. ${r.prob[k]}`, 'ir', 'entregar/' + k))); if (n < r.pedidos.length) a.push(al('ta', 'car', `Rota de ${r.entregador}: ${n} de ${B.pl(r.pedidos.length, 'entrega feita', 'entregas feitas')}.`, 'ir', 'rota/' + r.id)); });
    P.filter(p => p.sit === 'Saiu' && !(E.rotas || []).some(r => r.dia >= h && r.pedidos.includes(p.id))).forEach(p => a.push(al('ta', 'car', `${p.cliente}: saiu com ${p.entregador}. Falta o canhoto.`, 'ir', 'entregar/' + p.id)));
    P.filter(p => p.sit === 'Devolvido').forEach(p => a.push(minha(p) && !dono ? al('tr topo', 'orc', `${p.cliente}: devolvido. ${p.motivo || 'Veja e corrija.'}`, 'ir', 'pedido/' + p.id) : al('ta', 'orc', `${p.cliente}: orçamento devolvido${minha(p) ? '' : ', com ' + p.quem}.`, 'ir', 'pedido/' + p.id)));
    P.filter(p => p.resp && minha(p)).forEach(p => a.push(al('tv topo', 'ok', `${p.cliente}: ${RESP[p.resp]}`, 'ir', (p.resp === 'aprovado' && p.sit === 'Aprovado' ? 'separar/' : 'pronto/') + p.id)));
    (E.respCad || []).forEach(c => a.push(al(c.tipo === 'cadastrado' ? 'tv topo' : 'tr topo', 'ed', c.nome + (c.tipo === 'cadastrado' ? ': cliente cadastrado. Já pode fazer orçamento.' : ': cadastro recusado. Fale com o Rodrigo.'), 'vistoCad', c.id)));
    if (!dono) P.filter(p => minha(p) && ['Preço', 'Aguardando', 'Aprovando'].includes(p.sit)).forEach(p => a.push(al('ta', 'orc', `${p.cliente}: esperando o Rodrigo ${p.sit === 'Preço' ? 'liberar o preço' : 'aprovar'}.`, 'ir', 'pronto/' + p.id)));
    P.filter(p => p.sit === 'Aprovado' && !(p.resp && minha(p))).forEach(p => a.push(al('tv', 'ok', `${p.cliente}: aprovado, já pode separar.`, 'ir', 'separar/' + p.id)));
    E.recebimentos.filter(r => !r.erro).forEach(r => a.push(al('ta', 'cam', r.tipo === 'Nota' ? `Recebimento da nota ${r.nota} está aberto.` : 'Cadastro das caixas do freezer está aberto.', 'ir', 'rec/' + r.id)));
    if (!E.freezer.ultima || E.freezer.ultima.data !== h) a.push(al('ta', 'tmp', 'Falta medir a temperatura de hoje.', 'ir', 'freezer'));
    const venc = E.caixas.filter(c => c.sit === 'Estoque' && B.dias(c.val) <= 10); if (venc.length) a.push(al('tr', 'cx', B.pl(venc.length, 'caixa vence', 'caixas vencem') + ' em até 10 dias.', 'ir', 'estoque'));
    const peso_ = x => x.includes(' topo"') ? 0 : x.includes('"al tr"') ? 1 : x.includes('"al ta"') ? 2 : 3; return a.sort((x, y) => peso_(x) - peso_(y));
  }
  // A tela inicial cabe inteira no celular: mostra quantos avisos couberem, os mais urgentes em cima, e um botão para ver o resto.
  function encaixar() {
    const c = document.querySelector('.casa'); document.body.classList.toggle('fixa', !!c); if (!c) return;
    const l = [...c.querySelectorAll('.avisos .al')], b = c.querySelector('.mais'); let n = l.length;
    do { l.forEach((x, k) => { x.hidden = k >= n; }); b.hidden = n >= l.length; b.textContent = `Ver todos os ${l.length} avisos`; } while (document.documentElement.scrollHeight > innerHeight + 1 && --n > 0);
  }

  const RESP = { liberado: 'o Rodrigo liberou o preço. Já pode mandar o orçamento.', aprovado: 'o Rodrigo aprovou o pedido. Já pode separar.' };
  let tela = '';
  // Se uma tela falhar, a pessoa vê uma saída em vez de uma tela em branco. O que está na fila não é apagado.
  const quebrou = () => `<div class="capa"><img src="icons/logo.png" alt="Carnelo"></div><main class="m">${al('ta', 'al', 'Esta tela não abriu. O que você registrou continua guardado.')}${bt('p', 'Abrir de novo', 'recomecar')}</main>`;
  function desenhar() {
    const [v, id] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/'), nome = !B.guarda('token') ? 'entrar' : v === 'entrar' || !V[v] ? 'inicio' : v, chave = nome + '/' + (id || '');
    if (chave !== tela) { const leva = R.leva; R = leva || {}; tela = chave; scrollTo(0, 0); }
    // Abriu o pedido: a resposta do Rodrigo aparece nele e sai dos avisos.
    if (E && ['pronto', 'separar'].includes(nome)) { const p = E.pedidos.find(x => x.id === id); if (p && p.resp && p.quem === eu.nome) { R.resp = RESP[p.resp]; p.resp = ''; Fila.por('respostaVista', { pedido: id }); } }
    if (nome !== 'entrar' && !E) { document.body.classList.remove('fixa'); app.innerHTML = `<div class="capa"><img src="icons/logo.png" alt="Carnelo"></div>${carregando || navigator.onLine ? esp('Buscando os dados') : `<main class="m">${al('ta', 'al', 'Sem internet. Conecte uma vez para carregar os dados.')}</main>`}${carregando ? '' : `<main class="m">${bt('s', 'Tentar de novo', 'atualizar')}</main>`}`; return; }
    const f = document.activeElement, foco = f && f.id && app.contains(f) ? [f.id, f.selectionStart] : null; let html; try { html = V[nome](id); } catch (e) { console.error(e); html = quebrou(); } if (typeof html !== 'string') return;
    const sigAntes = document.getElementById('sig'); app.innerHTML = (E && E.teste && nome !== 'entrar' ? `<div class="faixa">${eu && eu.de ? 'MODO TESTE. Vendo como ' + esc(eu.nome) + '.' : 'MODO TESTE. Nada é gravado' + (nome === 'inicio' ? '.' : ' de verdade.')}${nome === 'inicio' ? (eu.de ? [['', 'Voltar para ' + eu.de]] : (E.outros || []).map(n => [n, 'Ver como ' + n])).map(x => `<button data-a="verComo" data-v="${esc(x[0])}">${esc(x[1])}</button>`).join('') : ''}</div>` : '') + html;
    if (foco) { const n = document.getElementById(foco[0]); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(foco[1], foco[1]); } catch (e) { /* campo sem cursor */ } } }
    const s = document.getElementById('sig'); if (s) { if (sigAntes && R.assinou) s.replaceWith(sigAntes); else assinatura(s); }
    encaixar();
  }
  function assinatura(c) {
    const k = devicePixelRatio || 1, x = c.getContext('2d'); c.width = c.clientWidth * k; c.height = c.clientHeight * k; x.scale(k, k); x.lineWidth = 2.5; x.lineCap = x.lineJoin = 'round'; let on = false; const p = e => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.onpointerdown = e => { on = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...p(e)); }; c.onpointermove = e => { if (!on) return; x.lineTo(...p(e)); x.stroke(); R.assinou = (R.assinou || 0) + 1; }; c.onpointerup = c.onpointercancel = () => { on = false; };
  }
  const sigFoto = () => { const c = document.getElementById('sig'), o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.drawImage(c, 0, 0); return o.toDataURL('image/png'); };
  // Manda a foto ou o texto para o servidor e preenche a ficha. O que já estava escrito só muda se vier coisa nova.
  async function lerCliente(d) {
    const aqui = R; aqui.lendo = d.foto ? 'Lendo a foto' : 'Lendo os dados'; aqui.avisos = []; desenhar();
    try { const r = await B.pedir('lerCliente', d, undefined, 90000); Object.keys(r.ficha).forEach(k => { if (r.ficha[k]) aqui.f[k] = r.ficha[k]; }); aqui.avisos = r.avisos; aqui.ja = r.ja; aqui.lido = r.achou > 0; if (aqui.lido) aqui.texto = ''; if (aqui.f.e_rua || aqui.f.e_cep) aqui.f.outra = true; } catch (e) { if (e.sessao) sair(true); aqui.avisos = [e.message]; }
    aqui.lendo = ''; if (R === aqui) { desenhar(); const a = document.getElementById('ficha'); if (a && aqui.lido) a.scrollIntoView({ block: 'start' }); }
  }
  // Foto tirada na hora, sem galeria, com data, hora e nome por cima.
  const reduzir = (src, lado) => new Promise(ok => { const i = new Image(); i.onload = () => { const k = Math.min(1, lado / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.8)); }; i.onerror = () => ok(''); i.src = src; });
  async function naHora(titulo, dica, assunto) { let hora = ''; const foto = await Ler.camera(titulo, dica, 'livre', () => { hora = B.hora(); return [br(B.hoje()) + '  ' + hora, assunto + ' | ' + eu.nome + (E.teste ? ' | TESTE' : '')]; }); return foto ? { foto, hora: hora || B.hora() } : null; }
  const abrirCom = (h, r) => { R = { leva: r }; if (location.hash === '#/' + h) { tela = ''; desenhar(); } else ir(h); };

  // ---------------------------------------------------------------- toques
  async function fotografarCaixa(id) {
    const r = E.recebimentos.find(x => x.id === id), falta = r.vol ? r.vol - r.caixas.length : 0, lista = await Ler.camera(falta > 0 ? 'Faltam ' + B.pl(falta, 'caixa', 'caixas') : 'Fotos das caixas', 'Tire ou escolha quantas fotos quiser, com até 3 caixas em cada uma', 'caixa', null, 12), fotos = [].concat(lista || []); if (!fotos.length) return;
    // O que já estava na lista de conferência continua nela; só sai a ficha vazia de uma foto que não deu para ler.
    const antes = location.hash === '#/caixa/' + id && R.cs ? R.cs.filter(c => c.num || c.codProd || c.kg) : [], alvo = { foto: fotos[0], fotos, lidas: 0, achou: 0, vazias: 0 }; if (location.hash === '#/caixa/' + id) { R = alvo; desenhar(); } else { R = { leva: alvo }; if (location.hash.startsWith('#/rec/')) ir('caixa/' + id); else trocar('caixa/' + id); }
    // Lê duas fotos por vez; a ordem da lista é a das fotos. A mesma caixa em duas fotos conta uma vez só.
    const lidas = [], aqui = () => R === alvo || R.leva === alvo; let vez = 0; const leitor = async () => { while (vez < fotos.length && aqui()) { const i = vez++; lidas[i] = await Ler.etiquetas(fotos[i], E, r.itens); alvo.lidas++; alvo.achou += lidas[i].filter(c => c.num || c.codProd || c.kg).length; if (R === alvo) { alvo.foto = fotos[Math.min(alvo.lidas, fotos.length - 1)]; desenhar(); } } };
    await Promise.all([leitor(), leitor()]); if (R !== alvo) return;
    const cs = antes.slice(); lidas.flat().forEach(c => { if (c.num && cs.some(x => x.num === c.num)) return; if (!c.num && !c.codProd && !c.kg) alvo.vazias++; c.ja = jaTem(id, c); c.editar = !c.ja && (!c.codProd || !c.kg || !c.val); cs.push(c); });
    alvo.cs = cs; if (fotos.length === 1) alvo.vazias = 0; desenhar(); scrollTo(0, 0);
  }
  const jaTem = (id, c) => !!c.num && ((E.nums || []).includes(c.num) || E.caixas.concat((E.recebimentos.find(x => x.id === id) || { caixas: [] }).caixas).some(x => x.num === c.num));
  const A = {
    recomecar() { B.guarda('estado', null); base = E = null; R = {}; tela = ''; atualizar(); if (location.hash.replace(/^#\/?/, '')) ir(''); else desenhar(); },
    ir: v => ir(v), vistoCad: v => { const c = E.respCad.find(x => x.id === v); Fila.por('respostaVista', { cadastro: v }); ir(c.tipo === 'cadastrado' ? 'orcamento' : 'avisos'); }, recarregar: () => { R = {}; desenhar(); }, atualizar: () => { atualizar(); desenhar(); }, sair: () => { if (Fila.itens.length) return B.aviso('Espere enviar o que está guardado no celular antes de trocar de pessoa.'); sair(); },
    quem: v => { R = { nomes: R.nomes, nome: v }; desenhar(); }, ativar: () => { R.ativar = !R.ativar; desenhar(); },
    async entrar(v, b) { if (!/^\d{6}$/.test(R.pin || '')) return B.aviso('O PIN tem 6 números.'); b.disabled = true;
      try { const r = await B.pedir('entrar', { nome: R.nome, pin: R.pin, codigo: R.ativar ? R.codigo || ' ' : undefined }); B.guarda('token', r.token); eu = { nome: r.nome, papel: r.papel }; B.guarda('eu', eu); R = {}; trocar(''); atualizar(); desenhar(); Fila.enviar(); }
      catch (e) { b.disabled = false; if (e.ativar) { R.ativar = true; desenhar(); } B.aviso(e.message); } },
    temp(v) { const t = B.num(R.temp); R.temp = String(B.r2((isNaN(t) ? (E.freezer.ultima ? E.freezer.ultima.temp : 3) : t) + (isNaN(t) ? 0 : Number(v)))).replace('.', ','); desenhar(); },
    async fotoTemp() { const f = await naHora('Foto do termômetro', 'Mostre o número do termômetro', 'Temperatura do freezer'); if (f) { R.fotoT = f; desenhar(); } },
    rot(v) { if (R.rot[v]) delete R.rot[v]; else R.rot[v] = 1; desenhar(); }, emb(v) { R.emb = v === '1'; desenhar(); },
    async salvarFreezer() { const t = B.num(R.temp), rot = Object.keys(R.rot || {}).filter(k => R.rot[k]), L = E.freezer.limite; if (isNaN(t) && !rot.length) return B.aviso(R.fotoT ? 'Escreva a temperatura que aparece na foto.' : 'Escreva a temperatura ou marque uma rotina.'); if (R.fotoT && isNaN(t)) return B.aviso('Escreva a temperatura que aparece na foto.'); if (!isNaN(t) && !R.fotoT) return B.aviso('Falta a foto do termômetro.'); if (!isNaN(t) && (t < L.min || t > L.max) && !(R.feito || '').trim()) return B.aviso('Escreva o que foi feito.');
      await Fila.por('freezer', { temp: isNaN(t) ? '' : t, dia: B.hoje(), hora: R.fotoT ? R.fotoT.hora : B.hora(), rotinas: rot, feito: R.feito || '', fotos: { temp: R.fotoT ? { ...R.fotoT, mini: await reduzir(R.fotoT.foto, 300) } : undefined } }); B.aviso('Freezer salvo.'); ir(''); },
    async buscarNotas() { R.lendo = 'Procurando no e-mail'; desenhar(); const eu_ = R; try { const r = await B.pedir('notas', {}, undefined, 120000); eu_.notas = r.notas; } catch (e) { B.aviso(e.message); } eu_.lendo = ''; if (R === eu_) desenhar(); },
    async fotoNota() {
      const foto = await Ler.camera('Foto da nota', 'Enquadre a nota inteira, com boa luz', 'nota'); if (!foto) return; R.lendo = 'Lendo a nota'; desenhar(); let n, falha = '', notas; const aqui = R;
      try { const r = await Ler.nota(foto); n = { ...r.nota, origem: r.origem, por: r.por }; notas = r.chegaram; if (r.vazia) falha = r.etiqueta ? 'Esta foto é da etiqueta de uma caixa. Primeiro escolha a nota; as caixas você fotografa em seguida.' : 'Não consegui ler esta foto. Tente de novo mais perto e com luz, sem sombra.'; } catch (e) { falha = e.message + ' A foto ficou guardada. Digite os dados da nota.'; n = { itens: [], origem: 'Foto' }; } if (R !== aqui) return;
      n.itens = n.itens.map(i => ({ ...i, cod: (prodDoItem(i) || {}).cod || '', kg: n.origem === 'XML' ? i.kg : i.kg ? String(i.kg).replace('.', ',') : '' })); if (!n.itens.length) n.itens.push({ cod: '', kg: '' }); abrirCom('nota', { n, foto, falha, notas });
    },
    usarNota: v => { const n = R.notas[v], a = E.recebimentos.find(r => r.nota === n.nota && !r.erro); if (a) return ir('rec/' + a.id); if (n.feita) return B.aviso(JA, 9000); abrirCom('nota', { n: { ...n, origem: 'XML' }, foto: /etiqueta de uma caixa/.test(R.falha || '') ? undefined : R.foto }); }, notaMao: () => abrirCom('nota', { n: { origem: 'Digitada', forn: '', nota: '', vol: '', itens: [{ cod: '', kg: '' }] }, falha: 'Copie os dados da nota de papel.' }),
    maisItem: () => { R.n.itens.push({ cod: '', kg: '' }); desenhar(); }, tirarItem: v => { R.n.itens.splice(v, 1); desenhar(); },
    async abrirNota() {
      const n = R.n, itens = n.origem === 'XML' ? n.itens : n.itens.filter(i => i.cod || i.kg).map(i => { const p = E.produtos.find(x => x.cod === i.cod) || {}; return { etq: p.etq || i.etq || '', ean: p.ean || i.ean || '', nome: p.nome || '', kg: B.num(i.kg), vals: i.vals || [], cod: i.cod }; });
      if (!String(n.nota || '').replace(/\D/g, '')) return B.aviso('Falta o número da nota.'); if (!String(n.forn || '').trim()) return B.aviso('Falta o nome do fornecedor.'); if (itens.some(i => !i.nome || !(i.kg > 0))) return B.aviso('Confira o corte e o peso de cada item.');
      const num = String(n.nota).replace(/\D/g, '').replace(/^0+/, ''), a = E.recebimentos.find(r => r.nota === num && !r.erro); if (a) { B.aviso('O recebimento desta nota já estava aberto.'); return trocar('rec/' + a.id); }
      const id = B.novoId(); await Fila.por('recebimento', { tipo: 'Nota', nota: num, forn: n.forn, chave: n.chave, vol: Number(n.vol) || 0, itens, origem: n.origem, foto: R.foto || '' }, id); trocar('rec/' + id);
    },
    async freezerCaixas() { const r = E.recebimentos.find(x => x.tipo === 'Freezer' && !x.erro); if (r) return ir('rec/' + r.id); const id = B.novoId(); await Fila.por('recebimento', { tipo: 'Freezer', itens: [], origem: 'Freezer' }, id); ir('rec/' + id); },
    fotoCaixa: fotografarCaixa, editarCaixa: v => { R.cs[v].editar = true; desenhar(); }, tirarFicha: v => { R.cs.splice(v, 1); if (R.cs.length) desenhar(); else history.back(); },
    async okCaixa(id) {
      const r = E.recebimentos.find(x => x.id === id), cs = R.cs, varias = cs.length > 1; if (R.salvando) return; cs.forEach(c => { c.ja = jaTem(id, c); });
      const para = (i, t) => { cs[i].editar = true; desenhar(); const e = document.getElementById('cx' + i); if (varias && e) e.scrollIntoView({ block: 'start' }); B.aviso(t, 8000); };
      for (let i = 0; i < cs.length; i++) {
        const c = cs[i], falta = !c.codProd ? 'o corte' : !(c.kg > 0.5 && c.kg < 60) ? 'o peso' : !c.val ? 'a validade' : ''; if (c.ja) continue;
        if (falta) return para(i, 'Confira ' + falta + (varias ? ' da caixa ' + (i + 1) : '') + '.'); if (c.val < B.hoje()) return para(i, 'Essa caixa está vencida. Separe e avise o Rodrigo.');
        if (!c.lote && !c.semLote) { c.semLote = true; return para(i, 'Escreva o lote da etiqueta. Se ele não aparece, toque em OK de novo.'); }
      }
      const novas = cs.filter(c => !c.ja); if (!novas.length) return desenhar(); R.salvando = 1; const uma = cs.length === 1 && R.fotos.length === 1; const n = r.caixas.length + novas.length;
      for (const c of novas) await Fila.por('caixa', { rec: id, codProd: c.codProd, kg: B.r3(c.kg), val: c.val, fab: c.fab, lote: c.lote, num: c.num, etq: c.etq, foto: c.foto });
      B.aviso(novas.length > 1 ? novas.length + ' caixas guardadas.' : 'Caixa guardada.', 2500); trocar('rec/' + id); if (r.vol && n < r.vol && uma) fotografarCaixa(id);
    },
    async tirarCaixa(v) { if (R.tirar !== v) { R.tirar = v; return B.aviso('Toque de novo para tirar essa caixa da lista.'); } const f = Fila.itens.find(x => x.acao === 'caixa' && x.id === v); if (f && !Fila.enviando) await Fila.tirar(f.n); else await Fila.por('caixaApagar', { caixa: v }); },
    async fecharRec(id) { const r = E.recebimentos.find(x => x.id === id), t = B.num(R.temp); if (r.tipo === 'Nota') { if (!r.caixas.some(c => !c.erro)) return B.aviso('Nenhuma caixa foi aceita ainda. Fotografe as caixas primeiro.'); if (R.emb === undefined) return B.aviso('Marque se as embalagens estão inteiras.'); if (isNaN(t)) return B.aviso('Falta a temperatura da carne na chegada.'); }
      await Fila.por('fecharRecebimento', { rec: id, temp: isNaN(t) ? '' : t, embalagem: R.emb !== false }); B.aviso(r.caixas.some(c => !c.erro) ? 'Recebimento fechado. As caixas entram no estoque.' : 'Fechado, sem caixa nova.'); ir('estoque'); },
    cliente: v => abrirCom('pedido', { cli: v }), apelido: () => { R.ap = (E.clientes.find(c => c.cod === R.cli) || {}).apelido || ''; desenhar(); },
    async salvarApelido() { const a = R.ap.trim(); delete R.ap; await Fila.por('apelido', { cod: R.cli, apelido: a }); },
    marcar(v) { R.sel = R.sel.includes(v) ? R.sel.filter(x => x !== v) : R.sel.concat(v); desenhar(); },
    async enviarPedido(v, b) {
      if (!R.venc) return B.aviso('Falta a data do vencimento.'); const fr = (R.frete || '').trim() ? B.num(R.frete) : 0; if (isNaN(fr)) return B.aviso('Confira o frete.');
      const meus = meusPrecos(), ruim = Object.keys(R.pr || {}).some(k => !(B.num(R.pr[k]) > 0)); if (ruim) return B.aviso('Confira o preço por kg.');
      const cs = R.sel.map(i => E.caixas.find(c => c.id === i)), total = B.r2(itensPed(cs, meus).reduce((s, i) => s + i.total, 0) + fr), dados = { cliente: R.cli, caixas: R.sel, pedido: v || undefined, pag: R.pag, venc: R.venc, frete: fr, total, precos: Object.fromEntries(Object.entries(meus).filter(x => cs.some(c => c.codProd === x[0]))) }, k = 'pedido:' + JSON.stringify(dados); T[k] = T[k] || B.novoId(); const id = v || T[k];
      const r = await direto(b, 'pedido', dados, k); await atualizar(true); if (r) { R = { leva: { avisoOrc: r.aviso } }; return ir('pronto/' + id); } if (!v && E.pedidos.some(p => p.id === id)) ir('pronto/' + id); // parou no meio: a tela seguinte mostra o que falta
    },
    async concluirOrc(id, b) { const r = await direto(b, 'concluirOrcamento', { pedido: id }); await atualizar(true); if (r) R.avisoOrc = r.aviso; desenhar(); },
    async virarPedido(id, b) { if (await direto(b, 'virarPedido', { pedido: id })) { await atualizar(true); if (gestao()) return ir('aprovar/' + id); B.aviso('Pedido enviado para o Rodrigo aprovar.'); ir('entregas'); } },
    async cancelar(v, b) { if (!R.certeza) { R.certeza = 1; return B.aviso('Toque de novo para cancelar o pedido.'); } if (await direto(b, 'cancelar', { pedido: v })) { B.aviso('Pedido cancelado. As caixas voltaram ao estoque.'); ir(''); atualizar(true); } },
    usarCliente: v => abrirCom('pedido', { cli: v }),
    async fotoCliente() { const f = await Ler.camera('Dados do cliente', 'Cartão CNPJ, documento ou print da conversa', 'nota'); if (f) lerCliente({ foto: f }); },
    lerTexto() { if (!(R.texto || '').trim()) return B.aviso('Cole os dados do cliente primeiro.'); lerCliente({ texto: R.texto }); },
    buscarCnpj() { if ((R.f.doc || '').replace(/[^A-Za-z0-9]/g, '').length !== 14) return B.aviso('Digite o CNPJ inteiro para buscar.'); lerCliente({ texto: R.f.doc, ie: R.f.ie || '' }); },
    outraEntrega() { R.f.outra = true; desenhar(); }, mesmaEntrega() { Object.keys(R.f).filter(k => k.startsWith('e_')).forEach(k => { R.f[k] = ''; }); R.f.outra = false; desenhar(); },
    async pedirCadastro(id, b) {
      const f = R.f, dono = gestao(); if (!f.nome.trim()) return B.aviso('Falta o nome.');
      if (dono) { const falta = [['doc', 'o CNPJ ou CPF'], ['cep', 'o CEP'], ['rua', 'a rua'], ['bairro', 'o bairro']].find(x => !f[x[0]].trim()); if (falta) return B.aviso('Falta ' + falta[1] + '.'); }
      const chave = JSON.stringify(f); if (!id && R.cad && R.cad.chave === chave) id = R.cad.id; // a primeira parte já foi gravada
      if (!id) { T['cad' + chave] = T['cad' + chave] || B.novoId(); const novo = T['cad' + chave]; if (!await direto(b, 'clienteNovo', { ficha: f }, 'cad' + chave)) return; id = novo; if (R.f === f) R.cad = { id, chave }; }
      if (!dono) { B.aviso('Mandado para o Rodrigo conferir.'); ir(''); return atualizar(true); }
      const r = await direto(b, 'clienteOk', { cadastro: id, ficha: f }, 'cliok' + id); await atualizar(true); if (r) { B.aviso(E.teste ? 'Cliente de teste cadastrado. Nada foi para o e-Gestor.' : 'Cliente cadastrado no e-Gestor.'); abrirCom('pedido', { cli: r.cod }); } else if (location.hash === '#/clientenovo') { R = { leva: { f, cad: R.cad } }; trocar('clientenovo/' + id); }
    },
    async recusarCadastro(id, b) { if (!R.certeza) { R.certeza = 1; return B.aviso('Toque de novo para recusar este cadastro.'); } if (await direto(b, 'clienteRecusar', { cadastro: id })) { B.aviso('Cadastro recusado.'); ir(''); atualizar(true); } },
    async estoqueTeste(v, b) { const r = await direto(b, 'estoqueTeste', {}); if (r) { await atualizar(true); desenhar(); B.aviso(r.caixas ? r.caixas + ' caixas de teste no estoque.' : 'Estoque de teste pronto.'); } },
    async devolver(v, b) { if (!R.dev) { R.dev = 1; desenhar(); document.getElementById('mot').focus(); return; } if (!(R.motivo || '').trim()) return B.aviso('Escreva o motivo.'); if (await direto(b, 'devolver', { pedido: v, motivo: R.motivo })) { B.aviso('Devolvido para o Nicolas.'); ir(''); atualizar(true); } },
    async aprovar(v, b) { const p = E.pedidos.find(x => x.id === v), r = await direto(b, 'aprovar', { pedido: v, total: p.total }, 'aprovar' + v); await atualizar(true); if (r) { B.aviso(r.aviso || 'Pedido aprovado. Já pode separar.', r.aviso ? 12000 : 5000); trocar('pronto/' + v); } },
    async pdf(v) {
      const venda = ['Aprovado', 'Separado', 'Saiu', 'Entregue'].includes(E.pedidos.find(x => x.id === v).sit);
      try {
        if (!R.pdf || R.pdfVenda !== venda) { const d = await B.pedir('pdf', { pedido: v }); R.pdf = new File([await Pdf.gerar(d)], `${d.venda ? 'Pedido' : 'Orcamento'}-${d.orc}-Carnelo.pdf`, { type: 'application/pdf' }); R.pdfVenda = venda; const l = new FileReader(); l.onload = () => B.pedir('guardarPdf', { pedido: v, venda: d.venda, pdf: l.result }, B.novoId(), 90000).catch(e => console.error(e)); l.readAsDataURL(R.pdf); }
        await mandar(R.pdf);
      } catch (e) { if (e.sessao) sair(true); B.aviso(e.message); }
    },
    async conferirNota(v) {
      try { const nc = await B.pedir('conferirNota', { pedido: v }, undefined, 90000); if (location.hash === '#/emitir/' + v) { R.nc = nc; desenhar(); } else abrirCom('emitir/' + v, { nc }); } catch (e) { if (e.sessao) sair(true); B.aviso(e.message, 8000); }
    },
    async emitirNota(v, b) {
      const r = await direto(b, 'emitirNota', { pedido: v, total: R.nc.total }, 'emitir' + v); await atualizar(true); if (location.hash !== '#/emitir/' + v) return; if (!r) return A.conferirNota(v);
      B.aviso(r.aviso || (r.repetido ? 'Pronto. Confira a nota no pedido.' : r.exemplo ? 'Nota de exemplo criada. Agora você pode enviar.' : 'Nota ' + r.num + (r.boleto ? ' e boleto emitidos' : ' emitida') + '. Agora você pode enviar.'), r.aviso ? 12000 : 6000); trocar('pronto/' + v);
    },
    async mandarNota(v) {
      try {
        if (!R.nota) {
          const n = await B.pedir('notaPdf', { pedido: v }, undefined, 90000), arq = async (u, nome) => new File([await (await fetch(u)).blob()], nome, { type: 'application/pdf' });
          R.nota = n.teste ? [new File([await Pdf.gerar({ ...await B.pedir('pdf', { pedido: v }), nota: true })], `Nota-${n.num}-Carnelo.pdf`, { type: 'application/pdf' })] : [await arq(n.pdf, `Nota-${n.num}-Carnelo.pdf`)].concat(n.boleto ? [await arq(n.boleto.pdf, `Boleto-${n.boleto.num}-Carnelo.pdf`)] : []);
          if (n.semBoleto) B.aviso('Esta venda ainda não tem boleto. Vai só a nota.', 8000);
        }
        await mandar(R.nota);
      } catch (e) { if (e.sessao) sair(true); B.aviso(e.message, 8000); }
    },
    async buscarNota(v, b) { const r = await direto(b, 'buscarNota', { pedido: v }); await atualizar(true); if (!r) R.semNota = 1; else B.aviso(E.teste ? 'Nota de exemplo criada. Agora você pode enviar.' : 'Nota ' + (r.num || '') + ' encontrada. Agora você pode enviar.'); desenhar(); },
    async liberarPreco(v, b) { const r = await direto(b, 'liberarPreco', { pedido: v }); await atualizar(true); if (r) { B.aviso(r.aviso || 'Preço liberado. O orçamento foi criado.', r.aviso ? 9000 : 5000); } desenhar(); },
    marcarPreco: v => { R.m = R.m.includes(v) ? R.m.filter(x => x !== v) : R.m.concat(v); desenhar(); }, desmarcar: () => { R.m = []; desenhar(); },
    async copiarPrecos(v) { const l = tabela().filter(p => !v || R.m.includes(p.id)); B.aviso(await copiar(textoPrecos(l)) ? 'Copiado. Agora é só colar na conversa do cliente.' : 'O celular não deixou copiar. Mande a tabela em PDF.'); },
    tabelaPdf: () => comErro(async () => { if (!R.tab) { R.tab = new File([await Pdf.tabela({ data: br(E.hoje), itens: tabela() })], `Tabela-Carnelo-${E.hoje.split('-').reverse().join('-')}.pdf`, { type: 'application/pdf' }); } await mandar(R.tab); }),
    async salvarAjustes(v, b) { const m = R.margem === undefined ? E.ajustes.margem : B.num(R.margem), l = R.limite === undefined ? E.ajustes.limite : B.num(R.limite); if (isNaN(m) || isNaN(l)) return B.aviso('Confira os números.'); if (await direto(b, 'ajustes', { margem: m, limite: l, frete: { ligado: R.fr.ligado, valor: B.num(R.fr.valor), kg: B.num(R.fr.kg), menor: B.num(R.fr.menor) } })) { B.aviso('Salvo.'); await atualizar(true); delete R.margem; delete R.limite; delete R.fr; await verNovos(true); desenhar(); } },
    freteNoPreco: v => { R.fr.ligado = v === '1'; desenhar(); }, carro: v => { R.fr.valor = Number(v); desenhar(); },
    async custoCarro(dia, b) { const v = B.num(R.custo); if (!(v >= 0)) return B.aviso('Escreva quanto o carro custou.'); if (await direto(b, 'custoCarro', { dia, custo: v })) { await atualizar(true); R.mudar = 0; desenhar(); } }, mudarCusto: () => { R.mudar = 1; desenhar(); },
    async notaTeste(v, b) { if (await direto(b, 'notaTeste', {})) { await verNovos(true); if (novos.length) ir('conferir/' + novos[novos.length - 1].chave); } },
    marcarNovo: v => { const r = R.it[v]; r.on = !r.on; const i = novos.find(x => x.chave === tela.split('/')[1]).itens.find(x => x.cod === v); if (Math.abs(B.num(r.preco) - (r.on ? i.preco : i.novo)) < 0.005) r.preco = (r.on ? i.novo : i.preco).toFixed(2).replace('.', ','); desenhar(); }, precoMao: () => { R.mao = !R.mao; desenhar(); },
    async precosOk(ch, b) {
      const itens = Object.keys(R.it).filter(k => R.it[k].on).map(k => ({ cod: k, preco: B.num(R.it[k].preco) })); if (itens.some(i => !(i.preco > 0))) return B.aviso('Confira os preços.');
      const r = await direto(b, 'precosOk', { chave: ch, itens }, 'precos' + ch); await atualizar(true); await verNovos(true); if (r) { B.aviso(r.aviso || (r.mudou ? B.pl(r.mudou, 'preço atualizado', 'preços atualizados') + '.' : 'Preços mantidos.'), r.aviso ? 9000 : 5000); trocar('precos'); }
    },
    trocar: v => trocar(v),
    async corteC(v) { const [n, f] = v.split('|'), x = E.cortes[n], id = B.novoId(); await Fila.por('compraItem', { item: { id, novo: true, corte: x.nome, marca: x.marca, cx: x.cx, un: 'cx', qtd: 1, cliente: '', forn: f || '' } }); trocar('compraitem/' + id); },
    fornIt(f) { R.it.forn = f; Fila.por('compraForn', { forns: { [R.it.id]: f } }); desenhar(); }, mudaMin: () => { R.mins = R.mins ? 0 : Object.fromEntries(FORNS.map(f => [f, { ...fornDe(f).min }])); desenhar(); }, unMin: v => { const [f, u] = v.split('|'); FORNS.forEach((g, i) => { const e = document.getElementById('min' + i); if (e) R.mins[g].qtd = B.num(e.value) || 0; }); R.mins[f].un = u; desenhar(); },
    async salvarMin(v, b) { FORNS.forEach((g, i) => { R.mins[g].qtd = B.num(document.getElementById('min' + i).value) || 0; }); if (await direto(b, 'minimos', { min: R.mins })) { R.mins = 0; B.aviso('Salvo.'); } desenhar(); },
    unC: v => { R.it.un = v; mudouC(); desenhar(); }, qtdC: v => { const n = R.it.un === 'kg' ? 5 : 1; R.qtd = numQ(Math.max(n, B.r3((B.num(R.qtd) || 0) + Number(v) * n))); mudouC(); desenhar(); },
    async tirarItemC() { clearTimeout(relogioC); salvarC = null; await Fila.por('compraItem', { item: { id: R.it.id, apagar: true } }); trocar('compra'); },
    async fornC(v) { const [id, f] = v.split('|'), x = compraDe().itens.find(k => k.id === id); if (x) await Fila.por('compraForn', { forns: { [id]: f } }); },
    async tudoC(f) { const l = compraDe().itens, forns = {}, fora = l.filter(x => tem(x).length && !tem(x).includes(f)); l.forEach(x => { if (!fora.includes(x)) forns[x.id] = f; }); if (Object.keys(forns).length) await Fila.por('compraForn', { forns }); if (fora.length) B.aviso(B.pl(fora.length, 'corte não está', 'cortes não estão') + ` na tabela do ${f}: ${fora.map(nomeCorte).join(', ')}. Escolha à mão.`, 8000); },
    async compraEnviar() { if (!await assentarC()) return desenhar(); if (compraDe() && await direto(null, 'compraEnviar', {})) B.aviso('Pronto, está com o Rodrigo.'); desenhar(); },
    async compraVoltar(v, b) { if (await direto(b, 'compraVoltar', { compra: v })) desenhar(); },
    async copiarCompra(v) { const a = compraDe(), c = FORNS.includes(v) ? { itens: a.itens.filter(x => x.forn === v), recado: R.recado === undefined ? a.recado : R.recado.trim() } : E.compras.find(x => x.id === v), ok = await copiar(textoCompra(c, c.recado)); B.aviso(ok ? 'Copiado. Agora é só colar na conversa do fornecedor.' : 'O celular não deixou copiar.'); },
    async compraFeita(f) {
      if (R.certeza !== f) { R.certeza = f; return desenhar(); } R.certeza = 0; await guardarC(); const vi = c => c && JSON.stringify([c.recado, textoItens(c.itens.filter(x => x.forn === f))]), antes = vi(compraDe()); if (!await assentarC()) return desenhar();
      const c = compraDe(); if (!c || vi(c) !== antes) { B.aviso('O pedido mudou agora há pouco. Confira e copie de novo.', 8000); return desenhar(); } if (await direto(null, 'compraFeita', { forn: f, rev: c.rev })) B.aviso('Guardado em Já pedidos.'); desenhar(); },
    abreCorte: v => { R.ab = R.ab || []; R.ab = R.ab.includes(v) ? R.ab.filter(x => x !== v) : R.ab.concat(v); desenhar(); },
    filtro: v => { R.filtro = v; R.max = 0; desenhar(); }, filtraMarca: v => { R.marca = v; desenhar(); }, maisDocs: () => { R.max = (R.max || 40) + 40; desenhar(); }, relerDocs: () => { R.erro = ''; R.leu = 0; desenhar(); },
    abrirDoc: v => comErro(async () => { const f = await arquivo(v), u = URL.createObjectURL(f); setTimeout(() => URL.revokeObjectURL(u), 3e5); if (!window.open(u, '_blank')) B.aviso('Arquivo pronto. Toque de novo para abrir.'); }),
    mandarDoc: v => comErro(async () => mandar(await arquivo(v))), mandarTudo: () => comErro(async () => { const d = docs.docs.find(x => x.cod === tela.split('/')[1]), fs = []; for (const v of d.notas.map((n, i) => 'nota:' + i).concat(d.boletos.map((n, i) => 'boleto:' + i))) fs.push(await arquivo(v)); await mandar(fs); }),
    mandarXml: v => comErro(() => mandar(new File([R.x.xml], `NF-${v}.xml`, { type: 'text/xml' }))),
    async verComo(v) {
      if (Fila.itens.length) return B.aviso('Espere enviar o que está guardado no celular antes de trocar.'); const antes = B.guarda('como'); B.guarda('como', v || null);
      try { base = await B.pedir('estado'); base.em = Date.now(); Fila.enviados = []; eu = base.eu; docs = null; B.guarda('docs', null); novosEm = 0; novos = []; verNovos(); B.guarda('estado', base); B.guarda('eu', eu); R = {}; montar(); vistos = topos(); desenhar(); scrollTo(0, 0); } catch (e) { B.guarda('como', antes); B.aviso(e.message); }
    },
    async nf(v, b) { if (await direto(b, 'notaEmitida', { pedido: v })) { await atualizar(true); desenhar(); } },
    async fotoSeparar(id) {
      const faltam = E.pedidos.find(x => x.id === id).caixas.filter(c => !c.conf).length, lista = await Ler.camera('Conferir as caixas', faltam > 1 ? 'Tire ou escolha quantas fotos quiser, com até 3 caixas em cada uma' : 'Mostre a etiqueta da caixa', 'caixa', null, faltam > 1 ? 12 : 0), fotos = [].concat(lista || []); if (!fotos.length) return;
      R.erro = ''; const aqui = R, frase = n => { aqui.lendo = fotos.length > 1 ? `Conferindo ${B.pl(fotos.length, 'foto', 'fotos')}, ${n} de ${fotos.length}` : 'Conferindo as etiquetas'; if (R === aqui) desenhar(); }; frase(1);
      // Lê duas fotos por vez. A mesma caixa em duas fotos conta uma vez só.
      const lidas = []; let vez = 0, prontas = 0; const leitor = async () => { while (vez < fotos.length && R === aqui) { const i = vez++; try { lidas[i] = (await Ler.separar(fotos[i])).map(x => Ler.interpretar(x.codigos)); } catch (e) { console.error(e); lidas[i] = []; } if (++prontas < fotos.length) frase(prontas + 1); } }; await Promise.all([leitor(), leitor()]);
      aqui.lendo = ''; if (R !== aqui) return; const ls = lidas.flat().filter((c, i, a) => !c.num || a.findIndex(x => x.num === c.num) === i);
      const p = E.pedidos.find(x => x.id === id), f = p.caixas.filter(x => !x.conf), certas = [], ruins = [];
      ls.filter(c => c.num).forEach(c => { const prod = E.produtos.find(x => c.etq && x.etq === c.etq), k = f.find(x => x.num === c.num) || f.find(x => !x.num && !certas.includes(x) && prod && x.codProd === prod.cod && c.kg && Math.abs(x.kg - c.kg) < 0.0005);
        if (k) certas.push(k); else ruins.push(p.caixas.some(x => x.conf && x.num === c.num) ? 'A caixa nº ' + c.num + ' já foi conferida.' : 'Caixa errada: a nº ' + c.num + (prod ? ' é ' + prod.nome + ' e' : '') + ' não é deste pedido.'); });
      R.erro = ruins.join(' ') || (certas.length ? '' : 'Não consegui ler o QR Code da etiqueta. Chegue mais perto e tente de novo.'); if (certas.length) B.aviso(certas.length > 1 ? certas.length + ' etiquetas conferem.' : 'Etiqueta confere.', 2500);
      for (const k of certas) await Fila.por('separar', { pedido: id, caixa: k.id }); desenhar();
    },
    mao: () => { R.mao = 1; desenhar(); }, async confereMao(v) { const p = E.pedidos.find(x => x.caixas.some(c => c.id === v)); await Fila.por('separar', { pedido: p.id, caixa: v }); },
    async naoEntregue(id, b) { if (!R.certeza) { R.certeza = 1; return desenhar(); } const r = await direto(b, 'naoEntregue', { pedido: id }, 'volta' + id); if (r) { B.aviso('O pedido voltou para Pronto para entregar.'); trocar('entregas'); } },
    quemLeva: v => { R.levaQuem = v; desenhar(); scrollTo(0, 0); },
    // Com um pedido só, pula a escolha e já traz o caminho; com mais, mostra os que podem ir juntos, todos marcados.
    async levaEntregador(id) {
      const l = paraRota().map(p => p.id); if (l.length > 1) return abrirCom('rota', { ped: l });
      try { const eu_ = R, r = await B.pedir('rotaOrdem', { pedidos: [id] }, undefined, 90000); if (R === eu_) abrirCom('rota', { ped: [id], ordem: r.pedidos, trechos: r.trechos, achou: r.achou }); } catch (e) { if (e.sessao) sair(true); B.aviso(e.message, 8000); }
    },
    async saiuEntrega(id) { if (!(R.entregador || '').trim()) return B.aviso('Escreva o nome do entregador.'); const t = B.num(R.temp); if (R.salvando) return; R.salvando = 1; await Fila.por('sair', { pedido: id, entregador: R.entregador.trim(), temp: isNaN(t) ? '' : t }); B.aviso('Saída registrada. Falta a foto do canhoto.'); ir('entregas'); },
    rotaPed(v) { R.ped = R.ped.includes(v) ? R.ped.filter(x => x !== v) : R.ped.concat(v); desenhar(); }, rotaDia(v) { R.dia = v; desenhar(); },
    async rotaOrdem() { try { const eu_ = R, r = await B.pedir('rotaOrdem', { pedidos: R.ped }, undefined, 90000); if (R !== eu_) return; R.ordem = r.pedidos; R.trechos = r.trechos; R.achou = r.achou; desenhar(); scrollTo(0, 0); } catch (e) { if (e.sessao) sair(true); B.aviso(e.message, 8000); } },
    rotaMove(v) { const [i, d] = v.split('|').map(Number), o = R.ordem; [o[i], o[i + d]] = [o[i + d], o[i]]; R.trechos = []; R.achou = false; R.mexeu = 1; desenhar(); },
    async rotaCriar(v, b) { if (!(R.entregador || '').trim()) return B.aviso('Escreva o nome do entregador.'); const r = await direto(b, 'rotaCriar', { pedidos: R.ordem, entregador: R.entregador, dia: R.dia || B.hoje() }); if (!r) return; if (!r.senha) { await atualizar(true); B.aviso('A rota já estava criada. Gere outra senha para mandar.'); return trocar('entregas'); } if (!(E.rotas || []).some(x => x.id === r.rota)) await atualizar(true); R = { leva: { senha: r.senha } }; trocar('rota/' + r.rota); },
    async rotaSenha(id, b) { const r = await direto(b, 'rotaSenha', { rota: id }); if (r && r.senha) { R.senha = r.senha; desenhar(); scrollTo(0, 0); } else if (r) B.aviso('Toque de novo para gerar a senha.'); },
    // Abre a lista de aplicativos do celular: quem tem dois WhatsApp escolhe qual. Sem essa lista (computador), vai para o WhatsApp direto.
    async rotaZap(id) {
      const text = msgRota(E.rotas.find(x => x.id === id)), direto_ = () => open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
      if (!navigator.share) return direto_(); try { await navigator.share({ text }); } catch (e) { if (e.name !== 'AbortError') direto_(); }
    },
    async rotaCopiar(id) { B.aviso(await copiar(msgRota(E.rotas.find(x => x.id === id))) ? 'Copiado. Cole na conversa do entregador.' : 'Não consegui copiar.'); },
    async rotaEncerrar(id, b) { if (!R.certeza) { R.certeza = 1; return desenhar(); } if (await direto(b, 'rotaEncerrar', { rota: id })) { B.aviso('Rota encerrada. O link não abre mais.'); trocar('entregas'); } },
    limparSig: () => { R.assinou = 0; desenhar(); }, async fotoComp() { const f = await Ler.camera('Comprovante', 'Enquadre a assinatura ou a caixa entregue', 'livre'); if (f) { R.foto = f; desenhar(); } },
    async confirmarEntrega(id) { if (!(R.recebeu || '').trim()) return B.aviso('Escreva o nome de quem recebeu.'); if (!R.foto && !(R.assinou > 5)) return B.aviso('Falta a assinatura ou a foto.'); const t = B.num(R.temp), foto = R.foto || sigFoto(); if (R.salvando) return; R.salvando = 1;
      await Fila.por('entregar', { pedido: id, recebeu: R.recebeu, foto, temp: isNaN(t) ? '' : t, dia: B.hoje() }); B.aviso('Entrega registrada.'); ir('entregas'); },
    filaDeNovo: v => Fila.soltar(Fila.itens.find(r => r.n === Number(v))), filaApagar: v => { if (R.certeza !== Number(v)) { R.certeza = Number(v); return desenhar(); } Fila.tirar(Number(v)); }
  };
  app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'SELECT' || b.disabled || ocupado || !A[b.dataset.a]) return; const a = b.dataset.a, r = A[a](b.dataset.v, b); if (r && r.then && ESPERA[a]) ocupar(ESPERA[a], r); });
  app.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (d.r) { R[d.r] = t.value; if (d.vivo) desenhar(); if (d.sal) mudouC(); }
    if (d.pr) { (R.pr = R.pr || {})[d.pr] = t.value; desenhar(); } if (d.novo) { R.it[d.novo].preco = t.value; R.it[d.novo].on = true; desenhar(); }
    if (d.fr) { R.fr[d.fr] = t.value; desenhar(); }
    if (d.f) { R.f[d.f] = t.value; if (/^(e_)?cep$/.test(d.f)) R.f[(d.f === 'cep' ? '' : 'e_') + 'ibge'] = ''; } if (d.n) R.n[d.n] = t.value; if (d.i) R.n.itens[d.i][d.c] = t.value;
    if (d.k) { const c = R.cs[d.b]; c[d.k] = d.k === 'kg' ? B.num(t.value) || 0 : t.value; delete c.duvida[d.k]; const s = t.closest('label').querySelector('.t'); if (s) s.remove(); if (d.k === 'codProd') c.aviso = ''; }
  });
  app.addEventListener('change', e => { if (e.target.dataset.a === 'prod') { R.prod = e.target.value; desenhar(); } });
  addEventListener('resize', encaixar); if (document.fonts) document.fonts.ready.then(encaixar);
  document.addEventListener('visibilitychange', () => { if (document.hidden) guardarC(); }); addEventListener('pagehide', () => { guardarC(); });
  addEventListener('hashchange', async () => { if (avisei) { avisei = 0; document.getElementById('aviso').hidden = true; } if (salvarC) await guardarC(); desenhar(); if (['', '#/', '#/entregas', '#/estoque', '#/precos'].includes(location.hash)) atualizar(true); });
  document.addEventListener('fila', () => { montar(); if (/^compra/.test(tela) && digitando()) selo(1); else desenhar(); }); document.addEventListener('enviado', () => { selo(1); atualizar(true); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { dormiu = Date.now(); return; } if (carregando && carregando < dormiu) { vez++; carregando = false; } /* consulta que o celular pausou não volta mais */ if (!document.querySelector('.cam')) { atualizar(true); Fila.enviar(); } });
  setInterval(olhar, 30000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.error(e));
  // Arruma o que ficou preso à toa: caixa que já está gravada, e registro marcado fora do modo teste pela falha da 1.13.0.
  async function limparFila() {
    for (const f of Fila.itens.filter(x => x.acao === 'caixa' && x.recusado && /já foi fotografada/.test(x.erro || ''))) await Fila.tirar(f.n);
    if (!B.guarda('arrumou1131') && base && base.teste) { B.guarda('arrumou1131', 1); for (const f of Fila.itens.filter(x => x.recusado && !x.teste && /antes de o app mudar para o modo teste/.test(x.erro || ''))) { f.teste = true; await Fila.soltar(f); } }
  }
  Fila.carregar().then(async () => { try { montar(); } catch (e) { console.error(e); B.guarda('estado', null); base = E = null; } desenhar(); await atualizar(!!base); await limparFila(); Fila.enviar(); });
})();
