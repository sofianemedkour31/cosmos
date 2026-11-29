// Publie le jeu autonome déjà généré et vérifié, sans dépendance supplémentaire.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'index.html');
const output = path.join(root, 'public');
if (!fs.existsSync(source)) throw new Error('Générer index.html avec python scripts/build_game.py avant le déploiement.');
fs.mkdirSync(output, { recursive: true });
fs.copyFileSync(source, path.join(output, 'index.html'));
console.log('Jeu autonome prêt à publier dans public/index.html.');
