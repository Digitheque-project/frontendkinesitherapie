'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { alerteModale } from '@/lib/boite-dialogue'

/**
 * Rapport hebdomadaire ou mensuel d'un service, au format des modèles papier du
 * CHU (21/12/2026) : une ligne par jour ou par semaine, une colonne par activité,
 * un total. Les nombres sont calculés puis restent corrigeables avant l'export :
 * rien n'est enregistré. Fichier identique dans tous les services qui l'utilisent.
 */
export interface ColonneRapport { cle: string; titre: string }
/** Un fait compte pour 1 dans chacune de ses colonnes, au jour de sa date. */
export interface FaitRapport { date: string | Date | null | undefined; cles: string[] }
export interface DonneesRapport { faits: FaitRapport[]; colonnes?: ColonneRapport[] }

interface Props {
  service: string
  chu?: string | null
  colonnes?: ColonneRapport[]
  /** Faits du lundi au dimanche, ou du premier au dernier jour du mois (AAAA-MM-JJ). */
  charger: (du: string, au: string, mensuel: boolean) => Promise<DonneesRapport>
  signataire?: string
  note?: string
}
interface Ligne { du: string; au: string; valeurs: Record<string, number> }

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const deux = (n: number) => String(n).padStart(2, '0')
const cle = (d: Date) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
const jour = (iso: string) => new Date(`${iso}T12:00:00`)
const plus = (iso: string, n: number) => { const d = jour(iso); d.setDate(d.getDate() + n); return cle(d) }
const court = (iso: string) => jour(iso).toLocaleDateString('fr-FR')
const long = (iso: string) =>
  jour(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')
const lundi = (iso: string) => plus(iso, -((jour(iso).getDay() + 6) % 7))
const echapper = (v: string) =>
  v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

function cleDuJour(date: FaitRapport['date']): string {
  if (!date) return ''
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date
  const d = new Date(date)
  return Number.isNaN(d.getTime()) ? '' : cle(d)
}

export function periodeRapport(reference: string, mensuel: boolean): { du: string; au: string } {
  if (!mensuel) { const du = lundi(reference); return { du, au: plus(du, 6) } }
  const d = jour(reference)
  return { du: cle(new Date(d.getFullYear(), d.getMonth(), 1)), au: cle(new Date(d.getFullYear(), d.getMonth() + 1, 0)) }
}

export function lignesRapport(du: string, au: string, mensuel: boolean, colonnes: ColonneRapport[], faits: FaitRapport[]): Ligne[] {
  const lignes: Ligne[] = []
  for (let debut = du; debut <= au; ) {
    const dimanche = mensuel ? plus(lundi(debut), 6) : debut
    const fin = dimanche > au ? au : dimanche
    lignes.push({ du: debut, au: fin, valeurs: Object.fromEntries(colonnes.map((c) => [c.cle, 0])) })
    debut = plus(fin, 1)
  }
  for (const f of faits) {
    const j = cleDuJour(f.date)
    const l = lignes.find((x) => j >= x.du && j <= x.au)
    if (l) for (const c of Array.from(new Set(f.cles))) if (c in l.valeurs) l.valeurs[c] += 1
  }
  return lignes
}

const titreLigne = (l: Ligne, mensuel: boolean) =>
  mensuel
    ? l.du === l.au ? `Le ${jour(l.du).getDate()}` : `Du ${jour(l.du).getDate()} au ${jour(l.au).getDate()}`
    : JOURS[jour(l.du).getDay()]

const somme = (lignes: Ligne[], c: string) => lignes.reduce((s, l) => s + l.valeurs[c], 0)

export function htmlRapport(r: {
  service: string; chu?: string | null; signataire: string; mensuel: boolean; du: string; au: string
  colonnes: ColonneRapport[]; lignes: Ligne[]
}): string {
  const { mensuel, colonnes, lignes } = r
  const type = mensuel ? 'mensuel' : 'hebdomadaire'
  const large = colonnes.length > 7
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Rapport ${type} — ${echapper(r.service)} — ${court(r.du)}</title>
<style>
  @page { size: A4 ${large ? 'landscape' : 'portrait'}; margin: 14mm; }
  body { font-family: Arial, sans-serif; color: #000; font-size: ${large ? 12 : 13}px; margin: 0; }
  .entete { text-align: center; line-height: 1.5; margin-bottom: 18px; }
  h1, h2 { text-align: center; margin: 0 0 8px; }
  h1 { font-size: 17px; } h2 { font-size: 15px; margin-bottom: 20px; }
  table { border-collapse: collapse; width: 100%; }
  th, td { border: 1px solid #000; padding: 8px 5px; text-align: center; }
  th:first-child { text-align: left; white-space: nowrap; } small { font-weight: normal; }
  .total * { font-weight: bold; } .total { background: #f1f5f9; }
  .signature { margin-top: 30px; text-align: right; padding-right: 24px; }
</style></head><body>
<div class="entete">MINISTÈRE DE LA SANTÉ PUBLIQUE${r.chu ? `<br><b>${echapper(r.chu)}</b>` : ''}</div>
<h1>SERVICE : ${echapper(r.service.toUpperCase())}</h1>
<h2>RAPPORT ${type.toUpperCase()} du ${long(r.du)} au ${long(r.au)}</h2>
<table><thead><tr><th>${mensuel ? 'Semaine' : 'Jour'}</th>${colonnes.map((c) => `<th>${echapper(c.titre)}</th>`).join('')}</tr></thead><tbody>
${lignes.map((l) => `<tr><th>${titreLigne(l, mensuel)}${mensuel ? '' : `<br><small>${court(l.du)}</small>`}</th>${colonnes.map((c) => `<td>${deux(l.valeurs[c.cle])}</td>`).join('')}</tr>`).join('')}
<tr class="total"><th>TOTAL</th>${colonnes.map((c) => `<td>${deux(somme(lignes, c.cle))}</td>`).join('')}</tr></tbody></table>
<p class="signature">${echapper(r.signataire)}</p>
<script>window.onload = function () { setTimeout(function () { window.print(); }, 300); };</script>
</body></html>`
}

const BOUTON = 'rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-semibold text-[#334155] hover:bg-[#F8F9FB]'

export default function RapportService({ service, chu, colonnes: fixes, charger, signataire = 'Le Major de service', note }: Props) {
  const [mensuel, setMensuel] = useState(false)
  const [reference, setReference] = useState(() => cle(new Date()))
  const [essai, setEssai] = useState(0)
  const [recu, setRecu] = useState<{ cle: string; donnees: DonneesRapport | null } | null>(null)
  const [corrections, setCorrections] = useState<Record<string, number>>({})
  const chargerRef = useRef(charger)
  useEffect(() => { chargerRef.current = charger })

  const { du, au } = periodeRapport(reference, mensuel)
  const demande = `${du}|${au}|${essai}`

  useEffect(() => {
    let actif = true
    const [d, a] = demande.split('|')
    chargerRef.current(d, a, mensuel)
      .then((donnees) => { if (actif) setRecu({ cle: demande, donnees }) })
      .catch(() => { if (actif) setRecu({ cle: demande, donnees: null }) })
    return () => { actif = false }
  }, [demande, mensuel])

  const pret = recu?.cle === demande
  const donnees = pret ? recu.donnees : null
  const colonnes = useMemo(() => donnees?.colonnes ?? fixes ?? [], [donnees, fixes])
  const lignes = useMemo(
    () =>
      lignesRapport(du, au, mensuel, colonnes, donnees?.faits ?? []).map((l) => ({
        ...l,
        valeurs: Object.fromEntries(colonnes.map((c) => [c.cle, corrections[`${l.du}|${c.cle}`] ?? l.valeurs[c.cle]])),
      })),
    [du, au, mensuel, colonnes, donnees, corrections],
  )

  const changer = (action: () => void) => { setCorrections({}); action() }
  const decaler = (sens: 1 | -1) =>
    changer(() => {
      if (!mensuel) return setReference(plus(du, 7 * sens))
      const d = jour(du)
      setReference(cle(new Date(d.getFullYear(), d.getMonth() + sens, 1)))
    })
  const recalculer = () => changer(() => setEssai((n) => n + 1))

  const exporter = () => {
    const w = window.open('', '_blank', 'width=1000,height=900')
    if (!w) return void alerteModale('Autorisez les fenêtres pop-up pour exporter le rapport.')
    w.document.write(htmlRapport({ service, chu, signataire, mensuel, du, au, colonnes, lignes }))
    w.document.close()
  }

  return (
    <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 print:hidden" data-rapport-service>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0F172A]">Rapport {mensuel ? 'mensuel' : 'hebdomadaire'} : {service}</h2>
          <p className="text-sm text-[#64748B]">Les nombres sont calculés ; cliquez sur un nombre pour le corriger avant l&apos;export.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={recalculer} className={BOUTON}>Recalculer</button>
          <button
            type="button"
            onClick={exporter}
            disabled={!donnees}
            className="rounded-xl bg-[#006A8C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#005A78] disabled:opacity-50"
          >
            Exporter en PDF
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl bg-[#F1F5F9] p-1">
          {[false, true].map((m) => (
            <button
              key={String(m)}
              type="button"
              aria-pressed={mensuel === m}
              onClick={() => changer(() => setMensuel(m))}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${mensuel === m ? 'bg-white text-[#006A8C] shadow-sm' : 'text-[#64748B]'}`}
            >
              {m ? 'Mensuel' : 'Hebdomadaire'}
            </button>
          ))}
        </div>
        <button type="button" aria-label="Période précédente" onClick={() => decaler(-1)} className={BOUTON}>‹</button>
        <span className="text-sm font-semibold text-[#0F172A]">Du {long(du)} au {long(au)}</span>
        <button type="button" aria-label="Période suivante" onClick={() => decaler(1)} className={BOUTON}>›</button>
      </div>

      {!pret ? (
        <p className="py-12 text-center text-sm text-[#64748B]">Calcul du rapport…</p>
      ) : !donnees ? (
        <p className="py-8 text-center text-sm text-[#64748B]">
          Le rapport n&apos;a pas pu être calculé.{' '}
          <button type="button" onClick={recalculer} className="font-semibold text-[#006A8C] underline">Réessayer</button>
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-center text-sm">
            <thead className="bg-[#F8F9FB] text-[#475569]">
              <tr>
                <th className="border border-[#E2E8F0] px-3 py-2.5 text-left">{mensuel ? 'Semaine' : 'Jour'}</th>
                {colonnes.map((c) => <th key={c.cle} className="border border-[#E2E8F0] px-2 py-2.5">{c.titre}</th>)}
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.du}>
                  <th className="border border-[#E2E8F0] px-3 py-1.5 text-left font-semibold text-[#0F172A]">
                    {titreLigne(l, mensuel)}
                    {!mensuel && <span className="block text-xs font-normal text-[#64748B]">{court(l.du)}</span>}
                  </th>
                  {colonnes.map((c) => (
                    <td key={c.cle} className="border border-[#E2E8F0] px-1 py-1">
                      <input
                        type="number"
                        min={0}
                        aria-label={`${c.titre}, ${titreLigne(l, mensuel)}`}
                        value={l.valeurs[c.cle]}
                        onChange={(e) => {
                          const n = Math.max(0, parseInt(e.target.value, 10) || 0)
                          setCorrections((x) => ({ ...x, [`${l.du}|${c.cle}`]: n }))
                        }}
                        onFocus={(e) => e.target.select()}
                        className={`h-9 w-16 rounded-lg border border-transparent bg-transparent text-center text-sm hover:border-[#E2E8F0] focus:border-[#006A8C] focus:bg-white focus:outline-none ${l.valeurs[c.cle] === 0 ? 'text-[#94A3B8]' : 'font-semibold text-[#0F172A]'}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="bg-[#EAF4F8] font-bold text-[#0F172A]">
                <th className="border border-[#E2E8F0] px-3 py-2.5 text-left">TOTAL</th>
                {colonnes.map((c) => <td key={c.cle} className="border border-[#E2E8F0] px-1 py-2.5">{somme(lignes, c.cle)}</td>)}
              </tr>
            </tbody>
          </table>
          {note && <p className="mt-3 text-left text-xs text-[#64748B]">{note}</p>}
        </div>
      )}
    </section>
  )
}
