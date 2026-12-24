// Texts of the page in English and French. No DOM access.

// \u00a0 is a no-break space, used in French before % and :
export const TEXTS = {
  en: {
    intro: 'Nobody ever wrote this digit. It was computed in your browser, without a neural network.',
    introNumber: 'Nobody ever wrote this number. It was computed in your browser, without a neural network.',
    field: 'Number to write, up to 8 digits',
    placeholder: 'Type a number',
    rank: 'This {digit} is more likely than {rank}% of the {digit}s the model draws.',
    rejected: 'Hollow bars: the {p}% least likely draws, rejected by the filter.',
    again: 'Another one',
    download: 'Download',
    select: 'Select another digit to see its chart.',
    marker: 'this draw',
    low: 'less likely',
    high: 'more likely',
    share: '{share}% of draws',
    settings: 'Advanced settings',
    filter: 'Filter',
    cleaning: 'Cleaning',
    filterHelp: 'Share of the least likely draws that is rejected. Higher is stricter.',
    percent: '{p}%',
    none: 'None',
    light: 'Light',
    medium: 'Medium',
    how: 'How it works',
    how1: 'The model picks a real digit from MNIST, summed up as 50 numbers.',
    how2: 'It adds random noise to those numbers, and rejects the least likely results.',
    how3: 'It turns the numbers back into an image and removes stray marks.',
    loading: 'Loading the model (2.7 MB)…',
    error: 'The model could not be loaded.',
    retry: 'Try again',
    drawError: 'This draw failed. Try another one.',
    image: 'Generated digit: {digit}',
    position: 'Digit {digit}, position {position}',
  },
  fr: {
    intro: "Personne n'a jamais écrit ce chiffre. Il a été calculé dans ton navigateur, sans réseau de neurones.",
    introNumber: "Personne n'a jamais écrit ce nombre. Il a été calculé dans ton navigateur, sans réseau de neurones.",
    field: 'Nombre à écrire, 8 chiffres au maximum',
    placeholder: 'Tape un nombre',
    rank: 'Ce {digit} est plus probable que {rank}\u00a0% des {digit} tirés par le modèle.',
    rejected: 'Barres vides\u00a0: les {p}\u00a0% de tirages les moins probables, rejetés par le filtre.',
    again: 'Un autre',
    download: 'Télécharger',
    select: 'Choisis un autre chiffre pour voir son graphe.',
    marker: 'ce tirage',
    low: 'moins probable',
    high: 'plus probable',
    share: '{share}\u00a0% des tirages',
    settings: 'Réglages avancés',
    filter: 'Filtre',
    cleaning: 'Nettoyage',
    filterHelp: "Part des tirages les moins probables qui est rejetée. Plus c'est élevé, plus c'est strict.",
    percent: '{p}\u00a0%',
    none: 'Aucun',
    light: 'Léger',
    medium: 'Moyen',
    how: 'Comment ça marche',
    how1: 'Le modèle choisit un vrai chiffre de MNIST, résumé en 50 nombres.',
    how2: 'Il ajoute du bruit à ces nombres, et rejette les résultats les moins probables.',
    how3: 'Il retransforme les nombres en image et efface les traces parasites.',
    loading: 'Chargement du modèle (2,7\u00a0Mo)…',
    error: "Le modèle n'a pas pu être chargé.",
    retry: 'Réessayer',
    drawError: 'Ce tirage a échoué. Essaie-en un autre.',
    image: 'Chiffre généré\u00a0: {digit}',
    position: 'Chiffre {digit}, position {position}',
  },
};

// The stored choice if it is a known language, else the first known language
// of the browser, else English
export function pickLang(stored, navigatorLanguages) {
  const candidates = [
    stored,
    ...navigatorLanguages.map((language) => language.split('-')[0]),
  ];
  return candidates.find((lang) => Object.hasOwn(TEXTS, lang)) ?? 'en';
}

// Text of a key, with each {name} replaced by the number vars[name]
export function t(lang, key, vars = {}) {
  return TEXTS[lang][key].replace(/\{(\w+)\}/g, (_, name) =>
    vars[name].toLocaleString(lang, { maximumFractionDigits: 1 }));
}
