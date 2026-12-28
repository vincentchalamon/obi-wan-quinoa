# Lecture d'une photo

## Modèles

PP-OCRv6, de [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), sous licence [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0). **Fichiers modifiés** : poids sur 16 bits au lieu de 32, et, pour les deux derniers, les seuls caractères du français au lieu de 6 900 et 18 700.

- `detection.onnx` : où sont les lignes (`PP-OCRv6_tiny_det`).
- `quick-recognition.onnx` : ce qu'elles disent (`PP-OCRv6_tiny_rec`).
- `recognition.onnx` : le même travail, quatre fois plus lent et deux fois plus juste (`PP-OCRv6_small_rec`).
- `characters.txt` : les caractères de ces deux modèles, un par ligne, dans l'ordre de leurs sorties.

Le premier lit toutes les lignes. Le second relit celles dont un mot n'est pas au dictionnaire, et les quantités. À deux, avec le dictionnaire, ils se trompent moins que le second seul.

## Dictionnaire

`words.bin` : les mots du français, avec leurs accords et leurs conjugaisons, réduits à des empreintes (filtre de Bloom : moins d'un mot faux sur cent passe pour juste).

Ils viennent du dictionnaire Grammalecte, par le paquet npm [dictionary-fr](https://github.com/wooorm/dictionaries/tree/main/dictionaries/fr) 3.0.0, sous licence [MPL-2.0](https://www.mozilla.org/MPL/2.0/). Pour le refaire :

```sh
npm pack dictionary-fr@3.0.0 && tar xf dictionary-fr-3.0.0.tgz
node src/import/models/build-dictionary.ts package
```
