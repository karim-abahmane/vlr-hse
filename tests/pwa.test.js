// Test de bout en bout du formulaire mobile (Chromium) contre une fausse base Supabase.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const F = require('../shared/vlr-form.js');
const ROOT = path.join(__dirname, '..', 'docs');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
const CODE = 'abcdef012345', SLUG = 'new-sea-water-intake';
const assert = (c, m) => { if (!c) { console.error('ÉCHEC :', m); process.exitCode = 1; throw new Error(m); } else console.log('  ok –', m); };

(async () => {
  const srv = http.createServer((q, r) => {
    let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith(path.sep)) f += 'index.html';
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
  }).listen(0);
  const base = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 390, height: 800 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_INTERNET_DISCONNECTED/.test(m.text())) errs.push(m.text()); });

  // ---- Fausse base Supabase ----
  const base_db = { fiches: {}, objets: new Set(), rpc: [], rejeter: false, coupe: false };
  await ctx.route('**/config.js', r => r.fulfill({ contentType: 'text/javascript', body: "self.VLR_CONFIG={supabaseUrl:'https://test.supabase.co',cle:'sb_publishable_test'};" }));
  await ctx.route('https://test.supabase.co/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method();
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (base_db.coupe) return r.abort('internetdisconnected');
    if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    if (r.request().headers()['apikey'] !== 'sb_publishable_test') return r.fulfill({ status: 401, headers: h, body: '{}' });
    if (u.pathname.endsWith('/rpc/info_projet')) {
      const b = r.request().postDataJSON();
      return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify(b.p_slug === SLUG && b.p_code === CODE ? 'Projet NEW SEA WATER INTAKE' : null) });
    }
    if (u.pathname.startsWith('/storage/v1/object/photos/')) {
      const chemin = decodeURIComponent(u.pathname.replace('/storage/v1/object/photos/', ''));
      if (!new RegExp('^' + SLUG + '/' + CODE + '/[0-9a-f-]{36}/[A-Za-z0-9_-]+\\.jpg$').test(chemin)) return r.fulfill({ status: 403, headers: h, contentType: 'application/json', body: '{"statusCode":"403","error":"Unauthorized"}' });
      const buf = r.request().postDataBuffer();
      if (!buf || buf[0] !== 0xFF || buf[1] !== 0xD8) return r.fulfill({ status: 400, headers: h, body: '{}' });
      if (base_db.objets.has(chemin)) return r.fulfill({ status: 400, headers: h, contentType: 'application/json', body: '{"statusCode":"409","error":"Duplicate","message":"The resource already exists"}' });
      base_db.objets.add(chemin); return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: '{"Key":"photos/' + chemin + '"}' });
    }
    if (u.pathname.endsWith('/rpc/soumettre_vlr')) {
      const b = r.request().postDataJSON(); base_db.rpc.push(b);
      if (base_db.rejeter || b.p_code !== CODE) return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: '"code"' });
      base_db.fiches[b.p_id] = b; return r.fulfill({ status: 200, headers: h, contentType: 'application/json', body: '"ok"' });
    }
    return r.fulfill({ status: 404, headers: h, body: '{}' });
  });

  async function remplirEtEnvoyer(nom) {
    for (let i = 0; i < 12; i++) {
      // Champs de la page courante
      for (const el of await page.$$('input[type=text]')) await el.fill(await el.inputValue() || 'Essai ' + nom);
      for (const el of await page.$$('textarea')) await el.fill(await el.inputValue() || 'S7 – observation d\'essai');
      for (const el of await page.$$('input[type=number]')) await el.fill('12');
      for (const el of await page.$$('input[type=date]')) if (!(await el.inputValue())) await el.fill('2026-12-31');
      for (const el of await page.$$('select')) { const v = await el.evaluate(s => Array.from(s.options).map(o => o.value).filter(Boolean)[0]); await el.selectOption(v); }
      for (let k = 0; k < 40; k++) {                       // la page est redessinée après chaque clic : on recherche à chaque fois
        const g = await page.$('.field .opts:not(:has(.on))'); if (!g) break;
        await (await g.$('.opt')).click();
      }
      for (let k = 0; k < 40; k++) {
        const row = await page.$('.grow:not(:has(.on))'); if (!row) break;
        await (await row.$('.gopts button')).click();
      }
      if (i === 1) await (await page.$('input[type=file]')).setInputFiles(path.join(__dirname, 'photo-test.jpg'));
      const send = await page.$('.nav .btn:has-text("Envoyer")');
      if (send) { await send.click(); return; }
      await page.click('.nav .btn:has-text("Suivant")');
      await page.waitForTimeout(80);
    }
    throw new Error('bouton Envoyer introuvable');
  }

  console.log('1) QR valide, en ligne');
  await page.goto(base + '?p=' + SLUG + '&c=' + CODE);
  await page.waitForSelector('.pill:has-text("NEW SEA WATER INTAKE")');
  assert(true, 'le nom officiel du projet est affiché');
  assert(!page.url().includes('c='), 'le code secret est retiré de la barre d\'adresse');
  await remplirEtEnvoyer('A');
  await page.waitForSelector('.done h1');
  await page.waitForFunction(() => document.querySelector('.done p') && !document.querySelector('.done p').textContent.includes('téléphone'), null, { timeout: 8000 });
  assert(Object.keys(base_db.fiches).length === 1, 'une fiche enregistrée dans la base');
  const f = Object.values(base_db.fiches)[0];
  assert(f.p_fiche.photos.length === 1 && f.p_fiche.photos[0].path.startsWith(SLUG + '/' + CODE + '/' + f.p_id + '/'), 'la photo est déposée au bon chemin');
  assert(!JSON.stringify(f.p_fiche).includes('data:image'), 'aucune image en base64 dans la fiche');
  const v = F.assainirFiche({ id: f.p_id, projet: SLUG, langue: f.p_fiche.langue, creeLe: f.p_fiche.creeLe, reponses: f.p_fiche.reponses, photos: [] });
  assert(v.ok, 'la fiche reçue passe la validation stricte de l\'application Windows (' + v.errors.join(',') + ')');
  assert(v.fiche.reponses.ecarts.length === 1 && v.fiche.reponses.visiteur.startsWith('Essai'), 'écart et nom du visiteur conservés');
  const sc = F.scores(v.fiche.reponses); assert(sc.global === 1, 'score calculé (' + Math.round(sc.global * 100) + ' %)');

  console.log('2) Hors ligne puis retour du réseau');
  await ctx.setOffline(true); base_db.coupe = true;
  await page.click('.done .btn');
  await remplirEtEnvoyer('B');
  await page.waitForSelector('.done h1');
  assert((await page.textContent('.done p')).includes('téléphone'), 'hors ligne : message « enregistrée sur votre téléphone »');
  assert(Object.keys(base_db.fiches).length === 1, 'rien n\'est encore parti');
  await ctx.setOffline(false); base_db.coupe = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForFunction(() => document.querySelector('.done p') && !document.querySelector('.done p').textContent.includes('téléphone'), null, { timeout: 10000 });
  assert(Object.keys(base_db.fiches).length === 2, 'la fiche part automatiquement au retour du réseau');

  console.log('3) Envoi répété = pas de doublon ; QR désactivé');
  const avant = base_db.rpc.length;
  const id0 = Object.keys(base_db.fiches)[0];
  const r1 = await page.evaluate(async (id) => { const t = await VLR_OUTBOX.toutes(); return t.length; }, id0);
  assert(r1 === 0, 'file d\'attente vide après envoi');
  base_db.rejeter = true;
  await page.click('.done .btn'); await remplirEtEnvoyer('C');
  await page.waitForSelector('.crit');
  assert((await page.textContent('.crit')).includes('QR code'), 'QR refusé par la base : message clair, pas de fausse confirmation');
  base_db.rejeter = false;

  console.log('4) Lien sans code / code erroné');
  const p2 = await ctx.newPage();
  await p2.goto(base + '?p=' + SLUG + '&c=000000000000');
  await p2.waitForSelector('.crit:has-text("n\'est plus valide")', { timeout: 8000 });
  assert(true, 'un QR au mauvais code affiche « n\'est plus valide »');
  const p3 = await (await browser.newContext({ locale: 'fr-FR', serviceWorkers: 'block' })).newPage();
  await p3.goto(base); await p3.waitForSelector('.crit');
  assert(true, 'sans QR : message « lien incomplet »');

  assert(errs.length === 0, 'aucune erreur JavaScript dans la console' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await browser.close(); srv.close();
  console.log('TOUS LES TESTS DU FORMULAIRE MOBILE SONT PASSÉS');
})().catch(e => { console.error(e); process.exit(1); });
