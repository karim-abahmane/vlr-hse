// Test de l'interface Windows (Chromium) : connexion, synchronisation, temps réel, fiches, actions, projets/QR — avec une fausse base cloud.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const F = require('../shared/vlr-form.js');
const ok = (c, m) => { if (!c) { console.error('ÉCHEC :', m); process.exitCode = 1; throw new Error(m); } console.log('  ok –', m); };
const OUT = process.argv[2] || '/tmp/vlr-shots';
fs.mkdirSync(OUT, { recursive: true });

let graine = 7; const alea = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
function ligne(n, projet, jours, qualite, avecEcart) {
  const rep = { date: new Date(Date.now() - jours * 864e5).toISOString().slice(0, 10), visiteur: ['Karim Abahmane', 'Sara El Idrissi', 'Youssef Benali', 'Laura Pérez'][n % 4], fonction: ['chef_chantier', 'cond_travaux', 'resp_qhse', 'dir_travaux'][n % 4], entreprise: 'eurohinca', zone: ['Puits de lancement', 'Zone dragage', 'Atelier HDPE', 'Base vie'][n % 4], activite: 'Travaux en cours', respZone: 'M. Alami', effectif: 8 + n % 9, type: ['planifiee', 'inopinee', 'ciblee'][n % 3], bp: n % 4 === 0 ? 'oui' : 'non', ecart: avecEcart ? 'oui' : 'non', ecarts: [] };
  if (rep.bp === 'oui') Object.assign(rep, { bpType: ['bonne_pratique'], bpQui: 'Équipe coffrage', bpReco: ['felicitations'], bpDesc: 'Arrêt spontané du levage après anomalie sur élingue.' });
  F.GRID_SECTIONS.forEach(s => { rep[s.id] = {}; s.rows.forEach(r => { const x = alea(); rep[s.id][r.id] = x < qualite ? 'C' : x < qualite + .1 ? 'P' : x < qualite + .15 ? 'NA' : 'N'; }); rep['obs_' + s.id] = n % 3 === 0 ? 'S7 – observation d\'exemple pour ' + s.id : ''; });
  rep.obsFinale = 'Synthèse du responsable.'; rep.engagement = 'Je m\'engage à vérifier les élingues chaque semaine.';
  if (avecEcart) rep.ecarts = [{ nature: 'securite', niveau: ['critique', 'eleve', 'moyen'][n % 3], desc: 'Garde-corps absent au bord de la fouille <b>test</b>', mesure: 'Zone balisée', resp: 'M. Alami', delai: new Date(Date.now() + (n % 2 ? -3 : 9) * 864e5).toISOString().slice(0, 10) }];
  const id = uuid(n), recu = new Date(Date.now() - jours * 864e5).toISOString();
  return { id, projet_id: projet, langue: 'fr', cree_le: recu, recu_le: recu, visiteur: rep.visiteur, reponses: rep, photos: avecEcart ? [{ sec: 'ecart1', nom: 'garde-corps.jpg', path: (projet === 'p1' ? 'nswi' : 'dessalement') + '/abcdef012345/' + id + '/p1_ecart1.jpg' }] : [], masquee: false };
}
const FICHES = []; for (let i = 1; i <= 24; i++) FICHES.push(ligne(i, i % 3 ? 'p1' : 'p2', 100 - i * 4, 0.6 + 0.35 * (i / 24), i % 3 === 1));
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1360, height: 860 } });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_FILE_NOT_FOUND|supabase\.js/.test(m.text())) errs.push(m.text()); });

  await page.addInitScript(({ fiches, jpeg }) => {
    // ----- Fausse couche « Windows » (preload) -----
    const loc = { projets: [], fiches: {}, actions: {}, meta: {}, cfg: { supabaseUrl: 'https://test.supabase.co', cle: 'sb_publishable_' + 'x'.repeat(30), formUrl: 'https://eurohinca.github.io/vlr-hse/', dataDir: 'C:\\VLR', backupDir: '', autoStart: false, notifications: true, version: '1.0.0', derniereSauvegarde: '', comptes: 'admin@eurohinca.ma', configure: true } };
    window.__loc = loc; window.__notifs = []; window.__appels = [];
    const copie = x => JSON.parse(JSON.stringify(x));
    window.vlr = {
      config: { get: async () => copie(loc.cfg), set: async p => { Object.assign(loc.cfg, p); return copie(loc.cfg); }, dossierSauvegarde: async () => copie(loc.cfg), dossierDonnees: async () => false },
      sauvegarde: async () => ({ ok: true, photosCopiees: 0 }),
      store: {
        tout: async () => copie({ projets: loc.projets, fiches: Object.values(loc.fiches), actions: Object.values(loc.actions), meta: loc.meta }),
        projets: async l => { loc.projets = copie(l); }, fiches: async l => { l.forEach(f => { const a = loc.fiches[f.id]; loc.fiches[f.id] = Object.assign({ lu: false }, a || {}, copie(f), a ? { lu: a.lu } : {}); }); },
        patchFiche: async (id, p) => { Object.assign(loc.fiches[id], p); return true; },
        actions: async (l, cloud) => { l.forEach(a => { const x = loc.actions[a.id]; if (cloud && x && x._sale && String(x.maj_le) >= String(a.maj_le)) return; loc.actions[a.id] = Object.assign({}, copie(a), cloud ? { _sale: false } : {}); }); },
        modifierAction: async (id, p) => { Object.assign(loc.actions[id], p, { maj_le: new Date().toISOString(), _sale: true }); return loc.actions[id]; },
        propres: async ids => ids.forEach(i => loc.actions[i]._sale = false), meta: async (k, v) => { if (v === undefined) return loc.meta[k]; loc.meta[k] = v; return v; }
      },
      photo: { save: async (s, id, nom) => s + '/' + id + '/' + nom, has: async () => true, url: async () => 'data:image/jpeg;base64,' + jpeg },
      badge: async n => { window.__badge = n; }, notifier: async n => { window.__notifs.push(n); return true; },
      auth: { set: async () => true, check: async (e, m) => m === 'bon' }, qr: async u => { window.__qrUrl = u; return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAHnOcQAAAAABJRU5ErkJggg=='; },
      ouvrirDossier: async () => { }, onNav: cb => { window.__nav = cb; },
      exporter: { excel: async f => { window.__appels.push(['excel', f]); return { chemin: 'C:\\x.xlsx' }; }, pdfSynthese: async f => { window.__appels.push(['pdf', f]); return { chemin: 'C:\\x.pdf' }; }, pdfFiche: async id => { window.__appels.push(['pdfFiche', id]); return { chemin: 'C:\\f.pdf' }; }, affiche: async o => { window.__appels.push(['affiche', o]); return { chemin: 'C:\\a.pdf' }; } }
    };
    // ----- Fausse base cloud (imite l'API de supabase-js) -----
    const cloud = window.__cloud = { projets: [{ id: 'p1', slug: 'nswi', nom: 'Projet NEW SEA WATER INTAKE', code: 'abcdef012345', actif: true }, { id: 'p2', slug: 'dessalement-casablanca', nom: 'Projet DESSALEMENT CASABLANCA', code: '0123456789ab', actif: true }], fiches: copie(fiches), actions: [], rappels: [], signes: false };
    const exec = q => {
      const T = cloud[q._t]; let rows = T.slice();
      q._f.forEach(([op, c, v]) => { rows = rows.filter(r => op === 'eq' ? r[c] === v : op === 'gte' ? String(r[c]) >= String(v) : String(r[c]) > String(v)); });
      if (q._op === 'upsert') { q._rows.forEach(n => { const i = T.findIndex(x => x.id === n.id); if (i < 0) T.push(copie(n)); else if (!(q._o && q._o.ignoreDuplicates)) T[i] = Object.assign(T[i], copie(n)); }); return { data: null, error: null }; }
      if (q._op === 'update') { rows.forEach(r => Object.assign(r, copie(q._patch))); return { data: null, error: null }; }
      if (q._op === 'insert') { const n = Object.assign({ id: 'p' + (T.length + 1), code: 'ffffffffffff', actif: true }, q._rows); T.push(n); return { data: n, error: null }; }
      if (q._ord) rows.sort((a, b) => String(a[q._ord]).localeCompare(String(b[q._ord])));
      if (q._lim) rows = rows.slice(0, q._lim);
      return { data: copie(rows), error: null };
    };
    const Q = t => { const q = { _t: t, _f: [], _op: 'select' }; q.select = () => q; ['gte', 'gt', 'eq'].forEach(op => q[op] = (c, v) => { q._f.push([op, c, v]); return q; }); q.order = c => { q._ord = c; return q; }; q.limit = n => { q._lim = n; return q; };
      q.upsert = (r, o) => { q._op = 'upsert'; q._rows = r; q._o = o; return q; }; q.update = p => { q._op = 'update'; q._patch = p; return q; }; q.insert = r => { q._op = 'insert'; q._rows = r; return q; }; q.single = () => q;
      q.then = (a, b) => Promise.resolve(exec(q)).then(a, b); return q; };
    const client = {
      auth: { signInWithPassword: async ({ password }) => password === 'bon' ? (cloud.signes = true, { data: {}, error: null }) : { data: null, error: { message: 'Invalid login credentials' } }, getSession: async () => ({ data: { session: null } }), signOut: async () => ({}), onAuthStateChange: () => ({}), updateUser: async () => ({ error: null }) },
      rpc: async n => ({ data: n === 'est_admin' ? true : null, error: null }),
      from: Q,
      storage: { from: () => ({ download: async p => ({ data: new Blob([Uint8Array.from(atob(jpeg), c => c.charCodeAt(0))], { type: 'image/jpeg' }), error: null }) }) },
      channel: () => { const c = { on: (_a, _b, cb) => { cloud.rappels.push(cb); return c; }, subscribe: cb => { cb('SUBSCRIBED'); return c; } }; return c; }, removeChannel: () => { cloud.rappels = []; }
    };
    window.supabase = { createClient: () => client };
  }, { fiches: FICHES.slice(0, 20), jpeg: JPEG.toString('base64') });

  await page.goto('file://' + path.resolve(__dirname, '../desktop/renderer/index.html'));
  console.log('1) Connexion');
  await page.waitForSelector('.connexion');
  ok(!(await page.$('input[placeholder*="supabase.co"]')), 'déjà configuré : seuls e-mail et mot de passe sont demandés');
  await page.fill('input[type=password]', 'faux'); await page.click('button[type=submit]');
  await page.waitForSelector('.erreur:not([style*="none"])');
  ok((await page.textContent('.erreur')).includes('incorrect'), 'mauvais mot de passe refusé avec un message clair');
  await page.fill('input[type=password]', 'bon'); await page.click('button[type=submit]');
  await page.waitForSelector('nav.menu', { timeout: 10000 });
  await page.waitForFunction(() => Object.keys(window.__loc.fiches).length === 20, null, { timeout: 15000 });
  ok(true, '20 fiches du cloud copiées sur le PC à la première synchronisation');
  const notifs = await page.evaluate(() => window.__notifs);
  ok(notifs.length === 1 && /20 nouvelles VLR/.test(notifs[0].titre), 'un seul message groupé pour l\'import initial (pas 20 notifications)');
  const nbAct = await page.evaluate(() => window.__cloud.actions.length);
  ok(nbAct > 0, nbAct + ' actions correctives créées automatiquement depuis les écarts');
  await page.waitForSelector('.tuile');
  await page.screenshot({ path: OUT + '/dashboard.png' });

  console.log('2) Temps réel : une nouvelle fiche arrive');
  const nouvelle = ligne(99, 'p1', 0, 0.5, true); nouvelle.recu_le = new Date().toISOString();
  await page.evaluate(n => { window.__cloud.fiches.push(n); window.__cloud.rappels.forEach(cb => cb({ eventType: 'INSERT' })); }, nouvelle);
  await page.waitForFunction(() => window.__notifs.length === 2, null, { timeout: 8000 });
  const n2 = await page.evaluate(() => window.__notifs[1]);
  ok(/CRITIQUE|Nouvelle VLR/.test(n2.titre) && n2.corps.includes('score'), 'notification Windows : « ' + n2.titre + ' » – ' + n2.corps);
  ok(Object.keys(await page.evaluate(() => window.__loc.fiches)).length === 21, 'la fiche est enregistrée sur le PC sans aucune action');
  ok(await page.evaluate(() => window.__badge) >= 1, 'compteur « non lues » mis à jour (' + await page.evaluate(() => window.__badge) + ')');
  ok((await page.evaluate(() => window.__loc.fiches[Object.keys(window.__loc.fiches).pop()].photos.every(p => p.local))), 'photos téléchargées sur le PC');

  console.log('3) Fiches et détail');
  await page.click('button.nav[data-nom=fiches]');
  await page.waitForSelector('table.t tr.clic');
  ok((await page.$$('table.t tr.clic')).length >= 15, 'historique affiché (filtre par défaut : 3 derniers mois)');
  await page.click('table.t tr.clic >> nth=0');
  await page.waitForSelector('.ecart');
  const txt = await page.textContent('main.contenu');
  ok(txt.includes('Garde-corps absent') && !(await page.$('main.contenu b:text("test")')), 'observation affichée, HTML saisi par un visiteur neutralisé');
  await page.waitForSelector('.photos img[src^="data:image"]');
  ok(true, 'photo affichée');
  await page.screenshot({ path: OUT + '/fiche.png', fullPage: false });
  await page.click('button:has-text("Masquer la fiche")'); await page.click('.modal button:has-text("Masquer")');
  await page.waitForFunction(() => window.__cloud.fiches.some(f => f.masquee), null, { timeout: 5000 });
  ok(true, 'fiche masquée dans le cloud');

  console.log('4) Actions correctives');
  await page.click('button.nav[data-nom=actions]'); await page.waitForSelector('button:has-text("Suivre")');
  await page.screenshot({ path: OUT + '/actions.png' });
  await page.click('button:has-text("Suivre") >> nth=0');
  await page.selectOption('.modal select', 'cloturee'); await page.fill('.modal textarea', 'Garde-corps posé et vérifié.');
  await page.click('.modal button:has-text("Enregistrer")');
  await page.waitForFunction(() => window.__cloud.actions.some(a => a.statut === 'cloturee' && a.commentaire.includes('posé')), null, { timeout: 8000 });
  ok(true, 'action clôturée envoyée dans le cloud avec sa date de clôture : ' + await page.evaluate(() => window.__cloud.actions.find(a => a.statut === 'cloturee').cloture_le));

  console.log('5) Projets et QR');
  await page.click('button.nav[data-nom=projets]'); await page.waitForSelector('img.qr');
  const lien = await page.evaluate(() => window.__qrUrl);
  ok(/^https:\/\/eurohinca\.github\.io\/vlr-hse\/\?p=[a-z-]+&c=[0-9a-f]{12}$/.test(lien), 'le QR encode le lien du projet : ' + lien);
  await page.screenshot({ path: OUT + '/projets.png' });
  await page.click('button:has-text("Imprimer l\'affiche")'); await page.waitForTimeout(300);
  ok((await page.evaluate(() => window.__appels)).some(a => a[0] === 'affiche' && /^https:\/\/eurohinca\.github\.io\/vlr-hse\/\?p=[a-z-]+&c=[0-9a-f]{12}$/.test(a[1].url)), 'génération de l\'affiche PDF demandée');
  await page.click('button:has-text("Ajouter un projet")'); await page.fill('.modal input', 'Projet STATION DE POMPAGE'); await page.click('.modal button:has-text("Créer")');
  await page.waitForFunction(() => window.__cloud.projets.length === 3, null, { timeout: 5000 });
  ok((await page.evaluate(() => window.__cloud.projets[2].slug)) === 'projet-station-de-pompage', 'nouveau projet créé (identifiant : projet-station-de-pompage)');

  console.log('6) Rapports');
  await page.click('button.nav[data-nom=rapports]'); await page.click('button:has-text("Exporter en Excel")'); await page.waitForTimeout(200);
  await page.click('button:has-text("Générer le rapport PDF")'); await page.waitForTimeout(200);
  const ap = await page.evaluate(() => window.__appels);
  ok(ap.some(a => a[0] === 'excel' && a[1].du) && ap.some(a => a[0] === 'pdf'), 'exports Excel et PDF lancés avec le projet et la période choisis');

  console.log('7) Hors ligne');
  await page.click('button.nav[data-nom=dashboard]');
  await page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }); window.dispatchEvent(new Event('offline')); });
  await page.waitForSelector('.etat:has-text("Hors ligne")');
  ok(true, 'bandeau « Hors ligne – données consultables »');
  await page.click('button.nav[data-nom=fiches]'); await page.waitForSelector('table.t tr.clic');
  ok(true, 'l\'historique reste consultable sans réseau');

  ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await browser.close();
  console.log('TOUS LES TESTS DE L\'APPLICATION SONT PASSÉS (captures dans ' + OUT + ')');
})().catch(e => { console.error(e); process.exit(1); });
