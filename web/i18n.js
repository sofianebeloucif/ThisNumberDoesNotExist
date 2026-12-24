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
    howLead: 'Do you always need a neural network to generate images? Not here: classical statistics are enough.',
    how1Title: 'An image is a point',
    how1: 'A digit of 28×28 pixels is a list of 784 numbers, so it is a point in a space of 784 dimensions. That space is so vast that even 60,000 digits are lost in it, like a few grains of sand in a galaxy.',
    how2Title: 'Shrink the space',
    how2: 'Most of these pixels are redundant: the background stays black and the strokes are continuous. Principal component analysis (PCA) keeps the 50 directions in which digits differ the most. Each image is now 50 numbers instead of 784.',
    how3Title: 'Build a landscape',
    how3: 'Place a small hill on each real digit. Added together, the hills form a landscape: high where digits are common, flat where there are none. This is kernel density estimation (KDE). There is one landscape for each digit from 0 to 9, made of 5,000 hills.',
    hills: 'Each dot is a real digit and each gray curve is its hill. The white line is the landscape. Below the dashed line, draws are rejected. This is a simplified view: the real landscape has 50 dimensions.',
    how4Title: 'Roll the dice',
    how4: 'To draw a 7, the page picks one of the hills of the 7s at random, then a random spot on it: near a real 7, but not on it. If the landscape is too low there, the draw is rejected and the page rolls again. The chart above shows how your digit did.',
    how5Title: 'Back to an image',
    how5: 'The 50 numbers are turned back into 784 pixels, and small stray marks are erased.',
    article: 'Read the full story on Medium',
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
    howLead: 'Faut-il toujours un réseau de neurones pour générer des images\u00a0? Pas ici\u00a0: des statistiques classiques suffisent.',
    how1Title: 'Une image est un point',
    how1: "Un chiffre de 28×28 pixels est une liste de 784 nombres, donc un point dans un espace à 784 dimensions. Cet espace est si vaste que même 60\u00a0000 chiffres s'y perdent, comme quelques grains de sable dans une galaxie.",
    how2Title: "Réduire l'espace",
    how2: "La plupart de ces pixels sont redondants\u00a0: le fond reste noir et les traits sont continus. L'analyse en composantes principales (PCA) garde les 50 directions dans lesquelles les chiffres diffèrent le plus. Chaque image tient alors en 50 nombres au lieu de 784.",
    how3Title: 'Construire un paysage',
    how3: "On pose une petite colline sur chaque vrai chiffre. Additionnées, les collines forment un paysage\u00a0: haut là où les chiffres sont fréquents, plat là où il n'y en a pas. C'est l'estimation de densité par noyau (KDE). Il y a un paysage pour chaque chiffre de 0 à 9, fait de 5\u00a0000 collines.",
    hills: "Chaque point est un vrai chiffre et chaque courbe grise est sa colline. La ligne blanche est le paysage. Sous les pointillés, les tirages sont rejetés. C'est une vue simplifiée\u00a0: le vrai paysage a 50 dimensions.",
    how4Title: 'Lancer les dés',
    how4: "Pour tirer un 7, la page choisit au hasard une des collines des 7, puis un endroit au hasard sur cette colline\u00a0: près d'un vrai 7, mais pas dessus. Si le paysage y est trop bas, le tirage est rejeté et la page relance les dés. Le graphe plus haut montre où se situe ton chiffre.",
    how5Title: 'Revenir à une image',
    how5: 'Les 50 nombres redeviennent 784 pixels, et les petites traces parasites sont effacées.',
    article: "Lire l'article complet sur Medium (en anglais)",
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
