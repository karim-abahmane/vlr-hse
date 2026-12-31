/*
 * VLR HSE – synchronisation avec la base cloud (Supabase) : connexion administrateur, temps réel, copie locale.
 *  • Temps réel : Supabase prévient l'application dès qu'une fiche arrive (WebSocket). Filet de sécurité : relève toutes les 60 s.
 *  • Chaque fiche reçue est validée, enregistrée sur ce PC, ses photos sont téléchargées, les actions correctives sont créées.
 *  • Hors ligne : tout reste consultable ; la synchronisation reprend seule au retour du réseau.
 */
(function () {
  'use strict';
  const F = window.VLR_FORM, K = window.VLR_KPI;
  let client = null, canal = null, minuteur = null, enCours = false, relance = false, planif = null, derniereSignature = '';
  const etat = { connecte: false, enLigne: navigator.onLine, tempsReel: false, derniere: '', erreur: '', enCours: false, modeLocal: false, mdpMemoire: null };
  const abonnes = { etat: [], donnees: [], deconnecte: [] };
  const emit = (n, d) => abonnes[n].forEach(f => { try { f(d); } catch (e) { console.error(e); } });
  const on = (n, f) => abonnes[n].push(f);

  function init(cfg) {
    if (!window.supabase) throw new Error('Bibliothèque Supabase introuvable (réinstallez l\'application).');
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.cle, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'vlr-hse-auth' } });
    client.auth.onAuthStateChange((evt) => { if (evt === 'SIGNED_OUT' && etat.connecte) { etat.connecte = false; arreter(); emit('deconnecte'); } });
  }

  async function verifierAdmin() {
    const { data, error } = await client.rpc('est_admin');
    if (error) throw error;
    if (data !== true) { await client.auth.signOut(); throw new Error('Ce compte n\'est pas autorisé comme administrateur VLR.'); }
  }
  async function connexion(email, mdp) {
    const { error } = await client.auth.signInWithPassword({ email, password: mdp });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message);
    await verifierAdmin();
    etat.connecte = true; etat.modeLocal = false;
    try { await window.vlr.auth.set(email, mdp); } catch (e) { }
    return true;
  }
  // Session déjà ouverte lors d'un précédent lancement ? (fonctionne aussi hors ligne : le jeton local est relu sans réseau)
  async function sessionExistante() {
    try {
      const { data } = await client.auth.getSession();
      if (data && data.session) {
        if (navigator.onLine) { try { await verifierAdmin(); } catch (e) { if (/autorisé/.test(e.message)) return false; } }
        etat.connecte = true; return true;
      }
    } catch (e) { }
    return false;
  }
  // Accès hors ligne : vérification du mot de passe sur ce PC uniquement
  async function connexionHorsLigne(email, mdp) {
    if (!(await window.vlr.auth.check(email, mdp))) throw new Error('Connexion impossible hors ligne : e-mail ou mot de passe incorrect.');
    etat.connecte = true; etat.modeLocal = true; etat.mdpMemoire = { email, mdp }; return true;
  }
  async function deconnexion() { arreter(); etat.connecte = false; etat.mdpMemoire = null; try { await client.auth.signOut(); } catch (e) { } }

  // ---------- Démarrage / arrêt du temps réel ----------
  function demarrer() {
    arreter();
    window.addEventListener('online', surReseau); window.addEventListener('offline', surReseau);
    minuteur = setInterval(() => { if (navigator.onLine) planifier(0); }, 60000);
    abonnerTempsReel();
    planifier(0);
  }
  function arreter() {
    window.removeEventListener('online', surReseau); window.removeEventListener('offline', surReseau);
    if (minuteur) clearInterval(minuteur); minuteur = null;
    if (canal && client) { try { client.removeChannel(canal); } catch (e) { } } canal = null; etat.tempsReel = false; emit('etat', etat);
  }
  function surReseau() {
    etat.enLigne = navigator.onLine; emit('etat', etat);
    if (navigator.onLine) { abonnerTempsReel(); planifier(500); }
    else { etat.tempsReel = false; emit('etat', etat); }
  }
  function abonnerTempsReel() {
    if (!client || !navigator.onLine) return;
    if (canal) { try { client.removeChannel(canal); } catch (e) { } canal = null; }
    canal = client.channel('vlr-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'fiches' }, () => planifier(300))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'actions' }, () => planifier(300))
      .subscribe(statut => { etat.tempsReel = statut === 'SUBSCRIBED'; emit('etat', etat); });
  }
  function planifier(ms) { clearTimeout(planif); planif = setTimeout(synchroniser, ms); }

  // ---------- Intégration d'une fiche reçue ----------
  async function integrer(row, projetsParId, locales) {
    const projet = projetsParId.get(row.projet_id); if (!projet) return null;
    const v = F.assainirFiche({ id: row.id, projet: projet.slug, langue: row.langue, creeLe: row.cree_le, reponses: row.reponses, photos: [] });
    const existante = locales.get(row.id);
    const prefixe = projet.slug + '/' + projet.code + '/' + row.id + '/';
    const photos = [];
    for (const p of (Array.isArray(row.photos) ? row.photos : []).slice(0, 20)) {
      if (!p || typeof p.path !== 'string' || !p.path.startsWith(prefixe)) continue;
      const nom = p.path.slice(prefixe.length);
      const dejaLa = existante && (existante.photos || []).find(x => x.path === p.path && x.local);
      let local = dejaLa ? dejaLa.local : null;
      if (!local) {
        try {
          const { data, error } = await client.storage.from('photos').download(p.path);
          if (!error && data) local = await window.vlr.photo.save(projet.slug, row.id, nom, await data.arrayBuffer());
        } catch (e) { /* réseau coupé : on réessaiera à la prochaine synchronisation */ }
      }
      photos.push({ sec: String(p.sec || '').slice(0, 20), nom: String(p.nom || nom).slice(0, 80), path: p.path, local });
    }
    const fiche = v.fiche;
    const rec = {
      id: row.id, slug: projet.slug, projetId: row.projet_id, langue: fiche.langue, creeLe: fiche.creeLe, recuLe: row.recu_le, visiteur: fiche.reponses.visiteur || row.visiteur || '',
      reponses: fiche.reponses, photos, masquee: !!row.masquee, anomalie: v.ok ? '' : v.errors.join(',')
    };
    await window.vlr.store.fiches([rec]);
    return { rec, nouvelle: !existante };
  }

  function texteNotification(rec, projetNom) {
    const s = F.scores(rec.reponses), ecarts = rec.reponses.ecarts || [], crit = ecarts.filter(e => e.niveau === 'critique').length;
    return {
      titre: (crit ? '⚠ Risque CRITIQUE – ' : 'Nouvelle VLR – ') + projetNom,
      corps: (rec.visiteur || 'Visiteur') + ' · ' + (rec.reponses.zone || '') + ' · score ' + K.pct(s.global) + (ecarts.length ? ' · ' + ecarts.length + ' écart(s)' : '') + (rec.photos.length ? ' · ' + rec.photos.length + ' photo(s)' : '')
    };
  }

  // ---------- Synchronisation complète (idempotente : peut être relancée à tout moment) ----------
  async function synchroniser() {
    if (!client || !etat.connecte || !navigator.onLine) return;
    if (enCours) { relance = true; return; }
    enCours = true; etat.enCours = true; etat.erreur = ''; emit('etat', etat);
    const nouvelles = [];
    try {
      if (etat.modeLocal && etat.mdpMemoire) { await connexion(etat.mdpMemoire.email, etat.mdpMemoire.mdp); }   // retour du réseau après une ouverture hors ligne
      const tout = await window.vlr.store.tout();
      const locales = new Map(tout.fiches.map(f => [f.id, f]));

      // 1) Projets
      const rp = await client.from('projets').select('*').order('nom'); if (rp.error) throw rp.error;
      await window.vlr.store.projets(rp.data);
      const parId = new Map(rp.data.map(p => [p.id, p]));

      // 2) Actions modifiées sur ce PC : envoi dans le cloud
      const sales = tout.actions.filter(a => a._sale);
      if (sales.length) {
        const envoi = sales.map(({ _sale, ...a }) => a);
        const ru = await client.from('actions').upsert(envoi, { onConflict: 'id' }); if (ru.error) throw ru.error;
        await window.vlr.store.propres(sales.map(a => a.id));
      }

      // 3) Nouvelles fiches
      let dernier = (await window.vlr.store.meta('dernierRecu')) || '1970-01-01T00:00:00Z';
      for (let tour = 0; tour < 200; tour++) {
        const r = await client.from('fiches').select('*').gte('recu_le', dernier).order('recu_le').limit(100); if (r.error) throw r.error;
        for (const row of r.data) {
          const dej = locales.get(row.id);
          if (dej && (dej.photos || []).every(p => p.local) && (dej.photos || []).length === (Array.isArray(row.photos) ? row.photos.length : 0)) { dernier = row.recu_le; continue; }
          const x = await integrer(row, parId, locales); if (!x) continue;
          locales.set(x.rec.id, x.rec);
          if (x.nouvelle) {
            nouvelles.push(x.rec);
            const acts = K.actionsDeFiche(x.rec, row.projet_id);
            if (acts.length) { const ra = await client.from('actions').upsert(acts, { onConflict: 'id', ignoreDuplicates: true }); if (ra.error) throw ra.error; }
          }
          dernier = row.recu_le;
        }
        await window.vlr.store.meta('dernierRecu', dernier);
        if (r.data.length < 100) break;
      }

      // 4) Photos qui n'avaient pas pu être téléchargées (réseau coupé) + fiches masquées / réaffichées
      let reprises = 0;
      for (const f of locales.values()) {
        if (reprises >= 15) break;
        if ((f.photos || []).some(p => !p.local)) {
          const p = parId.get(f.projetId);
          const rr = await client.from('fiches').select('*').eq('id', f.id).limit(1);
          if (!rr.error && rr.data[0] && p) { await integrer(rr.data[0], parId, locales); reprises++; }
        }
      }
      const rm = await client.from('fiches').select('id').eq('masquee', true).limit(1000); if (rm.error) throw rm.error;
      const masquees = new Set(rm.data.map(m => m.id));
      for (const l of locales.values()) { if (!!l.masquee !== masquees.has(l.id)) await window.vlr.store.patchFiche(l.id, { masquee: masquees.has(l.id) }); }

      // 5) Actions du cloud
      const depuis = (await window.vlr.store.meta('dernierAction')) || '1970-01-01T00:00:00Z';
      const rac = await client.from('actions').select('*').gt('maj_le', depuis).order('maj_le').limit(1000); if (rac.error) throw rac.error;
      if (rac.data.length) { await window.vlr.store.actions(rac.data, true); await window.vlr.store.meta('dernierAction', rac.data[rac.data.length - 1].maj_le); }

      etat.derniere = new Date().toISOString();
      // 6) Notifications (une par fiche ; regroupées si beaucoup, par exemple lors de la première synchronisation)
      if (nouvelles.length && nouvelles.length <= 5) {
        for (const rec of nouvelles) { const p = parId.get(rec.projetId); const t = texteNotification(rec, p ? p.nom : rec.slug); await window.vlr.notifier({ titre: t.titre, corps: t.corps, ficheId: rec.id }); }
      } else if (nouvelles.length > 5) {
        await window.vlr.notifier({ titre: nouvelles.length + ' nouvelles VLR reçues', corps: 'Elles sont maintenant disponibles dans l\'application.', ficheId: nouvelles[0].id });
      }
    } catch (e) {
      etat.erreur = (e && e.message) || String(e);
      if (/JWT|expired|invalid.*token|not authenticated/i.test(etat.erreur)) { etat.connecte = false; arreter(); emit('deconnecte'); }
    } finally {
      enCours = false; etat.enCours = false; emit('etat', etat);
      const apres = await window.vlr.store.tout();
      await window.vlr.badge(apres.fiches.filter(f => !f.lu && !f.masquee).length);
      const sig = apres.fiches.length + '|' + apres.fiches.filter(f => f.masquee).length + '|' + apres.fiches.filter(f => f.lu).length + '|' + apres.actions.length + '|' + apres.actions.map(a => a.maj_le).sort().slice(-1)[0] + '|' + apres.projets.map(p => p.code + p.actif + p.nom).join(',');
      if (sig !== derniereSignature || nouvelles.length) { derniereSignature = sig; emit('donnees', { nouvelles: nouvelles.map(n => n.id) }); }
      if (relance) { relance = false; planifier(200); }
    }
  }

  // ---------- Actions de l'administrateur (écrites dans le cloud puis en local) ----------
  async function masquer(id, valeur) {
    const { error } = await client.from('fiches').update({ masquee: valeur }).eq('id', id); if (error) throw error;
    await window.vlr.store.patchFiche(id, { masquee: valeur }); derniereSignature = ''; emit('donnees', {});
  }
  async function modifierAction(id, patch) {
    await window.vlr.store.modifierAction(id, patch); derniereSignature = ''; emit('donnees', {});
    if (navigator.onLine && etat.connecte) planifier(100);
  }
  async function ajouterProjet(nom, slug) {
    const { data, error } = await client.from('projets').insert({ slug, nom }).select().single(); if (error) throw error;
    planifier(0); return data;
  }
  async function majProjet(id, patch) { const { error } = await client.from('projets').update(patch).eq('id', id); if (error) throw error; await synchroniser(); }
  async function changerMotDePasse(mdp) { const { error } = await client.auth.updateUser({ password: mdp }); if (error) throw error; }
  async function toutResynchroniser() { await window.vlr.store.meta('dernierRecu', ''); await window.vlr.store.meta('dernierAction', ''); await synchroniser(); }

  window.Sync = { etat, on, init, connexion, sessionExistante, connexionHorsLigne, deconnexion, demarrer, arreter, synchroniser, planifier, masquer, modifierAction, ajouterProjet, majProjet, changerMotDePasse, toutResynchroniser };
})();
