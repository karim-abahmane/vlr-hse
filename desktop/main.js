/*
 * EUROHINCA MAROC – VLR HSE : application Windows (processus principal).
 * Rôle : fenêtre, icône de la zone de notification, notifications Windows, copie locale des données (fichiers),
 *        exports Excel/PDF, sauvegarde quotidienne. La connexion au cloud et le temps réel sont gérés dans l'interface (renderer/js/sync.js).
 */
'use strict';
const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, dialog, shell, nativeImage } = require('electron');
const path = require('path'), fs = require('fs');
const { Store, AuthLocale } = require('./src/store.js');
const K = require('./src/kpi.js');
const X = require('./src/exports.js');
const V = require('./src/fiche-vue.js');

const APP_ID = 'ma.eurohinca.vlrhse';
app.setAppUserModelId(APP_ID);
if (!app.requestSingleInstanceLock()) { app.quit(); return; }

let win = null, tray = null, store = null, quitting = false, nonLues = 0;
const lancerCache = process.argv.includes('--hidden');
const fichierConfig = () => path.join(app.getPath('userData'), 'config.json');
const logoPath = path.join(__dirname, 'renderer', 'logo.png');
const iconPath = path.join(__dirname, 'renderer', 'icon.png');

// ---------- Configuration (URL du projet cloud, clé publique, dossiers…) ----------
let cfg = {};
function chargerCfg() {
  try { cfg = JSON.parse(fs.readFileSync(fichierConfig(), 'utf8')); } catch (e) { cfg = {}; }
  cfg.dataDir = cfg.dataDir || path.join(app.getPath('documents'), 'VLR HSE EUROHINCA');
  if (cfg.notifications === undefined) cfg.notifications = true;
}
function sauverCfg() { fs.mkdirSync(path.dirname(fichierConfig()), { recursive: true }); fs.writeFileSync(fichierConfig(), JSON.stringify(cfg, null, 2)); }
const cfgPublique = () => ({
  supabaseUrl: cfg.supabaseUrl || '', cle: cfg.cle || '', formUrl: cfg.formUrl || '', dataDir: cfg.dataDir, backupDir: cfg.backupDir || '',
  autoStart: !!cfg.autoStart, notifications: cfg.notifications !== false, derniereSauvegarde: cfg.derniereSauvegarde || '', version: app.getVersion(),
  configure: /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.supabaseUrl || '') && !!cfg.cle, comptes: cfg.localAuth ? cfg.localAuth.email : ''
});

// ---------- Fenêtre ----------
function creerFenetre() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 1050, minHeight: 640, show: false, backgroundColor: '#f2f5f9', title: 'VLR HSE – EUROHINCA MAROC', icon: iconPath,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => { if (!lancerCache) win.show(); });
  win.on('session-end', () => { quitting = true; });                               // arrêt / fermeture de session Windows : ne jamais bloquer
  win.on('close', e => { if (!quitting) { e.preventDefault(); win.hide(); } });     // la fermeture réduit l'application : la réception continue
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}
function afficher() { if (!win) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); }

function creerTray() {
  const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('VLR HSE – EUROHINCA MAROC');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Ouvrir VLR HSE', click: afficher },
    { type: 'separator' },
    { label: 'Quitter (arrête la réception en temps réel)', click: () => { quitting = true; app.quit(); } }
  ]));
  tray.on('click', afficher);
}
function majBadge(n) {
  nonLues = n;
  if (tray) tray.setToolTip('VLR HSE – EUROHINCA MAROC' + (n ? ' · ' + n + ' fiche(s) non lue(s)' : ''));
  if (win && process.platform === 'win32') {
    try { n ? win.setOverlayIcon(nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }), n + ' non lue(s)') : win.setOverlayIcon(null, ''); } catch (e) { }
  }
}

// ---------- PDF ----------
const logoUrl = () => { try { return 'data:image/png;base64,' + fs.readFileSync(logoPath).toString('base64'); } catch (e) { return null; } };
async function imprimerPdf(html, fichier) {
  const tmp = path.join(app.getPath('temp'), 'vlr-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.html');
  fs.writeFileSync(tmp, html);
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, contextIsolation: true } });
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
    fs.writeFileSync(fichier, pdf);
  } finally { w.destroy(); try { fs.unlinkSync(tmp); } catch (e) { } }
}
async function choisirFichier(titre, nomDefaut, filtre) {
  const r = await dialog.showSaveDialog(win, { title: titre, defaultPath: path.join(app.getPath('documents'), nomDefaut), filters: [filtre] });
  return r.canceled ? null : r.filePath;
}
const nomFichier = s => String(s).replace(/[^A-Za-z0-9 _.-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 60) || 'VLR';

// ---------- Sauvegarde automatique ----------
function sauvegarderMaintenant() {
  if (!cfg.backupDir || !store) return { ok: false, erreur: 'Aucun dossier de sauvegarde choisi.' };
  try {
    const r = store.sauvegarder(cfg.backupDir, 30);
    cfg.derniereSauvegarde = new Date().toISOString(); sauverCfg();
    return Object.assign({ ok: true }, r);
  } catch (e) { return { ok: false, erreur: e.message }; }
}
function sauvegardeDuJour() {
  if (!cfg.backupDir) return;
  if ((cfg.derniereSauvegarde || '').slice(0, 10) === new Date().toISOString().slice(0, 10)) return;
  const r = sauvegarderMaintenant();
  if (!r.ok && Notification.isSupported()) new Notification({ title: 'Sauvegarde VLR HSE impossible', body: r.erreur }).show();
}

// ---------- Messages venant de l'interface ----------
function brancherIpc() {
  const h = (nom, fn) => ipcMain.handle(nom, async (ev, ...a) => {
    if (!win || ev.sender !== win.webContents) throw new Error('appel refusé');
    return fn(...a);
  });
  h('config:get', () => cfgPublique());
  h('config:set', p => {
    ['supabaseUrl', 'cle', 'formUrl'].forEach(k => { if (typeof p[k] === 'string') cfg[k] = p[k].trim().replace(/\/+$/, ''); });
    if (typeof p.notifications === 'boolean') cfg.notifications = p.notifications;
    if (typeof p.autoStart === 'boolean') { cfg.autoStart = p.autoStart; app.setLoginItemSettings({ openAtLogin: p.autoStart, args: ['--hidden'] }); }
    sauverCfg(); return cfgPublique();
  });
  h('config:dossierSauvegarde', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Dossier de sauvegarde (disque externe, OneDrive…)', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled) return cfgPublique();
    cfg.backupDir = r.filePaths[0]; sauverCfg(); return cfgPublique();
  });
  h('config:dossierDonnees', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Nouveau dossier pour les données VLR', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled) return false;
    const dest = path.join(r.filePaths[0], 'VLR HSE EUROHINCA');
    if (path.resolve(dest) === path.resolve(cfg.dataDir)) return false;
    fs.cpSync(cfg.dataDir, dest, { recursive: true });
    cfg.dataDir = dest; sauverCfg(); app.relaunch(); quitting = true; app.exit(0); return true;
  });
  h('backup:now', () => sauvegarderMaintenant());

  h('store:tout', () => store.tout());
  h('store:projets', l => store.setProjets(l));
  h('store:fiches', l => store.upsertFiches(l));
  h('store:patchFiche', (id, p) => store.patchFiche(id, p));
  h('store:actions', (l, cloud) => store.upsertActions(l, !!cloud));
  h('store:modifierAction', (id, p) => store.modifierAction(id, p));
  h('store:propres', ids => store.marquerPropres(ids));
  h('store:meta', (k, v) => store.meta(k, v));
  h('photo:save', (slug, id, nom, buf) => store.sauverPhoto(slug, id, nom, buf));
  h('photo:has', rel => store.aPhoto(rel));
  h('photo:url', rel => store.photoDataUrl(rel));
  h('badge', n => majBadge(n));
  h('notif', ({ titre, corps, ficheId }) => {
    if (cfg.notifications === false || !Notification.isSupported()) return false;
    const n = new Notification({ title: String(titre).slice(0, 80), body: String(corps).slice(0, 200), icon: iconPath });
    n.on('click', () => { afficher(); win.webContents.send('nav', { ficheId }); });
    n.show(); try { win.flashFrame(true); } catch (e) { } return true;
  });
  h('auth:set', (email, mdp) => { cfg.localAuth = AuthLocale.creer(email, mdp); sauverCfg(); return true; });
  h('auth:check', (email, mdp) => AuthLocale.verifier(cfg.localAuth, email, mdp));
  h('shell:dossier', p => { if (p) shell.showItemInFolder(p); });

  h('qr:data', async url => { const QR = require('qrcode'); return QR.toDataURL(String(url), { width: 720, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#002856', light: '#ffffff' } }); });
  h('export:excel', async filtres => {
    const t = store.tout();
    const f = await choisirFichier('Enregistrer l\'export Excel', 'VLR HSE – export ' + K.aujourdhui() + '.xlsx', { name: 'Classeur Excel', extensions: ['xlsx'] });
    if (!f) return null;
    const r = await X.exporterExcel({ fiches: t.fiches, actions: t.actions, projets: t.projets, filtres, fichier: f });
    return Object.assign({ chemin: f }, r);
  });
  h('export:pdfSynthese', async filtres => {
    const t = store.tout();
    const f = await choisirFichier('Enregistrer le rapport PDF', 'VLR HSE – rapport de synthèse ' + K.aujourdhui() + '.pdf', { name: 'PDF', extensions: ['pdf'] });
    if (!f) return null;
    await imprimerPdf(X.htmlSynthese({ fiches: t.fiches, actions: t.actions, projets: t.projets, filtres, logo: logoUrl() }), f);
    return { chemin: f };
  });
  h('export:pdfFiche', async id => {
    const t = store.tout(), fiche = t.fiches.find(x => x.id === id); if (!fiche) throw new Error('Fiche introuvable');
    const projet = (t.projets.find(p => p.slug === fiche.slug) || {}).nom || fiche.slug;
    const f = await choisirFichier('Enregistrer la fiche PDF', 'VLR – ' + nomFichier(projet) + ' – ' + (K.dateVisite(fiche)) + ' – ' + nomFichier(fiche.visiteur) + '.pdf', { name: 'PDF', extensions: ['pdf'] });
    if (!f) return null;
    const photos = (fiche.photos || []).map(p => ({ sec: p.sec, nom: p.nom, dataUrl: p.local ? store.photoDataUrl(p.local) : null }));
    await imprimerPdf(X.htmlFiche({ fiche, projetNom: projet, photos, actions: t.actions.filter(a => a.fiche_id === id), logo: logoUrl() }), f);
    return { chemin: f };
  });
  h('export:affiche', async ({ slug, url }) => {
    const t = store.tout(), p = t.projets.find(x => x.slug === slug); if (!p) throw new Error('Projet introuvable');
    const QR = require('qrcode');
    const qr = await QR.toDataURL(url, { width: 900, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#002856', light: '#ffffff' } });
    const f = await choisirFichier('Enregistrer l\'affiche QR', 'Affiche QR VLR HSE – ' + nomFichier(p.nom) + '.pdf', { name: 'PDF', extensions: ['pdf'] });
    if (!f) return null;
    await imprimerPdf(X.htmlAffiche({ projetNom: p.nom, url, qr, logo: logoUrl() }), f);
    return { chemin: f };
  });
}

app.on('second-instance', afficher);
app.whenReady().then(() => {
  chargerCfg();
  store = new Store(cfg.dataDir);
  brancherIpc(); creerFenetre(); creerTray();
  sauvegardeDuJour(); setInterval(sauvegardeDuJour, 3600 * 1000);
});
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { /* l'application reste dans la zone de notification */ });
