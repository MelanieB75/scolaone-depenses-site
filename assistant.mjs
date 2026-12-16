// Assistant de choix d'article et de compte Op@le — recherche 100 % locale (V0.13.0).
// Rien n'est envoyé hors du navigateur. Trois sources, par ordre d'importance :
//  1. vos commandes passées (extraction CLCA) : articles déjà utilisés, avec vos propres libellés ;
//  2. un dictionnaire des mots du quotidien en EPLE (ramette, cartouche, car…) ;
//  3. les libellés du référentiel national des articles.
import catalogue from './catalogue-data.mjs';
import {clean} from './core.mjs';

export const norm = s => String(s ?? '').replace(/œ/gi, 'oe').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

// Petits mots ignorés partout ; mots génériques ignorés seuls mais gardés dans les paires (« produit entretien »).
const STOP = new Set('a au aux avec ce ces chez d de des du en et la le les l pour par sur un une ou dans sans son sa ses leur leurs'.split(' '));
const GENERIC = new Set('achat fourniture service produit divers diverse autre lot article'.split(' '));

// Forme simplifiée d'un mot : sans accent, singulier approximatif.
export function stem(w) {
  w = norm(w);
  if (w.length > 4 && /aux$/.test(w)) return w.slice(0, -3) + 'al';
  if (w.length > 3 && /[sx]$/.test(w)) return w.slice(0, -1);
  return w;
}
const allWords = s => (norm(s).match(/[a-z0-9]+/g) || []).filter(w => !STOP.has(w)).map(stem).filter(w => w.length >= 2 && !STOP.has(w));
export const words = s => allWords(s).filter(w => !GENERIC.has(w));

// Mots du quotidien → articles du référentiel (3 derniers chiffres du code ND…).
// Les mots sont écrits au singulier et sans accent.
const DICO = {
  // Restauration
  '010': 'fruit legume primeur salade tomate pomme banane orange carotte pomme-de-terre patate',
  '013': 'viande charcuterie volaille poulet boeuf porc veau agneau jambon saucisse dinde boucherie',
  '011': 'poisson mer crustace moule saumon cabillaud poissonnerie',
  '012': 'surgele congele glace',
  '006': 'lait yaourt yaourts laitage creme dessert lacte',
  '002': 'beurre oeuf fromage cremerie',
  '008': 'pain baguette viennoiserie biscuit gateau croissant boulangerie brioche',
  '005': 'epicerie pate riz conserve huile sucre farine cafe the condiment sel epice semoule',
  '003': 'boisson jus soda sirop',
  '017': 'bonbon chocolat confiserie friandise',
  '016': 'sandwich pizza panini',
  '007': 'jetable gobelet barquette serviette-papier couvert-plastique film-alimentaire aluminium',
  '009': 'ustensile casserole poele louche couteau-cuisine',
  '018': 'repas traiteur livraison-repas',
  // Bureau et reprographie
  '133': 'papier ramette enveloppe cahier papeterie bloc-note carnet registre',
  '134': 'fourniture-bureau petite-fourniture stylo crayon agrafe agrafeuse classeur trombone surligneur post-it scotch adhesif colle ciseaux chemise pochette ' +
         'intercalaire marqueur feutre gomme regle tampon correcteur',
  '130': 'imprime formulaire carnet-de-correspondance bulletin',
  '131': 'calculatrice plastifieuse destructeur relieuse massicot etiqueteuse',
  '132': 'photocopieur copieur toner reprographie',
  '136': 'location-photocopieur location-copieur',
  '137': 'reparation-photocopieur reparation-copieur depannage-photocopieur depannage-copieur maintenance-photocopieur maintenance-copieur copie contrat-copie',
  // Informatique et audiovisuel
  '107': 'cartouche encre toner cle-usb usb disque souris clavier cable chargeur batterie consommable-informatique switch',
  '110': 'materiel-informatique ordinateur pc portable tablette ipad chromebook ecran moniteur unite-centrale',
  '109': 'logiciel licence application',
  '108': 'site-web site internet developpement',
  '111': 'videoprojecteur projecteur tbi vpi ecran-interactif camera visualiseur',
  '105': 'enceinte haut-parleur micro casque television tele',
  '106': 'pile piles',
  '113': 'maintenance-informatique depannage-informatique',
  '112': 'maintenance-audiovisuel',
  '117': 'meuble-informatique',
  // Entretien et maintenance
  '124': 'produit-entretien produit-menage produit-nettoyage menage detergent javel lessive savon essuie-main papier-toilette sac-poubelle desinfectant nettoyant liquide-vaisselle',
  '123': 'balai aspirateur autolaveuse seau chariot-menage serpilliere',
  '066': 'ampoule neon led eclairage prise rallonge disjoncteur electricite',
  '073': 'robinet joint wc lavabo plomberie chasse-eau mitigeur',
  '075': 'vis cheville clou quincaillerie visserie',
  '077': 'serrure cle cylindre cadenas serrurerie',
  '078': 'vitre verre vitrerie',
  '065': 'peinture revetement sol moquette lino',
  '072': 'perceuse outil tournevis marteau visseuse outillage',
  '064': 'tondeuse debroussailleuse jardin taille-haie souffleur espace-vert terreau terre jardiniere bac-fleur pot-fleur arrosoir tuyau-arrosage brouette pelle rateau secateur',
  '074': 'desherbant engrais phytosanitaire terreau terre-vegetale terre gazon graine semence plant plante fleur bulbe paillage compost',
  '022': 'deratisation desinsectisation nuisible rat souris-nuisible cafard',
  '088': 'extincteur',
  '070': 'materiel-incendie',
  '086': 'ascenseur',
  '084': 'chauffage chaudiere',
  '085': 'climatisation clim',
  '127': 'dechet poubelle collecte benne',
  '126': 'nettoyage-vitre',
  '095': 'gardiennage vigile',
  '149': 'controle-securite verification-periodique bureau-de-controle',
  '145': 'badge lecteur-badge carte-acces controle-acces digicode interphone',
  '148': 'badge carte-cantine carte-self borne-self badge-cantine badge-self acces-restaurant',
  // Sorties, voyages, transports
  '168': 'car autocar bus transport-eleve',
  '161': 'sortie musee cinema spectacle theatre entree visite billetterie',
  '162': 'voyage sejour',
  '160': 'hebergement hotel auberge',
  '164': 'mission deplacement-personnel train billet-train',
  '169': 'location-vehicule minibus',
  '156': 'carburant essence gasoil diesel',
  '166': 'demenagement transporteur colis',
  // Pédagogie, CDI
  '129': 'fourniture-scolaire',
  '041': 'livre roman bd bande-dessinee album bibliotheque',
  '042': 'manuel',
  '040': 'manuel-numerique',
  '036': 'abonnement revue magazine journal periodique',
  '039': 'abonnement-numerique',
  '050': 'ballon sport eps raquette tapis',
  '049': 'musique instrument guitare',
  '052': 'laboratoire labo chimie reactif verrerie physique svt',
  '054': 'technologie techno robot arduino',
  '053': 'didactique',
  // Divers
  '029': 'affranchissement timbre poste courrier',
  '030': 'telephone forfait internet box abonnement-telephonique',
  '056': 'assurance',
  '172': 'formation-personnel',
  '058': 'intervenant conferencier artiste',
  '171': 'reception buffet pot cocktail',
  '175': 'cotisation adhesion',
  '182': 'frais-bancaire banque',
  '138': 'pharmacie infirmerie medicament pansement',
  '152': 'linge drap torchon nappe rideau',
  '153': 'vetement-travail blouse tablier',
  '154': 'chaussure-securite chaussure',
  '144': 'epi gant masque lunette-protection',
  '121': 'chaise table pupitre tableau-blanc mobilier-scolaire',
  '115': 'bureau-meuble armoire caisson fauteuil mobilier-bureau',
  '032': 'signaletique panneau plaque',
  '045': 'eau',
  '046': 'electricite-fourniture',
  '048': 'gaz',
  '047': 'fuel fioul',
  '035': 'publicite flyer affiche plaquette impression'
};


// V0.14.5 : mots supplémentaires du quotidien (ajoutés aux listes ci-dessus).
const EXTRA = {
  '134': 'cadre cadre-photo sous-verre porte-document porte-vue protege-document bannette trieur corbeille-courrier boite-archive archive dateur numeroteur elastique punaise aimant ' +
         'pochette-plastique etiquette badge-nominatif porte-badge lanyard tour-de-cou cordon calendrier agenda planning ephemeride taille-crayon compas rapporteur equerre perforatrice ' +
         'degrafeuse cutter pate-adhesive patafix velleda feutre-effacable brosse-tableau craie',
  '133': 'papier-couleur bristol canson papier-dessin papier-photo carte-visite chemise-cartonnee sous-chemise kraft',
  '129': 'trousse cartable compas-scolaire cahier-eleve copie-double copie-simple',
  '053': 'jeu jouet puzzle maquette globe carte-geographique poster frise dictionnaire atlas materiel-pedagogique',
  '054': 'impression-3d imprimante-3d filament drone lego kit-robotique',
  '052': 'microscope loupe balance-precision thermometre-labo becher erlenmeyer pipette eprouvette blouse-labo',
  '050': 'plot cerceau chasuble sifflet chronometre filet panier-basket but cage tatami trampoline velo kayak escalade',
  '049': 'partition piano clavier-musique batterie-musique ukulele flute pupitre-musique',
  '001': 'loisir foyer baby-foot ping-pong jeu-societe',
  '055': 'cosmetique maquillage coiffure esthetique vernis',
  '061': 'animal croquette aquarium',
  '068': 'couture fer-repasser machine-coudre fil aiguille tissu',
  '079': 'lave-linge seche-linge buanderie',
  '080': 'diable transpalette etagere rayonnage stockage escabeau echelle',
  '069': 'four refrigerateur frigo congelateur lave-vaisselle micro-onde plaque-cuisson friteuse trancheuse robot-cuisine bain-marie chambre-froide',
  '009': 'plat bac-gastro saladier bol assiette verre-cantine carafe plateau spatule fouet',
  '007': 'paille sachet sac-papier boite-repas',
  '071': 'brancard fauteuil-roulant defibrillateur tensiometre',
  '138': 'trousse-secours doliprane compresse thermometre gel-hydroalcoolique',
  '066': 'pile-bouton spot lampe projecteur-led tube-led interrupteur cable-electrique multiprise',
  '065': 'parquet carrelage faience plinthe enduit pinceau rouleau-peinture',
  '073': 'chauffe-eau siphon tuyau evier douche',
  '075': 'crochet charniere poignee equerre-fixation colle-forte silicone',
  '077': 'badge-porte ferme-porte canon verrou',
  '076': 'store volet',
  '152': 'rideau voilage store-interieur couverture oreiller couette serviette-bain gant-toilette housse',
  '153': 'veste polaire tee-shirt pantalon-travail tenue',
  '144': 'gilet-jaune casque-protection bouchon-oreille surchaussure charlotte',
  '140': 'panneau-securite plan-evacuation pictogramme',
  '032': 'plaque-porte enseigne kakemono totem',
  '035': 'banderole carte-voeux invitation brochure depliant goodies',
  '121': 'banc tabouret estrade tableau-liege tableau-affichage vitrine',
  '114': 'canape fauteuil-accueil table-basse banque-accueil porte-manteau decoration plante-verte',
  '115': 'lampe-bureau caisson-bureau bureau-direction coffre armoire-forte',
  '120': 'paillasse etabli-classe',
  '122': 'etabli servante-atelier',
  '067': 'scie tour-atelier fraiseuse ponceuse',
  '072': 'cle-plate niveau metre visseuse-perceuse',
  '064': 'sel-deneigement deneigement',
  '105': 'radio sono sonorisation amplificateur',
  '107': 'disque-dur ssd memoire webcam hub adaptateur hdmi rallonge-hdmi cable-reseau routeur borne-wifi',
  '110': 'imprimante scanner laptop',
  '111': 'ecran-projection appareil-photo camescope',
  '031': 'telephone-portable smartphone standard-telephonique',
  '029': 'lettre-recommandee recommande chronopost',
  '043': 'documentation-pedagogique fichier-pedagogique',
  '044': 'code-education documentation-administrative',
  '058': 'animateur auteur comedien musicien',
  '161': 'piscine patinoire bowling parc zoo exposition concert',
  '172': 'stage-formation',
  '170': 'colloque seminaire congres',
  '171': 'cadeau-depart fleur-reception gerbe repas-fin-annee',
  '175': 'association-sportive unss',
  '181': 'droit-auteur reproduction',
  '177': 'divers prestation-diverse',
  '103': 'travaux-divers',
  '087': 'entretien-divers'
};
for (const [k, v] of Object.entries(EXTRA)) DICO[k] = (DICO[k] ? DICO[k] + ' ' : '') + v;

// Index : mot (ou paire de mots « location-photocopieur ») → codes d'article.
const dico = new Map();
for (const [suffix, list] of Object.entries(DICO)) for (const entry of list.split(' ')) {
  const key = entry.split('-').map(stem).filter(w => !STOP.has(w)).join(' ');
  if (!dico.has(key)) dico.set(key, new Set());
  dico.get(key).add('ND000000000' + suffix);
}

// Un mot cherché correspond-il à un mot du texte ? Mot entier, ou début de mot pour 4 lettres et plus.
const wordHit = (q, t) => q === t || (q.length >= 4 && t.startsWith(q)) || (t.length >= 5 && q.startsWith(t));

// Historique CLCA : articles utilisés, par fournisseur, avec vos libellés.
// Date « jj/mm/aaaa » (avec ou sans heure) → nombre triable aaaammjj ; 0 si illisible.
const dateKey = v => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(clean(v)); return m ? Number(m[3] + m[2] + m[1]) : 0; };
const isPaid = v => { const s = clean(v).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.'); return s !== '' && Number(s) !== 0 && !Number.isNaN(Number(s)); };

// Historique CLCA : articles utilisés, par fournisseur, avec vos libellés et la dernière utilisation.
// « Dernière dépense » = ligne de commande la plus récente déjà facturée (Montant facture ou Qté facturée).
export function learnHistory(history) {
  const out = {articles: new Map(), suppliers: new Map(), supplierWords: new Map()};
  if (!history?.headers) return out;
  const ix = k => history.headers.indexOf(k);
  const iA = ix('Article'), iL = ix('Libellé article'), iF = ix('Fournisseur'), iN = ix('Nom fournisseur'), iC = ix('Compte'), iK = ix('Classe');
  const iD = ix('Créé le') >= 0 ? ix('Créé le') : ix('Date'), iNum = ix('N° commande'), iSub = ix('Sous-numéro');
  const iMF = ix('Montant facture'), iQF = ix('Qté facturée');
  if (iA < 0) return out;
  for (const r of history.rows) {
    const cl = iK >= 0 ? clean(r[iK]) : '';
    if (cl === 'DP') continue;
    const code = clean(r[iA]); if (!code) continue;
    const sup = iF >= 0 ? clean(r[iF]) : '', name = iN >= 0 ? clean(r[iN]) : '';
    let a = out.articles.get(code);
    if (!a) out.articles.set(code, a = {code, count: 0, bySupplier: new Map(), labels: new Map(), account: '', last: null, lastPaid: null, lastBySupplier: new Map(), lastPaidBySupplier: new Map()});
    a.count++;
    if (sup) a.bySupplier.set(sup, (a.bySupplier.get(sup) || 0) + 1);
    const label = iL >= 0 ? clean(r[iL]) : '';
    if (label) a.labels.set(label, (a.labels.get(label) || 0) + 1);
    const account = iC >= 0 ? clean(r[iC]) : '';
    const use = {date: iD >= 0 ? clean(r[iD]).slice(0, 10) : '', key: iD >= 0 ? dateKey(r[iD]) : 0,
      order: [cl, iNum >= 0 ? clean(r[iNum]) : ''].filter(Boolean).join(' ') + (iSub >= 0 && clean(r[iSub]) ? '-' + clean(r[iSub]) : ''),
      supplier: name || sup, label, account,
      paid: (iMF >= 0 && isPaid(r[iMF])) || (iQF >= 0 && isPaid(r[iQF]))};
    const newer = (x, y) => !x || y.key >= x.key;
    if (newer(a.last, use)) { a.last = use; if (account) a.account = account; }
    if (use.paid && newer(a.lastPaid, use)) a.lastPaid = use;
    if (sup && newer(a.lastBySupplier.get(sup), use)) a.lastBySupplier.set(sup, use);
    if (sup && use.paid && newer(a.lastPaidBySupplier.get(sup), use)) a.lastPaidBySupplier.set(sup, use);
    if (!a.account && account) a.account = account;
    if (sup && !out.suppliers.has(sup)) out.suppliers.set(sup, name || sup);
  }
  for (const a of out.articles.values()) a.words = new Set([...a.labels.keys()].flatMap(words));
  for (const [code, name] of out.suppliers) out.supplierWords.set(code, new Set(words(name)));
  return out;
}

const plural = (n, s) => n + ' ' + s + (n > 1 ? 's' : '');

// Recherche. Renvoie les articles classés, chacun avec ses raisons (« pourquoi »).
// Distance d'édition (fautes de frappe) entre deux mots courts.
function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// Tous les mots que l'assistant connaît : dictionnaire, référentiel, vos libellés et fournisseurs.
function vocabulary(learned) {
  const v = new Set();
  for (const k of dico.keys()) k.split(' ').forEach(w => v.add(w));
  for (const a of catalogue) words([a.label, a.short, a.category].join(' ')).forEach(w => v.add(w));
  for (const h of learned.articles.values()) h.words.forEach(w => v.add(w));
  for (const ws of learned.supplierWords.values()) ws.forEach(w => v.add(w));
  return v;
}
// Mot inconnu → mot connu le plus proche (1 faute dès 4 lettres, 2 fautes dès 8 lettres).
function correct(w, vocab) {
  if (w.length < 4 || /^\d+$/.test(w) || [...vocab].some(t => wordHit(w, t))) return w;
  const max = w.length >= 8 ? 2 : 1;
  let best = w, bestD = max + 1;
  for (const t of vocab) { if (t.length < 3) continue; const d = editDistance(w, t); if (d < bestD) { best = t; bestD = d; } }
  return best;
}
// Articles généraux proposés quand rien ne correspond (à confirmer dans Op@le).
const FALLBACK = ['134', '053', '129', '087', '177', '072', '121', '103'].map(x => 'ND000000000' + x);

export function searchArticles(q, kind = 'achat', history = null, supplier = '', learned = learnHistory(history)) {
  const results = searchCore(q, kind, history, supplier, learned);
  if (results.length || !words(q).length) return results;
  // 1. Fautes de frappe : « ramete » → « ramette ».
  const vocab = vocabulary(learned), fixed = allWords(q).map(w => correct(w, vocab));
  const changed = allWords(q).map((w, i) => [w, fixed[i]]).filter(([a, b]) => a !== b);
  if (changed.length) {
    const again = searchCore(fixed.join(' '), kind, history, supplier, learned);
    if (again.length) { again.corrected = changed.map(([, b]) => b); return again; }
  }
  // 2. Mot inconnu : vos articles les plus utilisés, puis les articles généraux.
  const yours = searchCore('', kind, history, supplier, learned).slice(0, 5);
  const general = catalogue.filter(a => a.kind === kind && FALLBACK.includes(a.code) && !yours.some(y => y.code === a.code))
    .sort((x, y) => FALLBACK.indexOf(x.code) - FALLBACK.indexOf(y.code))
    .map(a => { const h = learned.articles.get(a.code); return {...a, score: 0, coverage: 0, used: h?.count || 0, withSupplier: 0, lastUse: h ? h.lastPaid || h.last : null, why: ['article général, à confirmer']}; });
  const out = [...yours.map(r => ({...r, why: ['parmi vos articles les plus utilisés', ...r.why.filter(w => !/^utilisé dans/.test(w))]})), ...general];
  out.fallback = true;
  return out;
}

function searchCore(q, kind, history, supplier, learned) {
  const qs = words(q), all = allWords(q);
  // Paires de mots (« location photocopieur », « produit entretien »), puis mots seuls.
  const keys = [...all.slice(1).map((w, i) => all[i] + ' ' + w), ...qs];
  const base = catalogue.filter(a => a.kind === kind);
  const known = new Set(base.map(a => a.code));
  // Articles de l'établissement absents du référentiel national (articles locaux), en achat seulement.
  const local = kind === 'achat' ? [...learned.articles.values()].filter(h => !known.has(h.code) && !catalogue.some(a => a.code === h.code))
    .map(h => ({code: h.code, label: [...h.labels.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] || h.code, short: '', category: '', group: '', account: h.account, kind, local: true})) : [];
  // Mots qui désignent un fournisseur de votre historique (« securitas », « lyreco »…).
  const supplierHits = new Map();
  for (const [code, ws] of learned.supplierWords) {
    const hit = qs.filter(w => w.length >= 3 && [...ws].some(t => wordHit(w, t)));
    if (hit.length) supplierHits.set(code, hit);
  }
  // Ne garder que les fournisseurs qui correspondent le mieux (« securitas accueil » ne doit pas ramener tous les « … accueil »).
  const bestHit = Math.max(0, ...[...supplierHits.values()].map(h => h.length));
  for (const [code, hit] of supplierHits) if (hit.length < bestHit) supplierHits.delete(code);
  const results = [];
  for (const a of [...base, ...local]) {
    const h = learned.articles.get(a.code);
    const own = new Set(words([a.label, a.short].join(' '))), cat = new Set(words(a.category));
    const covered = new Set(), why = [];
    let score = 0;
    for (const k of keys) {
      const parts = k.split(' ');
      if (dico.get(k)?.has(a.code)) { parts.forEach(p => covered.add(p)); score += parts.length > 1 ? 9 : 5; why.push('« ' + k + ' »'); }
    }
    for (const w of qs) {
      if ([...own].some(t => wordHit(w, t))) { covered.add(w); score += 4; }
      else if (h && [...h.words].some(t => wordHit(w, t))) { covered.add(w); score += 4; why.push('vos libellés'); }
      else if ([...cat].some(t => wordHit(w, t))) { covered.add(w); score += 1; }
      if (/^\d{3,6}$/.test(w) && a.account.startsWith(w)) { covered.add(w); score += 4; }
    }
    let viaSupplier = '';
    if (h) for (const [code, hit] of supplierHits) if (h.bySupplier.has(code)) {
      hit.forEach(w => covered.add(w)); score += 6;
      const use = h.lastPaidBySupplier.get(code) || h.lastBySupplier.get(code);
      if (!viaSupplier || (use && use.key > ((h.lastPaidBySupplier.get(viaSupplier) || h.lastBySupplier.get(viaSupplier))?.key || 0))) viaSupplier = code;
    }
    if (viaSupplier) why.push('utilisé chez ' + learned.suppliers.get(viaSupplier));
    if (qs.length && !covered.size) continue;
    const used = h?.count || 0, withSupplier = supplier && h ? (h.bySupplier.get(supplier) || 0) : 0;
    if (!qs.length && (supplier ? !withSupplier : !used)) continue; // sans recherche : vos articles habituels (chez ce fournisseur s'il est choisi)
    if (withSupplier) why.unshift('déjà utilisé ' + withSupplier + ' fois chez ce fournisseur');
    else if (used) why.unshift('utilisé dans ' + plural(used, 'ligne') + ' de commande');
    if (a.local) why.push('article propre à l’établissement');
    // Dernière utilisation : de préférence la dernière dépense déjà facturée (chez le fournisseur choisi ou cité s'il y en a un),
    // à défaut la dernière commande.
    const sup = supplier || viaSupplier;
    const lastUse = !h ? null : sup ? h.lastPaidBySupplier.get(sup) || h.lastBySupplier.get(sup) || h.lastPaid || h.last : h.lastPaid || h.last;
    results.push({...a, account: lastUse?.account || a.account, score, coverage: covered.size, used, withSupplier, lastUse: lastUse || null, why: [...new Set(why)]});
  }
  const recent = x => x.lastUse?.key || 0;
  return results.sort((x, y) => y.coverage - x.coverage || (y.withSupplier > 0) - (x.withSupplier > 0) ||
    (qs.length ? y.score - x.score : 0) || recent(y) - recent(x) ||
    y.withSupplier - x.withSupplier || y.used - x.used || x.label.localeCompare(y.label, 'fr'));
}

// Familles d'articles pour parcourir le référentiel quand aucun mot ne donne de résultat (V0.13.3).
// 3 derniers chiffres des codes ND… ; un article peut figurer dans deux familles.
const FAMILIES = [
  ['Alimentation', '002 003 004 005 006 008 010 011 012 013 014 015 016 017 018 026 028'],
  ['Restauration : matériel et entretien', '007 009 019 020 021 022 023 024 025 027 069 116'],
  ['Bureau et reprographie', '115 130 131 132 133 134 135 136 137 143'],
  ['Pédagogie, CDI et manuels', '001 036 037 038 039 040 041 042 043 044 049 050 051 052 053 054 055 061 119 120 121 122 129 183'],
  ['Informatique, audiovisuel et téléphonie', '030 031 033 105 106 107 108 109 110 111 112 113 117'],
  ['Entretien, nettoyage et linge', '068 079 123 124 126 127 128 139 152 153 154 155'],
  ['Bâtiment, travaux et maintenance', '062 063 065 066 067 070 071 072 073 075 076 077 078 080 081 082 083 084 085 086 087 089 090 091 092 093 094 096 097 098 099 100 101 102 103 114 118 138 140 144 151'],
  ['Sécurité et contrôle d’accès', '088 095 141 142 145 146 147 148 149 150'],
  ['Espaces verts', '064 074'],
  ['Transports, sorties et voyages', '156 157 158 160 161 162 163 164 165 166 167 168 169'],
  ['Énergie et fluides', '045 046 047 048'],
  ['Personnel, formations et réceptions', '057 058 059 060 170 171 172'],
  ['Communication et affranchissement', '029 032 034 035'],
  ['Assurances, locations, taxes et charges diverses', '056 104 125 159 173 174 175 176 177 178 179 180 181 182 184 185 186 187 188 189 190 191 192 193 194 195 196 197 198 199 200 201 202 203 204 205 227 228 229 230 231 232'],
  ['Investissement', '206 207 208 209 210 211 212 213 214 215 216 217 218 219 220 221 222 223 224 225 226']
];

export function families(kind = 'achat') {
  const base = catalogue.filter(a => a.kind === kind);
  if (kind !== 'achat') return [{name: 'Tous les articles', codes: base.map(a => a.code)}];
  const list = FAMILIES.map(([name, s]) => ({name, codes: s.split(' ').map(x => 'ND000000000' + x)}));
  const placed = new Set(list.flatMap(f => f.codes));
  const rest = base.filter(a => !placed.has(a.code)).map(a => a.code);
  if (rest.length) list.push({name: 'Autres', codes: rest});
  return list;
}

// Articles d'une famille : vos articles habituels d'abord (les plus récents), puis les autres par ordre alphabétique.
export function browseFamily(name, kind = 'achat', history = null, supplier = '', learned = learnHistory(history)) {
  const f = families(kind).find(x => x.name === name);
  if (!f) return [];
  const codes = new Set(f.codes);
  return catalogue.filter(a => a.kind === kind && codes.has(a.code)).map(a => {
    const h = learned.articles.get(a.code);
    const lastUse = !h ? null : supplier ? h.lastPaidBySupplier.get(supplier) || h.lastBySupplier.get(supplier) || h.lastPaid || h.last : h.lastPaid || h.last;
    const used = h?.count || 0, withSupplier = supplier && h ? (h.bySupplier.get(supplier) || 0) : 0;
    const why = withSupplier ? ['déjà utilisé ' + withSupplier + ' fois chez ce fournisseur'] : used ? ['utilisé dans ' + plural(used, 'ligne') + ' de commande'] : [];
    return {...a, account: lastUse?.account || a.account, used, withSupplier, lastUse, why};
  }).sort((x, y) => (y.withSupplier > 0) - (x.withSupplier > 0) || (y.lastUse?.key || 0) - (x.lastUse?.key || 0) || x.label.localeCompare(y.label, 'fr'));
}
