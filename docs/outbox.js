/*
 * VLR HSE – file d'attente d'envoi (IndexedDB) + envoi vers la base cloud Supabase.
 * Utilisé par la page ET par le service worker.
 * Une fiche terminée est d'abord enregistrée ici (sur le téléphone), puis envoyée dès que le réseau le permet :
 *   1) chaque photo est déposée dans le stockage privé (chemin = projet / code secret / fiche / photo) ;
 *   2) la fiche est enregistrée par la fonction soumettre_vlr() qui revérifie le code secret.
 * L'envoi est « idempotent » : refaire l'envoi d'une fiche déjà reçue ne crée jamais de doublon.
 */
(function (root) {
  'use strict';
  const DB_NAME = 'vlr-hse', DB_VER = 1;

  function ouvrir() {
    return new Promise((res, rej) => {
      const rq = indexedDB.open(DB_NAME, DB_VER);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains('fiches')) db.createObjectStore('fiches', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
  }
  function tx(store, mode, fn) {
    return ouvrir().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const out = fn(t.objectStore(store));
      t.oncomplete = () => { db.close(); res(out && out.result !== undefined ? out.result : undefined); };
      t.onerror = () => { db.close(); rej(t.error); };
      t.onabort = () => { db.close(); rej(t.error); };
    }));
  }
  const ajouter = f => tx('fiches', 'readwrite', s => s.put(f));
  const retirer = id => tx('fiches', 'readwrite', s => s.delete(id));
  const toutes = () => tx('fiches', 'readonly', s => s.getAll());
  const kvSet = (k, v) => tx('kv', 'readwrite', s => s.put({ k, v }));
  const kvGet = k => tx('kv', 'readonly', s => s.get(k)).then(r => r && r.v);
  const kvDel = k => tx('kv', 'readwrite', s => s.delete(k));

  async function nbEnAttente() { return (await toutes()).filter(f => !f.rejet).length; }

  // ---------- Connexion à Supabase (simple « fetch », aucune bibliothèque) ----------
  function cfg() {
    const c = root.VLR_CONFIG || {};
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.supabaseUrl || '') || !c.cle || /COLLEZ|VOTRE/.test(c.cle + c.supabaseUrl)) return null;
    return c;
  }
  function entetes(c, extra) {
    const h = { apikey: c.cle };
    if (/^eyJ/.test(c.cle)) h.Authorization = 'Bearer ' + c.cle;   // ancienne clé « anon » = jeton ; la nouvelle clé « publishable » va seule
    return Object.assign(h, extra || {});
  }
  async function appeler(url, opts, ms) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const to = ctrl ? setTimeout(() => ctrl.abort(), ms || 60000) : null;
    try { return await fetch(url, Object.assign({}, opts, { signal: ctrl ? ctrl.signal : undefined })); }
    finally { if (to) clearTimeout(to); }
  }
  function octets(dataUrl) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
    if (!m) return null;
    const bin = atob(m[1]), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }

  // Nom du projet associé au QR code (et vérification du code). Retourne { nom } | { invalide:true } | null (hors ligne)
  async function infoProjet(slug, code) {
    const c = cfg(); if (!c) return null;
    try {
      const r = await appeler(c.supabaseUrl + '/rest/v1/rpc/info_projet', {
        method: 'POST', headers: entetes(c, { 'Content-Type': 'application/json' }), body: JSON.stringify({ p_slug: slug, p_code: code })
      }, 15000);
      if (!r.ok) return null;
      const nom = await r.json();
      return nom ? { nom } : { invalide: true };
    } catch (e) { return null; }
  }

  // Résultats : 'ok' | 'code' | 'format' | 'trop_gros' (définitifs) ; 'limite' | 'serveur' (on réessaiera)
  async function envoyerUne(f) {
    const c = cfg(); if (!c) return 'serveur';
    const p = f.payload;
    f.chemins = f.chemins || {};
    for (let i = 0; i < p.photos.length; i++) {
      if (f.chemins[i]) continue;
      const ph = p.photos[i], bin = octets(ph.data);
      if (!bin) continue;                                            // photo illisible : ignorée
      const nom = 'p' + (i + 1) + '_' + String(ph.sec).replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
      const chemin = p.projet + '/' + p.code + '/' + p.id + '/' + nom + '.jpg';
      const r = await appeler(c.supabaseUrl + '/storage/v1/object/photos/' + chemin, {
        method: 'POST', headers: entetes(c, { 'Content-Type': 'image/jpeg', 'x-upsert': 'false', 'cache-control': 'max-age=3600' }), body: bin
      });
      let dejaLa = false;
      if (!r.ok) {
        let corps = {}; try { corps = await r.json(); } catch (e) { }
        dejaLa = r.status === 409 || corps.error === 'Duplicate' || String(corps.statusCode) === '409';
        if (!dejaLa) {
          if (r.status === 413) return 'trop_gros';
          if (r.status === 401 || r.status === 403 || String(corps.statusCode) === '403') return 'code';
          return 'serveur';
        }
      }
      f.chemins[i] = { sec: ph.sec, nom: String(ph.nom || '').slice(0, 80), path: chemin };
      await ajouter(f);                                             // mémorise : on ne renvoie jamais deux fois la même photo
    }
    const photos = Object.keys(f.chemins).sort((a, b) => a - b).map(k => f.chemins[k]);
    const r = await appeler(c.supabaseUrl + '/rest/v1/rpc/soumettre_vlr', {
      method: 'POST', headers: entetes(c, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ p_id: p.id, p_slug: p.projet, p_code: p.code, p_fiche: { creeLe: p.creeLe, langue: p.langue, reponses: p.reponses, photos } })
    });
    if (!r.ok) return 'serveur';
    let res; try { res = await r.json(); } catch (e) { return 'serveur'; }
    return ['ok', 'code', 'format', 'limite'].includes(res) ? res : 'serveur';
  }

  let enCours = false;
  // Envoie toutes les fiches en attente. Retourne { envoyees, restantes, rejetees }.
  async function vider() {
    if (enCours) return { envoyees: 0, restantes: await nbEnAttente(), rejetees: 0 };
    enCours = true;
    let envoyees = 0, rejetees = 0;
    try {
      const liste = (await toutes()).filter(f => !f.rejet);
      for (const f of liste) {
        try {
          const res = await envoyerUne(f);
          if (res === 'ok') { await retirer(f.id); envoyees++; }
          else if (['code', 'format', 'trop_gros'].includes(res)) { f.rejet = res; await ajouter(f); rejetees++; }   // refus définitif : on ne boucle pas
          else if (res === 'limite') break;
          // 'serveur' : on réessaiera plus tard
        } catch (e) { break; }   // réseau indisponible : on arrête, on réessaiera
      }
    } finally { enCours = false; }
    return { envoyees, restantes: await nbEnAttente(), rejetees };
  }

  root.VLR_OUTBOX = { ajouter, retirer, toutes, kvSet, kvGet, kvDel, nbEnAttente, vider, infoProjet, cfg };
})(typeof self !== 'undefined' ? self : this);
