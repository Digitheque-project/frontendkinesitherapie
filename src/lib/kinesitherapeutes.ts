// Kinésithérapeutes du service, lus dans le service utilisateurs via la
// passerelle (jamais d'identifiant figé : le service vient du jeton).
import { ROLES_API, USER_API } from '@/lib/gateway'
import { kineFetch } from '@/lib/kine-fetch'
import { getUtilisateurConnecte } from '@/lib/utilisateur'

export interface KineOption {
  id: string
  nom: string
  role: string
}

const sansAccents = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export async function getKinesitherapeutes(): Promise<KineOption[]> {
  const serviceId = getUtilisateurConnecte().serviceId
  if (!serviceId || !USER_API) return []
  const [ru, rr] = await Promise.all([
    kineFetch(`${USER_API}?isActive=true&limit=1000`, { cache: 'no-store' }),
    kineFetch(ROLES_API, { cache: 'no-store' }),
  ])
  if (!ru.ok) throw new Error('Liste des kinésithérapeutes indisponible')
  const du = await ru.json()
  const users: any[] = Array.isArray(du) ? du : du?.users ?? []
  const roles: any[] = rr.ok ? await rr.json().catch(() => []) : []
  const nomRole = new Map<string, string>((Array.isArray(roles) ? roles : []).map((r) => [r.id, r.name ?? '']))

  const tous: KineOption[] = []
  for (const u of users) {
    const sr = (u.serviceRoles ?? []).find((r: any) => r.serviceId === serviceId)
    if (!sr) continue
    const nom = [u.firstname, u.name].filter(Boolean).join(' ').trim() || u.email || ''
    tous.push({ id: String(u.id), nom, role: nomRole.get(sr.roleId) ?? '' })
  }
  // Les kinésithérapeutes d'abord ; le Major n'est proposé que s'il n'y en a aucun.
  const kines = tous.filter((k) => {
    const r = sansAccents(k.role)
    return r.includes('kine') && !r.includes('major')
  })
  return (kines.length ? kines : tous).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
}
