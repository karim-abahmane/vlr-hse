/* VLR HSE – formulaire mobile (hors ligne, sans compte). Aucune donnée saisie n'est insérée en HTML brut. */
(function () {
  'use strict';
  const F = window.VLR_FORM, OB = window.VLR_OUTBOX;
  const $app = document.getElementById('app'), $banner = document.getElementById('banner'), $langs = document.getElementById('langs');

  // ---------- Petit utilitaire DOM (textContent uniquement : aucun risque d'injection) ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    Object.entries(props || {}).forEach(([k, v]) => {
      if (v === false || v === null || v === undefined) return;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(Infinity).forEach(c => { if (c === null || c === undefined || c === false) return; el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }

  // ---------- État ----------
  let lang = localStorage.getItem('vlr_lang') || ((navigator.language || 'fr').slice(0, 2));
  if (!F.LANGS.includes(lang)) lang = 'fr';
  let cfg = null;                       // { p, c, r, n }
  let rep = {}, photos = {}, step = 0, errors = new Set(), termine = null;
  const T = (o) => F.tr(o, lang);
  const U = k => T(F.UI[k]);

  // ---------- Configuration du projet (issue du QR code : ?p=<projet>&c=<code secret>) ----------
  function lireConfig() {
    const q = new URLSearchParams(location.search);
    const mem = JSON.parse(localStorage.getItem('vlr_cfgs') || '{}');
    if (q.get('p') && q.get('c')) {
      const c = { p: q.get('p').slice(0, 40), c: q.get('c').slice(0, 12), n: (mem[q.get('p')] && mem[q.get('p')].n) || q.get('p') };
      if (/^[A-Za-z0-9_-]{1,40}$/.test(c.p) && /^[0-9a-f]{12}$/.test(c.c)) {
        mem[c.p] = c; localStorage.setItem('vlr_cfgs', JSON.stringify(mem)); localStorage.setItem('vlr_last', c.p);
        try { history.replaceState(null, '', location.pathname); } catch (e) { }
        return c;
      }
    }
    const last = localStorage.getItem('vlr_last');
    if (last && mem[last]) return mem[last];
    return null;
  }
  // Nom officiel du projet + vérification du code (quand le réseau est disponible)
  async function verifierProjet() {
    if (!cfg || !navigator.onLine) return;
    const r = await OB.infoProjet(cfg.p, cfg.c);
    if (!r) return;
    const mem = JSON.parse(localStorage.getItem('vlr_cfgs') || '{}');
    if (r.invalide) { cfg.invalide = true; rendre(); return; }
    if (cfg.n !== r.nom || cfg.invalide) { cfg.n = r.nom; delete cfg.invalide; mem[cfg.p] = { p: cfg.p, c: cfg.c, n: r.nom }; localStorage.setItem('vlr_cfgs', JSON.stringify(mem)); rendre(true); }
  }

  // ---------- Brouillon (survit à la fermeture de la page) ----------
  let tDraft = null;
  function sauverBrouillon() {
    if (!cfg) return;
    clearTimeout(tDraft);
    tDraft = setTimeout(() => OB.kvSet('draft:' + cfg.p, { rep, photos, step }).catch(() => { }), 500);
  }
  async function chargerBrouillon() {
    try {
      const d = await OB.kvGet('draft:' + cfg.p);
      if (d && d.rep) { rep = d.rep; photos = d.photos || {}; step = Math.min(d.step || 0, F.SECTIONS.length - 1); return true; }
    } catch (e) { }
    return false;
  }
  function nouvelleFiche() {
    rep = { date: new Date().toISOString().slice(0, 10), ecarts: [] }; photos = {}; step = 0; errors = new Set(); termine = null;
  }

  // ---------- Bandeau réseau / file d'attente ----------
  async function majBandeau() {
    const n = await OB.nbEnAttente().catch(() => 0);
    $banner.replaceChildren();
    if (!navigator.onLine) $banner.append(h('div', { class: 'bn off' }, U('offline')));
    if (n > 0) {
      $banner.append(h('div', { class: 'bn' }, h('span', {}, n + ' VLR ' + U('pending')),
        h('button', { onclick: () => envoyerTout(true) }, U('sendNow'))));
    }
  }
  async function envoyerTout(manuel) {
    if (manuel) toast(U('sending'));
    const r = await OB.vider().catch(() => null);
    await majBandeau();
    if (termine && r && r.restantes === 0) { termine = 'envoye'; rendre(); }
    return r;
  }
  function toast(msg) {
    const t = h('div', { class: 'toast' }, msg); document.body.append(t); setTimeout(() => t.remove(), 2200);
  }
  function demanderSyncArrierePlan() {
    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      navigator.serviceWorker.ready.then(r => r.sync.register('vlr-envoi')).catch(() => { });
    }
  }

  // ---------- Langues ----------
  function rendreLangues() {
    $langs.replaceChildren(...F.LANGS.map(l => h('button', { class: l === lang ? 'on' : '', onclick: () => { lang = l; localStorage.setItem('vlr_lang', l); document.documentElement.lang = l; rendreLangues(); rendre(); } }, l.toUpperCase())));
  }

  // ---------- Champs ----------
  function champ(f, valeurs, onChange, cle) {
    const err = errors.has(cle || f.id);
    const label = T(f.t) + (f.req ? ' *' : '');
    const val = valeurs[f.id];
    let ctrl;
    if (f.type === 'text') ctrl = h('input', { type: 'text', maxlength: f.max || 300, value: val || '', autocomplete: 'off', oninput: e => { valeurs[f.id] = e.target.value; onChange(false); } });
    else if (f.type === 'textarea') ctrl = h('textarea', { maxlength: f.max || 3000, value: val || '', oninput: e => { valeurs[f.id] = e.target.value; onChange(false); } });
    else if (f.type === 'date') ctrl = h('input', { type: 'date', value: val || '', onchange: e => { valeurs[f.id] = e.target.value; onChange(false); } });
    else if (f.type === 'number') ctrl = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: 99999, value: val === undefined ? '' : val, oninput: e => { valeurs[f.id] = e.target.value; onChange(false); } });
    else if (f.type === 'select') {
      ctrl = h('select', { onchange: e => { valeurs[f.id] = e.target.value; onChange(false); } },
        h('option', { value: '' }, U('choose')), F.LISTS[f.list].map(([code, lab]) => h('option', { value: code, selected: val === code }, T(lab))));
    } else if (f.type === 'radio') {
      ctrl = h('div', { class: 'opts' }, F.LISTS[f.list].map(([code, lab]) =>
        h('button', { type: 'button', class: 'opt' + (val === code ? ' on' : ''), onclick: () => { valeurs[f.id] = code; onChange(true); } }, T(lab))));
    } else if (f.type === 'checkbox') {
      const cur = Array.isArray(val) ? val : [];
      ctrl = h('div', { class: 'opts' }, F.LISTS[f.list].map(([code, lab]) =>
        h('button', { type: 'button', class: 'opt' + (cur.includes(code) ? ' on' : ''), onclick: () => {
          valeurs[f.id] = cur.includes(code) ? cur.filter(x => x !== code) : cur.concat(code); onChange(true);
        } }, T(lab))));
    }
    return h('div', { class: 'field' + (err ? ' err' : '') }, h('label', {}, label), f.help ? h('div', { class: 'help' }, T(f.help)) : null, ctrl, err ? h('div', { class: 'msg' }, U('required')) : null);
  }

  // ---------- Photos ----------
  async function compresser(file) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch (e) {
      bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    }
    const w0 = bmp.width, h0 = bmp.height;
    const essais = [[1280, .72], [1024, .6], [800, .5]];
    for (const [maxPx, q] of essais) {
      const s = Math.min(1, maxPx / Math.max(w0, h0));
      const cv = document.createElement('canvas'); cv.width = Math.round(w0 * s); cv.height = Math.round(h0 * s);
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q));
      if (blob && blob.size <= F.LIMITS.octetsPhoto) return await aDataUrl(blob);
    }
    throw new Error('photo trop lourde');
  }
  const aDataUrl = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });

  function blocPhotos(cleSection) {
    const liste = photos[cleSection] || (photos[cleSection] = []);
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async e => {
      const fichiers = Array.from(e.target.files || []); e.target.value = '';
      for (const fi of fichiers) {
        if (liste.length >= F.LIMITS.photosParSection) { toast(U('photosMax')); break; }
        try { liste.push({ nom: (fi.name || 'photo').slice(0, 60), data: await compresser(fi) }); } catch (x) { toast('✖ ' + (fi.name || 'photo')); }
      }
      sauverBrouillon(); rendre(true);
    } });
    return h('div', { class: 'field photos' }, h('div', { class: 'lbl' }, '📷 ' + U('photosTitle') + ' – ' + T(F.PHOTO_LABELS[cleSection])), h('div', { class: 'help' }, U('photosHelp')),
      h('button', { type: 'button', class: 'btn add', onclick: () => input.click() }, U('addPhotos') + ' (' + liste.length + '/' + F.LIMITS.photosParSection + ')'), input,
      h('div', { class: 'thumbs' }, liste.map((p, i) => h('div', { class: 'thumb' }, h('img', { src: p.data, alt: '' }),
        h('button', { type: 'button', 'aria-label': U('remove'), onclick: () => { liste.splice(i, 1); sauverBrouillon(); rendre(true); } }, '×')))));
  }

  // ---------- Grille ----------
  function grille(sec) {
    const vals = rep[sec.id] || (rep[sec.id] = {});
    const opts = F.GRIDS_OPTS[sec.grid];
    const sc = F.tauxGrille(sec, vals);
    const $score = h('span', { class: 'score' }, sc.taux === null ? '–' : Math.round(sc.taux * 100) + ' %');
    const rows = sec.rows.map(r => {
      const bad = errors.has(sec.id + '.' + r.id);
      const $row = h('div', { class: 'grow' + (bad ? ' err' : '') }, h('div', { class: 'gt' }, h('b', {}, r.id + ' – '), T(r.t)),
        h('div', { class: 'gopts' }, opts.map(o => h('button', { type: 'button', class: o.cls + (vals[r.id] === o.v ? ' on' : ''), onclick: () => {
          vals[r.id] = o.v; sauverBrouillon(); rendre(true);
        } }, T(o.t)))));
      return $row;
    });
    return h('div', {}, h('div', { class: 'card' }, h('span', {}, U('score')), $score, errors.size && sec.rows.some(r => errors.has(sec.id + '.' + r.id)) ? h('div', { class: 'msg' }, U('needAll')) : null, rows));
  }

  // ---------- Écarts ----------
  function ecarts(sec) {
    const out = [];
    out.push(h('div', { class: 'card' }, champ(sec.fields[0], rep, (re) => {
      if (rep.ecart === 'oui' && (!rep.ecarts || rep.ecarts.length === 0)) rep.ecarts = [{}];
      sauverBrouillon(); if (re) rendre(true);
    })));
    if (rep.ecart === 'oui') {
      const list = rep.ecarts || (rep.ecarts = [{}]);
      list.forEach((e, i) => {
        const ch = (f) => {
          const k = 'ecarts.' + i + '.' + f.id;
          return champ(f, e, (re) => {
            if (f.id === 'niveau' && e.niveau && !e.delai) {
              const d = new Date(); d.setDate(d.getDate() + F.DELAI_JOURS[e.niveau]); e.delai = d.toISOString().slice(0, 10);
            }
            sauverBrouillon(); if (re) rendre(true);
          }, k);
        };
        out.push(h('div', { class: 'card ecard' }, h('h2', {}, U('ecartN') + ' ' + (i + 1)),
          sec.ecartFields.map(ch), e.niveau === 'critique' ? h('div', { class: 'crit' }, U('critiqueNow')) : null,
          blocPhotos('ecart' + (i + 1)),
          h('button', { type: 'button', class: 'btn danger', onclick: () => {
            list.splice(i, 1);
            for (let k = i + 1; k <= 3; k++) photos['ecart' + k] = photos['ecart' + (k + 1)] || [];   // décale les photos
            if (list.length === 0) rep.ecart = '';
            sauverBrouillon(); rendre(true);
          } }, U('removeEcart'))));
      });
      if (list.length < F.LIMITS.ecartsMax) out.push(h('button', { type: 'button', class: 'btn add', onclick: () => { list.push({}); sauverBrouillon(); rendre(true); } }, U('addEcart')));
    }
    return out;
  }

  // ---------- Rendu d'une étape ----------
  function etape() {
    const sec = F.SECTIONS[step];
    const nodes = [];
    nodes.push(h('div', { class: 'progress' }, h('div', { style: 'width:' + Math.round((step + 1) / F.SECTIONS.length * 100) + '%' })));
    nodes.push(h('div', { class: 'stepinfo' }, U('step') + ' ' + (step + 1) + ' ' + U('of') + ' ' + F.SECTIONS.length));
    const tete = h('div', { class: 'card' }, h('h1', {}, T(sec.title)), sec.help ? h('div', { class: 'help' }, T(sec.help)) : null);
    if (step === 0) {
      tete.append(h('div', {}, h('span', { class: 'pill' }, U('project') + ' : ' + cfg.n)),
        h('div', { class: 'help' }, U('intro')), h('div', { class: 'warn' }, U('critique')), h('div', { class: 'help' }, '👤 ' + U('visitorNote')));
    }
    nodes.push(tete);

    if (sec.grid) {
      nodes.push(grille(sec));
      nodes.push(h('div', { class: 'card' }, champ({ id: sec.obs.id, type: 'textarea', req: sec.obs.req, max: 3000, t: sec.obs.t, help: F.OBS_HELP }, rep, () => sauverBrouillon())));
      nodes.push(h('div', { class: 'card' }, blocPhotos(sec.photoKey)));
    } else if (sec.special === 'ecarts') {
      nodes.push(...ecarts(sec));
    } else {
      const card = h('div', { class: 'card' });
      sec.fields.filter(f => F.visible(f, rep)).forEach(f => card.append(champ(f, rep, (re) => { sauverBrouillon(); if (re) rendre(true); })));
      nodes.push(card);
      if (sec.photoKey && (sec.id !== 'bp' || rep.bp === 'oui')) nodes.push(h('div', { class: 'card' }, blocPhotos(sec.photoKey)));
    }

    nodes.push(h('div', { class: 'nav' },
      step > 0 ? h('button', { type: 'button', class: 'btn sec', onclick: () => aller(step - 1, false) }, '‹ ' + U('prev')) : h('span', {}),
      step < F.SECTIONS.length - 1 ? h('button', { type: 'button', class: 'btn', onclick: () => aller(step + 1, true) }, U('next') + ' ›')
        : h('button', { type: 'button', class: 'btn', onclick: soumettre }, '✔ ' + U('send'))));
    if (step === 0) nodes.push(h('div', { class: 'center small' }, h('button', { type: 'button', class: 'btn sec', style: 'padding:6px 12px;font-size:13px', onclick: () => { if (confirm(U('clearDraft') + ' ?')) { OB.kvDel('draft:' + cfg.p); nouvelleFiche(); rendre(); } } }, U('clearDraft'))));
    return nodes;
  }

  function aller(n, valider) {
    if (valider) {
      const manq = F.champsManquants(F.SECTIONS[step], rep);
      errors = new Set(manq);
      if (manq.length) { toast(U('fixErrors')); rendre(true); const e = document.querySelector('.err'); if (e) e.scrollIntoView({ block: 'center' }); return; }
    }
    errors = new Set(); step = n; sauverBrouillon(); rendre(); window.scrollTo(0, 0);
  }

  // ---------- Envoi ----------
  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  }
  async function soumettre() {
    // Valide toutes les rubriques
    for (let i = 0; i < F.SECTIONS.length; i++) {
      const m = F.champsManquants(F.SECTIONS[i], rep);
      if (m.length) { errors = new Set(m); step = i; toast(U('fixErrors')); rendre(); window.scrollTo(0, 0); return; }
    }
    const rr = JSON.parse(JSON.stringify(rep));
    if (rr.ecart !== 'oui') rr.ecarts = [];
    const lp = [];
    F.PHOTO_SECTIONS.forEach(k => (photos[k] || []).forEach(p => lp.push({ sec: k, nom: p.nom, data: p.data })));
    const payload = { v: 1, id: uuid(), projet: cfg.p, code: cfg.c, langue: lang, creeLe: new Date().toISOString(), reponses: rr, photos: lp };
    if (JSON.stringify(payload).length > F.LIMITS.octetsFiche) { toast(U('tooBig')); return; }
    await OB.ajouter({ id: payload.id, payload, cree: Date.now() });
    await OB.kvDel('draft:' + cfg.p).catch(() => { });
    termine = 'attente'; rendre(); window.scrollTo(0, 0);
    demanderSyncArrierePlan();
    const r = await envoyerTout(false);
    if (r && r.rejetees > 0) { termine = 'rejete'; rendre(); return; }
    if ((await OB.nbEnAttente()) === 0) { termine = 'envoye'; rendre(); }
  }

  // ---------- Rendu global ----------
  function rendre(garderScroll) {
    const y = window.scrollY;
    document.documentElement.lang = lang;
    document.title = U('appTitle');
    if (!cfg) {
      $app.replaceChildren(h('div', { class: 'card' }, h('h1', {}, U('appTitle')), h('div', { class: 'crit' }, U('noProject'))));
      return;
    }
    if (cfg.invalide) {
      $app.replaceChildren(h('div', { class: 'card' }, h('h1', {}, U('appTitle')), h('div', { class: 'crit' }, U('badQr'))));
      return;
    }
    if (termine === 'rejete') {
      $app.replaceChildren(h('div', { class: 'card' }, h('h1', {}, U('appTitle')), h('div', { class: 'crit' }, U('rejected')), h('div', { class: 'crit' }, U('badQr'))));
      return;
    }
    if (termine) {
      $app.replaceChildren(h('div', { class: 'card done' }, h('div', { class: 'big' }, termine === 'envoye' ? '✅' : '📥'), h('h1', {}, U('sentTitle')),
        h('p', {}, termine === 'envoye' ? U('sentOk') : U('sentLater')),
        h('button', { class: 'btn', onclick: () => { nouvelleFiche(); rendre(); window.scrollTo(0, 0); } }, U('newVlr')),
        h('p', { class: 'small' }, U('install'))));
      return;
    }
    $app.replaceChildren(...etape());
    if (garderScroll) window.scrollTo(0, y);
  }

  // ---------- Démarrage ----------
  async function demarrer() {
    rendreLangues();
    cfg = lireConfig();
    if (cfg) { nouvelleFiche(); if (await chargerBrouillon()) toast(U('draftRestored')); }
    rendre();
    majBandeau();
    verifierProjet();
    window.addEventListener('online', () => { verifierProjet(); envoyerTout(false); });
    window.addEventListener('offline', majBandeau);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) envoyerTout(false); });
    setInterval(() => { if (navigator.onLine) envoyerTout(false); else majBandeau(); }, 30000);
    envoyerTout(false);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  }
  demarrer();
})();
