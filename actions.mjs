// CLCA does not establish SF or invoice linkage. Never infer absence from an empty field.
export function sfState(evidence){return evidence==='confirmed-missing'?'À saisir':evidence==='confirmed-present'?'Réalisé':'—';}
export function allowedAction(m){return m?.type==='open-sf';}
