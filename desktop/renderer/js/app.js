/* VLR HSE – démarrage, connexion administrateur, menu et navigation. */
(function () {
  'use strict';
  const { h, toast } = window.UI, K = window.VLR_KPI, Sync = window.Sync, Views = window.Views;
  const racine = document.getElementById('racine');
  const A = {
    cfg: null, data: { projets: [], fiches: [], actions: [] }, route: { nom: 'dashboard' },
    filtre: { projet: '', periode: '90', du: '', au: '' }, enService: false
  };
  window.App = A;
  let zone = null, nav = null, etatEl = null, abonne = false;

  const MENU = [['dashboard', 'Tableau de bord', '📊'], ['fiches', 'Fiches', '📋'], ['actions', 'Actions', '✅'], ['projets', 'Projets et QR', '🔳'], ['rapports', 'Rapports', '📄'], ['reglages', 'Réglages', '⚙️']];

  A.aller = (nom, params) => { A.route = Object.assign({ nom }, params || {}); A.rendre(); const m = document.querySelector('main.contenu'); if (m) m.scrollTop = 0; };
  A.modifierAction = id => Views.modifierAction(A, id);
  A.rafraichirBadge = async () => {
    const t = await window.vlr.store.tout(); A.data = t;
    await window.vlr.badge(t.fiches.filter(f => !f.lu && !f.masquee).length); majMenu();
  };
  A.deconnecter = async () => { await Sync.deconnexion(); A.enService = false; afficherConnexion(''); };

  async function recharger() { A.data = await window.vlr.store.tout(); A.cfg = await window.vlr.config.get(); }

  function badgeFiches() { return A.data.fiches.filter(f => !f.lu && !f.masquee).length; }
  function badgeActions() { return A.data.actions.filter(a => K.retard(a)).length; }
  function majMenu() {
    if (!nav) return;
    nav.querySelectorAll('button.nav').forEach(b => {
      const n = b.dataset.nom, actif = A.route.nom === n || (n === 'fiches' && A.route.nom === 'fiche');
      b.classList.toggle('actif', actif);
      const p = b.querySelector('.pastille'); if (p) p.remove();
      const v = n === 'fiches' ? badgeFiches() : n === 'actions' ? badgeActions() : 0;
      if (v) b.append(h('span', { class: 'pastille' }, v));
    });
  }
  function majEtat() {
    if (!etatEl) return;
    const e = Sync.etat;
    const [cls, txt] = !e.enLigne ? ['ko', 'Hors ligne – données consultables'] : e.tempsReel ? ['ok', 'Temps réel actif'] : ['att', 'Connexion au cloud…'];
    const lignes = [h('div', {}, h('span', { class: 'pt ' + cls }), txt),
      h('div', {}, e.erreur ? 'Erreur : ' + e.erreur.slice(0, 80) : (e.enCours ? 'Synchronisation…' : (e.derniere ? 'Dernière synchro ' + new Date(e.derniere).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')))];
    if (e.modeLocal) lignes.push(h('div', {}, 'Ouvert hors ligne'));
    etatEl.replaceChildren(...lignes);
  }
  A.rendre = () => {
    if (!zone) return;
    const y = zone.scrollTop, r = A.route;
    let node;
    try { node = r.nom === 'fiche' ? Views.fiche(A, r.id) : Views[r.nom](A); } catch (e) { console.error(e); node = h('div', { class: 'carte erreur' }, 'Erreur d\'affichage : ' + e.message); }
    zone.replaceChildren(node); zone.scrollTop = y; majMenu();
  };

  function afficherAppli() {
    nav = h('nav', { class: 'menu' }, h('div', { class: 'logo' }, h('img', { src: 'logo.png', alt: 'EUROHINCA MAROC' })), h('div', { class: 'titre' }, 'VLR HSE – Direction QHSE'),
      MENU.map(([n, l, i]) => h('button', { class: 'nav', 'data-nom': n, onclick: () => A.aller(n) }, h('span', {}, i), l)), etatEl = h('div', { class: 'etat' }));
    zone = h('main', { class: 'contenu' });
    racine.replaceChildren(h('div', { class: 'app' }, nav, zone));
    A.rendre(); majEtat();
  }

  async function demarrerAppli() {
    await recharger(); A.enService = true;
    afficherAppli();
    if (!abonne) {
      abonne = true;
      Sync.on('etat', majEtat);
      Sync.on('donnees', async d => {
        await recharger();
        if (!document.querySelector('.modal-fond')) A.rendre(); else majMenu();
      });
      Sync.on('deconnecte', () => { A.enService = false; afficherConnexion('Votre session a expiré : reconnectez-vous.'); });
      window.vlr.onNav(d => { if (d && d.ficheId) A.aller('fiche', { id: d.ficheId }); });
    }
    Sync.demarrer();
  }

  // ---------- Écran de connexion (et première configuration) ----------
  function afficherConnexion(message) {
    const c = A.cfg || {}, configure = c.configure;
    const f = {
      url: h('input', { type: 'text', value: c.supabaseUrl || '', placeholder: 'https://xxxxxxxx.supabase.co', autocomplete: 'off' }),
      cle: h('input', { type: 'text', value: c.cle || '', placeholder: 'Clé publique (anon / publishable)', autocomplete: 'off' }),
      form: h('input', { type: 'text', value: c.formUrl || '', placeholder: 'https://votre-compte.github.io/vlr-hse/', autocomplete: 'off' }),
      email: h('input', { type: 'email', value: c.comptes || '', placeholder: 'adresse e-mail administrateur', autocomplete: 'username' }),
      mdp: h('input', { type: 'password', placeholder: 'mot de passe', autocomplete: 'current-password' })
    };
    const err = h('div', { class: 'erreur', style: message ? '' : 'display:none' }, message || '');
    const bouton = h('button', { class: 'btn', style: 'width:100%;padding:11px', type: 'submit' }, 'Se connecter');
    const champ = (l, el) => h('div', { class: 'champ' }, h('label', {}, l), el);
    const forme = h('form', { onsubmit: async e => {
      e.preventDefault(); err.style.display = 'none'; bouton.disabled = true; bouton.textContent = 'Connexion…';
      try {
        if (!configure || f.url.value.trim() !== c.supabaseUrl) {
          if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(f.url.value.trim())) throw new Error('Adresse Supabase invalide (elle ressemble à https://xxxx.supabase.co).');
          if (f.cle.value.trim().length < 20) throw new Error('Clé publique manquante.');
          A.cfg = await window.vlr.config.set({ supabaseUrl: f.url.value, cle: f.cle.value, formUrl: f.form.value });
          Sync.init(A.cfg);
        } else if (!window.__syncInit) Sync.init(A.cfg);
        window.__syncInit = true;
        const email = f.email.value.trim(), mdp = f.mdp.value;
        if (!email || !mdp) throw new Error('Saisissez votre e-mail et votre mot de passe.');
        if (navigator.onLine) await Sync.connexion(email, mdp); else await Sync.connexionHorsLigne(email, mdp);
        A.cfg = await window.vlr.config.get();
        await demarrerAppli();
      } catch (ex) { err.textContent = ex.message; err.style.display = ''; bouton.disabled = false; bouton.textContent = 'Se connecter'; }
    } },
      configure ? null : [h('p', { class: 'petit' }, 'Première utilisation : renseignez les informations de votre base cloud (fournies à l\'installation).'), champ('Adresse de la base cloud (Supabase)', f.url), champ('Clé publique', f.cle), champ('Adresse du formulaire en ligne (facultatif pour l\'instant)', f.form)],
      champ('E-mail administrateur', f.email), champ('Mot de passe', f.mdp), err, bouton);
    racine.replaceChildren(h('div', { class: 'connexion' }, h('div', { class: 'boite' }, h('img', { src: 'logo.png', alt: 'EUROHINCA MAROC' }), h('h1', {}, 'VLR HSE – Espace administrateur'), forme)));
    setTimeout(() => (configure ? f.mdp : f.url).focus(), 50);
  }

  async function demarrage() {
    try {
      A.cfg = await window.vlr.config.get();
      if (A.cfg.configure) {
        Sync.init(A.cfg); window.__syncInit = true;
        if (await Sync.sessionExistante()) { await demarrerAppli(); return; }
      }
    } catch (e) { console.error(e); }
    afficherConnexion('');
  }
  demarrage();
})();
