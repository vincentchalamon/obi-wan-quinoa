import { normalize } from '../api/recipes'

/** Dans l'ordre d'affichage. */
export const AISLES = ['PRODUCE', 'FRESH', 'GROCERY', 'FROZEN', 'OTHER', 'CUPBOARD'] as const
export type Aisle = (typeof AISLES)[number]

export const AISLE_LABELS: Record<Aisle, string> = {
  PRODUCE: 'Fruits et légumes',
  FRESH: 'Frais',
  GROCERY: 'Épicerie',
  FROZEN: 'Surgelés',
  OTHER: 'Autres',
  CUPBOARD: 'Déjà chez vous ?',
}

/** La première règle qui reconnaît le nom l'emporte : "lait de coco" est de l'épicerie, "lait" est au frais. */
const RULES: [Aisle, RegExp][] = [
  // Ce qui se garde longtemps et s'utilise par petites quantités : souvent déjà dans le placard.
  [
    'CUPBOARD',
    /^(sel|poivre|fleur de sel|huiles?|vinaigre|moutarde|sauce soja|bouillon|farine|fecule|sucre|cassonade|levure|bicarbonate|extrait|gousses? de vanille|vanille|epices|curry|cumin|curcuma|paprika|cannelle|muscade|safran|piment|coriandre moulue|gingembre moulu|origan|thym|laurier|herbes de provence)\b/,
  ],
  ['FROZEN', /\b(surgelee?s?|edamames?|petits pois|glaces?|sorbets?)\b/],
  ['FRESH', /\bpates? (brisee|sablee|feuilletee|a pizza)\b/],
  [
    'GROCERY',
    /\b(coco|cacahuetes?|cacao|chocolat|pralin|amandes?|noisettes?|noix|cajou|pistaches?|pignons?|graines?|sesame|tahini|confiture|miel|sirop|sucre|biscuits?|pain|chapelure|cafe|the|riz|pates?|nouilles?|vermicelles?|coquillettes?|linguines?|pennes?|spaghettis?|tagliatelles?|lasagnes?|gnocchis?|semoule|boulgour|quinoa|orge|avoine|lentilles?|pois (chiches?|casses)|haricots? (rouges?|blancs?|noirs?)|mais|(emince|proteine)s? de soja|sauce|sauce tomate|tomates? (concassee|sechee|pelee)s?|puree de (tomates?|citrouille)|ananas en tranches|jus d'|vin|biere|calvados|rhum)\b/,
  ],
  [
    'FRESH',
    /\b(lait|beurre|margarine|creme|yaourts?|skyr|fromages?|feta|mozzarella|parmesan|pecorino|gruyere|emmental|comte|cheddar|roquefort|reblochon|ricotta|mascarpone|chevre|vieux-lille|oeufs?|tofu|tempeh|allumettes vegetales|jambon|lardons?|guanciale|chorizo|viande|boeuf|poulet|saumon|poissons?)\b/,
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
