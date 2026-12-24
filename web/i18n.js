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
    howLead: 'Generating an image means sampling from a probability distribution. Here, that distribution is estimated with classical statistics, without a neural network.',
    how1Title: 'An unknown distribution',
    how1: 'A 28×28 image is a vector of 784 pixels, and the MNIST digits are treated as samples from an unknown probability distribution. Estimating its density makes it possible to draw new digits. In 784 dimensions, however, 60,000 images are far too sparse for a reliable estimate: this is the curse of dimensionality.',
    how2Title: 'Dimensionality reduction (PCA)',
    how2: 'Pixels are strongly correlated. Principal component analysis (PCA) projects each image onto the 50 orthogonal directions of largest variance. The resulting vector z has 50 components and keeps 82% of the total variance.',
    how3Title: 'Density estimation (KDE)',
    how3: 'Kernel density estimation (KDE) assumes no parametric form for the distribution. It centers a Gaussian kernel on each training example zᵢ and averages these kernels. Each digit from 0 to 9 has its own density, estimated from n = 5,000 examples with a bandwidth h = 0.5, the standard deviation of the kernels:',
    kernels: 'One-dimensional illustration. Dots: training examples. Gray curves: their Gaussian kernels. White curve: the sum of the kernels, proportional to the estimated density. Dashed line: the rejection threshold.',
    how4Title: 'Sampling and rejection',
    how4: "The estimated density is a mixture of Gaussians, so it can be sampled directly: pick a training example uniformly at random, then add Gaussian noise of variance h² to each component. The draw is rejected if its log-density is below a threshold, by default the 25th percentile of the model's own draws. The chart above shows the distribution of these log-densities and the position of your digit.",
    how5Title: 'Reconstruction',
    how5: 'The inverse PCA transform maps z back to 784 pixels. Thresholding and the removal of small connected components then clean the image.',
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
    howLead: 'Générer une image revient à échantillonner une distribution de probabilité. Ici, cette distribution est estimée par des statistiques classiques, sans réseau de neurones.',
    how1Title: 'Une distribution inconnue',
    how1: "Une image de 28×28 est un vecteur de 784 pixels, et les chiffres de MNIST sont vus comme des échantillons d'une distribution de probabilité inconnue. Estimer sa densité permet de tirer de nouveaux chiffres. Mais en dimension 784, 60\u00a0000 images sont bien trop dispersées pour une estimation fiable\u00a0: c'est le fléau de la dimension.",
    how2Title: 'Réduction de dimension (PCA)',
    how2: "Les pixels sont fortement corrélés. L'analyse en composantes principales (PCA) projette chaque image sur les 50 directions orthogonales de plus grande variance. Le vecteur z obtenu a 50 composantes et conserve 82\u00a0% de la variance totale.",
    how3Title: 'Estimation de la densité (KDE)',
    how3: "L'estimation par noyau (KDE) ne suppose aucune forme paramétrique pour la distribution. Elle centre un noyau gaussien sur chaque exemple d'entraînement zᵢ, puis fait la moyenne de ces noyaux. Chaque chiffre de 0 à 9 a sa propre densité, estimée sur n = 5\u00a0000 exemples avec une largeur de bande h = 0,5, l'écart-type des noyaux\u00a0:",
    kernels: "Illustration en une dimension. Points\u00a0: exemples d'entraînement. Courbes grises\u00a0: leurs noyaux gaussiens. Courbe blanche\u00a0: la somme des noyaux, proportionnelle à la densité estimée. Pointillés\u00a0: le seuil de rejet.",
    how4Title: 'Échantillonnage et rejet',
    how4: "La densité estimée est un mélange de gaussiennes, qui s'échantillonne directement\u00a0: on choisit uniformément un exemple d'entraînement, puis on ajoute à chaque composante un bruit gaussien de variance h². Le tirage est rejeté si sa log-densité est sous un seuil, par défaut le 25e centile des tirages du modèle. Le graphe plus haut montre la distribution de ces log-densités et la position de ton chiffre.",
    how5Title: 'Reconstruction',
    how5: "La transformation PCA inverse ramène z à 784 pixels. Un seuillage et la suppression des petites composantes connexes nettoient ensuite l'image.",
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
