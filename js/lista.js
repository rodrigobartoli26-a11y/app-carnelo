// Lista de escolha com a cara do app, no lugar da lista do celular. O <select> continua guardando o valor.
(function () {
  let fechar = null;
  const achar = s => s.id ? '#' + s.id : 'select' + Object.keys(s.dataset).map(k => `[data-${k}="${s.dataset[k]}"]`).join('');
  function abrir(s) {
    if (fechar) fechar();
    const q = achar(s), nome = s.getAttribute('aria-label') || (s.labels[0] ? (s.labels[0].querySelector('span') || s.labels[0]).textContent : 'Escolher'), e = document.createElement('div');
    e.className = 'folha'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', nome);
    e.innerHTML = `<div><div class="r"><h2 class="x">${B.esc(nome)}</h2><button class="volta" aria-label="Fechar">${B.ic('x', 26)}</button></div><ul>${[...s.options].map((o, i) => o.value === '' ? '' : `<li><button data-o="${i}" class="${o.selected ? 'on' : ''}" ${o.disabled ? 'disabled' : ''}><span class="x">${B.esc(o.text)}</span>${o.selected ? B.ic('ok') : ''}</button></li>`).join('')}</ul></div>`;
    const tecla = k => { if (k.key === 'Escape') fechar(); };
    fechar = () => { e.remove(); removeEventListener('popstate', fechar); removeEventListener('keydown', tecla); fechar = null; };
    addEventListener('popstate', fechar); addEventListener('keydown', tecla);
    e.onclick = k => {
      const b = k.target.closest('button'); if (k.target === e || (b && b.classList.contains('volta'))) return fechar(); if (!b || b.disabled) return;
      const a = document.querySelector(q); fechar(); if (!a) return; // a tela pode ter sido redesenhada enquanto a lista estava aberta
      a.selectedIndex = Number(b.dataset.o); a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true }));
    };
    document.body.append(e); (e.querySelector('.on') || e.querySelector('.volta')).focus();
  }
  document.addEventListener('click', e => {
    const l = e.target.closest('label,.sel'), s = l && (l.querySelector('select') || (l.control && l.control.tagName === 'SELECT' ? l.control : null)); if (!s) return;
    e.preventDefault(); if (!s.disabled) abrir(s);
  });
})();
