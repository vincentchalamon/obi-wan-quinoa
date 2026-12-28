# Dans mon frigo

Tout se passe sur le téléphone : une photo n'en sort jamais.

1. D-FINE trouve les produits sur la photo.
2. SigLIP 2 décrit chacun par 768 nombres, comparés à ceux de `vectors.json` : le nom le plus proche gagne.
3. PP-OCRv6 lit l'étiquette, et zxing-cpp le code-barres. Un code connu décide, un mot de l'étiquette départage.
4. `decide.ts` répond : sûr, à choisir parmi trois au plus, ou inconnu avec la cause.

Les étapes 1 à 3 sont dans `Vision.java`, appelé par `FridgePlugin.java`.

## Modèles

Trop lourds pour l'APK, les deux premiers sont téléchargés une fois (76 Mo), depuis des adresses figées. Leur empreinte est vérifiée. Aucun n'est modifié.

| Modèle                                                                  | Fichier                                                                                                                                          | Licence    |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| [D-FINE S](https://github.com/Peterande/D-FINE), Objects365             | [`onnx-community/dfine_s_obj365-ONNX`](https://huggingface.co/onnx-community/dfine_s_obj365-ONNX), `model_fp16.onnx`                             | Apache-2.0 |
| [SigLIP 2](https://huggingface.co/google/siglip2-base-patch16-224) base | [`onnx-community/siglip2-base-patch16-224-ONNX`](https://huggingface.co/onnx-community/siglip2-base-patch16-224-ONNX), `vision_model_q4f16.onnx` | Apache-2.0 |
| PP-OCRv6                                                                | Ceux des recettes en photo : `src/import/models/`                                                                                                | Apache-2.0 |

En changer un oblige à refaire `vectors.json` et à régler de nouveau les seuils de `decide.ts`.

## Ajouter un produit

1. Dans `foods.ts` : son nom, les mots de son étiquette, ses autres noms dans les recettes.
2. Dans `build-vectors.mjs` : le même nom, et sa traduction en anglais. Lancer le script.
3. `npm test` : chaque nom de `vectors.json` et de `codes.json` doit être dans `foods.ts`.

Deux noms trop proches se gênent : la réponse sûre devient un choix. En garder un seul si une recette ne les distingue pas.

## Codes-barres

`codes.json` : 14 302 codes, tirés des 60 000 produits les plus scannés en France sur [Open Food Facts](https://fr.openfoodfacts.org/), d'après leur catégorie. Un plat préparé n'y est pas : il ne sert pas d'ingrédient. Pour chaque produit, les codes sont triés, et chacun est écrit par son écart avec le précédent, en base 36.

Ce fichier est sous la licence de la base dont il vient, l'[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), pas sous celle du code.

## Limites

- Réglé sur 155 photos pour trouver les produits, et 130 emballages photographiés de face pour les nommer : 95 % des réponses sûres sont justes.
- Sur un Galaxy A55 : 3 à 4 s pour un ou deux produits, 14 s pour quinze. Environ 700 Mo de mémoire, rendus une minute après la dernière photo : d'où les 6 Go demandés.
- `onnxruntime-android` reste en 1.28 : à partir de la 1.29, il envoie des mesures à Microsoft.
