import { writeFileSync } from 'node:fs'
import { AutoTokenizer, SiglipTextModel } from '@huggingface/transformers'

/*
 * Écrit `vectors.json`, à relancer après un ajout ici et dans `foods.ts` (voir README.md). Télécharge 600 Mo.
 * npm install --no-save @huggingface/transformers && node src/fridge/build-vectors.mjs
 */

/** Ce qu'on demande au modèle de reconnaître, en anglais : il le comprend mieux. */
const NAMES = {
  tomate: 'tomato',
  'tomates cerises': 'cherry tomatoes',
  carotte: 'carrots',
  poivron: 'bell pepper',
  œufs: 'eggs',
  courgette: 'zucchini',
  aubergine: 'eggplant',
  concombre: 'cucumber',
  oignon: 'yellow onion',
  'oignon rouge': 'red onion',
  échalote: 'shallot',
  ail: 'garlic',
  'pommes de terre': 'potatoes',
  'patate douce': 'sweet potato',
  salade: 'lettuce',
  épinards: 'spinach leaves',
  brocoli: 'broccoli',
  'chou-fleur': 'cauliflower',
  'chou romanesco': 'romanesco',
  'chou vert': 'green cabbage',
  'chou rouge': 'red cabbage',
  'choux de Bruxelles': 'brussels sprouts',
  champignons: 'mushrooms',
  poireau: 'leek',
  'haricots verts': 'green beans',
  'petits pois': 'green peas',
  fenouil: 'fennel bulb',
  céleri: 'celery',
  radis: 'radishes',
  betterave: 'beetroot',
  endives: 'belgian endive',
  blettes: 'swiss chard',
  citrouille: 'pumpkin',
  'courge butternut': 'butternut squash',
  potimarron: 'red kuri squash',
  avocat: 'avocado',
  asperges: 'asparagus',
  artichaut: 'artichoke',
  navet: 'turnip',
  panais: 'parsnip',
  maïs: 'corn on the cob',
  citron: 'lemon',
  'citron vert': 'lime',
  orange: 'orange',
  mandarines: 'mandarins',
  pamplemousse: 'grapefruit',
  pomme: 'apple',
  poire: 'pear',
  pêche: 'peach',
  nectarine: 'nectarine',
  abricots: 'apricots',
  prunes: 'plums',
  cerises: 'cherries',
  bananes: 'bananas',
  fraises: 'strawberries',
  framboises: 'raspberries',
  myrtilles: 'blueberries',
  kiwi: 'kiwi',
  ananas: 'pineapple',
  mangue: 'mango',
  papaye: 'papaya',
  melon: 'melon',
  pastèque: 'watermelon',
  grenade: 'pomegranate',
  'fruit de la passion': 'passion fruit',
  raisin: 'grapes',
  figues: 'figs',
  gingembre: 'ginger root',
  persil: 'parsley',
  basilic: 'basil',
  menthe: 'mint',
  coriandre: 'coriander',
  ciboulette: 'chives',
  lait: 'a carton of milk',
  "lait d'avoine": 'a carton of oat milk',
  'lait de soja': 'a carton of soy milk',
  'jus de fruits': 'a carton of fruit juice',
  yaourt: 'yogurt',
  crème: 'cream',
  margarine: 'margarine',
  beurre: 'butter',
  fromage: 'cheese',
  feta: 'feta cheese',
  mozzarella: 'mozzarella',
  ricotta: 'ricotta',
  'fromage râpé': 'grated cheese',
  tofu: 'tofu',
  pain: 'bread',
  pâtes: 'pasta',
  riz: 'rice',
  lentilles: 'lentils',
  'pois chiches': 'chickpeas',
  'haricots rouges': 'red kidney beans',
  quinoa: 'quinoa',
  'semoule ou boulgour': 'couscous',
  farine: 'flour',
  sucre: 'sugar',
  miel: 'honey',
  "sirop d'érable": 'maple syrup',
  confiture: 'jam',
  compote: 'a jar of applesauce',
  chocolat: 'chocolate bar',
  'noix ou noisettes': 'nuts',
  amandes: 'almonds',
  moutarde: 'a jar of mustard',
  ketchup: 'a bottle of ketchup',
  mayonnaise: 'mayonnaise',
  'sauce soja': 'a bottle of soy sauce',
  'sauce barbecue': 'barbecue sauce',
  miso: 'miso paste',
  "huile d'olive": 'olive oil',
  vinaigre: 'vinegar',
  'sauce ou pulpe de tomate': 'tomato sauce',
  'gingembre mariné': 'pickled ginger',
  bière: 'a bottle of beer',
  vin: 'a bottle of wine',
  conserve: 'canned food',
  'reste dans une boîte': 'leftovers in a plastic container',
}

const MODEL = 'onnx-community/siglip2-base-patch16-224-ONNX'
const options = { revision: 'dedd1e35000301332db9d8d769b3c0f9d5af72ad', dtype: 'fp16' }
const tokenizer = await AutoTokenizer.from_pretrained(MODEL, options)
const model = await SiglipTextModel.from_pretrained(MODEL, options)

async function describe(text) {
  const inputs = tokenizer([text], { padding: 'max_length', truncation: true, max_length: 64 })
  const values = [...(await model(inputs)).pooler_output.data]
  const length = Math.hypot(...values)
  return values.map((value) => value / length)
}

const vectors = {}
for (const [name, english] of Object.entries(NAMES)) {
  const [sentence, word] = [await describe(`this is a photo of ${english}.`), await describe(english)]
  const sum = sentence.map((value, index) => value + word[index])
  const highest = Math.max(...sum.map(Math.abs))
  // Sur 8 bits, un produit sur six change de réponse.
  const integers = Int16Array.from(sum, (value) => Math.round((value * 32767) / highest))
  vectors[name] = Buffer.from(integers.buffer).toString('base64')
}
writeFileSync(new URL('vectors.json', import.meta.url), `${JSON.stringify(vectors, null, 2)}\n`)
