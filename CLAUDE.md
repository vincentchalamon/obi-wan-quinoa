# Obi-Wan Quinoa - instructions Claude

Application de recettes végétariennes : un APK Android et une PWA, avec le même code. **Claude écrit ce code**, Vincent relit et merge. La version 1 (application web, menus et liste de courses) est dans le tag `v1.0.0`.

## Périmètre

- Recettes et photos embarquées : tout fonctionne sans connexion, sauf l'import par un lien, la recherche sur Internet et la recherche d'une photo.
- Liste : défilement infini, retour en haut, recherche, filtres (recommandées, type, régime, allergènes à éviter, saison, durée, calories).
- Recherche dictée, dans l'APK seulement : sur iPhone, la dictée d'une page installée échoue, et le clavier a déjà son micro.
- Recette : toutes ses informations, dont sa durée et ses allergènes, adaptation aux portions, retour en haut, PDF. Chaque information a son picto, sans libellé : il reste lu à voix haute, et imprimé.
- Mode cuisine : une étape à la fois avec ses quantités, liste des étapes, écran allumé.
- Minuteurs simultanés, sonores et visuels, visibles dans toute l'application.
- Recettes en cours, visibles dans toute l'application : on y revient, ou on passe de l'une à l'autre, d'un seul geste.
- Favoris et réglages (unités, moteur de recherche, thème), gardés sur l'appareil.
- Liste de courses : les ingrédients d'une recette, aux portions choisies, plus des articles ajoutés à la main. Retour en haut.
- Import d'une recette par son lien, dans l'APK seulement : un navigateur interdit de lire la page d'un autre site.
- Import d'une recette par un PDF, partout : une page web imprimée, ou la fiche d'une recette de l'application.
- Import d'une recette par la photo d'une page imprimée, partout, lue sur l'appareil. L'écriture à la main est refusée : même Google Lens s'y trompe.
- Dictée d'une recette, dans l'APK seulement, sur Android 14 et plus avec le français installé : la voix ne quitte pas le téléphone. C'est la réponse à l'écriture à la main.
- Raccourcis de l'icône, dans l'APK seulement : les courses, et une nouvelle recette par photo, fichier ou dictée. Un import en attente passe d'abord.
- Recherche sur Internet, seulement quand une recherche ne trouve rien dans l'application. Dans l'APK, les pages s'ouvrent dans l'application et s'importent d'un geste. Ailleurs, dans le navigateur.
- "Dans mon frigo", dans l'APK seulement : des photos de ses produits, puis les recettes qui les utilisent. Toujours visible sur un téléphone compatible, parmi les filtres de la liste, pas dans le menu. Sa page demande l'accord avant de télécharger 76 Mo.
- Sauvegarde dans un fichier, faite et relue depuis les réglages, sans compte.
- Exclu : administration, traduction, publication sur les stores, application iOS.

Règles d'affichage :

- En US : g vers oz ou lb, ml vers cup, °C vers °F. Pas de conversion de g vers cup : elle dépend de la densité de chaque ingrédient.
- Changer les portions ne change ni le contenant ni les durées : la fiche le signale.
- La fiche montre la durée totale. Un appui sur "?" la détaille : préparation, cuisson, repos (en cours de recette et final). Une cuisson estimée s'écrit "~20 min". Une cuisson incertaine n'est pas affichée : elle compte dans la préparation. Sur papier, tout est écrit.
- Dans le filtre de durée, l'utilisateur choisit de compter l'attente finale (par défaut) ou non.

Filtres :

- L'écran glisse depuis la droite. Sa flèche, comme le retour du téléphone, le ferme sans rien changer.
- La recherche et les produits du frigo y sont aussi, tout en haut : ils changent le nombre de recettes.
- "Effacer" retire tout, recherche et produits compris, s'applique aussitôt et ferme l'écran. Il est grisé quand il n'y a rien à effacer.
- Durée et calories : un curseur qui suit le doigt, tous les crans visibles.

Recherche écrite : une croix la vide, à côté du micro, seulement s'il y a du texte. Elle n'ouvre pas le clavier.

Recherche dictée :

- Un appui sur le micro, puis on parle : les mots s'écrivent, la liste suit, l'écoute s'arrête au silence. Pas d'appui maintenu : la demande d'autorisation d'Android le couperait.
- Une phrase entière marche : `spoken.ts` retire les mots inutiles, et le champ montre ce qui est cherché. Si rien n'est trouvé, seuls restent les mots des recettes, même mal entendus ("kugal" pour "kugel"). Aucun mot connu : la phrase reste, et Internet est proposé.
- Sa fiabilité est dans le `README.md`. Palier 85 %, objectif 95 %. Se mesure sur des phrases que `spoken.ts` n'a jamais vues : une fois corrigé d'après ses erreurs, une phrase ne prouve plus rien.
- Hors connexion de préférence. Sans le français sur le téléphone, son service vocal passe par Internet.
- Sans service vocal, pas de micro. Un échec dit quoi faire, et rend la recherche d'avant.

Aucun résultat :

- Si des filtres cachent des recettes, "Voir 3 recettes sans filtre" passe avant Internet. Sans texte cherché, Internet n'est pas proposé.
- La recherche sur Internet reprend le texte, le type, les régimes et les allergènes à éviter. Elle est toujours végétarienne, ou vegan. Google par défaut, ou DuckDuckGo, au choix dans les réglages.

"Dans mon frigo" :

- Tout se passe sur le téléphone, sans serveur : une photo n'en sort jamais. Seul le premier téléchargement passe par Internet.
- Une ou plusieurs photos, un à trois produits par photo : les conseils le disent avant la première. Pendant la recherche, un anneau et l'étape en cours.
- Sûr : le nom s'affiche, et se corrige d'un geste. Dans le doute : jusqu'à trois réponses à toucher, puis "Autre...". Rien de reconnu : la cause (sombre, flou, code-barres illisible, trop de produits, étiquette cachée) et "Reprendre la photo".
- Un produit mal nommé fausse les recettes : mieux vaut demander que se tromper.
- Date limite ("à consommer jusqu'au") : lue, jamais devinée (une date de lot ou d'emballage est ignorée), montrée à trois jours ou moins, en petit. "À consommer de préférence" n'en est pas une.
- Des textes courts : une phrase, pas un paragraphe.
- Pas de quantités : une photo ne les donne pas.
- Les produits sont gardés 4 h, sans les photos.
- "Voir les recettes" ouvre la liste, celles qui utilisent le plus de produits d'abord. Les produits y sont une puce, avec un appareil photo. "Voir 3 recettes sans filtre" les garde, "Effacer" les retire. Aucune recette : la recherche sur Internet, avec trois produits.
- Ailleurs que sur Android, ou sur un téléphone de moins de 6 Go : ni lien, ni page (404).
- Les modèles téléchargés ne se suppriment pas depuis l'application : c'est l'affaire des réglages d'Android.

Fenêtre web, dans l'APK :

- Elle glisse depuis la droite. Une seule barre, en bas, sous le pouce : la croix qui ferme tout, l'adresse, le bouton d'import. Le retour du téléphone recule d'une page.
- Le bouton d'import est toujours visible. Grisé, il ne se touche pas et ne dit rien : la page n'a pas de recette complète (ingrédients et étapes). Un anneau tourne pendant la lecture, dès l'appui sur un lien. Jaune, il importe.
- Seule la fiche cachée du site (JSON-LD) est lue : elle est exacte. Le texte de la page ne l'est pas : il manquerait des lignes sans que rien ne le dise.
- La photo est la plus grande version de celle de la recette, sinon l'image de partage de la page. Sans photo : l'aplat des recettes qui n'en ont pas.
- Abandonner l'import ramène à la page qu'on lisait. L'enregistrer ferme la fenêtre.

Navigation :

- Sur téléphone : un menu en haut à gauche et un panier en haut à droite, avec ce qu'il reste à prendre. Seulement sur la liste. Pas de barre d'onglets.
- Favoris, courses et réglages ont une flèche à la place du menu : elle ramène à l'écran précédent (la liste s'il n'y en a pas), avec ses filtres et sa position.
- Le menu glisse depuis la gauche. Sa croix et "Obi-Wan Quinoa" sont à la place exacte de ceux de la liste : le nom ne bouge pas.
- Sur écran large : les liens sont visibles en haut, sans menu ni panier.
- Sur la liste, la recherche et les filtres restent en haut quand on défile. Le menu prend alors la place de la loupe.
- Sur une recette, favori, PDF et modifier sont en haut, à côté du retour.
- Sur une recette, un en-tête apparaît quand le titre est sorti de l'écran : flèche de retour et titre, qui n'est pas un lien. "Mode cuisine" est toujours visible : en bas sur téléphone, en haut sur grand écran.
- Du mode cuisine, le titre et le retour du téléphone ramènent en haut de la fiche. La liste complète des ingrédients est là : chaque étape montre déjà les siens.

Passage d'une page à l'autre :

- Sur téléphone, la page arrive de la droite et repart à droite. Le panneau des minuteurs reste en place. Sur grand écran, rien ne glisse.
- Rien ne glisse d'une recette à l'autre en mode cuisine : ce geste y change d'étape.
- Un nouveau lien, ou un `navigate`, vers une page porte `viewTransition`. Jamais une navigation qui reste sur la même page (filtres, portions).
- Si le téléphone demande moins d'animations, il n'y en a aucune.

Recettes en cours :

- Une recette est en cours dès une étape passée ou un minuteur lancé, jusqu'à "Terminer", "Abandonner" ou 12 h sans y toucher.
- Elles partagent un panneau avec les minuteurs, en bas de l'écran. Réduit par défaut, il garde la même hauteur quel que soit leur nombre : l'étape doit rester lisible. Il montre le minuteur le plus proche de la fin, toutes recettes confondues.
- On l'ouvre en glissant, ou en touchant sa barre. Choisir une recette ou un minuteur le réduit. Sur grand écran, en mode cuisine, il est toujours ouvert.
- Ouvert : tous les minuteurs de la recette affichée (fiche ou mode cuisine), puis les autres recettes, dans l'ordre où elles ont commencé, chacune avec son prochain minuteur et leur nombre. La recette affichée n'est jamais dans la liste.
- Un minuteur terminé s'affiche toujours au-dessus, même panneau réduit.
- "Terminer" garde les minuteurs (un gâteau peut encore refroidir), "Abandonner" les arrête, et s'annule pendant 5 s : le bouton "Annuler" se vide. Ensuite, la recette est à recommencer.

Glisser à l'horizontale, en mode cuisine, change d'étape, jamais de recette. Vers la gauche vaut "Suivante", mais ne termine pas la recette. Le bord de l'écran est laissé au geste retour du téléphone.

Liste de courses :

- Une ligne par produit, toutes recettes confondues. Des grammes et des pièces ne s'additionnent pas : "2 + 300 g". Ce qui se compte s'arrondit à l'unité supérieure, une fois additionné.
- Cocher veut dire "pris" ou "déjà à la maison" : un seul geste. Un article coché reste à sa place, barré, tant que la page est ouverte : rien ne bouge sous le doigt. À la visite suivante, il est replié en bas.
- Les rayons sont ceux d'un supermarché (`aisles.ts`). Sel, huile et farine sont dans le leur, pas à part.
- Une ligne tient en une seule écriture : la précision suit le nom ("Oignon jaune"), comme si elle en faisait partie.
- "+" en bas à droite ouvre un panneau : un article par ligne. La quantité écrite est lue et s'ajoute à celle des recettes. Les lignes ajoutées sont surlignées un instant, sans message.
- Eau et glaçons n'y vont jamais. Une précision qui ne sert qu'en cuisine ("fondu, pour la pâte") ne s'affiche pas.
- Une croix retire un article ou une recette. En bas, "Retirer les articles cochés" (seulement s'il reste autre chose), puis "Vider la liste", en rouge.
- Retirer s'annule pendant 5 s, sur le bouton lui-même, sans notification ni confirmation. Ce qui est retiré reste grisé à sa place, et part en une fois, 5 s après le dernier geste.

Recettes importées :

- L'écran s'appelle "Ajouter une recette" : on y colle un lien, on prend une photo, on choisit un fichier, ou on dicte. Le champ du lien a l'aspect de la recherche, sa validation dedans, à droite. Dessous, trois boutons ronds côte à côte, sans texte ni aide : les mêmes sur un écran d'échec. Ce qui vient d'un site, d'un PDF ou d'une photo "s'importe".
- Une recette importée se comporte comme les autres, avec "Mes recettes" sur sa photo et un lien vers sa source. Le filtre "Mes recettes" n'apparaît qu'à partir de la première.
- Ses conseils s'écrivent en la relisant ou en la modifiant, un paragraphe par ligne. Dans un PDF, ils sont lus sous "Conseils" ou "Astuces". Sur une photo, ils vont dans les lignes laissées de côté.
- La photo d'une recette ajoutée se prend, se choisit, se cherche sur Internet ou se retire en la relisant ou en la modifiant. Réduite comme les autres. Trois boutons sur une ligne, la corbeille sur la photo.
- Recherche d'une photo : la loupe cherche aussitôt le titre, qui se corrige ensuite. Un appui prend la photo. Maintenu, il la montre en grand avec son auteur et sa licence, jusqu'à ce qu'on relâche.
- Seule source : Wikimedia Commons (`src/import/commons.ts`), sans clé. Openverse n'accepte que 10 recherches par jour sans compte. CC0, domaine public, CC BY et CC BY-SA seulement, jamais sans l'auteur quand la licence le demande. Le crédit suit la photo sur la fiche, le PDF et la sauvegarde, et part avec elle.
- Elle se modifie et se supprime, contrairement à celles du catalogue. Des modifications interrompues (minuteur, lien partagé, application fermée) attendent leur retour. Modifiée pendant qu'on la cuisine, la progression et les minuteurs suivent leur étape. Supprimée, elle ne laisse que ses articles dans la liste de courses.
- Rien n'est enregistré sans accord. Un lien donne un texte exact : la fiche s'affiche d'abord. Un PDF peut perdre une ligne, une photo se tromper d'un mot : la relecture s'affiche d'abord, avec les lignes laissées de côté, qui se remettent d'un geste. Corriger une ligne montre l'extrait de la photo. Un seul import à la fois. Il survit à la fermeture de l'application.
- Fiche à importer, correction et modification : la croix est en bas, juste à gauche des autres boutons, sous le pouce sur téléphone. Rien en haut.
- La croix et le retour abandonnent l'import. Un PDF ou une photo demandent un accord : les relire prend du temps. Un lien, non : le relancer est rapide. Un lien partagé remplace l'import en attente.
- Une étape coupée en deux se rejoint depuis son propre panneau : "Joindre à l'étape 3", sous le texte. Le texte réuni s'affiche avant de valider, le curseur à la jonction. Rien de plus dans la liste.
- Un ingrédient se corrige en texte libre. Un produit que `allergens.ts` ne connaît pas bloque une saisie, jusqu'à ce que l'utilisateur dise ce qu'il contient. Lu dans une page, il ne bloque pas : la fiche dit "À vérifier", n'annonce aucun régime, et la recette sort des filtres d'allergènes et de régime.
- Rien n'est inventé : durée et calories absentes restent absentes, et sortent la recette de ces filtres. Une cuisson n'est reprise que si le site ou le document l'écrit : la déduire des étapes n'est juste que 8 fois sur 10.
- Allergènes et régimes ne sont jamais garantis : "Allergènes repérés", et le rappel de lire les étiquettes.
- Un PDF dont moins de 70 % des ingrédients sont compris est refusé : tout corriger serait plus long que tout écrire. Une photo imprimée s'ouvre toujours, même lue en partie : la page le dit, et ce qui n'a pas été reconnu reste dans les lignes laissées de côté.
- La fiche en PDF d'une recette se réimporte à l'identique : c'est le moyen de la donner. Si la fiche imprimée change, `e2e/pdf.spec.ts` le vérifie.
- Une erreur dit toujours quoi faire ensuite. Pas de notification quand tout va bien.

Recette dictée :

- On parle comme on veut, aucun ordre imposé : `dictated.ts` range en titre, portions, ingrédients et étapes. Un silence n'arrête rien.
- En bas ce qui est entendu, au-dessus ce qui est compris. Les boutons ne bougent pas. Rien ne se corrige au doigt pendant l'écoute : "non, 150 grammes" ou "corriger la dernière étape" corrigent à la voix.
- Le téléphone perd parfois une phrase sans le dire : `heard.ts` compare le son et les mots, et une ligne vide garde la place.
- Ensuite, la même relecture qu'une photo, avec un crayon discret sur chaque ligne. Aucune promesse que les lignes sans signe sont justes.
- Rien n'est effacé en silence : ce qui n'est pas compris va dans "Lignes laissées de côté", ouvertes après une dictée. Une négation ne perd jamais son "ne pas".
- Une règle de lecture vaut pour toutes les recettes, pas pour un mot mal entendu une fois : sinon, elle abîme les autres.
- La voix n'est jamais enregistrée, et ne se réécoute pas : personne n'aime s'entendre.
- Abandonner demande un accord : redire une recette prend des minutes. Pour la même raison, elle est gardée à chaque phrase, et un lien partagé ne la remplace pas.
- Fiabilité de chaque façon d'ajouter une recette : dans le `README.md`. Palier 85 %, objectif 95 %. Se mesure sur des recettes que l'analyse n'a jamais vues : une fois corrigée d'après ses erreurs, une recette ne prouve plus rien.

Sauvegarde :

- Un zip daté : recettes importées et leurs photos, réponses sur les produits inconnus de ces recettes, favoris, unités, thème et moteur de recherche. Rien d'autre : ni courses, ni recettes en cours, ni minuteurs, ni "Dans mon frigo".
- L'utilisateur choisit où le mettre. Pas de mot de passe : oublié, il rendrait la copie inutile.
- Restaurer ajoute ce qui manque, sans rien remplacer ni effacer. Un résumé s'affiche d'abord. Ensuite, on reste sur les réglages : un encadré, qu'un halo entoure une fois, dit ce qui est revenu et mène à "Mes recettes".
- Une recette est déjà là si elle a le même identifiant, le même lien, ou le même titre et les mêmes ingrédients. Même titre seulement : les deux sont gardées, et le résumé le dit. Un doublon se voit, une recette écartée à tort non.
- Les réglages ne changent que s'ils ont encore leur valeur d'origine.
- Un bandeau sur la liste mène à la section "Sauvegarde" des réglages, 12 h après la première recette importée, modifiée ou supprimée depuis la dernière sauvegarde. "Plus tard" : 7 jours. Favoris et réglages ne le déclenchent pas.
- Le fichier est contrôlé en entier avant d'écrire quoi que ce soit. Une ancienne sauvegarde doit toujours se relire : changer sa forme, c'est augmenter `FORMAT` (`src/backup/backup.ts`) et savoir relire l'ancienne.

## Principes

- **Sans API.** L'application vit seule : ne rien prévoir pour une future API.
- **Un seul code, deux builds** : l'APK (Capacitor) et la PWA (`--mode pwa`, GitHub Pages, sous `/obi-wan-quinoa/`). Le natif se limite à ce que la WebView ne sait pas faire.
- Les recettes et les photos sont embarquées (`recipes/` : un JSON et une photo WebP par recette, le nom du fichier est l'identifiant). Aucune connexion nécessaire.
- Un identifiant de recette ne change plus une fois publié : les favoris en dépendent.
- Sans compte. Tout ce qui est personnel (favoris, réglages, progression, courses) reste sur l'appareil, dans `localStorage`. Les recettes importées et l'import en cours sont dans IndexedDB (`src/api/mine.ts`) : `localStorage` est trop petit pour des photos, et ignore un stockage plein.
- Une recette importée garde ce que l'utilisateur a importé. Ses allergènes et régimes se calculent à l'ouverture. Changer sa forme : augmenter `FORMAT`, et savoir relire l'ancienne.
- Code sous AGPL-3.0 : une dépendance, un son ou un modèle ajouté doit avoir une licence compatible.
- Solution la plus simple : pas de bibliothèque d'état, pas d'abstraction pour un seul usage.

## Stack

Vite, React, TypeScript strict, React Router (loaders), Tailwind 4, Biome, Vitest, Playwright. npm, Node 26. Toujours la dernière version stable.

## Recettes

Un fichier par recette dans `recipes/` : `<identifiant>.json` et sa photo `<identifiant>.webp`. `src/api/contract.test.ts` refuse ce qui suit mal ces règles.

- Une action par étape, avec sa durée si elle en a une. "30 à 35 min" : `PT30M`, et le reste dans le texte.
- `duration` : temps de la recette, du premier au dernier geste, épluchage compris. Un repos en cours de recette compte dedans (pâte à crêpes). Ce qui se fait en parallèle ne compte qu'une fois. Une attente avant de commencer (beurre à ramollir) ne compte pas. Arrondie à 5 min.
- `cookingDuration` : la part de `duration` au four ou sur le feu, arrondie à 5 min. Deux cuissons en même temps ne comptent qu'une fois. La recette ne la chiffre pas en entier (crêpes, "faire revenir") : `cookingEstimated`. Nombre de plaques inconnu, ou deux cuissons en même temps ou non : absente, ne pas deviner.
- `pauseDuration` : la part de `duration` où il n'y a qu'à attendre, à partir de 15 min en tout. Ce qui cuit pendant ce temps n'y compte pas.
- `restDuration` : l'attente finale, quand il ne reste qu'à démouler, garnir ou servir. Un gâteau entier en a une, le temps de refroidir, même sans minuteur ni étape. Les petits gâteaux en ont une si la recette dit de les laisser refroidir. Moins de 15 min : la compter dans `duration`. Le total n'est écrit nulle part, l'application le calcule.
- `allergens` : parmi les 14 à déclaration obligatoire, tous ceux des ingrédients, même facultatifs ou au choix. Un produit du commerce compte pour ce que l'étiquette des grandes marques annonce souvent : céleri et blé d'un bouillon, blé de la levure chimique, soja du chocolat, moutarde du curry, œufs des lasagnes, sulfites du vin, du vinaigre, de la moutarde, des tomates séchées et de la coco râpée. Dans le doute, le déclarer. Une simple trace ne compte pas. Sans allergène : `[]`, et la fiche le dit. Un ingrédient que le test ne reconnaît pas s'ajoute à `CONTENT_WORDS`, ou à `PLAIN_WORDS` s'il n'en contient aucun (`src/recipe/allergens.ts`).
- `diets` : tous ceux que les ingrédients permettent, le test les déduit. `LOW_FAT` est le seul à choisir.
- `seasons` : d'après les ingrédients frais principaux et un calendrier de saison français. Oignon, ail, carotte, pomme de terre, agrumes en petite quantité, conserves, surgelés et produits secs ne comptent pas. Deux ingrédients de saisons différentes : le plus abondant décide. Faisable toute l'année : les quatre saisons. Sert au filtre seulement, jamais affiché sur une recette.
- Chaque ingrédient a un rayon dans la liste de courses : celui que le test ne reconnaît pas s'ajoute à `RULES` (`src/shopping/aisles.ts`). Un même produit écrit autrement s'ajoute à `SYNONYMS` (`shopping.ts`), et à `FOODS` (`src/fridge/foods.ts`) si une photo le reconnaît.
- Aucune quantité dans une étape : elle ne suivrait pas les portions. Une température s'écrit "180 °C", l'application la convertit.
- Chaque ingrédient est cité par son nom dans au moins une étape : c'est ce qui affiche les quantités en mode cuisine. Le même ingrédient deux fois : la précision ("pour la pâte") est reprise dans l'étape.
- Parmesan, comté, roquefort... contiennent de la présure animale : dans une recette végétarienne, préciser "végétarien".
- Les tests n'utilisent pas ces recettes, mais celles de `e2e/recipes/` : modifier une vraie recette ne casse aucun test, sauf si elle ne respecte pas ces règles.
- Photo : CC0, domaine public, CC BY ou CC BY-SA, créditée dans `photo`. Ni NC, ni ND. Elle garde sa licence : `recipes/LICENSE` (CC BY-SA 4.0) ne couvre que les textes.
- La photo montre les ingrédients principaux, et rien qui contredise la recette ou son régime (pas de jambon sur un plat végétarien).

## Commandes

- `npm run dev` : aperçu dans un navigateur.
- `npm run lint` : Biome, avec corrections.
- `npm test` : tests unitaires.
- `npm run e2e` : tests de bout en bout, sur un build à part.
- `npm run build:pwa` : la PWA, dans `dist-pwa/`.
- `npm run check` : tout, comme la CI (sauf l'APK).
- `npm run android` : installe la version de développement ("Quinoa dev") sur le téléphone branché.
- `npx cap sync android && (cd android && ./gradlew assembleRelease)` : APK de release, non signé.

## Android

- `android/` est versionné : manifeste, icône et version sont personnalisés. Les fichiers copiés par `cap sync` sont ignorés.
- Le code qui appelle Android passe par `src/app/native.ts`, `src/app/shortcuts.ts` (`ShortcutsPlugin.java`), `src/cooking/notifications.ts`, `src/import/share.ts`, `src/import/page.ts`, `src/import/web.ts`, `src/recipe/voice.ts` (`VoicePlugin.java`), `src/import/dictation.ts` (`DictationPlugin.java`), `src/fridge/engine.ts` (`FridgePlugin.java`) et `src/backup/file.ts` (`BackupPlugin.java`).
- Le PDF vient de l'aperçu avant impression d'Android (`PrintPlugin.java`) : `window.print()` ne fait rien dans la WebView.
- Le menu "Partager" d'un navigateur passe par `SharePlugin.java`, la lecture d'une page par `CapacitorHttp`.
- La fenêtre web est une seconde WebView (`WebPagePlugin.java`), posée sur la première : un site n'a aucun accès à l'application.
- Android sauvegarde 25 Mo au plus, sinon rien, favoris compris. Une photo importée est donc réduite à 100 Ko. Les données des sites visités (un profil à part) et les photos prises depuis l'application sont exclues (`res/xml/backup.xml`).
- La sonnerie vient d'une notification Android (`TimersPlugin.java`, `TimerReceiver.java`). Android 16 ne la laisse sonner en mode silencieux que si le canal **et** la notification sont déclarés comme alarme.
- La dictée d'une recette écoute le micro elle-même et passe le son au service vocal (`EXTRA_AUDIO_SOURCE`) : au micro, il s'arrêterait au premier silence.
- "Dans mon frigo" : modèles, données et réglages sont dans `src/fridge/README.md`. `Vision.java` décrit ce qu'il voit, `decide.ts` répond : c'est là que tout se règle et se teste.
- `onnxruntime-android` reste en 1.28, exception à "toujours la dernière version" : ensuite, il envoie des mesures à Microsoft.
- Les raccourcis de l'icône sont posés par l'application, pas dans le manifeste : tous les téléphones ne savent pas dicter, et Android relancerait une application déjà ouverte.
- L'appareil photo est celui du téléphone (`capture` sur le champ de fichier, `<queries>` dans le manifeste) : aucune permission.
- Android fige un canal à sa création : pour changer le son, changer aussi le nom du canal.
- Limite acceptée : si le téléphone redémarre, un minuteur ne sonne qu'une fois l'application rouverte.
- L'APK d'usage vient toujours des releases GitHub (`release.yml`), signé avec une seule clé. Une autre clé obligerait à désinstaller, donc à perdre les favoris : le workflow refuse tout APK dont l'empreinte diffère.
- Claude ne manipule jamais la clé ni son mot de passe : ils sont dans l'environnement GitHub `release`.
- Tag d'une release : `vX.Y.Z`, ou `vX.Y.Z-beta.N` (N de 1 à 9) en pré-version. La version, affichée en bas des réglages, et `versionCode` en découlent.

## PWA

- Ce qui lui est propre passe par `src/app/pwa.ts` et reste sous `isPwa` : jamais dans l'APK.
- `src/sw.js` garde toute l'application sur l'appareil. Une nouvelle version s'active après la fermeture de l'application.
- Le nom `sw.js` ne change pas : c'est ce qui remplace la version précédente chez ceux qui l'ont installée.
- Limite acceptée : pas de sonnerie si l'application est fermée ou le téléphone verrouillé. L'application le dit au premier minuteur.
- iPhone : la barre d'état prend la couleur de fond de `<html>`, donc le vert des bandeaux. Un fond sur `<body>` la remplacerait : celui de l'application est sur `#root`.
- iPhone : aucun SVG dans le manifeste, iOS pourrait le choisir et afficher une lettre à la place de l'icône.
- La lecture d'un PDF (`src/import/pdf.ts`, `pdfjs-dist`) est chargée à la demande, mais gardée sur l'appareil avec le reste : importer marche sans connexion.
- Les modèles et le dictionnaire qui lisent une photo (`src/import/models/`, 24 Mo avec `onnxruntime-web`) ne sont pris qu'à la première photo, puis gardés.
- Une adresse interne ne suppose jamais que l'application est à la racine : `import.meta.env.BASE_URL`.

## Conventions

- Code, identifiants et commits en anglais ; textes affichés et commentaires en français.
- Organisation par fonctionnalité : `src/recipe/`, `src/cooking/`, `src/favorites/`, `src/shopping/`, `src/settings/`, `src/import/`, `src/fridge/`, `src/backup/`.
- Aucune fonctionnalité ne se désactive dans les réglages.
- Couleurs : uniquement les variables de `src/styles.css`. Aucune couleur en dur dans un composant. Les deux thèmes viennent de `light-dark()`.
- Tailles de texte en `rem` : l'application doit rester utilisable à 200 %. Le zoom en pinçant est bloqué (`touch-action`), la taille de police du téléphone ou du navigateur est donc le seul moyen d'agrandir.
- Cibles tactiles d'au moins 44 px. Jamais une information portée par la couleur seule.
- La recette imprimée (PDF) est la fiche elle-même, avec des variantes `print:` : toujours en clair, peu d'encre, deux pages au plus. Un nouvel élément de la fiche qui ne sert qu'à l'écran porte `print:hidden`.
- Le retour en haut est au-dessus du bouton d'ajout, jamais à côté : le pouce atteint les deux.
- Un panneau (`Sheet`) se ferme par une croix. Le texte reste sur les boutons qui engagent : "Enregistrer", "Abandonner", "Terminer".
- Aucun contenu d'un site ou d'un document tiers dans le dépôt, même pour un test : les exemples sont écrits par nous.
- Pas de `(?<=` ni `(?<!` dans une expression régulière : toute l'application planterait avant iOS 16.4.
- Logique (calculs, minuteurs, correspondances) dans des fonctions pures, testées par Vitest. Écrans testés par Playwright, avec axe dans les deux thèmes, sur téléphone, petit téléphone (360 x 640) et tablette.

## Git

- Une branche par lot depuis `origin/main` (`feat/slug`, `fix/slug`...), une PR par branche, empilées avec `gh stack` si besoin. Jamais de push direct sur `main`.
- Conventional Commits, titre de moins de 60 caractères.
- Traiter les commentaires de la revue Claude avant de demander le merge. Vincent merge et publie les releases.
- Ne jamais ajouter de mention "Generated with Claude Code" ni de co-auteur Claude.

## Revue de code

Revue classique, pas pédagogique : proposer le correctif, suggestions GitHub autorisées.

- Commentaires classés : **bloquant**, **à améliorer**, **remarque**.
- Vérifier : bugs, accessibilité, thème sombre, petit écran, tests pertinents, simplicité.
- Ne pas signaler ce que Biome ou TypeScript détectent déjà.
