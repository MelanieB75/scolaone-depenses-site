// Accueil de ScolaOne Dépenses quand aucune donnée n'est encore chargée (V0.14.1),
// et pied de page « traitement local » affiché sur toutes les pages.
import {extensionVersion} from './bridge.mjs';

// Fichier de l'extension signée par Mozilla, publié à côté du site.
export const XPI = 'extension/scolaone-depenses.xpi';

async function xpiAvailable() {
  if (!/^https?:$/.test(location.protocol)) return false; // le fichier est signé par Mozilla : son intégrité ne dépend pas du https
  try { return (await fetch(XPI, {method: 'HEAD', cache: 'no-store'})).ok; } catch { return false; }
}

export function welcomeUI({view, el, go}) {
  const box = el('section', '', view); box.className = 'welcome';
  el('h3', 'Bienvenue dans ScolaOne Dépenses', box);
  el('p', 'Suivez l’exécution de votre budget, vos commandes, le pré-SAS Chorus et les CPP à partir des extractions d’Op@le.', box);
  const steps = el('ol', '', box);
  el('li', 'Dans Op@le, cliquez sur « Envoyer vers ScolaOne » (avec l’extension) ou faites vos extractions à la main.', steps);
  el('li', 'Dans ScolaOne, ouvrez Synchronisation Op@le, contrôlez le lot puis enregistrez-le.', steps);
  el('li', 'Consultez Budget, Suivi des dépenses, Gestion du pré-SAS et CPP, et l’Assistant pour choisir l’article.', steps);
  const actions = el('p', '', box); actions.className = 'welcome-actions';
  const sync = el('button', 'Importer des extractions', actions); sync.onclick = () => go('Synchronisation Op@le');
  el('p', 'Vos fichiers sont lus par votre navigateur : aucune donnée ne quitte ce poste.', box).className = 'welcome-note';

  if (!extensionVersion()) {
    const ext = el('div', '', box); ext.className = 'welcome-ext';
    el('h4', 'Plus simple : l’extension ScolaOne pour Firefox', ext);
    el('p', 'Un bouton dans Op@le lance les six extractions de consultation et les envoie ici, sans passer par le dossier Téléchargements. Elle permet aussi d’ouvrir directement les factures et les DP depuis ScolaOne.', ext);
    const row = el('p', '', ext); row.className = 'welcome-actions';
    const wait = el('span', 'Installation en un clic : bientôt disponible.', row); wait.className = 'welcome-note';
    xpiAvailable().then(ok => {
      if (!ok) return;
      const a = document.createElement('a'); a.href = XPI; a.className = 'button-link'; a.textContent = 'Ajouter à Firefox';
      wait.replaceWith(a);
    });
  }

  const how = el('details', '', box); how.className = 'welcome-how';
  el('summary', 'Comment ça marche ?', how);
  for (const t of [
    'ScolaOne Dépenses est une page web qui fonctionne entièrement dans votre navigateur. Il n’y a ni compte ni serveur : les données sont rangées dans Firefox, sur ce poste.',
    'L’extension ajoute dans Op@le un bouton « Envoyer vers ScolaOne ». Elle ne fait que consulter : elle remplit les critères de recherche, lance les extractions et ouvre les documents, sans jamais rien modifier dans Op@le.',
    'Les extractions utilisées : YECBU (budget), CMCGR (écritures), CLCA (commandes), YGESREC1 (droits constatés), YGTFBAC (pré-SAS Chorus) et YGFAA3 (CPP).',
    'Pour changer de poste ou de navigateur, utilisez Sauvegarde : l’export est chiffré par un mot de passe que vous choisissez.',
  ]) el('p', t, how);
}

export function footer() {
  if (document.querySelector('.site-footer')) return;
  const f = document.createElement('footer'); f.className = 'site-footer';
  const b = document.createElement('strong'); b.textContent = 'Traitement 100 % local : ';
  f.append(b, 'les fichiers Op@le sont lus et analysés par votre navigateur, sur ce poste. Aucune donnée n’est envoyée sur internet. ');
  const a = document.createElement('a'); a.href = 'confidentialite.html'; a.textContent = 'Confidentialité';
  f.append(a);
  document.querySelector('main').append(f);
}
