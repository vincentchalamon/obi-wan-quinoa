import { expect, test } from 'vitest'
import { mentionsQuantity, readStep, splitSteps, tidy } from './steps'

test.each([
  ['Cuire 25 min.', 'PT25M'],
  ['Cuire 25min.', 'PT25M'],
  ['Cuire 20 à 25 minutes.', 'PT20M'],
  ['Cuire 1 h 30.', 'PT1H30M'],
  ['Cuire 1h30 à 180 °C.', 'PT1H30M'],
  ['Cuire 1 h à 180 °C.', 'PT1H'],
  ['Cuire 1 heure et demie.', 'PT1H30M'],
  ['Cuire 90 minutes.', 'PT1H30M'],
  ['Mixer 30 secondes.', 'PT30S'],
  ['Mixer 30 s.', 'PT30S'],
  ["Laisser reposer une demi-heure, à l'abri.", 'PT30M'],
  ["Laisser reposer un quart d'heure.", 'PT15M'],
  ['Laisser reposer une heure.', 'PT1H'],
  ['Préchauffer le four à 180 °C.', undefined],
  ['Couper en 4 morceaux.', undefined],
  ['Ajouter 3 sachets de sucre et 2 mandarines.', undefined],
])('"%s" : minuteur %s', (text, duration) => {
  expect(readStep(text).duration).toBe(duration)
})

test.each([
  ['préchauffer le four à 180°C', 'Préchauffer le four à 180 °C.'],
  ['Préchauffer le four à 180° (th. 6).', 'Préchauffer le four à 180 °C.'],
  ['Préchauffer le four th. 6 (180 °C).', 'Préchauffer le four 180 °C.'],
  ['Préchauffer le four, thermostat 7.', 'Préchauffer le four, 210 °C.'],
  ['Préchauffer le four à 180 degrés.', 'Préchauffer le four à 180 °C.'],
  ['Four à 400 degrés Fahrenheit.', 'Four à 200 °C.'],
  ['Four à 350°F.', 'Four à 180 °C.'],
  ['Étape 2 : mélanger', 'Mélanger.'],
  ['2. Mélanger…', 'Mélanger...'],
  ['2 œufs suffisent.', '2 œufs suffisent.'],
  ['Ajouter l’« huile »', 'Ajouter l\'"huile".'],
])('"%s" devient "%s"', (text, expected) => {
  expect(tidy(text)).toBe(expected)
})

test('un paragraphe se découpe entre deux phrases, avec une seule durée par étape', () => {
  expect(
    splitSteps(['Faire revenir les oignons 5 min. Ajouter le riz. Mouiller, puis cuire 18 min. Servir.']),
  ).toEqual(['Faire revenir les oignons 5 min. Ajouter le riz.', 'Mouiller, puis cuire 18 min. Servir.'])
})

test('une étape courte reste entière, une longue se découpe', () => {
  const sentence = 'Mélanger doucement la farine et le sucre dans un grand saladier.'
  expect(splitSteps([`${sentence} ${sentence}`])).toHaveLength(1)
  expect(splitSteps([`${sentence} ${sentence} ${sentence}`])).toHaveLength(2)
})

test('une ligne sans mot est ignorée', () => {
  expect(splitSteps(['1.\nMélanger.\n\n-'])).toEqual(['Mélanger.'])
})

test.each([
  ['Ajouter 200 g de sucre.', true],
  ["Ajouter 2 cuillères à soupe d'huile.", true],
  ['Verser 20cl de lait.', true],
  ['Cuire 25 min à 180 °C.', false],
  ['Former 12 galettes.', false],
])('quantité écrite dans une étape : %s', (text, expected) => {
  expect(mentionsQuantity(text)).toBe(expected)
})
