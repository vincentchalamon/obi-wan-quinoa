import { expect, test } from 'vitest'
import { joinSteps, mentionsQuantity, readStep, splitSteps, tidy } from './steps'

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
  ['Laisser reposer une heure et demie.', 'PT1H30M'],
  ['Laisser reposer une heure trente.', 'PT1H30M'],
  ['Laisser reposer 2 heures et quart.', 'PT2H15M'],
  ['Laisser reposer 1h1/2.', 'PT1H30M'],
  ['Laisser reposer 1 1/2 heure.', 'PT1H30M'],
  ["Laisser reposer trois quarts d'heure.", 'PT45M'],
  ['Cuire dix minutes.', 'PT10M'],
  ["Ajouter l'aneth 5 minutes avant la fin.", 'PT5M'],
  ['Cuire 1 min 30.', 'PT1M30S'],
  ['Cuire 1 min 30 au micro-ondes (750 W).', 'PT1M30S'],
  ['Cuire 1min 30s, puis servir.', 'PT1M30S'],
  ['Cuire 5 min 180 °C.', 'PT5M'],
  ['Griller 5 min par face (10 min).', 'PT10M'],
  ['Préchauffer le four à 180 °C.', undefined],
  ['Couper en 4 morceaux.', undefined],
  ['Ajouter 3 sachets de sucre et 2 mandarines.', undefined],
])('"%s" : minuteur %s', (text, duration) => {
  expect(readStep(text).duration).toBe(duration)
})

test.each([
  ['Saler et poivrer,', 'Saler et poivrer.'],
  ['préchauffer le four à 180°C', 'Préchauffer le four à 180 °C.'],
  ['Préchauffer le four à 180° (th. 6).', 'Préchauffer le four à 180 °C.'],
  ['Préchauffer le four th. 6 (180 °C).', 'Préchauffer le four 180 °C.'],
  ['Préchauffez le four à 180 °C (therm. 6).', 'Préchauffez le four à 180 °C.'],
  ['Préchauffer le four, thermostat 7.', 'Préchauffer le four, 210 °C.'],
  ['Préchauffer le four th5-6 (160°C).', 'Préchauffer le four 160 °C.'],
  ['Préchauffer le four thermostat 180°C.', 'Préchauffer le four 180 °C.'],
  ['Préchauffer le four, thermostat 180.', 'Préchauffer le four, 180 °C.'],
  ["Ajouter l'aneth 5 minutes avant la fin.", "Ajouter l'aneth 5 minutes avant la fin."],
  ['Verser le vermouth 10 cl par 10 cl.', 'Verser le vermouth 10 cl par 10 cl.'],
  ['Préchauffer le four à 180 degrés.', 'Préchauffer le four à 180 °C.'],
  ['Four à 400 degrés Fahrenheit.', 'Four à 200 °C.'],
  ['Four à 350°F.', 'Four à 180 °C.'],
  ['Étape 2 : mélanger', 'Mélanger.'],
  ['6. 10 minutes avant la fin, arroser.', '10 minutes avant la fin, arroser.'],
  ['Laisser tiédir. (30min)', 'Laisser tiédir (30 min).'],
  ['Goûter et saler. (1min 30s)', 'Goûter et saler (1 min 30).'],
  ['Cuire 25 à 30 min. 25 min', 'Cuire 25 à 30 min.'],
  ['Laisser tiédir. 1 h 15', 'Laisser tiédir (1 h 15).'],
  ['Mélanger (sans fouet).', 'Mélanger (sans fouet).'],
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

test('une étape qui finit par sa durée reste entière', () => {
  const text = 'Rôtir 20 min. Retourner, puis remettre 5 min. Laisser tiédir'
  expect(splitSteps([`${text}. (30min)`])).toEqual([`${text} (30 min).`])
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

test.each([
  ['Ajouter la crème ou.', 'Dans le plat, le lait.', 'Ajouter la crème ou dans le plat, le lait.'],
  [
    'Retirer les os, la sauce.',
    'Doit napper la cuillère.',
    'Retirer les os, la sauce doit napper la cuillère.',
  ],
  ['Peler la courge.', 'La couper en dés.', 'Peler la courge. La couper en dés.'],
  ['Peler la courge', 'La couper en dés.', 'Peler la courge. La couper en dés.'],
  ['Cuire 10 min.', 'Pendant ce temps, peler la courge.', 'Cuire 10 min. Pendant ce temps, peler la courge.'],
  ['Ajouter la crème.', 'À feu doux, faire réduire.', 'Ajouter la crème. À feu doux, faire réduire.'],
])('joindre "%s" et "%s"', (before, after, expected) => {
  expect(joinSteps(before, after)).toBe(expected)
})
