// Copie la définition unique du formulaire vers le formulaire mobile et l'application Windows.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, 'shared', 'vlr-form.js');
for (const dest of ['docs/vlr-form.js', 'desktop/src/vlr-form.js']) {
  fs.copyFileSync(src, path.join(__dirname, dest));
  console.log('copié ->', dest);
}
