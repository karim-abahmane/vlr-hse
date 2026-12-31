/*
 * VLR HSE – copie locale des données sur le PC (fichier JSON + dossier de photos).
 * Aucune dépendance native : fonctionne partout, se sauvegarde en copiant un dossier.
 * Écriture « atomique » : on écrit un fichier temporaire puis on le renomme, l'ancienne version est gardée (.bak).
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const nomSur = s => String(s).replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 80);

class Store {
  constructor(dir) {
    this.dir = dir;
    this.fichier = path.join(dir, 'donnees', 'vlr.json');
    this.photosDir = path.join(dir, 'photos');
    fs.mkdirSync(path.dirname(this.fichier), { recursive: true });
    fs.mkdirSync(this.photosDir, { recursive: true });
    this.d = { v: 1, projets: [], fiches: {}, actions: {}, meta: {} };
    this._charger();
  }
  _charger() {
    for (const f of [this.fichier, this.fichier + '.bak']) {
      try {
        const j = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (j && typeof j === 'object') { this.d = Object.assign(this.d, j); return; }
      } catch (e) { /* fichier absent ou abîmé : on essaie la copie de secours */ }
    }
  }
  _ecrire() {
    const tmp = this.fichier + '.tmp';
    const fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, JSON.stringify(this.d)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    if (fs.existsSync(this.fichier)) { try { fs.copyFileSync(this.fichier, this.fichier + '.bak'); } catch (e) { } }
    fs.renameSync(tmp, this.fichier);
  }

  tout() {
    return { projets: this.d.projets, fiches: Object.values(this.d.fiches), actions: Object.values(this.d.actions), meta: this.d.meta };
  }
  meta(k, v) { if (v === undefined) return this.d.meta[k]; this.d.meta[k] = v; this._ecrire(); return v; }
  setProjets(liste) { this.d.projets = Array.isArray(liste) ? liste : []; this._ecrire(); }

  // Ajoute ou met à jour des fiches. Les marques locales (lu, note) sont conservées.
  upsertFiches(liste) {
    liste.forEach(f => {
      const ancien = this.d.fiches[f.id];
      this.d.fiches[f.id] = Object.assign({ lu: false }, ancien || {}, f, ancien ? { lu: ancien.lu } : {});
    });
    this._ecrire();
  }
  patchFiche(id, patch) {
    if (!this.d.fiches[id]) return false;
    Object.assign(this.d.fiches[id], patch); this._ecrire(); return true;
  }
  // Actions : une modification faite sur le PC (_sale) l'emporte tant qu'elle n'a pas été envoyée dans le cloud.
  upsertActions(liste, depuisCloud) {
    liste.forEach(a => {
      const l = this.d.actions[a.id];
      if (depuisCloud && l && l._sale && String(l.maj_le) >= String(a.maj_le)) return;
      this.d.actions[a.id] = Object.assign({}, a, depuisCloud ? { _sale: false } : {});
    });
    this._ecrire();
  }
  modifierAction(id, patch) {
    const a = this.d.actions[id]; if (!a) return null;
    Object.assign(a, patch, { maj_le: new Date().toISOString(), _sale: true }); this._ecrire(); return a;
  }
  marquerPropres(ids) { ids.forEach(i => { if (this.d.actions[i]) this.d.actions[i]._sale = false; }); this._ecrire(); }

  // ---- Photos ----
  cheminPhoto(slug, ficheId, nom) { return nomSur(slug) + '/' + nomSur(ficheId) + '/' + nomSur(nom); }
  _abs(rel) {
    const abs = path.resolve(this.photosDir, rel);
    if (!abs.startsWith(path.resolve(this.photosDir) + path.sep)) throw new Error('chemin refusé');   // protège contre « ../ »
    return abs;
  }
  sauverPhoto(slug, ficheId, nom, buf) {
    const rel = this.cheminPhoto(slug, ficheId, nom), abs = this._abs(rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, Buffer.from(buf));
    return rel;
  }
  aPhoto(rel) { try { return fs.statSync(this._abs(rel)).isFile(); } catch (e) { return false; } }
  lirePhoto(rel) { return fs.readFileSync(this._abs(rel)); }
  photoDataUrl(rel) { try { return 'data:image/jpeg;base64,' + this.lirePhoto(rel).toString('base64'); } catch (e) { return null; } }

  // ---- Sauvegarde : instantané daté des données + copie incrémentale des photos ----
  sauvegarder(dossier, garder) {
    fs.mkdirSync(path.join(dossier, 'donnees'), { recursive: true });
    const jour = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(path.join(dossier, 'donnees', 'vlr-' + jour + '.json'), JSON.stringify(this.d));
    const vieux = fs.readdirSync(path.join(dossier, 'donnees')).filter(n => /^vlr-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    while (vieux.length > (garder || 30)) fs.unlinkSync(path.join(dossier, 'donnees', vieux.shift()));
    let copiees = 0;
    const copier = (src, dst) => {
      fs.mkdirSync(dst, { recursive: true });
      for (const e of fs.readdirSync(src, { withFileTypes: true })) {
        const s = path.join(src, e.name), t = path.join(dst, e.name);
        if (e.isDirectory()) copier(s, t);
        else if (!fs.existsSync(t)) { fs.copyFileSync(s, t); copiees++; }
      }
    };
    copier(this.photosDir, path.join(dossier, 'photos'));
    return { fichier: 'vlr-' + jour + '.json', photosCopiees: copiees };
  }
}

// ---- Connexion hors ligne : empreinte du mot de passe (scrypt) conservée uniquement sur ce PC ----
const AuthLocale = {
  creer(email, motDePasse) {
    const sel = crypto.randomBytes(16);
    return { email: String(email).toLowerCase(), sel: sel.toString('hex'), hash: crypto.scryptSync(String(motDePasse), sel, 32).toString('hex') };
  },
  verifier(enreg, email, motDePasse) {
    if (!enreg || !enreg.hash || String(email).toLowerCase() !== enreg.email) return false;
    const h = crypto.scryptSync(String(motDePasse), Buffer.from(enreg.sel, 'hex'), 32);
    return crypto.timingSafeEqual(h, Buffer.from(enreg.hash, 'hex'));
  }
};

module.exports = { Store, AuthLocale, nomSur };
