'use client'

import { useState, useMemo, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import AppShell from '@/components/layout/AppShell'
import { useLanguage } from '@/context/LanguageContext'
import { KINE_API } from '@/lib/gateway'
import { kineFetch } from '@/lib/kine-fetch'
import { estMajorConnecte } from '@/lib/utilisateur'
import { couleurOrigine, libelleOrigine } from '@/lib/service-origine'

interface Patient {
  id: number; numeroDossier: string; nom: string; prenom: string
  dateNaissance: string; sexe: string; diagnostic: string
  statut: string; dateAdmission: string; dateDerniereVisite: string
  urgence?: string; alertes?: string; objectifs?: string
  remarques?: string; nomMedecinPrescripteur?: string; antecedents?: string
  serviceOrigine?: string | null
}

interface RendezVous {
  id: number; date: string; heureDebut: string; heureFin: string
  motif: string; type: string; statut: string; patientId: number
}

const API = KINE_API

export default function PatientsPage() {
  const { t } = useLanguage()
  const router = useRouter()
  const [detailsPatient, setDetailsPatient] = useState<Patient | null>(null)
  const [patients, setPatients] = useState<Patient[]>([])
  const [rdvs, setRdvs] = useState<RendezVous[]>([])
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState<number | null>(null)
  const [decalerRdv, setDecalerRdv] = useState<RendezVous | null>(null)
  const [nbSeances, setNbSeances] = useState<Record<string, number>>({})
  const [dDate, setDDate] = useState('')
  const [dHeure, setDHeure] = useState('')

  useEffect(() => {
    // Le Major n'a pas de fil du travail (il répartit les patients).
    if (estMajorConnecte()) {
      router.replace('/')
      return
    }
    kineFetch(`${API}/patients`, { cache: 'no-store' })
      .then(r => r.json())
      .then((data: Patient[]) => setPatients(Array.isArray(data) ? data : []))
      .catch(() => setPatients([]))

    kineFetch(`${API}/rendezvous`, { cache: 'no-store' })
      .then(r => r.json())
      .then((data: RendezVous[]) => setRdvs(Array.isArray(data) ? data : []))
      .catch(() => setRdvs([]))

    // Nombre de séances déjà faites par chaque patient (28/11/2026).
    kineFetch(`${API}/seances`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : []))
      .then((data: { patientId: number | string }[]) => {
        const c: Record<string, number> = {}
        if (Array.isArray(data)) data.forEach(s => { c[String(s.patientId)] = (c[String(s.patientId)] ?? 0) + 1 })
        setNbSeances(c)
      })
      .catch(() => setNbSeances({}))
  }, [router])

  // Prochain rendez-vous ENCORE OUVERT (planifié ou en cours) : les
  // rendez-vous effectués ou annulés ne comptent plus (avant, le plus ancien
  // rendez-vous, même terminé, servait à « Commencer » et « Décaler »).
  function rdvDuPatient(patientId: number): RendezVous | undefined {
    return rdvs
      .filter(r => r.patientId === patientId && ['planifie', 'en_cours'].includes(r.statut))
      .sort((a, b) =>
        (a.date + (a.heureDebut || '')).localeCompare(b.date + (b.heureDebut || '')),
      )[0]
  }

  const filtered = useMemo(() => {
    let list = patients.filter(p => p.statut !== 'archive')
    const s = search.trim().toLowerCase()
    if (s) list = list.filter(p =>
      (p.prenom + ' ' + p.nom).toLowerCase().includes(s) ||
      p.diagnostic?.toLowerCase().includes(s) ||
      libelleOrigine(p.serviceOrigine).toLowerCase().includes(s)
    )
    return list
  }, [search, patients])

  async function majRdv(rdvId: number, body: Partial<RendezVous>) {
    setRdvs(prev => prev.map(r => (r.id === rdvId ? { ...r, ...body } : r)))
    setMenuOpen(null)
    try {
      await kineFetch(`${API}/rendezvous/${rdvId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    } catch {
      // échec réseau : l'état local reste, on pourra recharger
    }
  }

  function commencer(rdv: RendezVous) {
    majRdv(rdv.id, { statut: 'en_cours' })
    router.push('/patients/' + rdv.patientId)
  }
  function ouvrirDecaler(rdv: RendezVous) {
    setDecalerRdv(rdv)
    setMenuOpen(null)
    setDDate(rdv.date || new Date().toLocaleDateString('sv-SE'))
    setDHeure((rdv.heureDebut || '09:00').slice(0, 5))
  }
  async function confirmerDecaler() {
    if (!decalerRdv) return
    const [h, m] = dHeure.split(':').map(Number)
    const fin = `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    await majRdv(decalerRdv.id, { date: dDate, heureDebut: dHeure, heureFin: fin, statut: 'planifie' })
    setDecalerRdv(null)
  }

  const nbActifs = filtered.length

  return (
    <AppShell searchPlaceholder={t('pat_rechercherPlaceholder')} showSearch={false}>
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-black text-[#004A66] tracking-tight">{t('pat_titre')}</h2>
          <p className="text-sm text-on-surface-variant mt-1">{nbActifs} {t('pat_enregistres')}</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="flex items-center gap-3 bg-surface border border-outline-variant px-4 py-2 rounded-xl flex-1 max-w-md">
          <span className="material-symbols-outlined text-on-surface-variant text-lg">search</span>
          <input type="text" placeholder={t('pat_rechercherPlaceholder')} value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-none focus:outline-none text-sm w-full text-on-surface placeholder:text-on-surface-variant" />
          {search && (
            <button onClick={() => setSearch('')} className="text-on-surface-variant hover:text-red-500 transition-colors flex-shrink-0">
              <span className="material-symbols-outlined text-lg">close</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-12 text-center text-on-surface-variant bg-white rounded-2xl border border-[#F1F5F9]">
          <span className="material-symbols-outlined text-4xl mb-2">search_off</span>
          <p className="mb-4">{t('pat_aucunTrouve')}</p>
          <button onClick={() => setSearch('')}
            className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-[#005a76]">
            {t('pat_voirTousPatients')}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(p => {
            const rdv = rdvDuPatient(p.id)
            return (
              <div key={p.id} className="bg-white rounded-2xl border border-[#F1F5F9] border-l-[5px] border-l-[#006A8C]/60 shadow-[0px_4px_10px_rgba(0,0,0,0.02)] p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-0">
                  <div className="min-w-0 md:w-52 md:flex-shrink-0">
                    <p className="font-bold text-[#0F172A]">{p.prenom} {p.nom}</p>
                    <p className="text-xs text-on-surface-variant">
                      {p.dateNaissance ? p.dateNaissance.slice(0, 10).split('-').reverse().join('/') : ''} {p.sexe ? '- ' + (p.sexe === 'M' ? t('cal_homme') : t('cal_femme')) : ''}
                    </p>
                  </div>

                  <div className="md:w-40 md:flex-shrink-0" title="Service d'origine du patient">
                    <span className={'inline-block text-[11px] font-bold px-2.5 py-1 rounded-full ' + couleurOrigine(p.serviceOrigine)}>
                      {libelleOrigine(p.serviceOrigine)}
                    </span>
                  </div>

                  <div className="md:flex-shrink-0">
                    <button onClick={() => setDetailsPatient(p)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors">
                      Détails
                      <span className="material-symbols-outlined text-sm">visibility</span>
                    </button>
                  </div>

                  {(() => {
                    const rdv = rdvDuPatient(p.id)
                    if (!rdv) {
                      return (
                        <div className="md:flex-shrink-0 md:w-44">
                          <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">Prochain rendez-vous</p>
                          <p className="text-xs text-on-surface-variant">Aucun rendez-vous</p>
                        </div>
                      )
                    }
                    const pad = (n: number) => String(n).padStart(2, '0')
                    const n = new Date()
                    const aujourdhui = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`
                    const maintenant = `${pad(n.getHours())}:${pad(n.getMinutes())}`
                    const heure = (rdv.heureDebut || '').slice(0, 5)
                    const enRetard = rdv.statut === 'planifie' && (rdv.date < aujourdhui || (rdv.date === aujourdhui && heure < maintenant))
                    return (
                      <div className="md:flex-shrink-0 md:w-44">
                        <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">Prochain rendez-vous</p>
                        <p className={'text-xs font-semibold ' + (enRetard ? 'text-red-600' : 'text-[#0F172A]')}>
                          {rdv.date.slice(0, 10).split('-').reverse().join('/')} à {heure}
                        </p>
                        <p className="text-[10px] font-bold uppercase tracking-wide">
                          {rdv.statut === 'en_cours'
                            ? <span className="text-[#006A8C]">En cours</span>
                            : enRetard
                              ? <span className="text-red-600">En retard</span>
                              : rdv.date === aujourdhui
                                ? <span className="text-emerald-700">Aujourd&apos;hui</span>
                                : null}
                        </p>
                      </div>
                    )
                  })()}

                  <div className="md:flex-shrink-0 md:w-24">
                    <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">Séances</p>
                    <p className="text-xs font-semibold text-[#0F172A]">{nbSeances[String(p.id)] ?? 0} faite{(nbSeances[String(p.id)] ?? 0) > 1 ? 's' : ''}</p>
                  </div>

                  <div className="md:flex-shrink-0 md:w-32">
                    <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">Dernière visite</p>
                    <p className="text-xs text-on-surface-variant">{p.dateDerniereVisite ? p.dateDerniereVisite.replace(/^(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1') : '-'}</p>
                  </div>

                  <div className="relative md:flex-shrink-0">
                    <button
                      onClick={() => setMenuOpen(menuOpen === p.id ? null : p.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-[#005a76] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Action
                      <span className="material-symbols-outlined text-sm">expand_more</span>
                    </button>

                    {menuOpen === p.id && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(null)} />
                        <div className="absolute right-0 z-50 mt-1 w-52 bg-white rounded-2xl border border-[#F1F5F9] shadow-xl overflow-hidden text-left">
                          {rdv ? (
                            <>
                              <button onClick={() => commencer(rdv)}
                                className="w-full px-4 py-2.5 text-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2">
                                <span className="material-symbols-outlined text-base text-emerald-600">play_circle</span>
                                Commencer
                              </button>
                              <button onClick={() => ouvrirDecaler(rdv)}
                                className="w-full px-4 py-2.5 text-sm text-on-surface hover:bg-surface-container-low flex items-center gap-2">
                                <span className="material-symbols-outlined text-base text-amber-600">event_repeat</span>
                                Décaler le RDV
                              </button>
                            </>
                          ) : (
                            <p className="px-4 py-3 text-xs text-on-surface-variant italic">Aucun rendez-vous actif</p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {decalerRdv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl border border-[#F1F5F9] shadow-2xl p-6 max-w-sm w-full mx-4">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-50 flex items-center justify-center">
                <span className="material-symbols-outlined text-amber-600">event_repeat</span>
              </div>
              <h3 className="text-lg font-black text-[#004A66]">Décaler le RDV</h3>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Date</label>
                <input type="date" value={dDate} onChange={e => setDDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant text-sm bg-surface focus:outline-none focus:ring-2 focus:ring-[#006A8C]/20" />
              </div>
              <div>
                <label className="text-xs font-semibold text-on-surface-variant mb-1 block">Heure</label>
                <input type="time" value={dHeure} onChange={e => setDHeure(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-outline-variant text-sm bg-surface focus:outline-none focus:ring-2 focus:ring-[#006A8C]/20" />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setDecalerRdv(null)}
                className="flex-1 px-4 py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container-low">
                Annuler
              </button>
              <button onClick={confirmerDecaler}
                className="flex-1 px-4 py-2.5 rounded-xl bg-primary text-white font-semibold text-sm hover:bg-[#005a76] shadow-sm">
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

      {detailsPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl p-6 max-w-lg w-full mx-4 max-h-[85vh] overflow-y-auto border border-[#F1F5F9]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black text-[#004A66] flex items-center gap-2">
                <span className="material-symbols-outlined text-blue-500">description</span>
                Détails de la prescription
              </h3>
              <button onClick={() => setDetailsPatient(null)} className="text-on-surface-variant hover:text-on-surface">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">Urgence</p>
                <p className="text-sm text-on-surface">{detailsPatient.urgence || 'Non renseigné'}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">Alertes</p>
                <p className="text-sm text-on-surface">{detailsPatient.alertes || 'Aucune'}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">Renseignements</p>
                <p className="text-sm text-on-surface">{detailsPatient.antecedents || 'Non renseigné'}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">Diagnostic</p>
                <p className="text-sm text-on-surface">{detailsPatient.diagnostic || 'Non renseigné'}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">Objectifs</p>
                <p className="text-sm text-on-surface">{detailsPatient.objectifs || 'Non renseigné'}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">Remarques</p>
                <p className="text-sm text-on-surface">{detailsPatient.remarques || 'Aucune'}</p>
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-1">Médecin prescripteur</p>
                <p className="text-sm text-on-surface">{detailsPatient.nomMedecinPrescripteur || 'Non renseigné'}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
