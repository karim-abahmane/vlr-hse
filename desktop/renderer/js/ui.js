/* VLR HSE – petits utilitaires d'interface. Les textes saisis par des visiteurs ne sont JAMAIS insérés comme HTML (textContent uniquement). */
(function () {
  'use strict';
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === false || v === null || v === undefined) return;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'selected' || k === 'checked' || k === 'disabled') { if (v) el[k] = true; }
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(Infinity).forEach(c => { if (c === null || c === undefined || c === false) return; el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }
  // Insère un graphique SVG produit par VLR_CHARTS (texte déjà échappé)
  function svg(chaine) { const d = document.createElement('div'); d.innerHTML = chaine; return d; }

  function toast(msg, type) {
    const t = h('div', { class: 'toast ' + (type || '') }, msg);
    document.getElementById('toasts').append(t);
    setTimeout(() => t.remove(), type === 'err' ? 7000 : 3800);
  }
  function modal(titre, contenu, boutons, large) {
    const fond = h('div', { class: 'modal-fond', onclick: e => { if (e.target === fond) fermer(); } });
    const fermer = () => fond.remove();
    const m = h('div', { class: 'modal' + (large ? ' large' : '') }, h('h2', {}, titre), contenu,
      h('div', { class: 'actions' }, (boutons || [{ t: 'Fermer', sec: true }]).map(b => h('button', { class: 'btn' + (b.sec ? ' sec' : '') + (b.rouge ? ' rouge' : ''), onclick: async () => { if (!b.fn || (await b.fn()) !== false) fermer(); } }, b.t))));
    fond.append(m); document.body.append(fond);
    return { fermer, el: m };
  }
  const confirmer = (titre, texte, oui, rouge) => new Promise(res => {
    modal(titre, h('p', {}, texte), [{ t: 'Annuler', sec: true, fn: () => { res(false); } }, { t: oui || 'Confirmer', rouge, fn: () => { res(true); } }]);
  });
  const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
  const slugDe = nom => String(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || ('projet-' + hex(2));
  const copier = async t => { try { await navigator.clipboard.writeText(t); toast('Copié.', 'ok'); } catch (e) { toast('Copie impossible.', 'err'); } };

  window.UI = { h, svg, toast, modal, confirmer, hex, slugDe, copier };
})();
