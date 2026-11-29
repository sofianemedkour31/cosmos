# Les explorateurs du cosmos

Ouvrir **index.html** dans Chrome ou Edge. Aucun serveur, installation ou accès à Internet n'est nécessaire.

Cette version complète la mise à jour fournie dans `mise-a-jour/Explorateurs-du-cosmos` : les **20 lots sont jouables**, avec profils d'élèves, patrouilles, grimoire, gardiens, tutoriel, équipage à libérer et suivi des confusions. Les graphismes, musiques et 1 746 éléments sonores français sont intégrés au jeu.

La galaxie comporte **7 secteurs, 20 planètes et 60 étoiles**. Un nouvel explorateur commence sur Aube (lot 1). Chaque secteur comporte trois épreuves : lorsque toutes ses planètes ont l'étoile 1, la première épreuve ouvre l'étoile 2 ; la deuxième ouvre l'étoile 3 ; la troisième libère le secteur et ouvre le suivant. Le relais de BIP conserve ses trois boss historiques. Les six autres gardiens proposent trois épreuves chacun. Leurs victoires finales libèrent les autres membres de l'équipage, dont deux au dernier secteur.

## Progression et sauvegardes

- Chaque explorateur dispose de sa propre progression. Sans connexion, elle reste sur l'appareil ; avec un compte enseignant, les profils de ce compte sont synchronisés avec Supabase.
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

Les tests de connexion sont dans `tests/cloud.test.cjs`. `npm ci` installe les dépendances de développement verrouillées ; installer Chromium avec `npx playwright install chromium`, puis exécuter `npm test`. Le scénario réseau est facultatif et utilise `COSMOS_LIVE_FIXTURE`, un fichier local de comptes de test temporaires, jamais versionné. `COSMOS_TEST_URL` permet de vérifier le site publié. Les tests SQL de séparation des comptes sont dans `supabase/tests/cosmos_rls.sql` et annulent toutes leurs données.

## Sauvegarde Supabase

Cosmos utilise le projet **kalimat-app** (`kcodekktvgreyprpxjhj`, région Paris). La table privée `cosmos.saves` conserve un espace de sauvegarde par enseignant : profils, étoiles, équipements, confusions et préférences. Les migrations versionnent les règles RLS et les deux fonctions publiques `cosmos_read_save` / `cosmos_write_save`, exécutées avec les droits du compte appelant. Les tables `archipel_state` et `push_subscriptions` sont conservées.

Depuis le choix des explorateurs ou les Réglages, ouvrir **Sauvegarde en ligne**, puis créer un compte enseignant ou se connecter. Les élèves n'ont pas besoin d'adresse e-mail. Après connexion, le bouton **Ajouter les profils de cet appareil** importe volontairement les profils locaux, tout en gardant leur copie de départ. Sur un autre appareil, se connecter au même compte suffit pour les retrouver.

Les changements sont envoyés automatiquement après une courte pause. Hors ligne, ils restent dans la copie locale du compte et sont réessayés au retour du réseau. Deux modifications concurrentes déclenchent un choix explicite entre la copie locale et celle en ligne ; une copie de secours locale est conservée avant remplacement. Une déconnexion réaffiche l'espace local et garde les modifications non envoyées dans le cache du compte concerné. Les copies de secours peuvent être retrouvées dans les données locales du navigateur ; l'export JSON reste disponible.

Les paramètres globaux d'authentification de kalimat-app restent inchangés. Le retour après confirmation est actuellement configuré vers `localhost` : dans le formulaire Cosmos, la rubrique **Confirmer un compte ou réinitialiser un mot de passe avec le lien reçu** permet de coller le lien du bouton du courriel et de terminer directement dans le jeu. Pour un retour automatique, ajouter `https://cosmos-nine-khaki.vercel.app/` aux URL de redirection autorisées dans [Supabase Auth](https://supabase.com/dashboard/project/kcodekktvgreyprpxjhj/auth/url-configuration), en conservant les réglages de l'autre application. L'envoi d'e-mails dépend de la configuration SMTP existante du projet.

Le contrôle Supabase indique que la [protection contre les mots de passe compromis](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) est désactivée sur le projet partagé. Ce réglage global n'a pas été modifié. Les nouvelles inscriptions depuis Cosmos demandent au moins 10 caractères.

`content/cloud-config.json` contient uniquement l'URL et une **clé publiable**, jamais une clé secrète ou `service_role`. Le client officiel Supabase est embarqué dans `src/vendor/supabase.min.js` pour conserver le fichier portable autonome. Pour mettre à jour ce client : `npm ci`, `npm run build:vendor`, puis `python scripts/build_game.py`.

## GitHub et Vercel

Le dépôt du projet est https://github.com/sofianemedkour31/cosmos. La branche `main` sert à la production Vercel ; les autres branches peuvent fournir des aperçus.

Jeu en ligne : https://cosmos-nine-khaki.vercel.app/ — Projet Vercel : https://vercel.com/sofianemedkour31-6816s-projects/cosmos.

`vercel.json` sélectionne un site statique. La commande `node scripts/build_vercel.cjs` copie le jeu autonome dans `public/index.html`, seul fichier servi en ligne. Aucune installation de dépendances ni variable d'environnement n'est nécessaire. Après avoir modifié les sources, régénérer `index.html` avec `python scripts/build_game.py`, puis envoyer le commit sur GitHub.

Les guides de référence, fichiers temporaires, sauvegardes de test et archives locales sont exclus de Git. Les banques sources restent versionnées. Pour passer du fichier local au site, utiliser le même compte enseignant ou exporter puis importer la progression depuis l'espace enseignant.
