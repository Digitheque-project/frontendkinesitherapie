/** Service qui a envoyé le patient en kinésithérapie (nom du registre, transmis avec la prescription). */
const sansAccents = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Patient venu de l'extérieur : prescription saisie à l'Accueil ou en consultation externe. */
export function vientDeLExterieur(serviceOrigine?: string | null): boolean {
  const s = sansAccents(serviceOrigine || '')
  return s.includes('accueil') || s.includes('externe')
}

/** Libellé affiché : « Externe (Accueil) », « Neurologie », « Pédiatrie »… */
export function libelleOrigine(serviceOrigine?: string | null): string {
  if (!serviceOrigine) return 'Service non renseigné'
  return sansAccents(serviceOrigine).includes('accueil') ? 'Externe (Accueil)' : serviceOrigine
}

export function couleurOrigine(serviceOrigine?: string | null): string {
  if (!serviceOrigine) return 'bg-slate-100 text-slate-600'
  return vientDeLExterieur(serviceOrigine) ? 'bg-indigo-100 text-indigo-700' : 'bg-teal-100 text-teal-700'
}
