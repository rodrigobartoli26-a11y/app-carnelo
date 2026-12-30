// Lista de escolha com a cara do app, no lugar da lista do celular. O <select> continua guardando o valor.
(function () {
  let fechar = null;
  const achar = s => s.id ? '#' + s.id : 'select' + Object.keys(s.dataset).map(k => `[data-${k}="${s.dataset[k]}"]`).join('');
  function abrir(s) {
    if (fechar) fechar();
    const cheia = s.options.length > 8 || s.dataset.busca !== undefined, q = achar(s), nome = s.getAttribute('aria-label') || (s.labels[0] ? (s.labels[0].querySelector('span') || s.labels[0]).textContent : 'Escolher'), e = document.createElement('div');
    e.className = 'folha'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', nome);
    e.innerHTML = `<div><div class="r"><h2 class="x">${B.esc(nome)}</h2><button class="volta" aria-label="Fechar">${B.ic('x', 26)}</button></div>${cheia ? `<div class="busca">${B.ic('bus')}<input class="in" placeholder="Escreva para buscar" aria-label="Buscar na lista" autocomplete="off"></div>` : ''}<ul>${[...s.options].map((o, i) => o.value === '' ? '' : `<li><button data-o="${i}" class="${o.selected ? 'on' : ''}" ${o.disabled ? 'disabled' : ''}><span class="x">${B.esc(o.text)}</span>${o.selected ? B.ic('ok') : ''}</button></li>`).join('')}</ul><p class="k nada" hidden>Nada encontrado.</p></div>`;
    if (cheia) { e.classList.add('cheia'); e.querySelector('.busca input').oninput = k => { const t = B.sem(k.target.value).split(/\s+/).filter(Boolean); let n = 0; e.querySelectorAll('li').forEach(l => { const v = B.sem(l.textContent), ok = t.every(w => v.includes(w)); l.hidden = !ok; if (ok) n++; }); e.querySelector('.nada').hidden = n > 0; e.querySelector('ul').scrollTop = 0; }; }
    const tecla = k => { if (k.key === 'Escape') fechar(); };
    fechar = () => { e.remove(); removeEventListener('popstate', fechar); removeEventListener('keydown', tecla); fechar = null; };
    addEventListener('popstate', fechar); addEventListener('keydown', tecla);
    e.onclick = k => {
      const b = k.target.closest('button'); if (k.target === e || (b && b.classList.contains('volta'))) return fechar(); if (!b || b.disabled) return;
      const a = document.querySelector(q), valor = s.options[Number(b.dataset.o)].value; fechar(); if (!a) return; // a tela pode ter sido redesenhada enquanto a lista estava aberta
      a.value = valor; a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true }));
    };
    document.body.append(e); (e.querySelector('.on') || e.querySelector('.volta')).focus();
  }
  document.addEventListener('click', e => {
    const l = e.target.closest('label,.sel'), s = l && (l.querySelector('select') || (l.control && l.control.tagName === 'SELECT' ? l.control : null)); if (!s) return;
    e.preventDefault(); if (!s.disabled) abrir(s);
  });
})();
