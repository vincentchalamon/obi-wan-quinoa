import { normalize } from '../api/recipes'

/** Les rayons d'un supermarché, dans l'ordre d'affichage : le surgelé en dernier, pour qu'il reste froid. */
export const AISLES = [
  'PRODUCE',
  'MEAT',
  'FRESH',
  'SAVORY',
  'SWEET',
  'BAKERY',
  'DRINKS',
  'OTHER',
  'FROZEN',
] as const
export type Aisle = (typeof AISLES)[number]

export const AISLE_LABELS: Record<Aisle, string> = {
  PRODUCE: 'Fruits et légumes',
  MEAT: 'Viandes et poissons',
  FRESH: 'Frais',
  SAVORY: 'Épicerie salée',
  SWEET: 'Épicerie sucrée',
  BAKERY: 'Pains et pâtisseries',
  DRINKS: 'Boissons',
  OTHER: 'Autres',
  FROZEN: 'Surgelés',
}

/** La première règle qui reconnaît le nom l'emporte : "lait de coco" est de l'épicerie, "lait" est au frais. */
const RULES: [Aisle, RegExp][] = [
  // Reconnus à leur premier mot : "vinaigre de vin" n'est pas une boisson, ni "bouillon de poulet" une viande.
  [
    'SAVORY',
    /^(sel|gros sel|poivre|fleur de sel|huiles?|vinaigre|moutarde|sauce soja|bouillon|epices|(quatre|cinq|4|5)[- ]epices|ras el[- ]hanout|garam masala|badiane|anis|cardamome|clous? de girofle|girofle|curry|cumin|curcuma|paprika|muscade|noix de muscade|safran|piment|coriandre moulue|gingembre moulu|origan|thym|laurier|herbes de provence)\b/,
  ],
  [
    'SWEET',
    /^(farine|fecule|maizena|caramel|lait en poudre|sucre|cassonade|vergeoise|levure|bicarbonate|agar|gelatine|extrait|gousses? de vanille|vanille|cannelle|batons? de cannelle)\b/,
  ],
  ['FROZEN', /\b(surgelee?s?|edamames?|petits pois|glaces?|sorbets?)\b/],
  [
    'FRESH',
    /\b(pates? (brisee|sablee|feuilletee|a pizza|filo)|brick|filo|feuilles a gyozas?|allumettes vegetales)\b/,
  ],
  [
    'DRINKS',
    /\b(vin|champagne|cremant|porto|madere|marsala|cidre|bieres?|calvados|rhum|cognac|armagnac|kirsch|amaretto|grappa|liqueur|eau-de-vie|sake|mirin|jus d'|jus de pommes?|limonade|soda|eau (gazeuse|petillante|minerale)|sirop de)\b/,
  ],
  ['BAKERY', /\b(pains?|baguettes?|brioches?|croissants?|toasts?)\b/],
  [
    'SWEET',
    /\b(cacao|chocolat|pralin|amandes?|noisettes?|noix de coco|confiture|miel|sirop|sucre|biscuits?|boudoirs?|speculoos|meringues?|fleur d'oranger|cafe|the)\b/,
  ],
  [
    'SAVORY',
    /\b(coco|cacahuetes?|noix|cajou|pistaches?|pignons?|graines?|sesame|tahini|gomasio|zaatar|miso|gochujang|nuoc[- ]mam|harissa|tabasco|mayonnaise|ketchup|cornichons?|capres?|olives?|marrons?|chataignes?|(raisins?|abricots?|fruits?) secs?|pruneaux?|dattes?|biscottes?|croutons?|chapelure|riz|pates?|nouilles?|vermicelles?|coquillettes?|linguines?|pennes?|spaghettis?|macaronis?|fusillis?|farfalles?|cannellonis?|tagliatelles?|lasagnes?|gnocchis?|semoule|couscous|boulgour|quinoa|orge|avoine|lentilles?|pois (chiches?|casses)|haricots? (rouges?|blancs?|noirs?)|mais|(emince|proteine)s? de soja|sauce|tomates? (concassee|sechee|pelee)s?|(puree|concentre) de (tomates?|citrouille)|ananas en tranches)\b/,
  ],
  [
    'MEAT',
    /\b(jambon|lardons?|bacon|poitrine|guanciale|chorizo|saucisses?|merguez|chair a saucisse|viande|boeuf|veau|porc|agneau|steaks?|rosbif|poulet|poule|chapon|pintade|dinde|canard|canette|foie|volaille|saumon|brochet|thon|truite|cabillaud|merlu|colin|lieu|daurade|anchois|poissons?|crevettes?|langoustines?|moules|saint-jacques|encornets?|calamars?)\b/,
  ],
  [
    'FRESH',
    /\b(lait|beurre|margarine|creme|yaourts?|skyr|fromages?|feta|mozzarella|parmesan|pecorino|gruyere|emmental|comte|cheddar|roquefort|reblochon|ricotta|mascarpone|chevre|vieux-lille|brie|camembert|burrata|raclette|oeufs?|tofu|tempeh)\b/,
  ],
  [
    'PRODUCE',
    /\b(abricots?|ail|ananas|aneth|artichauts?|asperges?|aubergines?|avocats?|bananes?|basilic|betteraves?|blettes?|brocolis?|carottes?|celeri|cerises?|champignons?|morilles?|cepes?|girolles?|choux?|ciboulette|citrons?|citronnelle|clementines?|concombres?|coriandre|courges?|courgettes?|cresson|echalotes?|endives?|epinards?|estragon|fenouil|feves|figues?|fraises?|framboises?|gingembre|grenades?|groseilles?|haricots? verts?|herbes|bouquet garni|kakis?|kiwis?|laitue|mache|mandarines?|mangues?|melons?|menthe|myrtilles?|navets?|oignons?|oranges?|pamplemousses?|panais|patates?|peches?|persil|poireaux?|poires?|poivrons?|pommes?|potimarrons?|potirons?|pousses|prunes?|radis|raisins?|rhubarbe|romarins?|roquette|rutabagas?|salades?|sauge|tomates?)\b/,
  ],
]

/** `precision` : "surgelées" change de rayon, "fraîches ou surgelées" non. */
export function findAisle(name: string, precision = ''): Aisle {
  const text = normalize(name)
  if (/^surgele/.test(normalize(precision))) return 'FROZEN'
  return RULES.find(([, words]) => words.test(text))?.[0] ?? 'OTHER'
}
