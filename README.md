# Obi-Wan Quinoa

> Que la graine soit avec toi, padawan.

Application de recettes végétariennes, sur Android ou dans un navigateur. Elle fonctionne sans connexion (sauf pour chercher une recette ou une photo sur Internet, ou importer depuis un site), sans compte et sans publicité.

<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/recettes.jpg" width="200" alt="Liste des recettes, avec recherche, micro et filtres"><br><sub>Recettes</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/recette.jpg" width="200" alt="Fiche d'une recette, avec sa durée et ses allergènes"><br><sub>Fiche</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/cuisine.jpg" width="200" alt="Mode cuisine, une étape à la fois avec son minuteur"><br><sub>Mode cuisine</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/courses.jpg" width="200" alt="Liste de courses, rangée par rayon, avec les quantités"><br><sub>Courses</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/ajouter.jpg" width="200" alt="Ajouter une recette : un lien, une photo, un fichier ou la voix"><br><sub>Ajouter une recette</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/dictee.jpg" width="200" alt="Dictée : la recette se range en ingrédients et en étapes pendant qu'on parle"><br><sub>Dictée</sub></td>
</tr>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/relecture.jpg" width="200" alt="Relecture : chaque ligne se touche pour se corriger"><br><sub>Relecture</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/photo.jpg" width="200" alt="Chercher la photo d'une recette sur Wikimedia Commons, à partir de son titre"><br><sub>Chercher une photo</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/frigo.jpg" width="200" alt="Les recettes qui utilisent les produits photographiés"><br><sub>Dans mon frigo</sub></td>
</tr>
</table>

## Fonctionnalités

- 117 recettes et leurs photos, embarquées dans l'application.
- Recherche, écrite ou dictée, et filtres : recommandées, type, régime, allergènes à éviter, saison, durée, calories.
- Rien trouvé ? La même recherche se poursuit sur Internet, avec le type, les régimes et les allergènes choisis, toujours végétarienne.
- Fiche : calories, allergènes, et durée détaillée en préparation, cuisson et repos.
- Quantités adaptées au nombre de portions, en métrique ou en US.
- Mode cuisine : une étape à la fois avec ses quantités, écran allumé.
- Plusieurs recettes et plusieurs minuteurs en même temps : ils restent à portée de main.
- Liste de courses : les ingrédients de plusieurs recettes et vos propres articles, additionnés, rangés par rayon, à cocher en magasin.
- Vos recettes, ajoutées depuis un site, un PDF, une photo ou à la voix. Elles se corrigent, se modifient ou se suppriment, avec vos conseils et votre photo, et restent sur l'appareil.
- Pas de photo ? L'application en cherche une sous licence libre sur Wikimedia Commons, et cite son auteur sur la fiche.
- "Dans mon frigo" : prenez vos produits en photo, l'application propose les recettes qui les utilisent.
- Un appui long sur l'icône mène aux courses, ou ajoute une recette par photo, fichier ou dictée.
- Favoris, thème clair ou sombre, recette en PDF.
- Sauvegarde dans un fichier, sans compte : vos recettes et leurs photos, vos favoris et vos réglages.

### Android ou navigateur

Un navigateur ne permet pas tout : certaines fonctions n'existent que dans l'application Android.

| Fonction                                     | Application Android                           | Navigateur                             |
| -------------------------------------------- | --------------------------------------------- | -------------------------------------- |
| Recettes, filtres, mode cuisine, courses     | oui                                           | oui                                    |
| Minuteurs                                    | sonnent même téléphone verrouillé             | sonnent si l'application reste ouverte |
| Ajouter une recette : PDF, photo d'un livre  | oui, lue sur l'appareil                       | oui, lue sur l'appareil                |
| Ajouter une recette : lien, Partager         | oui                                           | non : imprimer la page en PDF          |
| Ajouter une recette : dictée                 | Android 14 ou plus récent, avec le français   | non                                    |
| Recherche dictée                             | oui, par le service vocal du téléphone        | non : le micro du clavier              |
| Recherche sur Internet, si rien n'est trouvé | s'ouvre et s'importe dans l'application       | s'ouvre dans le navigateur             |
| Chercher la photo d'une recette ajoutée      | oui                                           | oui                                    |
| "Dans mon frigo"                             | 6 Go de mémoire au moins, 76 Mo à télécharger | non                                    |
| Raccourcis de l'icône                        | oui                                           | non                                    |
| Sauvegarde et restauration                   | oui                                           | oui                                    |

Les photos à lire et votre voix ne quittent jamais l'appareil. Vos recettes et leurs photos y restent aussi, sauf si la sauvegarde d'Android est active : elle les copie sur votre compte Google. La recherche dictée non plus si le français y est installé, sinon elle passe par Internet. Chercher une photo envoie seulement le texte cherché à Wikimedia Commons, au départ le titre de la recette.

## Fiabilité de l'ajout d'une recette

Part des ingrédients ajoutés sans erreur : produit, quantité et précision. Le palier visé est de 85 %, l'objectif de 95 %. Mesurée les 28 et 29 décembre 2026.

| Source                         | Essai                         | Au premier essai | Après correction | Palier de 85 % |
| ------------------------------ | ----------------------------- | ---------------- | ---------------- | -------------- |
| Lien, page lisible             | 26 pages, 325 ingrédients     | non mesuré       | 92 %             | à confirmer    |
| PDF                            | 11 documents, 146 ingrédients | non mesuré       | 100 %            | à confirmer    |
| Photo prise dans l'application | 16 pages, 160 ingrédients     | 88 %             | 98 %             | atteint        |
| Photo importée                 | 4 pages, 25 ingrédients       | 72 %             | 80 %             | non atteint    |
| Dictée                         | 50 recettes, 402 ingrédients  | 76 %             | 82 %             | non atteint    |

- Le premier essai dit à quoi s'attendre avec une nouvelle recette. Les erreurs trouvées ont ensuite servi à corriger la lecture : le second chiffre est donc flatteur.
- Les pages et les PDF sont ceux qui ont servi à développer l'import : leur palier reste à confirmer sur d'autres.
- Lien : 12 pages sur 38 n'ont pas pu être lues. L'application le dit, et propose de les imprimer en PDF.
- Une photo importée est lue comme une photo prise dans l'application. L'écart vient de deux pages difficiles : du texte blanc sur fond noir, et une feuille raturée au stylo.
- Dictée : des voix de synthèse, entendues par le service vocal d'un seul téléphone. L'application retrouve aussi environ 85 % des étapes au premier essai.
- Dictée : une correction dite aussitôt ("non, 150 grammes") est comprise. Dite plusieurs phrases plus tard ("pour le sucre, c'est 120"), elle reste écrite, à reporter à la main.
- Dictée avec une vraie voix : 64 ingrédients justes sur 80 (80 %) au premier essai, en 9 dictées de 7 recettes, par une seule personne. Le bruit d'une cuisine n'a pas été essayé.
- Dictée : un mot absent du dictionnaire est rapproché, au son, d'un mot de cuisine connu ("arboriaux" devient "arborio").
- L'écriture à la main n'est pas lue : sur Android, elle se dicte. Dans tous les cas, la recette se relit avant d'être enregistrée.

## Fiabilité de la recherche dictée

Part des phrases dictées dont les résultats contiennent la recette attendue. Le palier visé est de 85 %, l'objectif de 95 %. Mesurée le 29 décembre 2026.

| Essai                              | Avant | Maintenant | Palier de 85 % |
| ---------------------------------- | ----- | ---------- | -------------- |
| 60 phrases, jamais vues auparavant | 45 %  | 92 %       | atteint        |

- D'un mot seul ("moussaka") à une phrase bavarde ("il me reste des courgettes, tu proposes quoi ?").
- Des voix de synthèse, entendues par le service vocal d'un seul téléphone. Une vraie voix et le bruit d'une cuisine n'ont pas été essayés.
- Les échecs viennent surtout d'un mot seul que le téléphone n'entend pas, ou prend pour un autre : "dahl" devient "dalle".

## Dans un navigateur

[vincentchalamon.github.io/obi-wan-quinoa](https://vincentchalamon.github.io/obi-wan-quinoa/), à ajouter à l'écran d'accueil pour l'utiliser sans connexion comme une application. Les minuteurs ne sonnent que si elle reste ouverte.

## Installer sur Android

1. Télécharger l'APK depuis la page [Releases](https://github.com/vincentchalamon/obi-wan-quinoa/releases).
2. L'ouvrir sur un téléphone Android 8 ou plus récent.

[Obtainium](https://github.com/ImranR98/Obtainium) prévient des nouvelles versions et les installe. Pour recevoir aussi les bêtas, activer l'option des pré-versions sur l'application.

## Développer

Prérequis : Node 26. Pour l'APK : Java 25 et le SDK Android 37.

```bash
npm ci
npm run dev      # aperçu dans un navigateur
npm run check    # Biome, tests unitaires, build, tests de bout en bout
npm run android  # version de développement sur le téléphone branché
```

Les règles du projet et le format des recettes sont dans [CLAUDE.md](CLAUDE.md).

## Publier une version

Publier une release GitHub avec un tag `vX.Y.Z`, ou `vX.Y.Z-beta.N` en pré-version. `release.yml` construit l'APK, le signe et l'ajoute à la release, puis publie l'application web sur GitHub Pages.

## Ancienne version

La version 1 proposait aussi des menus de la semaine. Son code est dans le tag [`v1.0.0`](https://github.com/vincentchalamon/obi-wan-quinoa/tree/v1.0.0).

## Licences

- **Code** : [AGPL-3.0](LICENSE). Une version modifiée, distribuée ou mise en ligne, doit rester libre, avec son code source.
- **Textes des recettes** : [CC BY-SA 4.0](recipes/LICENSE).
- **Photos** : chacune garde la sienne (CC0, CC BY, CC BY-SA ou domaine public). L'auteur, la licence et la source sont indiqués sur chaque recette. Une photo cherchée sur [Wikimedia Commons](https://commons.wikimedia.org/) suit la même règle. Celles de la capture "Chercher une photo" sont sous CC0.
- **Application** : [React](https://github.com/facebook/react), [React Router](https://github.com/remix-run/react-router) et [Capacitor](https://github.com/ionic-team/capacitor), sous licence MIT.
- **Lecture des PDF** : [PDF.js](https://github.com/mozilla/pdf.js), sous licence Apache-2.0.
- **Lecture des photos** : modèles [PP-OCRv6](https://github.com/PaddlePaddle/PaddleOCR), sous licence Apache-2.0, et dictionnaire [Grammalecte](https://github.com/wooorm/dictionaries/tree/main/dictionaries/fr), sous licence MPL-2.0. Moteur [ONNX Runtime](https://github.com/microsoft/onnxruntime), sous licence MIT. [Détails](src/import/models/README.md).
- **Polices** : Bricolage Grotesque et Figtree, sous licence OFL 1.1.
- **"Dans mon frigo"** : modèles [D-FINE](https://github.com/Peterande/D-FINE) et [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224), et lecteur de codes-barres [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp), sous licence Apache-2.0. Même moteur que pour les photos. Les codes-barres (`src/fridge/codes.json`) viennent d'[Open Food Facts](https://fr.openfoodfacts.org/), sous licence [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). [Détails](src/fridge/README.md).
