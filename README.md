# Registre des anniversaires

Chacun s'inscrit depuis son téléphone, la liste se classe de janvier à décembre, et tous ceux qui activent les notifications sont prévenus le matin. Même méthode que le registre des épreuves : site gratuit sur GitHub Pages, liste dans une feuille Google.

## 1. Mettre le site en ligne

1. Crée un dépôt GitHub **public** nommé `anniversaires`.
2. Add file > Upload files : dépose **le contenu** du dossier (pas le dossier lui-même), puis Commit.
3. Settings > Pages > Deploy from a branch > `main` > Save.

Après une ou deux minutes, le site ouvre sur `https://registre-anniversaire.github.io/anniversaires/`. Il est en **mode essai** : tout marche, mais la liste reste sur l'appareil qui l'a écrite.

## 2. Partager la liste entre tous les téléphones

1. Crée une feuille vide sur https://sheets.new et nomme-la « Anniversaires ».
2. Extensions > Apps Script. Efface ce qui s'y trouve et colle tout le contenu de `service/Code.gs`. Enregistre.
3. En haut, choisis la fonction `installer`, puis « Exécuter ». Google demande ton accord : si un écran dit que l'application n'est pas validée, touche « Paramètres avancés », puis continue. C'est ton propre script.
4. Déployer > Nouveau déploiement > Application Web. Exécuter en tant que : **moi**. Accès : **tout le monde**. Copie l'adresse qui finit par `/exec`.

5. Dans GitHub, ouvre `config.js`, touche le crayon, colle l'adresse entre les guillemets et valide. Le bandeau jaune disparaît.

La liste du mode essai ne suit pas toute seule : télécharge-la avant (« Exporter »), puis importe-la avec ton code responsable.

## Les codes

Ils sont dans l'onglet « Accès » de la feuille, créés tout seuls.

- **Tout le groupe :** s'inscrire et voir la liste. Copie ce code dans `config.js` (`CODE_GROUPE`) et les membres entrent sans rien taper : `https://registre-anniversaire.github.io/anniversaires/`. Toute personne qui a le lien voit alors la liste. Les responsables ouvrent `https://registre-anniversaire.github.io/anniversaires/#responsable` et tapent leur code à chaque entrée. Ne mets jamais un code responsable dans un lien
- **Responsable :** en plus, modifier, supprimer et importer.

Pour ajouter un responsable : menu « Anniversaires » de la feuille. Pour en retirer un : écris `non` dans la colonne Actif. La feuille contient les codes, ne la partage pas.

## Les notifications

Chaque personne qui veut être prévenue ouvre le site, touche « Activer sur cet appareil », puis « Envoyer un essai ».

- **iPhone (iOS 16.4 ou plus) :** ouvrir dans Safari, Partager > Sur l'écran d'accueil, puis activer depuis l'application installée.
- **Secours par e-mail :** écris l'adresse du responsable dans la colonne E de l'onglet « Accès ».

Google lance les rappels entre 6 h et 7 h (heure du Bénin), puis entre 8 h et 9 h pour rattraper un échec, sans doublon.

## Modifier le script plus tard

Après un changement dans Apps Script : Déployer > Gérer les déploiements > crayon > Nouvelle version. L'adresse reste la même.
