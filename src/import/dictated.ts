import { normalize } from '../api/recipes'
import type { Quantity } from '../api/types'
import { type Answers, readContents } from '../recipe/allergens'
import type { Dictionary } from './dictionary'
import type { Draft } from './draft'
import { type Heard, locate } from './heard'
import { parseIngredient, writeIngredient } from './ingredient'
import { splitLine } from './line'
import { fixMisheard } from './misheard'
import { splitSteps } from './steps'
import { guessType } from './type'

/* Une recette dictée, vers un brouillon à relire. Le service vocal donne des mots et leur moment, sans phrases sûres. */

/** `at` : en millisecondes, le début du mot. */
export type Word = { text: string; at: number }

/** Entre deux débuts de mots, au-delà, la personne s'est tue. */
const PAUSE = 850

const REGULAR =
  'abaisser ajouter allumer aplatir arroser assaisonner badigeonner baisser beurrer brasser chauffer chemiser ciseler concasser conserver couler couper creuser décorer déglacer délayer démouler dénoyauter déposer dessaler disposer dorer doser dresser écaler écraser écumer effiler égoutter égrener émietter émincer enfariner enfourner enlever enrober enrouler épépiner éplucher éponger équeuter essorer essuyer étaler évider façonner fariner ficeler filtrer flamber foncer former fouetter fourrer frotter gratter griller hacher huiler imbiber incorporer infuser intégrer jeter laisser laver lever lisser malaxer mariner masser mélanger mijoter mixer monter mouiller mouler napper nettoyer parer parfumer parsemer passer peler peser piler piquer placer plier plonger pocher poêler poivrer poser poudrer préchauffer prélever préparer presser quadriller rajouter râper rassembler détacher détailler brouiller sabler emballer pousser dégorger écosser étuver recommencer rectifier réfrigérer relever remplacer remuer renverser replier repasser répéter reposer réserver retirer retourner rincer rouler saler saupoudrer sécher séparer serrer simmer sucrer superposer surveiller tailler tamiser tapisser tartiner toaster torréfier tourner tremper trancher travailler vérifier verser vider zester créer continuer arrêter commencer finir terminer garder utiliser goûter déguster compter casser égrainer rissoler diluer lier caraméliser étirer effilocher réchauffer dégazer diviser bouler tresser lustrer glacer braiser snacker colorer suer compoter monder inciser fumer assembler démarrer amener porter procéder aérer glisser éviter cesser brûler'
/** Formes au présent, au participe et à l'impératif. */
const IRREGULAR: Record<string, string> = {
  faire: 'fais fait faites faisons',
  refaire: 'refais refait refaites',
  mettre: 'mets met mettez mettons mis mise',
  remettre: 'remets remet remettez remis',
  prendre: 'prends prend prenez prenons',
  battre: 'bats bat battez battons battu battus',
  fondre: 'fonds fond fondez',
  étendre: 'étends étend étendez',
  détendre: 'détends détend détendez',
  attendre: 'attends attend attendez',
  cuire: 'cuir cuis cuit cuisez',
  réduire: 'réduis réduit réduisez',
  servir: 'sers sert servez',
  couvrir: 'couvres couvre couvrez couvert',
  recouvrir: 'recouvres recouvre recouvrez',
  ouvrir: 'ouvres ouvre ouvrez',
  bouillir: 'bous bout bouillez',
  sortir: 'sors sort sortez',
  garnir: 'garnis garnit garnissez garnier',
  remplir: 'remplis remplit remplissez',
  répartir: 'répartis répartit répartissez',
  réunir: 'réunis réunit réunissez',
  refroidir: 'refroidis refroidit refroidissez',
  blondir: 'blondis blondit blondissez',
  saisir: 'saisis saisit saisissez',
  tiédir: 'tiédis tiédit',
  épaissir: 'épaissis épaissit',
  rôtir: 'rôtis rôtit rôtissez',
  blanchir: 'blanchis blanchit blanchissez',
  aplatir: 'aplatis aplatit aplatissez',
  revenir: '',
  pétrir: 'pétris pétrit pétrissez',
  rafraîchir: 'rafraîchis rafraîchit rafraîchissez',
  raidir: 'raidis raidit',
  ramollir: 'ramollis ramollit ramollissez',
  assouplir: 'assouplis assouplit assouplissez',
  moudre: 'mouds moud moulez',
  confire: '',
  rabattre: 'rabats rabat rabattez',
  enduire: 'enduis enduit enduisez',
  joindre: 'joins joint joignez',
  introduire: 'introduis introduit introduisez',
  maintenir: 'maintiens maintient maintenez',
  tenir: 'tiens tient tenez',
  saler: 'salles salle',
  ajouter: 'ajoutes',
}
/** Aussi des noms de produits, ou d'ustensiles : jamais un verbe sans pronom. */
const NOUNS = new Set(
  'beurre poivre sucre huile farine mélange sale poche presse mousse tranche moule poêle coupe forme gratin glace sucré salé conserve pile boule tresse porte compote braise'.split(
    ' ',
  ),
)

/** Chaque forme, vers son infinitif. `sure` : un verbe, même sans pronom. */
const FORMS = new Map<string, { verb: string; sure: boolean }>()
const add = (form: string, verb: string, sure: boolean) => {
  if (!FORMS.has(form)) FORMS.set(form, { verb, sure })
}
for (const verb of new Set(REGULAR.split(' '))) {
  if (!verb.endsWith('er')) continue
  const stem = verb.slice(0, -2)
  add(verb, verb, true)
  for (const end of ['ez']) add(stem + end, verb, true)
  for (const end of ['e', 'es', 'ons', 'eons', 'é', 'ée', 'és', 'ées']) add(stem + end, verb, false)
  // "enlève", "pèle", "épluche"
  const open = stem.replace(/[eé](?=[^aeiouyéè]+$)/, 'è')
  for (const end of ['e', 'es']) add(open + end, verb, false)
}
for (const [verb, forms] of Object.entries(IRREGULAR)) {
  add(verb, verb, true)
  for (const form of forms.split(' '))
    if (form) add(form, verb, /ez$|^cuir$|^fais$|^mets$|^prends$|^faites$/.test(form))
}

const OBJECT = "(?:les?|la|l'|y|en|lui|leur|me|m'|se|s'|vous|te|t')"

/** Un mot du service vocal, sans sa ponctuation : elle est posée au hasard des silences. */
const bare = (text: string) => text.replace(/[.,;:!?…]+$/, '').replace(/[’]/g, "'")

type Mark = { text: string; at: number; pause: boolean; comma: boolean }

/** Le silence se partage avant et après le premier mot de la phrase suivante. */
function findPauses(words: Word[], answers?: Answers): Mark[] {
  const isWhole = (text: string) => FORMS.get(text.toLowerCase())?.sure || isKnown(text, answers)
  const marks = words.map(({ text, at }, index): Mark => {
    const isSentence = /[.?!]$/.test(words[index - 1]?.text ?? '')
    // La majuscule ne reste que devant une vraie phrase : le point est souvent posé au hasard.
    const isKept = !isSentence || /^(?:Elles?|Ils?|C['’]est|Ça)$/.test(text)
    const own = isKept ? bare(text) : bare(text).toLowerCase()
    const pause = isSentence && /^(?:Après|Pendant|Ensuite|Puis|Enfin|Dès|Quand)$/.test(text)
    return { text: own, at, pause, comma: /[,;:]$/.test(text) }
  })
  if (marks[0]) marks[0].pause = true
  marks.forEach((mark, index) => {
    const previous = marks[index - 1]
    if (!previous || mark.at - previous.at < PAUSE + 25 * previous.text.length) return
    // "un ·1.3 pot" : le silence était avant "un".
    const opens =
      /^(?:\d+|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|de|du|des|d'|la|les?|et|à|au|dans|avec|pour|puis|ensuite|je|tu|on)$/i.test(
        previous.text,
      )
    // Un titre d'un seul mot : "Houmous · un bocal"
    if (previous.pause && (index > 1 || !/^(?:\d+|une?|deux|trois|quatre|cinq|six)$/i.test(mark.text))) {
      // "beurre · sucre"
      mark.pause =
        index > 1 && isWhole(previous.text) && isWhole(mark.text) && !/(?:^|')huile$/i.test(previous.text)
      return
    }
    // "pour six ·", mais "de sucre · trois pots"
    const ends = /^(?:pour|de|à|et|thermostat|étape|est)$/i.test(marks[index - 2]?.text ?? '')
    if (opens && index > 1 && !ends && mark.at - previous.at < 1700) previous.pause = true
    else mark.pause = true
  })
  return marks
}

const NUMBER = String.raw`(?:\d+(?:[.,/]\d+)?|une? demie?(?=[ -]\p{L})(?![ -]?(?:écrém|sel|heure|douzaine|dizaine))|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|demie?(?!-?(?:écrém|sel))|(?:une )?(?:demi-)?(?:douzaine|dizaine))`
const UNIT = `(?:kg|kilos?|kilogrammes?|g|grammes?|mg|l|litres?|dl|décilitres?|cl|centilitres?|ml|millilitres?|cuillères?(?: à (?:soupe|café))?|pincées?|gousses?|brins?|branches?|feuilles?|tranches?|bottes?|bouquets?|sachets?|pots?|verres?|tasses?|bols?|poignées?|boîtes?|briques?|noix|noisettes?|filets?|morceaux?|bâtons?|cubes?|capsules?|paquets?|bocal|bocaux|tablettes?|rouleaux?|boules?|bûches?|barquettes?|louches?|zestes?|jus|carrés?|têtes?|tiges?|bulbes?|traits?|gouttes?)`
const TIME =
  /^(?:demi-?)?(?:minutes?|heures?|secondes?|quarts?|jours?|nuits?|fois|degrés?|°|personnes?|parts?|portions?|étapes?|côtés?|cm|centimètres?|h|min|mn)(?!\p{L})/iu

/** Ce qui se compte dans "pour six". */
const PEOPLE =
  '(?:personnes?|parts?|portions?|assiettes?|bols|biscuits|cookies|crêpes|galettes|muffins|verrines)'

const TOOLS =
  /^(?:petite?s?|grande?s?|autre|beau|belle|bonne?|grosse?)? ?(?:saladiers?|casseroles?|poêles?|moules?|plats?|plaques?|bols? (?:à|pour)|cocottes?|marmites?|assiettes?|couteau|fourchette|fouet|robot|mixeur|blender|linge|torchon|film|feuille de papier|papier|passoire|sauteuse|ramequins?|verrines?|grille|four|frigo|petits? pots?|peu plus|peu moins|fois|bain|noix$|couches?|côté|couvercle|boule$|puits|mélange|préparation|pâte lisse|pâte homogène|culs?[- ]de[- ]poule|couleur|voile|boudins?|nuage de|aller)/i

const isKnown = (text: string, answers?: Answers) => !!readContents(parseIngredient(text), answers)

/** Trop vagues pour ajouter un ingrédient à eux seuls : "la pâte", "les légumes". */
const VAGUE =
  /^(?:pates?|legumes?|fruits?|salades?|herbes?|epices?|graines?|pousses?|gelee|caramel|glace|biscuits?|sauce|jus|zestes?|creme|bouillon|poudre|coulis|sirop|compote|galettes?|gaufres?|crepes?|cookies?|muffins?|gnocchis?|lasagnes?|frites?|pains?|sucree?s?|fond|bars?|lieu|blancs?|jaunes?|eau|tomme|bun|levure|foie|coques?|moules?|soles?|mures?|fromages?|noix|passion|baies?|cubes?|pois)$/

/** Ce qui suit la quantité, jusqu'à la fin du produit. */
const STOP =
  /[,¶]| (?:dans|avec|puis|ensuite|après|pour|sur|jusqu'\S*|quand|qui|que|qu'\S*|pendant|à la fin|au moment|dessus|par-dessus|par dessus|par|pas|sinon|et|ou|aussi|seulement|encore|dedans|déjà|du|de la|de l'\S+|bien|en(?! (?:poudre|grains?|dés|cubes|conserve|boîte|branches?|feuilles?|morceaux))|au four|du sel|du poivre|sel|poivre|(?:muscade|cumin|paprika|cannelle|thym|laurier)|que|moi|mais|sans l'\S*|sans les?|environ|plus (?:quelques\S*|\d+|une?|deux|trois|quatre)|de préférence|je|j'\S*|tu|on|nous|vous|il|c'est|ça|donc|alors|voilà|hop|à feu|à température|si)(?= |$|,)/i

/** "bouillon de bœuf huile" : deux produits dits sans silence. */
const splitApart = (text: string) =>
  text.replace(/(\p{L}{3,}) (?=(?:huile|safran|beurre|épices)(?: |$))/giu, (all, word: string) =>
    /^(?:avec|sans|dans|pour|une|bonne|quelques|quatre|cinq|côté|les|des|aux)$/i.test(word)
      ? all
      : `${word} ¶ `,
  )

/** `isSmall` : "un peu de", sans quantité à écrire. */
type Found = { start: number; end: number; line: string; name: string; isSmall?: boolean }

/**
 * Les quantités d'un texte, avec leur produit.
 * `isList` : on énumère les ingrédients, un produit inconnu en est un.
 */
function findIngredients(text: string, answers?: Answers, isList = false): Found[] {
  const found: Found[] = []
  const pattern = new RegExp(
    `(^|[ ,¶]|\\bl'|\\bd')((?:environ )?(?:un (?:tout )?petit peu|un peu|${NUMBER})(?: (?:à|ou) ${NUMBER})?(?: et demie?)?)(?![\\p{L}\\d])[ -]?`,
    'giu',
  )
  for (const match of text.matchAll(pattern)) {
    const [all, before = '', number = ''] = match
    const start = match.index + before.length
    if (start < (found.at(-1)?.end ?? 0)) continue
    const past = text.slice(0, start).trimEnd()
    if (
      /(?:^|[ ,¶'])(?:être|obtenir|devenir|former|en|à|a|entre|thermostat|étape|toutes les|d'|ou|chaque|de|jusqu'à|comme)$/i.test(
        past,
      )
    )
      continue
    const rest = text.slice(match.index + all.length)
    if (TIME.test(rest) || TOOLS.test(rest)) continue
    const isSmall = /peu$/i.test(number)
    const unit =
      new RegExp(
        `^(?:de )?(?:petite?s? |grosses? |grandes? |bonnes? |belles? )?${UNIT}(?: rases?| bombées?)? (?=de |d'|du |des )`,
        'iu',
      ).exec(rest)?.[0] ?? ''
    const link = /^(?:de la |de l'|de |d'|du |des )/i.exec(rest.slice(unit.length))?.[0] ?? ''
    if (isSmall && !link) continue
    const after = rest.slice(unit.length + link.length)
    const stop = STOP.exec(
      ` ${after}`.replace(
        /^ (?:gros |fin )?(?:sel|poivre|muscade|cumin|paprika|cannelle|thym|laurier)/i,
        (word) => ' '.padEnd(word.length, '_'),
      ),
    )
    let product = after.slice(0, stop ? Math.max(0, stop.index - 1) : undefined)
    // Un autre nombre ou un verbe commence autre chose.
    const words = product.split(' ')
    const next = words.findIndex(
      (word, index) =>
        index > 0 &&
        (new RegExp(`^${NUMBER}$`, 'i').test(word) || (FORMS.get(word.toLowerCase())?.sure ?? false)),
    )
    if (next > 0) product = words.slice(0, next).join(' ')
    product = (splitApart(product).split(' ¶ ')[0] ?? '').trim()
    const end = match.index + all.length + unit.length + link.length + product.length
    // "3", tout seul : "œufs" ne s'entend presque pas.
    // "baisser à 180 et laisser", "3 bien noires"
    if (!product || /^(?:entiers?|battus?|moyens?|gros)$/i.test(product)) {
      if (
        !unit &&
        !isSmall &&
        /^(?:\d|1[0-2]|deux|trois|quatre|cinq|six|sept|huit)$/i.test(number) &&
        !/^(?:bien|et \d|contre|sur|par|que|qui)(?: |$)/i.test(rest)
      ) {
        const line = `${number} œufs${product && ` ${product}`}`
        found.push({ start, end: product ? end : text.slice(0, end).trimEnd().length, line, name: 'œufs' })
      }
      continue
    }
    // "50 g pour le moule" : le produit est celui d'avant.
    if (
      /^(?:kg|kilos?|g|grammes?|cl|centilitres?|ml|millilitres?|litres?|cuillères?(?: à (?:soupe|café))?)$/i.test(
        product,
      )
    )
      continue
    const line = isSmall
      ? `${unit}${unit && link}${product}`
      : `${number} ${unit}${link}${product}`.replace(/ +/g, ' ')
    if (!unit && !isList && !isKnown(product, answers)) continue
    found.push({ start, end, line, name: product, isSmall })
  }
  return found
}

const tidyWords = (text: string) => text.replace(/¶/g, ' ').replace(/ +/g, ' ').replace(/ ,/g, ',').trim()

/** À la place de ce qui est retiré. */
const UNDO_STEP = 'étape-retirée'
const UNDO_INGREDIENT = 'ingrédient-retiré'

/** "deux" s'entend "de", "la moitié d'un" est un demi. */
function repair(text: string): string {
  return (
    text
      .replace(
        /\bune (quinzaine|vingtaine|trentaine|quarantaine|cinquantaine) (?=d['e])(?!de minutes)/gi,
        (_, word: string) => `${TENS[word.toLowerCase()]} `,
      )
      .replace(
        /(^|[ ,¶])(?:mon|ma) (?:¶ )?sacrée?(?= (?:de |d'|aux? |à |végé\p{L}+|traditionnel\p{L}*|bulgare|grec|turque?|libanais)|$)/giu,
        '$1moussaka',
      )
      .replace(/(^|[ ,¶])laiton(s?)(?!\p{L})/giu, '$1letton$2')
      .replace(/(retourn\p{L}+ (?:¶ )?les) palettes/giu, (all, start: string) =>
        /pancake|galette|crêpe|blini/i.test(text) ? `${start} galettes` : all,
      )
      // "sel, épices" s'entend "sel et pisse".
      .replace(/(^|[ ,¶])(?:et |é)?pisses?(?!\p{L})/giu, '$1et épices')
      .replace(/(^|[ ,¶])les? selles?(?!\p{L})(?! d'| de )/giu, '$1le sel')
      .replace(/(?:à la|façon) grec(?!\p{L})/giu, 'à la grecque')
      .replace(/herbes? l'aromatiques?/giu, 'herbes aromatiques')
      .replace(
        /((?:^|[ ,¶])une? \p{L}+) en (céleri|oignon|citron|poireau|poivron|concombre)(?!\p{L})(?! en )/giu,
        '$1, un $2',
      )
      .replace(/ ¶ (?=à \p{L}+(?:er|ir|re)(?!\p{L}))/giu, ' ')
      // "oula, non" s'entend "ou non".
      .replace(new RegExp(`(^|[ ,¶])ou (?:¶ )?non (?=(?:¶ )?${NUMBER} )`, 'giu'), '$1¶ non ')
      // Dit deux fois : "en morceaux en morceaux", "elle doit être ¶ elles doivent être"
      .replace(/(^|[ ¶])(\p{L}+(?: \p{L}+){0,2} \p{L}{3,}) \2(?= |$)/giu, '$1$2')
      .replace(/(^|[ ,¶])elles? (?:¶ )?doi(?:ven)?t être (?:¶ )?(?=elles? doi)/giu, '$1¶ ')
      // "Corriger la précédente étape", dit pour la refaire.
      .replace(
        /(^|[ ,¶])(?:(?:non|pardon|attends|on|je|j') ?(?:¶ )?)*(?:corrig|correction|effac|supprim|annul)\p{L}* (?:¶ )?(?:de |d')?(?:l'|la |le |cette |cet )?(?:¶ )?(?:(?:précédente?|derni(?:ère|er)) (étape|ingrédient)|(étape|ingrédient) (?:précédente?|d'avant))(?=[ ,¶]|$)/giu,
        (_, start: string, one?: string, other?: string) =>
          `${start}¶ ${/^i/i.test(one ?? other ?? '') ? UNDO_INGREDIENT : UNDO_STEP} ¶`,
      )
      .replace(/^pas (?:de |d'|(?=à la |au[x ]))/i, 'pâtes ')
      .replace(/(^|[ ,¶])p[âa]t[ée]s? (?:é)?goût(?:ée?s?|er|ez)(?!\p{L})/giu, '$1pâtes égouttées')
      .replace(/(^|[ ,¶])délégu(?:er|ez|é)(?!\p{L})/giu, '$1délayer')
      .replace(/(^|[ ,¶])en (?:¶ )?former (?=(?:pendant |à |au |pour )?(?:\d|une |four))/giu, '$1enfourner ')
      .replace(/(^|[ ,¶])les (?:¶ )?sept (?:¶ )?(?=\p{L}+(?:er|ir|re)(?!\p{L}))/giu, '$1les laisser ')
      .replace(/(^|[ ,¶])c'est (?=(?:la|le) \p{L}+ est )/giu, '$1¶ si ')
      .replace(/(^|[ ,¶])(vers|ajout)ée?s? (?=(?:de l'|de la |du |les? |la ))/giu, '$1$2er ')
      .replace(/(parmesan|gruyère|comté|emmental|fromage) râpée(?!\p{L})/giu, '$1 râpé')
      // "les laisser ¶ rissolé ¶ quelques minutes"
      .replace(/(^|[ ,¶])(laisse[rz]?) ¶ (\p{L}+)(?: ¶)?(?= )/giu, (all, start, verb, next) =>
        FORMS.has(next.toLowerCase()) ? `${start}${verb} ${next}` : all,
      )
      .replace(/(?:¶ )?bien ¶ (?=(?:remu|mélang|fouett|égoutt|lav|rinc)(?:er|ez)(?!\p{L}))/giu, '¶ bien ')
      // "Peler ¶ et émincer"
      .replace(
        /(^|¶ )(\p{L}+(?:é|er|ez)) (?:¶ )?et (?=(\p{L}+) (?:les?|la|l'))/giu,
        (all, start, first, second) => {
          const [one, two] = [FORMS.get(first.toLowerCase()), FORMS.get(second.toLowerCase())]
          return one && two ? `${start}${one.verb} et ` : all
        },
      )
      .replace(new RegExp(`(^|¶ )d'abord,? (?:¶ )?(?=${NUMBER} )`, 'giu'), '$1')
      .replace(/(^|[ ,¶])enfin,? (?=non |disons )/giu, '$1')
      .replace(/à partir de là(?!\p{L})/giu, 'ensuite')
      .replace(/^page (?:¶ )?(?:suivante|\d+) (?:¶ )?/i, '')
      // "¶ une ¶ quinzaine", "¶ 250 ¶ g" : le service vocal détache le premier mot d'une phrase.
      .replace(
        new RegExp(
          `(^|¶ )(de|d'eux|${NUMBER}) ¶ (?=(?:${UNIT}|quinzaine|vingtaine|trentaine|centaine|assiettes?|parts?|carottes|courgettes|oignons|tomates|poivrons|pommes|citrons)(?:[ ,¶]|$))`,
          'giu',
        ),
        '$1$2 ',
      )
      .replace(
        /(^|[ ,¶])(une?|deux|trois|quatre|\d+) (litres?|kilos?|kg|l|verres?|cuillères? à (?:soupe|café)) et demie?(?= )/giu,
        (_, start: string, number: string, unit: string) =>
          `${start}${parseIngredient(`${number} parts`).quantity?.value ?? 1},5 ${unit}`,
      )
      .replace(
        /(^|[ ,¶])(?:(?:après|ensuite|et|puis|là) )*il y a (?=\d|une? |deux |trois |quatre |du |de la |des )/giu,
        '$1¶ ',
      )
      .replace(/(^|[ ,¶])une centaine de grammes/gi, '$1100 grammes')
      .replace(/(^|[ ,¶])en (?=(?:sachet|pot|verre|filet) de )/gi, '$1un ')
      .replace(/compt(?:ée?|er) râp/gi, 'comté râp')
      .replace(/ de frais(?= ?(?:[¶,]|$))/gi, ' de fraises')
      .replace(/(^|[ ,¶])en salle(?=[ ,¶])/gi, '$1on sale')
      // "je casse deux", "je casse de" : "œufs" ne s'entend presque pas.
      .replace(
        /(^|[ ¶])((?:je |j'|tu |on )?(?:casse|bats?|ajoute|sépare)[rsz]?) (de|deux|trois|quatre|\d) (?=(?:et|avec|je|dans|¶|puis|entiers?)(?: |$))/giu,
        (_, start: string, verb: string, number: string) =>
          `${start}${verb} ${number === 'de' ? 2 : number} œufs `,
      )
      // "un kilo deux cents de pommes de terre"
      .replace(
        /(^|[ ,¶])(une?|\d) (?:kilos?|kg) (?:¶ )?(?:(\d00)|(de(?:ux)? (?:sang|cents?)))(?: g| grammes?)?(?= )/giu,
        (_, start: string, kilos: string, grams?: string) =>
          `${start}${(Number(kilos) || 1) * 1000 + (Number(grams) || 200)} g`,
      )
      .replace(
        /(^|[^\p{L}])(?:de|d'eux) (?=(?:gousses|cuillères|œufs|oeufs|oignons|pots|sachets|tranches|verres|pincées|branches|brins|feuilles|boîtes)[ ,])/giu,
        '$12 ',
      )
      // "un kilo de tomates, deux ¶ céleris"
      .replace(
        new RegExp(
          `(${UNIT} (?:de |d')\\p{L}+),? (?:¶ (?:de|d'eux)|(?:de|d'eux) ¶) (?=(?:céleris?|carottes|courgettes|oignons|tomates|poivrons|pommes|citrons|poireaux|échalotes|navets|aubergines|concombres|bananes|poires|œufs|oeufs)(?!\\p{L}))`,
          'giu',
        ),
        '$1 ¶ 2 ',
      )
      .replace(/(^|[ ,¶])(?:¶ )?pendant (?:¶ )?ce (?:¶ )?temps(?: ¶)?(?=[ ,]|$)/gi, '$1¶ pendant ce temps')
      .replace(/ 2 céleri(?!\p{L})/giu, ' 2 céleris')
      // "un ou deux oignons" : la première valeur compte, l'autre reste écrite.
      .replace(/(^|¶ )une? (?:¶ )?ou (?:deux|2) (\p{L}{3,}?)s(?= ?(?:[,¶\d]|$))/giu, '$11 $2, ou 2 ¶ ')
      // "de oignons" : on dirait "d'oignons". "3 carottes de courgettes"
      .replace(
        /(^|[ ¶])de (?=(?:[aeiouœéè]\p{L}+[sx]|courgettes|carottes|poireaux|tomates|poivrons|pommes|poires|bananes|citrons|navets|cuillère)(?!\p{L}))/giu,
        (all, start: string, offset: number, whole: string) =>
          // "une julienne de poireaux et de carottes"
          / (?:de |d')\p{L}+ et$/iu.test(whole.slice(0, offset).trimEnd()) ||
          /(?:kg|g|grammes|kilos?|litres?|boîtes?|jus|zestes?|rondelles|morceaux|dés|purée|tranches|cuillères?|soupe|café|moitié|quarts?|peu|reste|plus|\bou|sauce|soupe|pâte|gratin|tarte|velouté|mélange|cubes?|botte|kilo|coulis|feuilles?|huile|lait|noix|fleurs?|livre|poudre|pot|bocal|filets?|concentré|râpé|cuite?s?|recette|garni[rst]?|garnissez|farci[rst]?|farcissez|parsem\S+|couvr\S+|recouvr\S+|napp\S+|rempli\S*)$/i.test(
            whole.slice(0, offset).trimEnd(),
          )
            ? all
            : `${start}2 `,
      )
      .replace(
        /(^|[ ,¶])si (?=(?:(?:gros|belles|petits|petites|grandes) )?(?:œufs|oeufs|tomates|carottes|pommes|gousses|cuillères|tranches|oignons|oranges|feuilles)(?!\p{L}))/giu,
        '$16 ',
      )
      .replace(
        /(^|[ ,¶])(?:cet|cette) (?=(?:œufs|oeufs|tomates|carottes|pommes|gousses|cuillères|tranches|oignons|feuilles)(?!\p{L}))/giu,
        '$17 ',
      )
      .replace(/(^|[ ,¶])([2-9])e(?=[ ,¶]|$)/g, '$1$2 œufs')
      // "deux œufs, un yaourt" s'entend "deux un yaourt".
      .replace(/(^|¶ )(deux|trois|quatre|[2-8]) (?:¶ )?(?=une? \p{L})/giu, '$1$2 œufs ¶ ')
      // "2 jaunes d'œufs" s'entend "de jaune d'œuf".
      .replace(/(¶ )de jaunes? d'(?:œ|oe)ufs?/giu, "$12 jaunes d'œufs")
      // "sel, poivre" s'entend "celle poivre" ou "c'est les poivres".
      .replace(/(^|[ ,¶])(?:celles?|selle|c'est)(?: les?| et| ¶)? poivres?(?!\p{L})/giu, '$1sel ¶ poivre')
      .replace(/(^|[ ,¶])poivre (?=huile|beurre|farine|sucre)/giu, '$1poivre ¶ ')
      .replace(
        /\bboîtes? (?=de (?:basilic|persil|coriandre|menthe|ciboulette|radis|cresson|asperges))/gi,
        'botte ',
      )
      .replace(/\bdates(?= |$)/gi, 'dattes')
      .replace(/\bpattes(?!\p{L})/giu, 'pâtes')
      .replace(/\ben d(?= )/gi, 'en dés')
      .replace(
        /(^|[ ,¶])((?:et |euh |ah |le |ben |enfin,? )*(?:non|pardon|je me trompe|disons)(?: pardon| plutôt)*) (?=(?:¶ )?(?:plutôt |c'est )?(?:\d|une?|deux|trois|quatre))/giu,
        '$1¶ $2 ',
      )
      .replace(/(^|[ ¶])(?:les?|lait|du lait) demi[- ]écrémés?/giu, '$1lait demi-écrémé')
      .replace(/(^|[ ,¶])(?:à|un) fond d'huile/gi, "$1un filet d'huile")
      .replace(
        /(^|[ ,¶])compte[rz]? (?=(?:environ )?[^ ]+ (?:g|grammes|kg|kilos?|ml|cl|litres?|cuillères?|sachets?) )/giu,
        '$1',
      )
      .replace(
        /(^|[ ,¶])(?:premièrement|deuxièmement|troisièmement|quatrièmement|cinquièmement|sixièmement)(?![\p{L}])/giu,
        '$1¶ étape',
      )
      .replace(
        /(^|[ ,¶])(?:(?:et )?(?:à |tout )?en bas(?: ¶)? de la page|dans la marge|il y a (?:aussi )?(?:écrit|noté|marqué)(?: aussi)?|c'est (?:écrit|noté|marqué)|on y va|c'est parti|page suivante)(?=[ ,¶]|$)/giu,
        '$1¶',
      )
      .replace(/(^|[ ¶])on (?:¶ )?fournit(?= )/gi, '$1enfourner')
      .replace(/(^|[ ,¶])e ?(\d)(?=[ ,¶]|$)/gi, '$1œufs $2')
      .replace(
        /(^|[ ,¶])(?:on|je|tu) (?:démarre|commence|commences|pars|part) (?:avec|sur) (?=\d|une?|deux|trois|quatre|du|de)/giu,
        '$1¶ mettre ',
      )
      .replace(/\bla moitié d'une? /gi, '1/2 ')
      .replace(/\bun quart (?:de |d')(?!heure)/gi, '1/4 de ')
      .replace(/\btrois quarts? de (?=litre|cuillère)/gi, '3/4 de ')
      .replace(/\boeuf/gi, 'œuf')
      .replace(
        /\bsal(?:er|é|ée|ez|és),? (?:¶ )?(?:et )?poivr(?:er|é|ée|ez|és)(?!\p{L})/giu,
        'saler et poivrer',
      )
      .replace(
        /(^|[ ,¶])(étape),?(?: ¶)? (?:\d+|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)(?![\p{L}])/giu,
        '$1¶ étape',
      )
      .replace(/(degrés|°C?),?(?: ¶)?,? thermostat(?: ¶)? \S+/gi, '$1')
      .replace(/thermostat ¶ /gi, 'thermostat ')
      .replace(
        /\bune (dizaine|quinzaine|vingtaine|trentaine|quarantaine|cinquantaine) de (?=minutes)/gi,
        (_, word: string) => `${TENS[word.toLowerCase()]} `,
      )
      .replace(/3\/4 d'heure/g, "trois quarts d'heure")
      .replace(/\bl'ai fait (?=fondre|cuire|revenir|dorer|chauffer|bouillir)/gi, 'les fais ')
      .replace(/(\d) ?h(?= |$)/g, '$1 heures')
  )
}

/** "Tu ne remues pas", "il faut pas remuer" deviennent "ne pas remuer". */
const readNegations = (text: string) =>
  text
    .replace(
      /(^|[ ,¶])(?:il )?(?:ne )?faut (?:surtout )?(pas|jamais) (?!qu|de |d')/giu,
      (all, start: string, not: string, offset: number, whole: string) =>
        // "Il ne faut pas retirer l'eau." : une phrase à part.
        /^ Il /.test(all) && whole[offset - 1] !== '¶' ? all : `${start}ne ${not} `,
    )
    // "on fait plus bouillir"
    .replace(
      /(^|[ ,¶])(?:je|tu|on|vous) (fai[st]|faites|laisse[sz]?) plus (?=\p{L}+(?:er|ir|re)(?!\p{L}))/giu,
      (_, start: string, verb: string) => `${start}ne plus ${/^f/i.test(verb) ? 'faire' : 'laisser'} `,
    )
    .replace(
      /(^|[ ,¶])((?:je|j'|tu|on|nous|vous) )?(ne |n')?((?:(?:les?|la|y|en|lui|leur) )*(?:l')?)(\p{L}+) (?:surtout )?(pas|jamais|plus|rien)(?=[ ,¶]|$)/giu,
      (all, start: string, subject = '', ne = '', object = '', word = '', not = '') => {
        const verb = FORMS.get(word.toLowerCase())?.verb
        const isSaid = subject || (ne && /(?:ez|^faites)$/i.test(word))
        if (!verb || !isSaid || (!ne && !/^(?:pas|jamais)$/i.test(not))) return all
        return `${start}ne ${not} ${object}${verb}`
      },
    )

/** "une cuillère à café de cumin et autant de paprika" */
const shareAmount = (text: string) =>
  text
    .replace(
      /(^|[ ,¶])(?:et )?(?:autant|la même (?:quantité|chose|dose)|pareil) (?=de |d'|du )/giu,
      (all, start: string, offset: number) => {
        const amounts = [
          ...text
            .slice(0, offset)
            .matchAll(new RegExp(`(?:^|[ ,¶'])(${NUMBER} ${UNIT}) (?=de |d'|du )`, 'giu')),
        ]
        const amount = amounts.at(-1)?.[1]
        return amount ? `${start}, ${amount} ` : all
      },
    )
    // "une cuillère à soupe de vinaigre et 3 d'huile"
    .replace(
      new RegExp(`(${UNIT}) ((?:de |d')[^¶,]{3,30}?) et (${NUMBER}) (?=d')`, 'giu'),
      (_, unit: string, product: string, number: string) => `${unit} ${product}, ${number} ${unit} `,
    )
    // "une courgette, à peu près 200 g"
    .replace(
      new RegExp(
        `((?:^|[¶,] ?)${NUMBER} [\\p{L}' -]{3,40}?),? (?:¶ )?(?:environ|à peu près|donc|soit) (?:¶ )?${NUMBER} ${UNIT}(?= ?[,¶]|$)`,
        'giu',
      ),
      '$1',
    )

/** Avant une quantité dite après son produit : "Farine, 100 g". */
const NAME = "(?:[\\p{L}'-]+ ?){1,6}?"

const startsWithNumber = new RegExp(`^(?:${NUMBER}|de|du|des|pour|et|avec)(?: |$)`, 'i')

/** "Farine, 100 g" devient "100 g de farine". Deux fois : toute la liste est dite ainsi. */
function putAmountFirst(text: string, answers?: Answers): string {
  const amount = `(${NUMBER})(?: ¶)?(?: (${UNIT}))?(?![\\p{L}])(?! ?¶? ?(?:de |d'|du |des |à |ou |et demi))`
  const write = (name: string, number: string, unit = '') =>
    `${number} ${unit}${unit && (/^[aeiouhœéè]/i.test(name) ? " d'" : ' de ')}${name.toLowerCase()}`.replace(
      / +/g,
      ' ',
    )
  const isProduct = (name: string) =>
    name.length > 1 && !startsWithNumber.test(name) && isKnown(name, answers) && !isAction(name)
  const alone = new RegExp(`(^|[¶,] ?)(${NAME})[ ,¶]+${amount}(?= ?[,¶]| plus | en | pour |$)`, 'giu')
  const matches = [...text.matchAll(alone)].filter(
    ([, , name = '', , unit = '']) => isProduct(tidyMark(name)) && (unit || !/ /.test(tidyMark(name))),
  )
  // Dans l'ordre habituel : "100 g de farine".
  const usual = [...text.matchAll(new RegExp(`(?:^|[ ,¶'])${NUMBER} ${UNIT} (?:de |d')`, 'giu'))].length
  if (matches.length < 2 || matches.length < usual)
    return text.replace(alone, (all, start: string, name: string, number: string, unit?: string) =>
      unit && isProduct(tidyMark(name)) ? `${start}${write(tidyMark(name), number, unit)}` : all,
    )
  const from = matches[0]?.index ?? 0
  const list = text.slice(from)
  const next = new RegExp(`[ ,¶]*((?:[\\p{L}'-]+[ ,¶]+){1,7}?)${amount}`, 'iuy')
  let out = ''
  let at = 0
  for (let match = next.exec(list); match; match = next.exec(list)) {
    const name = tidyMark(match[1] ?? '')
    if (isAction(name)) break
    // Un produit sans quantité avant celui-ci : "sel ¶ farine, 100 g"
    const parts = (match[1] ?? '').split('¶').map(tidyMark).filter(Boolean)
    const own =
      isKnown(name, answers) && !(parts.length > 1 && parts.every((part) => isKnown(part, answers)))
        ? name
        : (parts.pop() ?? name)
    const others = own === name ? [] : parts
    out += ` ¶ ${[...others, write(own, match[2] ?? '', match[3])].join(' ¶ ')}`
    at = next.lastIndex
  }
  return `${text.slice(0, from)}${out} ¶ ${list.slice(at)}`
}

/** "J'ai oublié la levure, une demi-cuillère à café, avec la farine" devient "ajouter une demi-cuillère à café de levure avec la farine". */
const readForgotten = (text: string) =>
  text
    .replace(
      new RegExp(
        `((?:oublié|oubliais) )(?:de (?:dire|mettre|noter|préciser) )?(?:les? |la |l'|du |de la |de l'|des )([\\p{L}'-]+(?: (?:de |d'|à )?[\\p{L}'-]+)??)[ ,¶]+(${NUMBER})(?: (${UNIT}))?(?![\\p{L}\\d])(?! (?:de |d'))`,
        'giu',
      ),
      (_, start: string, name: string, number: string, unit = '') =>
        `${start}${number} ${unit}${unit && (/^[aeiouhœéè]/i.test(name) ? " d'" : ' de ')}${name}`,
    )
    .replace(
      /(?:¶ )?(?:(?:et|mais|zut|mince) )*(?:j'ai|j'avais|on a|j') ?(?:oublié|oubliais) ([^¶]{3,60}?)[ ,¶]+(?=(?:avec|dans|en même temps) )/giu,
      '¶ ajouter $1 ',
    )

const TENS: Record<string, number> = {
  dizaine: 10,
  quinzaine: 15,
  vingtaine: 20,
  trentaine: 30,
  quarantaine: 40,
  cinquantaine: 50,
}

const FILLERS =
  /(^|[ ,¶])(?:euh|heu|hum|ben|bah|bon alors|alors|donc|voilà|hop|hein|du coup|bon|ah|oh|ok|et là|et la(?= (?:tu|on|je|il))|là)(?=[ ,¶]|$),?/giu

const ANNOUNCE =
  /^(?:(?:et|ensuite|aussi|alors|donc|j'ai oublié|j'avais oublié|j'oubliais|ah oui) ?,? ?)*(?:il (?:me |te |vous |nous )?faut|il faudra|faut|(?:j'ai|tu as|on a|vous avez) besoin(?= )|prévoir|prévoyez|(?:les |comme )?ingrédients?|j'ai oublié|on prend|je prends|tu prends|prendre|prenez)(?= |$) ?(?:aussi |encore |également |d'abord |donc |: ?)?(?:acheter |avoir |prévoir |de |d')?/i

const CORRECTION =
  /(?:^|[^\p{L}])((?:et |euh |ah |oh )?(?:(?:enfin,? )?disons(?: plutôt)?|non pardon plutôt|non plutôt|non|pardon|je me trompe|plutôt|enfin non|non pardon)[ ,¶]+(?:c'est |plutôt |mettez |mets )?)/iu

/** Après une quantité seule : rien d'autre à ranger. */
const ALONE =
  /^(?:,? (?:environ|en tout|plutôt|à peu près|exactement|avec|pour|dans|plus|moins|la|le|c'est|ça|seule?s?|aussi|et)(?: .*)?)?$/i

/** "20 cl, non 30" : des centilitres, pas les millilitres de la liste. */
function scale(value: number, { value: old, unit }: Quantity): number {
  const scales = unit === 'GRAM' ? [1, 1000] : unit === 'MILLILITER' ? [1, 10, 1000] : [1]
  const distance = (scale: number) => Math.abs(Math.log((value * scale) / old))
  return value * scales.reduce((best, scale) => (distance(scale) < distance(best) ? scale : best))
}

type Section = 'START' | 'INGREDIENTS' | 'STEPS'

/** `gaps` : les passages perdus, à réécouter à leur place. */
export function readDictation(
  heard: Word[],
  answers?: Answers,
  gaps: Heard[] = [],
  isWord?: Dictionary,
): Draft {
  const words = isWord ? fixMisheard(heard, isWord) : heard
  const marks = findPauses(words, answers)
  const flat = repair(
    marks
      .map(({ text, pause, comma }) => `${pause ? '¶ ' : ''}${text}${comma ? ',' : ''}`)
      .join(' ')
      .slice(2),
  )
  let text = shareAmount(readNegations(flat)).replace(FILLERS, '$1').replace(/ +/g, ' ').trim()

  let title = ''
  // "Quand j'ai des bananes trop mûres, je fais un cake"
  text = text.replace(
    /^(?:ce que|quand|chez|avec|pour|le |souvent|moi|aujourd'hui|alors)[^¶]*? (?:c'est|(?:je|on) (?:vous |te |nous )?fais?t?|(?:je vais|on va) (?:vous |te )?faire) ((?:une?|des|mon|ma|mes|du|de la|les?|la) [^¶]+)(?=¶)/i,
    (_, dish: string) => {
      title = readTitle(dish)
      return ''
    },
  )

  // Portions
  let servings: number | undefined
  text = text.replace(
    new RegExp(
      `(?:nombre de |quantités? pour )(?:parts?|personnes?|portions?|convives?)?[ ,¶]*(${NUMBER})(?: (?:parts?|personnes?))?(?=[ ,¶]|$)|pour nous (${NUMBER})(?=[ ,¶]|$)`,
      'i',
    ),
    (_, number?: string, us?: string) => {
      servings = parseIngredient(`${number ?? us} parts`).quantity?.value
      return ' ¶ '
    },
  )
  if (!servings)
    text = text.replace(
      new RegExp(`(^|¶ )(${NUMBER}) (?:¶ )?${PEOPLE}(?: (?:à peu près|environ))?(?= ?[¶,]|$)`, 'iu'),
      (_, start: string, number: string) => {
        servings = parseIngredient(`${number} parts`).quantity?.value
        return start
      },
    )
  if (!servings)
    text = text.replace(
      new RegExp(
        `(?:,? ?(?:c'est |ça fait |on va dire |à peu près |environ |prévu )*)(?:pour|(?:quand )?on est) (?:à peu près |environ )?(${NUMBER})(?: (?:à|ou) ${NUMBER})? ?(${PEOPLE}|convives|à table|(?=¶|$|,|faut ))`,
        'iu',
      ),
      (all, number: string, people: string, offset: number) => {
        if (!people && offset > text.length / 4) return all
        servings = parseIngredient(`${number} parts`).quantity?.value
        return ' ¶ '
      },
    )
  if (!servings)
    text = text.replace(
      new RegExp(
        `(?:(?:ça|il|elle) (?:fait|donne)|on en fait|pour) (?:à peu près |environ )?(${NUMBER}) (${PEOPLE})`,
        'iu',
      ),
      (_, number: string) => {
        servings = parseIngredient(`${number} parts`).quantity?.value
        return ' ¶ '
      },
    )

  // "Portions, quatre", "nous serons dix", "se partage en six", "quatre couverts", "quatre à six personnes"
  if (!servings)
    text = text.replace(
      new RegExp(
        `(?:^|¶ )(?:[\\p{L}'-]+ (?:¶ )?){0,3}?(?:portions?|convives?|couverts?|personnes?|partage en|serons|sommes|(?:on|qu'on) (?:est|soit|sera)|en prévois|accompagnement pour)[ ,¶]+(${NUMBER})(?! ?(?:¶ )?(?:${UNIT}|minutes?|heures?)(?!\\p{L}))(?: à (?:un )?chacun)?(?![\\p{L}\\d])|(?:^|¶ )(?:[\\p{L}'-]+ ){0,3}?(${NUMBER})(?: (?:à|ou) ${NUMBER})?[ ,¶]+(?:couverts|convives|pièces|personnes)(?!\\p{L})`,
        'iu',
      ),
      (all, after: string | undefined, before: string | undefined, offset: number) => {
        if (offset > text.length / 3) return all
        servings = parseIngredient(`${after ?? before} parts`).quantity?.value
        return ' ¶ '
      },
    )

  text = text
    .replace(/ (?=(?:il (?:me |te |vous )?faut|j'ai besoin|c'est ma recette) )/i, ' ¶ ')
    .replace(/ (?=ingrédients(?: |$))/i, ' ¶ ')
  text = putAmountFirst(readForgotten(text), answers)
  const ingredients: string[] = []
  const steps: string[] = []
  const names = new Set<string>()
  const ignored: string[] = []
  /** Pour chaque étape : les morceaux dont elle vient, et les ingrédients qu'elle a ajoutés. */
  const origins: { chunks: string[]; added: string[] }[] = []
  /** Les morceaux rangés : à la fin, chacun doit se retrouver dans la recette. */
  let taken: { chunk: string; isIngredient: boolean }[] = []
  let section: Section = 'START'
  let undone: typeof UNDO_STEP | typeof UNDO_INGREDIENT | undefined
  /** Le morceau d'avant était un ingrédient : une quantité seule le corrige. */
  let isFresh = false

  function remember(name: string) {
    names.add(simplifyName(name))
    for (const word of normalize(name).split(/[^a-z]+/))
      if (word.length > 3) names.add(word.replace(/[sx]$/, ''))
  }

  function remove(lines: string[]) {
    for (const line of lines) {
      const at = ingredients.lastIndexOf(line)
      if (at >= 0) ingredients.splice(at, 1)
    }
    names.clear()
    for (const line of ingredients) remember(parseIngredient(line).name)
  }

  /** Rien n'est effacé en silence : ce qui n'est pas compris reste affiché, à vérifier. */
  function ignore(chunk: string) {
    const line = tidyWords(chunk)
    // "D'abord", "à peu près" : rien à vérifier.
    const said = line.match(/\p{L}{3,}/gu) ?? []
    if (
      said.some(
        (word) =>
          !/^(?:abord|c'est|donc|fait|les|des|mais|mes|par|pas|peu|plus|pour|près|tout|une|voilà)$/i.test(
            word,
          ),
      )
    )
      ignored.push(line.charAt(0).toUpperCase() + line.slice(1))
  }

  function keep(line: string, fromStep: boolean): string {
    const ingredient = parseIngredient(line)
    const name = simplifyName(ingredient.name)
    if (!name) return ''
    if (fromStep && names.has(name)) return ingredient.name
    remember(ingredient.name)
    ingredients.push(writeIngredient(ingredient))
    return ingredient.name
  }

  function takeIngredients(chunk: string) {
    const plain = chunk.replace(ANNOUNCE, '')
    const found = findIngredients(plain, answers, true)
    let at = 0
    const isStart = /^pour (?:la|le|les) /i.test(plain)
    const takeRest = (rest: string) => {
      for (const part of splitApart(rest).split(
        /[,¶]| et | puis | (?=(?:du|de la|des) )| (?=(?:sel|poivre)(?: |$))/,
      )) {
        const line = tidyWords(part)
          .replace(/^(?:et|de|du|des|de la|de l'|aussi|encore|avec|ensuite)(?: |$)/i, '')
          .replace(/^(?:du|des|de la|de l'|d'|l') ?/i, '')
        if (/^pour (?:la|le|les) \p{L}+$/iu.test(line) && isStart) continue
        if (!/\p{L}{2}/u.test(line) || /^(?:et|de|du|des|la|le|les|pour|avec)$/i.test(line)) continue
        const last = ingredients.length - 1
        const choice = /(?:^| )((?:de préférence|plus (?:quelques|\d+|une?|deux|trois|quatre)) .+)$/i.exec(
          tidyWords(part),
        )?.[1]
        if (choice && last >= 0) {
          ingredients[last] = `${ingredients[last]}, ${choice}`
          continue
        }
        // "pour la cuisson", "en poudre" : une précision de l'ingrédient d'avant.
        if (
          /^(?:pour|en|au|à|bien|environ|la petite|le grand|non|plus|ou|au choix)(?: |$)/i.test(line) ||
          !isKnown(line, answers)
        ) {
          if (last >= 0 && line.length < 40) ingredients[last] = `${ingredients[last]}, ${line}`
          else if (line.length < 40) keep(line, false)
          else ignore(line)
        } else for (const one of splitLine(line, answers)) keep(one, false)
      }
    }
    for (const { start, end, line } of found) {
      takeRest(plain.slice(at, start))
      keep(line, false)
      at = end
    }
    takeRest(plain.slice(at))
  }

  function takeStep(chunk: string, joins: boolean) {
    let step = chunk
    const before = ingredients.length
    for (const { start, end, line, isSmall } of findIngredients(chunk, answers).reverse()) {
      const { name: said, quantity: count } = parseIngredient(line)
      // "une louche d'eau de cuisson", "une louche de bouillon" déjà dans la liste : reste écrit ainsi.
      const [, product = ''] =
        /^\S+ (?:petites? |grosses? )?(?:louche|cuillère|filet)s? (?:de |d')(.+)/i.exec(line) ?? []
      if (/^eau(?: |$)/i.test(product) || (product && names.has(simplifyName(product)))) continue
      // "Réserver une carotte", parmi trois : une partie seulement.
      const at = findSame(said)
      const total = parseIngredient(ingredients[at] ?? '')
      if (at >= 0 && count) {
        // "farine", puis "ajouter 200 g de farine"
        if (!total.quantity && simplifyName(total.name) === simplifyName(said))
          ingredients[at] = writeIngredient({ ...total, quantity: count })
        else if (total.quantity?.value !== count.value || total.quantity.unit !== count.unit) continue
      }
      if (isSmall) {
        keep(line, true)
        continue
      }
      const name = keep(line, true)
      const many =
        /^(?!noix de )\S*[sx](?: |$)/i.test(name) || ((count?.value ?? 0) >= 2 && count?.unit === 'PIECE')
      const article =
        /^[aeiouœéèêh]/i.test(name) && !many ? "l'" : many ? 'les ' : isFeminine(name) ? 'la ' : 'le '
      step = `${step.slice(0, start)}${article}${name}${step.slice(end)}`
    }
    if (/^(?:\d+|une?|deux|trois|quatre|cinq)[ -].*(?:minutes?|heures?).* au (?:four|frigo)/i.test(step))
      joins = false
    step = tidyWords(toInfinitive(tidyWords(step)))
      .replace(/^(?=au (?:four|frigo|réfrigérateur|congélateur|micro-ondes))/i, 'mettre ')
      .replace(/,? (?=(?:Elles?|Ils?|C'est|Ça) )/g, /^(?:quand|dès|si) [^,]*$/i.test(step) ? ', ' : '. ')
      // "10 minutes la tarte doit être dorée"
      .replace(
        /(\p{L}{3,}|°C),? (?=(?:les? |la |l')\p{L}+ (?:ne )?doi(?:ven)?t )/giu,
        (all, word: string, offset: number, whole: string) => {
          if (/^(?:que|qui|quand|car|dont|mais|puis|donc|comme|lorsque|toute?s?)$/i.test(word)) return all
          // "Après avoir retiré l'oignon, l'eau doit être épaisse"
          return /^(?:après avoir|quand|dès|si|une fois) [^.,]*$/i.test(whole.slice(0, offset))
            ? `${word}, `
            : `${word}. `
        },
      )
      .replace(/\. l(?=(?:es?|a|') ?\p{L})/gu, '. L')
      // "les pommes de terre l'oignon et l'ail"
      .replace(/ (\p{L}{4,}) (?=l'\p{L}+ et )/giu, (all, word: string) =>
        FORMS.has(word.toLowerCase()) ||
        /ment$/i.test(word) ||
        /^(?:dans|avec|sans|pour|sous|puis|vers|entre|contre|selon)$/i.test(word)
          ? all
          : ` ${word}, `,
      )
    if (step.startsWith('mettre au')) joins = false
    if (!/\p{L}{2}/u.test(step)) return
    const last = steps.at(-1)
    const count = steps.length
    // "Le mélange doit être lisse"
    if (
      last &&
      (/^(?:les? |la |l')[^,]*? (?:ne )?doi(?:ven)?t /i.test(step) ||
        (joins && /^(?:les? |la |l'|elles? |ils? )[^,]*? (?:doi(?:ven)?t|est|sont) /i.test(step)))
    )
      steps[steps.length - 1] = `${last.replace(/\.$/, '')}. ${step.charAt(0).toUpperCase()}${step.slice(1)}`
    else if (joins && last && last.length < 160)
      steps[steps.length - 1] =
        `${last.replace(/\.$/, '')}${/^(?:et|ou) /i.test(step) ? '' : ','} ${step.charAt(0).toLowerCase()}${step.slice(1)}`
    else steps.push(step)
    if (steps.length > count) origins.push({ chunks: [], added: [] })
    origins.at(-1)?.chunks.push(chunk)
    origins.at(-1)?.added.push(...ingredients.slice(before))
  }

  /** Le même produit dans la liste, sinon celui dont le nom le contient : "lait" pour "lait de coco". */
  function findSame(name: string): number {
    const [simple, list] = [
      simplifyName(name),
      ingredients.map((line) => simplifyName(parseIngredient(line).name)),
    ]
    const exact = list.indexOf(simple)
    return exact >= 0 ? exact : list.findIndex((other) => other.split(' ').includes(simple))
  }

  // "200 g de sucre, euh non, 150" : la nouvelle quantité remplace l'ancienne.
  function correct(chunk: string): boolean {
    const [, found] = CORRECTION.exec(chunk) ?? []
    if (!found || chunk.indexOf(found) > 6 || ingredients.length === 0) return false
    // "Cuire à 180, non 200" ne parle pas d'un ingrédient.
    if (section === 'STEPS' && !isFresh && !origins.at(-1)?.added.length) return false
    const rest = tidyWords(chunk.slice(chunk.indexOf(found) + found.length))
    // "non, 250 g de farine" : le produit nommé, pas le dernier dit.
    // "non, 2", tout seul, ne veut pas dire deux œufs.
    const [named] = findIngredients(rest, answers, true).filter(({ name }) =>
      rest.toLowerCase().includes(name.toLowerCase()),
    )
    const at = named?.start === 0 ? findSame(parseIngredient(named.line).name) : -1
    if (named?.start === 0 && (at >= 0 || isKnown(named.name, answers))) {
      if (at >= 0) ingredients[at] = writeIngredient(parseIngredient(named.line))
      else keep(named.line, false)
      for (const { line } of findIngredients(rest.slice(named.end), answers)) keep(line, false)
      return true
    }
    const last = ingredients.at(-1)
    const amount = new RegExp(`^(${NUMBER})(?: (${UNIT}))?(?![\\p{L}])`, 'iu').exec(rest)
    if (!last || !amount || TIME.test(rest.slice(amount[1]?.length).trim())) return false
    const others = rest.slice(amount[0].length)
    const old = parseIngredient(last)
    const { quantity } = parseIngredient(`${amount[0]} de x`)
    if (!old.quantity || !quantity || !ALONE.test(others)) return false
    ingredients[ingredients.length - 1] = writeIngredient({
      ...old,
      quantity: amount[2] ? quantity : { ...old.quantity, value: scale(quantity.value, old.quantity) },
    })
    for (const { line } of findIngredients(others, answers)) keep(line, false)
    return true
  }

  // "25 cl de crème... 20 cl" : une quantité sans produit corrige celle d'avant.
  function replaceAmount(chunk: string): boolean {
    const amount = new RegExp(
      `^(?:\\p{L}+ ){0,2}((${NUMBER})[ -](${UNIT}))(?![\\p{L}])(?! (?:de|d|du) )(?! d')(?! à (?:soupe|café))`,
      'iu',
    ).exec(chunk)
    const last = ingredients.at(-1)
    if (!amount || !last || !isFresh) return false
    // "J'ai oublié la levure. Une demi-cuillère à café."
    const old = parseIngredient(last)
    const { quantity } = parseIngredient(`${amount[1]} de x`)
    if (!quantity || (old.quantity && quantity.unit !== old.quantity.unit)) return false
    // "250 g dénoyautées" : autre chose, mal entendu.
    if (old.quantity && !ALONE.test(chunk.slice(amount[0].length))) return false
    ingredients[ingredients.length - 1] = writeIngredient({ ...old, quantity })
    return true
  }

  for (const { chunk, isStep, joins } of cut(text, answers)) {
    if (chunk === UNDO_STEP || chunk === UNDO_INGREDIENT) {
      undone = chunk
      isFresh = false
      if (chunk === UNDO_STEP) {
        steps.pop()
        const { chunks = [], added = [] } = origins.pop() ?? {}
        remove(added)
        taken = taken.filter(({ chunk }) => !chunks.includes(chunk))
      } else {
        remove(ingredients.slice(-1))
        taken = taken.toSpliced(
          taken.findLastIndex(({ isIngredient }) => isIngredient),
          1,
        )
      }
      continue
    }
    const redone = undone
    undone = undefined
    if (/^(?:(?:la )?liste (?:des )?)?(?:les )?(?:ingrédients?|quantités?)$/i.test(chunk)) {
      section = 'INGREDIENTS'
      continue
    }
    if (
      /^(?:la )?(?:préparation|recette|étapes?|réalisation|façon de faire|méthode|marche à suivre|déroulé)$/i.test(
        chunk,
      )
    ) {
      section = 'STEPS'
      continue
    }
    if (correct(chunk)) {
      taken.push({ chunk, isIngredient: false })
      continue
    }
    if (redone === UNDO_INGREDIENT && !isStep) {
      taken.push({ chunk, isIngredient: true })
      takeIngredients(chunk)
      isFresh = true
      continue
    }
    if (section === 'START' && !title && !isStep && !startsWithQuantity(chunk)) {
      title = readTitle(chunk)
      continue
    }
    if (section === 'START' && !title && /^(?:je vais|voici|c'est|ma |la recette|alors)/i.test(chunk)) {
      title = readTitle(chunk)
      continue
    }
    taken.push({ chunk, isIngredient: !isStep })
    if (ANNOUNCE.test(chunk) && !isAction(chunk.replace(ANNOUNCE, ''))) {
      if (section === 'STEPS' && findIngredients(chunk, answers).length === 0) {
        takeStep(chunk, true)
        continue
      }
      section = section === 'STEPS' ? 'STEPS' : 'INGREDIENTS'
      takeIngredients(chunk)
      isFresh = true
      continue
    }
    if (isStep) {
      section = 'STEPS'
      isFresh = false
      takeStep(chunk, false)
      continue
    }
    if (replaceAmount(chunk)) continue
    // "Pas de sel" n'en ajoute pas.
    if (section !== 'STEPS' && /^(?:surtout )?(?:pas|jamais) (?:de |d')/i.test(chunk)) {
      ignore(chunk)
      continue
    }
    if (section === 'STEPS') takeStep(chunk, joins && !redone)
    else if (
      findIngredients(chunk, answers).length > 0 ||
      chunk.split(/, | et /).some((part) => isKnown(part, answers)) ||
      section === 'INGREDIENTS'
    ) {
      takeIngredients(chunk)
      isFresh = true
    } else ignore(chunk)
  }
  for (const { chunk } of taken)
    if (isLost(chunk, [title, ...ingredients, ...steps, ...ignored])) ignore(chunk)

  // Un produit cité dans les étapes manque dans la liste : mal entendu, ou jamais dit.
  const unsaid = new Set(findMissing(steps, names, ingredients, answers))
  ingredients.push(...unsaid)
  if (!names.has('sel') && steps.some((step) => /(?:^| )saler(?![\p{L}])/iu.test(step)))
    ingredients.push('sel')
  if (!names.has('poivre') && steps.some((step) => /(?:^| )poivrer(?![\p{L}])/iu.test(step)))
    ingredients.push('poivre')

  const lines = splitSteps(steps)
  const placed = locate(ingredients, words)
  const draft: Draft = {
    title,
    type: guessType(title, ingredients),
    servings,
    ingredients: ingredients.map((text, index) => ({
      text,
      exact: false,
      heard: placed[index],
      isUnsaid: (unsaid.has(text) && !/^(?:sel|poivre|eau)$/.test(text)) || undefined,
    })),
    steps: locate(lines, words).map((heard, index) => ({ text: lines[index] ?? '', heard })),
    ignored,
  }
  for (const gap of gaps) insertGap(draft, gap)
  return draft
}

/** Un passage perdu se corrige comme une ligne : vide, il attend ce qui a été dit. */
function insertGap({ ingredients, steps }: Draft, heard: Heard) {
  const before = (lines: { heard?: Heard }[]) =>
    lines.findLastIndex((line) => line.heard && line.heard.from < heard.from)
  const [ingredient, step] = [before(ingredients), before(steps)]
  if ((steps[step]?.heard?.from ?? -1) > (ingredients[ingredient]?.heard?.from ?? -1))
    steps.splice(step + 1, 0, { text: '', heard })
  else ingredients.splice(ingredient + 1, 0, { text: '', exact: false, heard })
}

const simplifyName = (name: string) =>
  normalize(name)
    .split(/[^a-z]+/)
    .filter((word) => word.length > 2)
    .map((word) => word.replace(/[sx]$/, ''))
    .slice(0, 2)
    .join(' ')

/** Ses mots, pour les comparer : un verbe à l'infinitif, le reste sans accord. */
const listWords = (text: string) =>
  text
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 3 && !new RegExp(`^(?:${NUMBER}|${UNIT})$`, 'iu').test(word))
    .map((word) => normalize(FORMS.get(word.toLowerCase())?.verb ?? word).slice(0, 5))

/** Plus de la moitié des mots d'un morceau manquent dans la recette. */
function isLost(chunk: string, lines: string[]): boolean {
  const said = listWords(chunk.replace(ANNOUNCE, ''))
  const kept = new Set(lines.flatMap(listWords))
  return said.length >= 2 && said.filter((word) => !kept.has(word)).length > said.length / 2
}

const startsWithQuantity = (text: string) =>
  new RegExp(`^${NUMBER} `, 'i').test(text) && findIngredients(text)[0]?.start === 0

function readTitle(chunk: string): string {
  const title = tidyWords(chunk).replace(
    /^(?:alors )?(?:je vais (?:vous|te) (?:donner|dicter|faire) |voici |c'est |on va faire |aujourd'hui )?(?:pour (?=(?:la|ma|une) recette))?(?:(?:la|ma|une) )?(?:recette (?:pour (?:la|ma|une) recette )*)?(?:(?:du|des|de la|de l'|de|d') ?)?(?:mon |ma |mes |les? |la |une? )?/i,
    '',
  )
  const [short = ''] = title.split(/,? (?:c'est|alors|donc) /i)
  return short.charAt(0).toUpperCase() + short.slice(1)
}

const isFeminine = (name: string) =>
  /^(?:(?:petite|grosse|grande|bonne|belle) |farine|cr[eè]me|levure|cassonade|vanille|cannelle|muscade|moutarde|chapelure|coriandre|menthe|ciboulette|cardamome|tomate|courgette|carotte|aubergine|échalote|pomme|poire|banane|mangue|feta|ricotta|mozzarella|semoule|polenta|fécule|maïzena|pâte|purée|sauce|poudre|bûche|gousse|botte|boîte|pincée|noix|noisette|poignée|cuillère|louche|dose|tranche|feuille|branche|patate|courge|betterave|orange|fleur|eau|huile)(?!\p{L})/iu.test(
    name,
  )

/** Un verbe à cette place : après un pronom, ou une forme sûre, ou une forme suivie d'un article. */
function findVerb(words: string[], index: number): { verb: string; length: number } | undefined {
  const before = (words[index - 1] ?? '').toLowerCase()
  const word = (words[index] ?? '').toLowerCase().replace(/,$/, '')
  // "moi j'en mets"
  if (/^j'(?:en|y)$/.test(word)) {
    const form = FORMS.get((words[index + 1] ?? '').toLowerCase())
    return form && { verb: `${word.slice(2)} ${form.verb}`, length: 2 }
  }
  const pronoun = /^(?:je|tu|on|nous|vous)$/.test(word) || (word === 'il' && words[index + 1] === 'faut')
  if (pronoun || /^j'/.test(word)) {
    let at = index + (word === 'il' ? 2 : 1)
    if (/^j'\p{L}/u.test(word)) {
      const form = FORMS.get(word.slice(2))
      return form && { verb: form.verb, length: 1 }
    }
    let object = ''
    while (new RegExp(`^${OBJECT}$`, 'i').test(words[at] ?? '')) object += `${words[at++]} `
    const elided = /^(l'|m'|t'|s')(\p{L}+)$/iu.exec(words[at] ?? '')
    const form = FORMS.get((elided?.[2] ?? words[at] ?? '').toLowerCase().replace(/,$/, ''))
    if (!form) return undefined
    return { verb: `${object}${elided?.[1] ?? ''}${form.verb}`, length: at - index + 1 }
  }
  // "ne pas l'écraser"
  const [, elided = ''] = /^[lms]'(\p{L}+)$/u.exec(word) ?? []
  if (FORMS.get(elided)?.verb === elided && elided) return { verb: word, length: 1 }
  const form = FORMS.get(word)
  // "après avoir retiré les oignons"
  if (!form || before === 'avoir') return undefined
  if (form.sure) return { verb: form.verb, length: 1 }
  // "les faire dorées", "puis bien fouettée"
  if (/^(?:faire|laisser)$/.test(FORMS.get(before)?.verb ?? '')) return { verb: form.verb, length: 1 }
  if (
    /ée?s?$/.test(word) &&
    /^(?:puis|et|bien)$/.test(before) &&
    /^(?:puis|et)$/.test(before === 'bien' ? (words[index - 2] ?? '') : before)
  )
    return { verb: form.verb, length: 1 }
  // "et les fait revenir"
  if (
    /^(?:les?|la)$/.test(before) &&
    /^(?:fai[st]|laisse)$/.test(word) &&
    /(?:er|ir|re)$/.test(words[index + 1] ?? '')
  )
    return { verb: form.verb, length: 1 }
  if (/^(?:les?|la|l'|des?|du|d'|une?|de|bien|au|aux|en|\d+)$/.test(before)) return undefined
  const next = (words[index + 1] ?? '').toLowerCase()
  if (NOUNS.has(word) && (/,$/.test(words[index] ?? '') || !/^(?:le|la|les|l'\p{L}+)$/u.test(next)))
    return undefined
  if (/,$/.test(words[index] ?? '')) return undefined
  // "émincé les oignons", "couvre et"
  return /^(?:les?|la|l'\p{L}+|une?|des|du|bien|jusqu'\S*)$/u.test(next)
    ? { verb: form.verb, length: 1 }
    : undefined
}

const isAction = (text: string) => {
  const words = text.replace(/¶ /g, '').split(' ')
  return words.some((_, index) => findVerb(words, index))
}

/** "tu le fais revenir" devient "le faire revenir". */
function toInfinitive(text: string): string {
  const words = text.split(' ')
  const out: string[] = []
  for (let index = 0; index < words.length; index++) {
    const found = findVerb(words, index)
    if (!found) {
      out.push(words[index] ?? '')
      continue
    }
    const comma = /,$/.test(words[index + found.length - 1] ?? '') ? ',' : ''
    out.push(found.verb + comma)
    index += found.length - 1
  }
  return out.join(' ')
}

/** Mots qui ouvrent une étape sans verbe. */
const LEAD =
  /^(?:puis|ensuite|après|enfin|d'abord|pendant ce temps|quand|dès que|une fois|dans|au four|au frigo|étape|à la fin|pour finir|pour (?:la|le|les) \p{L}+)$/iu

/** "Ne pas trop", "sans jamais" : couper avant le verbe dirait l'inverse. */
const NEGATION =
  /(?:^| )(?:ne|sans|jamais)(?: (?:pas|jamais|surtout|trop|plus|rien|bien|les?|la|y|en|se|lui|leur|\p{L}+ment))*$|^(?:surtout )?pas(?: (?:surtout|trop|plus|les?|la|\p{L}+ment))*$/iu

/** Des mots en "er", "ir" et "ez" qui ne sont pas des verbes. */
const NOT_VERBS =
  /ier$|^(?:cuiller|fer|mer|hiver|amer|cher|léger|super|burger|hamburger|cooker|ginger|dîner|déjeuner|plaisir|loisir|soir|noir|désir|élixir|kéfir|assez|chez|nez)$/i

/** Un verbe que la liste n'a pas : "Triturer la pâte". */
const isLikelyVerb = (word: string, answers?: Answers) =>
  /^\p{L}{2,}(?:er|ir|ez)$/iu.test(word) && !NOT_VERBS.test(word) && !isKnown(word, answers)

type Chunk = { chunk: string; isStep: boolean; joins: boolean }

/** Le texte, coupé aux silences et devant les verbes. */
function cut(text: string, answers?: Answers): Chunk[] {
  const words = text.split(' ')
  const chunks: Chunk[] = []
  let current: string[] = []
  let hasVerb = false
  let afterPause = true
  const close = () => {
    const chunk = tidyMark(current.join(' '))
    if (chunk) chunks.push({ chunk, isStep: hasVerb, joins: true })
    current = []
    hasVerb = false
  }
  for (let index = 0; index < words.length; index++) {
    const word = words[index] ?? ''
    if (word === '¶') {
      // Une phrase en suspens continue après le silence.
      const last = (current.at(-1) ?? '').toLowerCase()
      const isAmountOver = /^\d+$/.test(last) && new RegExp(`^${NUMBER}$`, 'i').test(words[index + 1] ?? '')
      // "Ajoutez ¶ les œufs" : le service vocal détache le premier mot d'une phrase.
      const isVerbAlone = hasVerb && current.length === 1 && !LEAD.test(words[index + 1] ?? '')
      // "l'eau ¶ doit être épaisse"
      const next = words[index + 1] ?? ''
      const isSubject =
        current.length > 0 &&
        (/^(?:doi(?:ven)?t|est|sont)$/i.test(next) || (last === 'ou' && !/^(?:non|là)$/i.test(next)))
      if (
        isAmountOver ||
        (!isVerbAlone &&
          !isSubject &&
          !NEGATION.test(current.join(' ')) &&
          !/^(?:de|du|des|d'|la|les?|et|à|au|dans|avec|pour|\d+|une?|pendant|puis|ensuite|quand|je|tu|on|vous|j'en|j'y|g|grammes|centilitres|cl)$/.test(
            last,
          ) &&
          !(isOpen(current) && !hasVerb))
      )
        close()
      afterPause = true
      continue
    }
    if (
      /^étape,?$/i.test(word) &&
      !/^(?:dernière|première|prochaine|cette|chaque)$/i.test(current.at(-1) ?? '')
    ) {
      close()
      hasVerb = true
      continue
    }
    if (
      /^(?:ingrédients?|préparation|réalisation|méthode|déroulé),?:?$/i.test(word) &&
      (afterPause || current.length <= 1)
    ) {
      current = current.filter((other) => !/^(?:les|la|liste|des)$/i.test(other))
      close()
      chunks.push({ chunk: word.replace(/\W+$/, ''), isStep: false, joins: false })
      afterPause = true
      continue
    }
    // "Cuire 10 minutes ne pas remuer"
    if (
      /^ne$/i.test(word) &&
      /^(?:pas|jamais|plus|rien|surtout)$/i.test(words[index + 1] ?? '') &&
      (hasVerb || !isOpen(current)) &&
      !/^(?:pour|de|à|et|mais|que|qui|il|elle|ils|elles|ça)$/i.test(current.at(-1) ?? '')
    ) {
      const start = /^surtout$/i.test(current.at(-1) ?? '') ? current.splice(-1) : []
      close()
      current = start
    }
    const isNegated = NEGATION.test(current.join(' '))
    // "du persil pour servir" n'est pas une étape.
    const isPurpose =
      !hasVerb && current.at(-1) === 'pour' && current.length > 1 && /^(?:servir|décorer|garnir)$/.test(word)
    const verb = isPurpose ? undefined : findVerb(words, index)
    if (
      !verb &&
      ((afterPause && current.length === 0 && chunks.length > 0) || isNegated) &&
      isLikelyVerb(word, answers)
    )
      hasVerb = true
    if (verb) {
      const before = (current.at(-1) ?? '').toLowerCase()
      const linked =
        isNegated ||
        /^(?:et|ou|est|puis|à|de|pour|sans|en|faire|laisser|bien|ensuite|après|d'abord|avant|les?|la|l'|l'ai|les|y|ne|pas|se|par|moule)$/.test(
          before,
        ) ||
        // "pour légèrement délayer"
        (/ment$/.test(before) && /^(?:pour|à|de|sans)$/.test((current.at(-2) ?? '').toLowerCase())) ||
        /^(?:faire|laisser|commencer|continuer|saler)$/.test(FORMS.get(before)?.verb ?? '')
      if (!linked && (hasVerb || !isOpen(current))) close()
      else if (
        linked &&
        !isNegated &&
        !hasVerb &&
        !isOpen(current) &&
        !/^(?:de|pour|à|sans|en|avant|par|moule|ne|pas)$/.test(before)
      ) {
        // "... d'huile et émincer" : le lien va avec le verbe.
        const link: string[] = []
        while (
          /^(?:et|est|puis|ensuite|après|d'abord|les?|la|bien|l'|commencer|par|pour|y)$/i.test(
            current.at(-1) ?? '',
          )
        )
          link.unshift(current.pop() ?? '')
        if (/^(?:pas|ne|sans)$/i.test(current.at(-1) ?? '')) current.push(...link.splice(0))
        else if (current.length > 0) close()
        current.push(...link.filter((word) => !/^(?:et|est)$/i.test(word)))
      }
      for (let count = 0; count < verb.length; count++) current.push(words[index + count] ?? '')
      index += verb.length - 1
      hasVerb = true
      afterPause = false
      continue
    }
    current.push(word)
    afterPause = false
  }
  close()
  return chunks
}

/** "Dans un saladier", "quand le lait frémit" : l'action vient ensuite. */
function isOpen(words: string[]): boolean {
  const start = words.slice(0, 3).join(' ').toLowerCase()
  return (
    LEAD.test((words[0] ?? '').toLowerCase()) ||
    /^(?:pendant ce|une fois|dès que|à la|pour finir|au bout|si (?:la|le|les) |selon (?:le|les) goût)/.test(
      `${start} `,
    )
  )
}

const tidyMark = (text: string) =>
  text
    .replace(/¶/g, ' ')
    .replace(/ +/g, ' ')
    .replace(/^[ ,:]+|[ ,:]+$/g, '')

/** Produits connus, cités dans les étapes et absents de la liste. */
function findMissing(
  steps: string[],
  names: Set<string>,
  ingredients: string[],
  answers?: Answers,
): string[] {
  const heads = new Set([...names].flatMap((name) => [name, ...name.split(' ')]))

  // "la viande" est déjà là : "250 g de bœuf haché".
  const contents = new Set(ingredients.flatMap((line) => readContents(parseIngredient(line), answers) ?? []))
  const missing = new Set<string>()
  for (const step of steps) {
    for (const [, name = ''] of step.matchAll(
      /(?:^|[ ,'])(?:les? |la |l'|du |des |de la |de l'|d')(huile d(?:'|e )\p{L}+|\p{L}+)/giu,
    )) {
      const simple = simplifyName(name)
      if (
        !simple ||
        VAGUE.test(normalize(name)) ||
        (/^viandes?$/i.test(name) && contents.has('MEAT')) ||
        (/^poissons?$/i.test(name) && contents.has('FISH')) ||
        heads.has(simple) ||
        (FORMS.has(name.toLowerCase()) && !NOUNS.has(name.toLowerCase()))
      )
        continue
      if (!isKnown(name, answers)) continue
      heads.add(simple)
      missing.add(name)
    }
  }
  return [...missing]
}
