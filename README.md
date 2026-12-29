# Obi-Wan Quinoa

> Que la graine soit avec toi, padawan.

Application de recettes végétariennes, sur Android ou dans un navigateur. Elle fonctionne sans connexion (sauf pour chercher une recette sur Internet ou l'importer depuis un site), sans compte et sans publicité.

<table>
<tr>
<td align="center" width="25%"><img src="docs/screenshots/recettes.jpg" width="200" alt="Liste des recettes, avec recherche et filtres"><br><sub>Recettes</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/recette.jpg" width="200" alt="Fiche d'une recette, avec ses portions et ses ingrédients"><br><sub>Fiche</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/cuisine.jpg" width="200" alt="Mode cuisine, une étape à la fois avec son minuteur"><br><sub>Mode cuisine</sub></td>
<td align="center" width="25%"><img src="docs/screenshots/courses.jpg" width="200" alt="Liste de courses, rangée par rayon, avec les quantités"><br><sub>Courses</sub></td>
</tr>
</table>

## Fonctionnalités

- 92 recettes et leurs photos, embarquées dans l'application.
- Recherche et filtres : recommandées, type, régime, allergènes à éviter, saison, durée, calories.
- Sur Android, recherche dictée, par le service vocal du téléphone : hors connexion si le français y est installé, sinon par Internet.
- Quantités adaptées au nombre de portions, en métrique ou en US.
- Mode cuisine : une étape à la fois avec ses quantités, écran allumé.
- Plusieurs recettes en même temps : celles en cours restent à portée de main, à l'étape où elles en sont.
- Plusieurs minuteurs en même temps. Sur Android, ils sonnent même téléphone verrouillé.
- Liste de courses : les ingrédients de plusieurs recettes et vos propres articles, additionnés, rangés par rayon, à cocher en magasin.
- Favoris, thème clair ou sombre, recette en PDF.
- Sur Android, "Dans mon frigo" : prenez vos produits en photo, l'application les reconnaît et propose les recettes qui les utilisent. Tout se passe sur le téléphone, aucune photo n'est envoyée. 76 Mo à télécharger une fois, et 6 Go de mémoire au moins.
- Une recette introuvable se cherche sur Internet, avec Google ou DuckDuckGo. Sur Android, elle s'ouvre et s'importe sans quitter l'application.
- Import de ses propres recettes. Sur Android, depuis un site : Partager, puis Obi-Wan Quinoa. Partout, depuis un PDF, par exemple une page web imprimée, ou depuis la photo d'une page de livre, lue sur l'appareil sans rien envoyer. Elles se corrigent, se modifient ou se suppriment, et restent sur l'appareil.
- Sauvegarde dans un fichier, sans compte : vos recettes et leurs photos, vos favoris et vos réglages. À garder où vous voulez, et à restaurer sur un autre appareil.

## Fiabilité de l'import

Part des ingrédients importés sans erreur : produit, quantité et précision. Mesurée le 28 décembre 2026.

| Source                         | Essai                         | Au premier import | Après correction de la lecture |
| ------------------------------ | ----------------------------- | ----------------- | ------------------------------ |
| Photo prise dans l'application | 16 pages, 160 ingrédients     | 88 %              | 98 %                           |
| Photo importée                 | 4 pages, 25 ingrédients       | 72 %              | 80 %                           |
| PDF                            | 11 documents, 146 ingrédients | non mesuré        | 100 %                          |

- Le premier import dit mieux à quoi s'attendre avec un nouveau livre : les erreurs trouvées ont ensuite servi à corriger la lecture.
- Une photo importée est lue comme une photo prise dans l'application. L'écart vient de deux pages difficiles : du texte blanc sur fond noir, et une feuille raturée au stylo.
- Les PDF sont ceux qui ont servi à développer l'import.
- L'écriture à la main n'est pas lue. Dans tous les cas, la recette se relit avant d'être enregistrée.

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
- **Photos** : chacune garde la sienne (CC0, CC BY, CC BY-SA ou domaine public). L'auteur, la licence et la source sont indiqués sur chaque recette.
- **Lecture des photos** : modèles [PP-OCRv6](https://github.com/PaddlePaddle/PaddleOCR), sous licence Apache-2.0, et dictionnaire [Grammalecte](https://github.com/wooorm/dictionaries/tree/main/dictionaries/fr), sous licence MPL-2.0. [Détails](src/import/models/README.md).
- **Polices** : Bricolage Grotesque et Figtree, sous licence OFL 1.1.
- **"Dans mon frigo"** : modèles [D-FINE](https://github.com/Peterande/D-FINE) et [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224), et lecteur de codes-barres [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp), sous licence Apache-2.0. Moteur [ONNX Runtime](https://github.com/microsoft/onnxruntime), sous licence MIT. Les codes-barres (`src/fridge/codes.json`) viennent d'[Open Food Facts](https://fr.openfoodfacts.org/), sous licence [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
