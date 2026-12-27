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
    /^(sel|poivre|fleur de sel|huiles?|vinaigre|moutarde|sauce soja|bouillon|epices|curry|cumin|curcuma|paprika|muscade|safran|piment|coriandre moulue|gingembre moulu|origan|thym|laurier|herbes de provence)\b/,
  ],
  [
    'SWEET',
    /^(farine|fecule|sucre|cassonade|levure|bicarbonate|extrait|gousses? de vanille|vanille|cannelle)\b/,
  ],
  ['FROZEN', /\b(surgelee?s?|edamames?|petits pois|glaces?|sorbets?)\b/],
  ['FRESH', /\b(pates? (brisee|sablee|feuilletee|a pizza)|allumettes vegetales)\b/],
  [
    'DRINKS',
    /\b(vin|champagne|cidre|bieres?|calvados|rhum|jus d'|limonade|soda|eau (gazeuse|petillante|minerale)|sirop de)\b/,
  ],
  ['BAKERY', /\b(pain|baguettes?|brioches?|croissants?)\b/],
  [
    'SWEET',
    /\b(cacao|chocolat|pralin|amandes?|noisettes?|noix de coco|confiture|miel|sirop|sucre|biscuits?|cafe|the)\b/,
  ],
  [
    'SAVORY',
    /\b(coco|cacahuetes?|noix|cajou|pistaches?|pignons?|graines?|sesame|tahini|chapelure|riz|pates?|nouilles?|vermicelles?|coquillettes?|linguines?|pennes?|spaghettis?|tagliatelles?|lasagnes?|gnocchis?|semoule|boulgour|quinoa|orge|avoine|lentilles?|pois (chiches?|casses)|haricots? (rouges?|blancs?|noirs?)|mais|(emince|proteine)s? de soja|sauce|tomates? (concassee|sechee|pelee)s?|puree de (tomates?|citrouille)|ananas en tranches)\b/,
  ],
  ['MEAT', /\b(jambon|lardons?|guanciale|chorizo|viande|boeuf|poulet|saumon|poissons?|crevettes?|thon)\b/],
  [
    'FRESH',
    /\b(lait|beurre|margarine|creme|yaourts?|skyr|fromages?|feta|mozzarella|parmesan|pecorino|gruyere|emmental|comte|cheddar|roquefort|reblochon|ricotta|mascarpone|chevre|vieux-lille|oeufs?|tofu|tempeh)\b/,
  ],
  [
    'PRODUCE',
    /\b(abricots?|ail|ananas|aneth|artichauts?|asperges?|aubergines?|avocats?|bananes?|basilic|betteraves?|blettes?|brocolis?|carottes?|celeri|cerises?|champignons?|choux?|ciboulette|citrons?|clementines?|concombres?|coriandre|courges?|courgettes?|cresson|echalotes?|endives?|epinards?|estragon|fenouil|feves|figues?|fraises?|framboises?|gingembre|groseilles?|haricots? verts?|herbes|kiwis?|laitue|mache|mandarines?|mangues?|melons?|menthe|myrtilles?|navets?|oignons?|oranges?|patates?|peches?|persil|poireaux?|poires?|poivrons?|pommes?|potimarrons?|pousses|prunes?|radis|raisins?|rhubarbe|romarin|roquette|salades?|tomates?)\b/,
  ],
]

/** `precision` : "surgelées" change de rayon, "fraîches ou surgelées" non. */
export function findAisle(name: string, precision = ''): Aisle {
  const text = normalize(name)
  if (/^surgele/.test(normalize(precision))) return 'FROZEN'
  return RULES.find(([, words]) => words.test(text))?.[0] ?? 'OTHER'
}
