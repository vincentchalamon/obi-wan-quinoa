import { normalize } from '../api/recipes'
import { ALLERGENS, type Allergen, DIETS, type Diet, type Ingredient } from '../api/types'

/*
 * Ce que contient un ingrédient, d'après son nom. Un produit du commerce compte pour ce que son étiquette annonce
 * souvent : céleri et blé d'un bouillon, soja du chocolat, œufs des lasagnes, sulfites du vinaigre. Dans le doute,
 * mieux vaut un allergène de trop : un "sans gluten" faux est pire qu'une recette absente.
 */

/** `MEAT` : tout ce qui vient d'un animal tué, gélatine comprise. Poissons et fruits de mer sont des allergènes. */
export type Content = Allergen | 'MEAT' | 'HONEY'

const CONTENT_WORDS: Record<Content, string> = {
  GLUTEN: `farine, blé, froment, seigle, orge, épeautre, avoine, kamut, malt, maltée, céréale, muesli, granola,
    cornflakes, pain, baguette, brioche, croissant, panettone, ciabatta, focaccia, bun, muffin, naan, pita, tortilla, wrap, fajita, toast,
    croûton, cracker, biscotte, chapelure, panure, panko, semoule, boulgour, boulghour, couscous, seitan, biscuit, boudoir, spéculoos,
    sablé, cookie, crêpe, galette, gaufre, gaufrette, petit-beurre, pain d'épices, génoise, madeleine, pâte,
    nouille, vermicelle, coquillette, linguine, penne, fusilli, farfalle, macaroni, spaghetti, spaghettoni, tagliatelle, fettuccine,
    pappardelle, rigatoni, conchiglie, orzo, fregola, udon, soba, ramen, lasagne, cannelloni, gnocchi, ravioli, raviole,
    tortellini, quenelle, brick, filo, kadaïf, gyoza, levure, bière, sauce soja, tamari, teriyaki,
    hoisin, gochujang, oignon frit, sauce huître, sauce d'huître, sauce aux huîtres, worcestershire, bouillon, kub, cube de volaille, cube de bœuf, cube de légumes, fond de veau,
    fond de volaille, fond brun, fumet, viandox, maggi, béchamel, sauce mornay, surimi, tarama,
    pomme dauphine, pomme duchesse, allumette végétale, simili carné`,
  MILK: `lait, beurre, petit-beurre, babeurre, ghee, crème, crémeux, chantilly, yaourt, yogourt, yoghourt, kéfir, skyr,
    fromage, faisselle, mascarpone, ricotta, brousse, brocciu, mozzarella, mozza, burrata, bocconcini, parmesan,
    parmigiano, reggiano, grana padano, pecorino, feta, halloumi, chèvre, crottin, brebis, gruyère, emmental, comté,
    beaufort, cantal, salers, laguiole, abondance, cheddar, mimolette, gouda, edam, manchego, raclette, reblochon, tomme,
    tome, morbier, munster, maroilles, vieux-lille, livarot, époisses, pont-l'évêque, brie, camembert, coulommiers,
    chaource, saint-nectaire, saint-marcellin, saint-félicien, mont d'or, roquefort, gorgonzola, ^bleu$, bleu d'auvergne, bleu de,
    fourme, stilton,
    fontina, provolone, scamorza, taleggio, kiri, boursin, saint-môret, st môret, philadelphia, cottage, petit-suisse,
    chocolat blanc, tartiner, nutella, pralinoise, vache qui rit, toastinette, smen, béchamel, sauce mornay, hollandaise, béarnaise, beurre blanc,
    tzatziki, pesto, brioche, croissant, naan, crêpe, gaufre, madeleine, quenelle, crème anglaise, glace, panettone,
    pomme dauphine, pomme duchesse, frangipane`,
  EGG: `œuf, ^jaune$, ^blanc$, blanc restant, blanc battu, mayonnaise, mayo, aïoli, rouille, rémoulade, hollandaise, béarnaise, meringue, crème anglaise,
    crème pâtissière, glace, panettone, boudoir, biscuit cuillère, biscuit à la cuillère, génoise, madeleine, macaron, nougat, turron,
    amaretti, frangipane, brioche, croissant, crêpe, gaufre, quenelle, lasagne, cannelloni, tagliatelle, fettuccine,
    pappardelle, ravioli, raviole, tortellini, surimi, pomme dauphine, pomme duchesse`,
  NUTS: `amande, noisette, noix, cajou, pistache, pécan, macadamia, pralin, praliné, pralinoise, tartiner, turron,
    nutella, gianduja, frangipane, massepain, macaron, amaretti, amaretto, nougat, nougatine, fruit à coque, fruit sec,
    muesli, granola, pesto`,
  PEANUT: 'cacahuète, cacahouète, arachide, satay, saté',
  SOY: `soja, soya, tofu, tempeh, edamame, miso, tamari, teriyaki, hoisin, gochujang, sauce huître, sauce d'huître,
    sauce aux huîtres, chocolat, tartiner, nutella, pralinoise, viandox, maggi, allumette végétale, simili carné`,
  SESAME: 'sésame, tahini, tahin, tahina, gomasio, houmous, hummus, halva, zaatar, dukkah, furikake',
  MUSTARD: `moutarde, curry, colombo, massalé, mayonnaise, mayo, aïoli, rémoulade, vinaigrette, cornichon, pickles,
    savora, piccalilli, wasabi`,
  CELERY: `céleri, bouillon, kub, cube de volaille, cube de bœuf, cube de légumes, fond de veau, fond de volaille, fond brun, fumet, viandox, maggi, mirepoix, ketchup`,
  SULPHITES: `vin, vinaigre, vinaigrette, balsamique, cidre, champagne, crémant, prosecco, porto, madère, marsala, pineau,
    vermouth, martini, muscat, xérès, moutarde, worcestershire, savora, cornichon, pickles, câpre, tomate séchée,
    coco râpée, abricot sec, raisin blond, fruit sec, fruit confit, orange confite, cerise confite,
    crevette, gambas, langoustine`,
  FISH: `poisson, saumon, thon, cabillaud, morue, églefin, haddock, colin, merlu, merlan, lieu noir, lieu jaune,
    dos de lieu, filet de lieu, truite, sardine, maquereau, hareng, anchois, anchoïade, tapenade, dorade, daurade, bar,
    sole, limande, plie, lotte, raie, rouget, turbot, flétan, espadon, mérou, perche, sandre, brochet, carpe, anguille,
    bonite, dashi, nuoc-mam, nuoc mam, nam pla, worcestershire, surimi, tarama, lump`,
  CRUSTACEANS: `crevette, gambas, crabe, tourteau, homard, langouste, langoustine, écrevisse, scampi, surimi, bisque,
    pâte de curry`,
  MOLLUSCS: `moules, huître, palourde, coques, bulot, bigorneau, praire, calamar, calmar, encornet, poulpe, seiche, chipiron,
    saint-jacques, st jacques, st-jacques, pétoncle, escargot`,
  LUPIN: 'lupin',
  MEAT: `viande, poulet, poule, coq, coquelet, poussin, dinde, dindonneau, chapon, pintade, caille, volaille, canard, canette, magret,
    oie, foie, gésier, pigeon, lapin, lièvre, sanglier, chevreuil, biche, cerf, gibier, bœuf, steak, rumsteck, rumsteak,
    rosbif, entrecôte, bavette, onglet, paleron, gîte, plat de côte, macreuse, tournedos, bourguignon, veau, osso, escalope, paupiette,
    blanquette, porc, cochon, échine, filet mignon, agneau, mouton, gigot, merguez, jambon, lard, lardon, bacon,
    poitrine fumée, pancetta, guanciale, coppa, speck, prosciutto, bresaola, salami, saucisse, saucisson, chipolata,
    chorizo, nduja, mortadelle, boudin, andouille, andouillette, rillettes, terrine, moelle, saindoux, gélatine,
    chamallow, marshmallow, guimauve, viandox`,
  HONEY: "miel, pain d'épices, nougat, turron",
}

/** Aucun des 14 allergènes, et rien d'animal. */
const PLAIN_WORDS = `eau, glaçon, sel, poivre, sucre, cassonade, vergeoise, muscovado, rapadura, sirop, mélasse, caramel,
  stévia, huile, margarine, riz, quinoa, millet, sarrasin, polenta, amarante, sorgho, maïs, maïzena, fécule, amidon,
  tapioca, manioc, arrow-root, lentille, pois, haricot, flageolet, coco, fève, mogette, aquafaba,
  cacao, café, espresso, thé, matcha, rooibos, tisane, vanille, cannelle, muscade, girofle, cardamome, cumin, carvi,
  curcuma, gingembre, galanga, paprika, safran, piment, tabasco, sriracha, harissa, sambal, ras el hanout, ras el-hanout, badiane, anis, anis étoilé, réglisse,
  genièvre, sumac, tandoori, garam masala, massala, fenugrec, nigelle, épice, quatre-épices, cinq-épices, baie, chimichurri,
  herbe, basilic, persil, coriandre, menthe, ciboulette, cerfeuil, estragon, aneth, thym, serpolet, romarin, laurier, sauge,
  origan, marjolaine, sarriette, citronnelle, verveine, lavande, oseille, livèche, mélisse, bouquet garni,
  ail, oignon, échalote, cébette, ciboule, cive, poireau, carotte, navet, panais, rutabaga, radis, betterave, raifort,
  topinambour, salsifis, crosne, patate, pomme de terre, igname, courge, courgette, butternut, potimarron, potiron,
  citrouille, pâtisson, concombre, aubergine, poivron, tomate, chou, brocoli, romanesco, kale, épinard, pousse, blette,
  bette, cardon, fenouil, artichaut, asperge, endive, chicorée, laitue, salade, mesclun, mâche, roquette, cresson, batavia,
  scarole, frisée, sucrine, romaine, iceberg, radicchio, trévise, pissenlit, avocat, olive, champignon, cèpe, girolle,
  chanterelle, morille, pleurote, shiitaké, truffe, bolet, trompette de la mort, légume, jardinière, julienne, petit pois,
  pois gourmand, gombo, algue, nori, wakamé, kombu, spiruline, graine, tournesol, lin, chia, pavot, chanvre, pignon,
  fruit, pomme, poire, coing, pêche, nectarine, brugnon, kaki, abricot, prune, pruneau, mirabelle, quetsche, cerise, griotte, raisin,
  fraise, framboise, mûre, myrtille, groseille, cassis, cranberry, cranberries, canneberge, goji, airelle, banane, ananas, mangue,
  papaye, kiwi, litchi, grenade, figue, datte, melon, pastèque, rhubarbe, physalis, maracuja, passion, orange, clémentine,
  mandarine, citron, lime, combava, yuzu, pamplemousse, pomelo, bergamote, kumquat, zeste, marron, châtaigne, compote,
  confiture, gelée, coulis, fleur d'oranger, eau de rose, bicarbonate, tartre, agar-agar, agar, pectine, gomme de guar,
  gomme xanthane, psyllium, colorant, rhum, cognac, armagnac, calvados, kirsch, cointreau, grand marnier, curaçao, vodka,
  gin, whisky, tequila, triple sec, limoncello, grappa, saké, mirin, pastis, limonade, tonic, ginger ale, malibu, sorbet, frite`

/**
 * Le premier mot trompe : "lait de coco", "farine de riz", "noix de muscade". La suite compte : "lait de soja" contient
 * du soja.
 */
const EXCEPTIONS: Partial<Record<Content, RegExp>> = {
  GLUTEN:
    /\b(farine|semoule|pates?|nouilles?|vermicelles?|galettes?)(?= (de |d'|a )(riz|mais|sarrasin|pois chiches?|lentilles|coco|chataignes?|soja|lupin|quinoa|millet|manioc|tapioca|souchet|patate douce|curry|tomates?|sesame|tamarin|piments?|amandes?|pistaches?|noisettes?|cacahuetes?|dattes?|fruits?|vanille|cacao|miso|tartiner)\b)|\blevures?(?= (de boulang|boulang|fraiche|seche))|\bsucre semoule|\bvermicelles?(?= (de|en) (couleur|sucre|chocolat))|.*\bsans gluten\b.*/g,
  MILK: /\b(lait|creme|beurre|fromages?|yaourts?(?! (au )?(coco|riz|cacao|noisettes?|amandes?|marrons?|chataignes?|cassis)\b))(?= (([a-z]+ )?(vegeta(l|ux|le|les)|vegan)|(de |d'|a base de |au )?(coco|soja|riz|cajou|cacahuetes?|cacao|noisettes?|sesame|amandes?|avoine|epeautre|marrons?|chataignes?|cassis|tartre|balsamique))\b)|\b(sucre|marrons?|the|cafe) glaces?\b|\bglace(?= pilee)/g,
  EGG: /\b(sucre|marrons?|the|cafe) glaces?\b|\bglace(?= pilee)/g,
  NUTS: /\bnoix(?= (de |d')?(coco|muscade|saint-jacques|st[- ]jacques|beurre|veau|porc|jambon)\b)/g,
}

/** "farine (sans gluten si besoin)", "lait végétal ou de vache" : le produit ordinaire reste possible. */
const ALTERNATIVE = /\b(ou|si|selon)\b|\bpour les (intolerant|allergique|coeliaque)|\/|\.\.\.|…/

/** "beurre, pour le moule" : l'usage n'est pas un ingrédient. */
const PURPOSE = /\bpour [^,()]*/g

/** Jamais dans un produit végétarien. */
const KILLED: Content[] = ['MEAT', 'FISH', 'CRUSTACEANS', 'MOLLUSCS']
const VEGETARIAN = /\b(vegeta(l|le|ux|les)|vegetarien(ne)?s?|vegan)\b/
const isVegetarian = (text: string) => VEGETARIAN.test(text) && !ALTERNATIVE.test(text)

/** Un mélange dont le nom ne dit pas la composition. Ceux que la table connaît sont exclus. */
const MIXED =
  /\b(sauces?(?! (soja|tomates?|sriracha|teriyaki|hoisin|(d'|aux )?huitres?|worcestershire|nuoc|mornay|bechamel|hollandaise|bearnaise|piment|tabasco)\b)|melanges?(?! (de |d')([345] baies|champignons?|herbes?|epices?|salades?|jeunes|legumes|fruits|noix|graines)\b)|preparations?|farces?|garnitures?|marinades?|assaisonnements?|soupes?|veloutes?|kit|mix|aide culinaire|nappage|glacage|topping|boulettes?|nuggets?|beignets?|samoss?as?|nems?|pizzas?|quiches?|tartes?|gratins?|burgers?|bonbons?|chips|gateaux?|cakes?|flans?|crumbles?|souffles?|feuilletes?|mousses?|hachis|poelees?)\b/

/** Leur recette traditionnelle utilise de la présure animale. */
const RENNET =
  list(`parmesan, parmigiano, reggiano, grana padano, pecorino, pesto, roquefort, gorgonzola, ^bleu$, bleu d'auvergne, bleu de, fourme,
  reblochon, vieux-lille, comté, gruyère, beaufort, abondance, cantal, salers, laguiole, morbier, munster, maroilles,
  livarot, époisses, pont-l'évêque, saint-nectaire, tomme, raclette, mont d'or, brie, camembert, coulommiers, chaource,
  manchego, fontina, taleggio, provolone`)

/** Un parfum ne dit pas ce qu'est le produit : "glace au café", "chips à l'oignon". */
const FLAVOR = /\b((sans|aux?|a la) |a l')[a-z]+/g

/** Sans accents, chaque mot au singulier ou au pluriel. */
function list(words: string): RegExp {
  const patterns = normalize(words)
    .split(/,\s+/)
    .map((word) => word.replace(/([a-z])(?=[ -]|\$?$)/g, '$1[sx]?'))
  return new RegExp(`\\b(${patterns.join('|')})\\b`)
}

const CONTAINS = Object.entries(CONTENT_WORDS).map(([content, words]): [Content, RegExp] => [
  content as Content,
  list(words),
])
const PLAIN = list(PLAIN_WORDS)

/** Mots des produits connus, pour proposer une orthographe. */
export const VOCABULARY = [
  ...new Set([PLAIN_WORDS, ...Object.values(CONTENT_WORDS)].join().match(/\p{L}{4,}/gu)),
]

const describe = ({ name, precision }: Ingredient) => normalize(`${name} ${precision ?? ''}`)

/** Ce que l'utilisateur a dit des produits inconnus, par nom normalisé. */
export type Answers = Record<string, Content[]>

/** Rien si le produit est inconnu : l'application ne devine pas. */
export function readContents(ingredient: Ingredient, answers: Answers = {}): Content[] | undefined {
  return guessContents(ingredient) ?? answers[normalize(ingredient.name)]
}

function guessContents(ingredient: Ingredient): Content[] | undefined {
  const name = normalize(ingredient.name).replace(PURPOSE, '')
  if (MIXED.test(name)) return undefined
  if (!PLAIN.test(name.replace(FLAVOR, '')) && !CONTAINS.some(([, words]) => words.test(name)))
    return undefined
  const described = describe(ingredient)
  const text = described.replace(PURPOSE, '')
  const isSure = !ALTERNATIVE.test(described)
  const contents = CONTAINS.filter(([content, words]) =>
    words.test(isSure ? text.replace(EXCEPTIONS[content] ?? '', '') : text),
  ).map(([content]) => content)
  if (!isVegetarian(text) || !contents.some((content) => KILLED.includes(content))) return contents
  // "steak végétal" : pas de viande, mais peut-être du soja ou du blé, que le nom ne dit pas.
  const others = contents.filter((content) => !KILLED.includes(content))
  return others.length > 0 ? others : undefined
}

export type Reading = { allergens: Allergen[]; diets: Diet[]; unknown: string[] }

/** Un seul produit inconnu, et aucun régime n'est annoncé. "Pauvre en graisses" ne se déduit pas. */
export function readRecipe(ingredients: Ingredient[], answers?: Answers): Reading {
  const products = ingredients.map((ingredient) => ({
    name: ingredient.name,
    text: describe(ingredient),
    contents: readContents(ingredient, answers),
  }))
  const unknown = [...new Set(products.filter(({ contents }) => !contents).map(({ name }) => name))]
  const contains = (...searched: Content[]) =>
    products.some(({ contents }) => contents?.some((content) => searched.includes(content)))

  const vegetarian =
    !contains(...KILLED) && !products.some(({ text }) => RENNET.test(text) && !isVegetarian(text))
  const applies: Record<Diet, boolean> = {
    VEGETARIAN: vegetarian,
    VEGAN: vegetarian && !contains('MILK', 'EGG', 'HONEY'),
    GLUTEN_FREE: !contains('GLUTEN'),
    LACTOSE_FREE: products.every(
      ({ text, contents }) =>
        !contents?.includes('MILK') || (text.includes('sans lactose') && !ALTERNATIVE.test(text)),
    ),
    LOW_FAT: false,
  }
  return {
    allergens: ALLERGENS.filter((allergen) => contains(allergen)),
    diets: unknown.length > 0 ? [] : DIETS.filter((diet) => applies[diet]),
    unknown,
  }
}
