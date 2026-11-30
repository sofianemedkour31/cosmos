# Les explorateurs du cosmos

Ouvrir **index.html** dans Chrome ou Edge. Aucun serveur, installation ou accès à Internet n'est nécessaire.

Cette version complète la mise à jour fournie dans `mise-a-jour/Explorateurs-du-cosmos` : les **20 lots sont jouables**, avec profils d'élèves, patrouilles, grimoire, gardiens, tutoriel, équipage à libérer et suivi des confusions. Les graphismes, musiques et 1 746 éléments sonores français sont intégrés au jeu.

La galaxie comporte **7 secteurs, 20 planètes et 60 étoiles**. Un nouvel explorateur commence sur Aube (lot 1). Chaque secteur comporte trois épreuves : lorsque toutes ses planètes ont l'étoile 1, la première épreuve ouvre l'étoile 2 ; la deuxième ouvre l'étoile 3 ; la troisième libère le secteur et ouvre le suivant. Le relais de BIP conserve ses trois boss historiques. Les six autres gardiens proposent trois épreuves chacun. Leurs victoires finales libèrent les autres membres de l'équipage, dont deux au dernier secteur.

## Progression et sauvegardes

- Chaque élève crée simplement son explorateur, avec son prénom ou un pseudo. Ses progrès restent sur l'appareil et sont envoyés automatiquement au suivi enseignant quand le réseau est disponible.
- Une partie antérieure commencée au relais de BIP peut y reprendre sans devoir recommencer les premiers lots. Les secteurs déjà commencés, étoiles, éclats et équipements sont conservés.
- L'encodage préalable ouvre les défis « Décollage » (grille B), puis « Grand saut » (grille C), et enfin le « Code de l'étoile » (dictée). B et C s'enchaînent désormais sans attendre le lendemain. Un défi raté ne peut être retenté que le lendemain, sauf déverrouillage par l'enseignant.
- La patrouille propose des combats sans perte de points de vie. Un sort de niveau 2 ou 3 s'apprend après trois lectures justes dans le temps ; ces sorts sont nécessaires pour accéder aux boss.
- Les trois boss du relais de BIP et les épreuves finales des autres gardiens libèrent les dix membres de l'équipage, que l'élève peut incarner depuis le Carnet.
- Le suivi des erreurs et des confusions adapte les entraînements et apparaît dans l'espace enseignant. Le tutoriel peut y être relancé.
- La progression locale de l'ancien jeu est reprise dans « Explorateur 1 » lorsque le navigateur donne accès à la sauvegarde précédente.
- Les anciens chemins `output/visualisations/explorateurs-du-cosmos.html` et `output/visualisations/galaxie-des-vingt-lots.html` ouvrent désormais la même refonte. Pour reprendre une progression locale, conserver le même navigateur et le même chemin de fichier.
- Pour changer d'appareil ou de chemin, exporter puis importer la progression dans l'espace enseignant : Réglages → maintenir « Espace enseignant » pendant deux secondes.

Les versions précédentes sont conservées dans `output/archives`, dont `avant-parcours-complets-*`. Le dossier `mise-a-jour` reste la référence originale, sans modification.

L'intégration corrige aussi les fins de mission différées : quitter un défi dont le temps vient d'expirer ne peut plus terminer la mission suivante. Les minuteries de sorts sont arrêtées à la sortie d'un combat.

## Supports imprimés et jeu

Les 360 grilles reprennent les supports du projet : modèles originaux des lots 4-5, puis `output/supports_lecture/sources/banque_grilles.json` pour les lots 1-3 et 6-20. Les mots manquants du palier 2 des lots 4-5 ont été rétablis d'après les PDF. **Tous les lots utilisent 10/15/20 syllabes et 8/16/20 mots**. Les temps restent de 30 secondes et une minute, hors écoute des enregistrements. Les dictées reprennent les séries de validation des supports ; `content/grids-audit.json` en donne la traçabilité.

Au lot 1, les mots sont remplacés par les suites de voyelles des supports : chaque voyelle est lue séparément et écrite dans sa case, sans saisir les points. Au lot 2, les mots réels restent courts et les extraterrestres portent les trois syllabes du palier 3. Ces adaptations préparatoires ne constituent pas des mesures de fluence de mots ordinaires.

Les fragments et pseudo-mots sont enregistrés avec une prononciation explicite ; les mots réels utilisent la voix française locale. Les enregistrements sont inclus dans le fichier portable et ne dépendent pas des voix installées sur l'appareil de l'élève. La voix de BIP, facultative, utilise la synthèse vocale du navigateur.

## Préparer la version portable

Les sources sont `src/app.html` (interface), `src/journey.js` (parcours et progression) et `content/game-data.json` (banques, aides et sons). `index.html` est généré. Après une modification, exécuter :

```powershell
python scripts/build_game.py
```

Le script synchronise les deux anciens chemins et produit `output/Explorateurs-du-cosmos.zip`, à décompresser entièrement sur l'appareil de destination.

Pour modifier les banques, adapter `scripts/compile_content.py` et les sources des supports, puis exécuter `python scripts/compile_content.py`. Sous Windows, `scripts/synthesize_audio.ps1` prépare les sons avec la voix française Hortense installée ; `python scripts/encode_audio.py` les intègre à `content/game-data.json`. Refaire ensuite la construction portable. Les fichiers audio temporaires existants sont réutilisés.

## Vérifications

Les tests utilisent Node.js et Playwright, uniquement pour le développement. Définir `COSMOS_PLAYWRIGHT_PATH` si Playwright n'est pas installé dans les dépendances Node locales, et `COSMOS_CHROMIUM_PATH` pour utiliser un autre Chromium.

```powershell
node --test tests/game.test.cjs
```

Les captures de vérification sont enregistrées dans `output/verification-jeu`.

Les tests des profils sans compte et du dashboard sont dans `tests/cloud.test.cjs`. `npm ci` installe les outils verrouillés ; installer Chromium avec `npx playwright install chromium`, puis lancer `npm test`. Le scénario réseau facultatif utilise `COSMOS_LIVE_STUDENTS=1` et le fichier privé du code enseignant, ou `COSMOS_ADMIN_CODE_FILE`. Il crée uniquement des profils fictifs et conserve leurs identifiants techniques dans `tmp/vercel/student-test-hashes.json` pour leur nettoyage ciblé. `COSMOS_TEST_URL` permet de vérifier le site publié.

## Profils élèves et dashboard Supabase

**Aucun compte à créer : ni e-mail, ni mot de passe pour l'élève.** Le parcours reste « Nouvel explorateur → prénom/pseudo et avatar → Partir en mission ». Les profils, étoiles, équipements et confusions sont envoyés automatiquement au projet **kalimat-app** (`kcodekktvgreyprpxjhj`, région Paris).

L'espace enseignant reste accessible dans **Réglages → maintenir Espace enseignant pendant 2 secondes**. Il montre les profils de l'appareil. Pour centraliser les profils de tous les appareils, cliquer sur **Voir tous les élèves** et saisir le code privé conservé dans `acces-enseignant-local.txt`. Ce fichier est exclu de Git et du déploiement. Le code n'est pas un compte : il protège le dashboard global, son export et ses actions sur les profils. Il est conservé uniquement pour l'onglet courant ; **Verrouiller le dashboard** le retire immédiatement.

Chaque élève reçoit un **code personnel de 12 caractères**, présenté sous la forme `XXXX-XXXX-XXXX`, dès la première sauvegarde en ligne. Il se consulte dans **Réglages → Mon code élève** et figure sous le prénom dans le dashboard global. Les profils déjà enregistrés reçoivent aussi un code, sans modification de leur progression. Sur une autre tablette, choisir **J’ai déjà un code élève**, puis saisir le code pour reprendre le même profil. Internet est nécessaire pour cette première récupération. Ce code donne accès au profil et doit rester réservé à l'élève, sa famille et son enseignant ; il ne donne accès à aucun autre élève.

Le dashboard regroupe les résultats des 20 lots, les erreurs, les confusions et le grimoire. Il permet de lever les verrous du jour, relancer le tutoriel et retirer un profil à distance. Un profil retiré par l'enseignant ne réapparaît pas lors du retour en ligne de ses appareils, et son code cesse de fonctionner. Les élèves continuent à jouer hors ligne après chargement ; les modifications sont conservées localement puis réessayées. Les sauvegardes concurrentes sont rapprochées sans formulaire supplémentaire pour l'élève. Un profil repris avec son code apparaît une seule fois dans le dashboard, quel que soit le nombre de tablettes utilisées.

La table privée `cosmos.student_devices` stocke les sauvegardes par appareil. Chaque navigateur possède une clé aléatoire, dont seul le condensat est stocké en base. La fonction Edge `cosmos-student-sync` vérifie cette clé pour les lectures/écritures élèves, et le code enseignant pour les opérations globales. Les fonctions SQL sont exclusivement accessibles au rôle serveur ; les clients anonymes ou connectés ne peuvent pas lire directement les tables ni lister les élèves. Les contrôles SQL sont versionnés dans `supabase/tests/cosmos_student_access.sql`.

La table privée `cosmos.student_access` associe chaque code à un seul profil d'origine. Les RPC de reprise vérifient son condensat SHA-256 et n'exposent jamais les autres profils de la tablette d'origine ni sa clé. Les mises à jour utilisent une révision par élève et verrouillent d'abord l'appareil, puis le profil pour éviter les courses avec le dashboard. Les codes sont générés avec 60 bits aléatoires et un alphabet sans `0`, `1`, `I` ni `O`. Le code est conservé dans cette table privée pour permettre à l'enseignant de le retrouver. Les exports JSON peuvent le contenir : conserver ces sauvegardes privées.

Le test SQL isolé `tests/personal-codes-sql.cjs` couvre la migration des profils existants, un nouvel appareil multi-profil, la stabilité des codes, les conflits de révision, les suppressions et les droits anonymes. Il utilise PGlite 0.6.1 avec pgcrypto, installable dans `tmp/personal-code-sql` (`npm install --prefix tmp/personal-code-sql @electric-sql/pglite@0.6.1`), puis `node tests/personal-codes-sql.cjs`. Les tests navigateur couvrent aussi deux tablettes, l'absence de doublons et la fusion de progressions hors ligne.

Le code enseignant n'est jamais intégré au jeu, au dépôt ou aux URL. Seul son condensat figure dans la fonction Edge. La clé Supabase de privilège élevé est utilisée uniquement dans l'environnement serveur fourni par Supabase, sans être copiée dans les fichiers publics. `content/cloud-config.json` contient uniquement l'URL et la clé publiable. Supabase Auth et les paramètres de connexion de l'autre application restent inchangés ; Cosmos ne les utilise pas. Les tables existantes `archipel_state` et `push_subscriptions` sont conservées.

## GitHub et Vercel

Le dépôt du projet est https://github.com/sofianemedkour31/cosmos. La branche `main` sert à la production Vercel ; les autres branches peuvent fournir des aperçus.

Jeu en ligne : https://cosmos-nine-khaki.vercel.app/ — Projet Vercel : https://vercel.com/sofianemedkour31-6816s-projects/cosmos.

`vercel.json` sélectionne un site statique. La commande `node scripts/build_vercel.cjs` copie le jeu autonome dans `public/index.html`, seul fichier servi en ligne. Aucune installation de dépendances ni variable d'environnement n'est nécessaire. Après avoir modifié les sources, régénérer `index.html` avec `python scripts/build_game.py`, puis envoyer le commit sur GitHub.

Les guides de référence, fichiers temporaires, sauvegardes de test et archives locales sont exclus de Git. Les banques sources restent versionnées. Le code élève permet la reprise entre appareils ; l'export/import JSON reste disponible pour les sauvegardes manuelles.
