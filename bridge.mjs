// Pont entre l'application ScolaOne et l'extension Firefox (V0.14.0).
// - Ouverte comme page de l'extension (moz-extension://…) : appel direct de l'extension.
// - Ouverte comme site (https://depenses.scolaone.fr) : messages vers le petit script que l'extension
//   ajoute à la page du site ; ce script les transmet à l'extension, qui agit dans l'onglet Op@le.
// Sans extension, l'application fonctionne avec l'import manuel des fichiers ; les actions dans
// Op@le (ouvrir une facture, une DP…) répondent alors par un message clair.

const inExtension = globalThis.location?.protocol === 'moz-extension:' && !!globalThis.browser?.runtime?.id;

// Le script de l'extension marque la page dès son chargement (attribut data-scolaone-extension).
export const extensionVersion = () => inExtension ? browser.runtime.getManifest().version
  : globalThis.document?.documentElement.dataset.scolaoneExtension || '';

export const NO_EXTENSION = 'Extension ScolaOne non détectée : installez-la (ou activez-la) puis rechargez la page pour agir dans Op@le.';

export async function send(message) {
  if (inExtension) return browser.runtime.sendMessage(message);
  if (!extensionVersion()) return message?.type === 'pending' || message?.type === 'clear' ? null : {ok: false, error: NO_EXTENSION};
  return new Promise(resolve => {
    const nonce = crypto.randomUUID();
    // Les actions dans Op@le peuvent durer (ouverture d'écrans) ; au-delà, on rend la main.
    const timer = setTimeout(() => { removeEventListener('message', receive); resolve({ok: false, error: 'Pas de réponse de l’extension ScolaOne.'}); }, 180000);
    function receive(e) {
      if (e.source !== window || e.origin !== location.origin || e.data?.type !== 'scolaone:bridge-reply' || e.data.nonce !== nonce) return;
      clearTimeout(timer); removeEventListener('message', receive); resolve(e.data.result);
    }
    addEventListener('message', receive);
    postMessage({type: 'scolaone:bridge', nonce, message}, location.origin);
  });
}
