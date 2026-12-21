'use client'

import { useState, useEffect, useMemo } from 'react'
import { getUtilisateurConnecte } from '@/lib/utilisateur'
import Link from 'next/link'
import AppShell from '@/components/layout/AppShell'
import { useLanguage } from '@/context/LanguageContext'
import { couleurOrigine, libelleOrigine, vientDeLExterieur } from '@/lib/service-origine'
import { KINE_API } from '@/lib/gateway'
import { kineFetch } from '@/lib/kine-fetch'

const API = KINE_API

interface Patient {
  id: number
  nom: string
  prenom: string
  numeroDossier?: string
  serviceOrigine?: string | null
}

interface RendezVous {
  id: number
  date: string
  heureDebut: string
  heureFin: string
  motif: string
  type: string
  statut: string
  patientId: number
  patient?: Patient
}

interface DemandeKine {
  id: string
  urgence: string
  createdAt: string
  patientId: string
}

function localDay(d = new Date()) {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
}

function estExterne(rdv: RendezVous) {
  return vientDeLExterieur(rdv.patient?.serviceOrigine)
}

export default function DashboardPage() {
  const { t } = useLanguage()

  const [rdvs, setRdvs] = useState<RendezVous[]>([])
  const [demandes, setDemandes] = useState<DemandeKine[]>([])

  const [nomUtilisateur, setNomUtilisateur] = useState('Utilisateur')
  const [recherche, setRecherche] = useState('')
  useEffect(() => {
    setNomUtilisateur(getUtilisateurConnecte().displayName)
  }, [])

  useEffect(() => {
    kineFetch(`${API}/rendezvous`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: RendezVous[]) => setRdvs(Array.isArray(d) ? d : []))
      .catch(() => setRdvs([]))

    fetch('/api/demandes-kine', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: DemandeKine[]) => setDemandes(Array.isArray(d) ? d : []))
      .catch(() => setDemandes([]))
  }, [])

  const stats = useMemo(() => {
    const today = localDay()
    const rdvAujourdhui = rdvs.filter((r) => r.date === today && r.statut !== 'annule')

    function urgenceDuRdv(rdv: RendezVous) {
      const numeroDossier = rdv.patient?.numeroDossier
      const demande = demandes.find((d) => d.patientId === numeroDossier)
      return demande?.urgence || 'NORMAL'
    }

    return {
      rdvAujourdhui: rdvAujourdhui.length,
      tresUrgent: rdvAujourdhui.filter((r) => urgenceDuRdv(r) === 'TRES_URGENT').length,
      urgent: rdvAujourdhui.filter((r) => urgenceDuRdv(r) === 'URGENT').length,
      normal: rdvAujourdhui.filter((r) => urgenceDuRdv(r) === 'NORMAL').length,
      interne: rdvAujourdhui.filter((r) => !estExterne(r)).length,
      externe: rdvAujourdhui.filter((r) => estExterne(r)).length,
      liste: rdvAujourdhui.sort((a, b) =>
        (a.heureDebut || '').localeCompare(b.heureDebut || ''),
      ),
    }
  }, [rdvs, demandes])

  const listeFiltree = useMemo(() => {
    const q = recherche.trim().toLowerCase()
    if (!q) return stats.liste
    return stats.liste.filter((rdv) => {
      const nomComplet = ((rdv.patient?.prenom || '') + ' ' + (rdv.patient?.nom || '')).toLowerCase()
      const motif = (rdv.motif || '').toLowerCase()
      return nomComplet.includes(q) || motif.includes(q)
    })
  }, [stats.liste, recherche])

  return (
    <AppShell showSearch={false}>
      {/* EN-TETE */}
      <div className="mb-2">
        <h2 className="text-3xl font-black text-[#004A66] tracking-tight">
          {'Bonjour, Kiné ' + nomUtilisateur + ' \u{1F60A}'}
        </h2>
        <p className="font-body-lg text-on-surface-variant mt-0.5">
          {t('dash_apercu')}
        </p>
      </div>

      {/* CARTES STATISTIQUES AUTOMATIQUES */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-3">
        {/* Patients (3 niveaux) */}
        <div className="bg-white rounded-2xl border border-[#F1F5F9] shadow-[0px_4px_10px_rgba(0,0,0,0.02)] p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">Répartition des patients</p>
            <span className="text-2xl font-black text-[#0F172A] tabular-nums">
              {stats.tresUrgent + stats.urgent + stats.normal}
            </span>
          </div>
          <div className="flex items-center justify-between mt-2">
            <p className="text-xs font-semibold text-red-600">Très urgent</p>
            <span className="text-sm font-bold text-red-600 tabular-nums">{stats.tresUrgent}</span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <p className="text-xs font-semibold text-orange-500">Urgent</p>
            <span className="text-sm font-bold text-orange-500 tabular-nums">{stats.urgent}</span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <p className="text-xs font-semibold text-blue-600">Normal</p>
            <span className="text-sm font-bold text-blue-600 tabular-nums">{stats.normal}</span>
          </div>
        </div>

        {/* Consultation interne */}
        <div className="bg-white rounded-2xl border border-[#F1F5F9] shadow-[0px_4px_10px_rgba(0,0,0,0.02)] p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Consultation interne
            </p>
            <span className="material-symbols-outlined text-teal-600">
              home_health
            </span>
          </div>
          <p className="text-4xl font-black text-[#006A8C] mt-2 tabular-nums">
            {stats.interne}
          </p>
        </div>

        {/* Consultation externe */}
        <div className="bg-white rounded-2xl border border-[#F1F5F9] shadow-[0px_4px_10px_rgba(0,0,0,0.02)] p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Consultation externe
            </p>
            <span className="material-symbols-outlined text-indigo-600">
              e911_emergency
            </span>
          </div>
          <p className="text-4xl font-black text-indigo-700 mt-2 tabular-nums">
            {stats.externe}
          </p>
        </div>
      </div>

      {/* BARRE DE RECHERCHE */}
      <div className="flex items-center gap-3 bg-white px-4 py-2.5 rounded-xl w-full max-w-md mb-4 border border-[#E2E8F0] focus-within:ring-2 focus-within:ring-[#006A8C]/20">
        <span className="material-symbols-outlined text-on-surface-variant text-base">search</span>
        <input
          type="text"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher un patient, un dossier..."
          className="bg-transparent border-none focus:outline-none focus:ring-0 text-sm w-full text-on-surface placeholder-on-surface-variant"
        />
      </div>

      {/* RDV DU JOUR (données réelles) */}
      <div className="bg-white rounded-2xl border border-[#F1F5F9] shadow-[0px_4px_10px_rgba(0,0,0,0.02)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F1F5F9] flex justify-between items-center bg-white">
          <div className="flex items-center gap-2">
            <h4 className="text-base font-black text-[#0F172A]">{t('dash_rdvDuJour')}</h4>
            <span className="bg-primary text-white text-xs font-bold rounded-full px-2.5 py-0.5">
              {stats.rdvAujourdhui}
            </span>
          </div>
          <Link
            href="/calendrier"
            className="text-[#006A8C] font-bold text-sm hover:underline"
          >
            {t('dash_voirTout')}
          </Link>
        </div>
        {listeFiltree.length === 0 ? (
          <div className="px-6 py-8 text-center text-on-surface-variant text-sm">
            {recherche ? 'Aucun résultat pour cette recherche.' : 'Aucun rendez-vous aujourd\'hui.'}
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9] max-h-[38vh] overflow-y-auto">
            {listeFiltree.map((rdv) => (
              <Link
                key={rdv.id}
                href={'/patients/' + rdv.patientId + '?from=dashboard'}
                className={'px-6 py-2.5 flex items-center gap-4 border-l-4 transition-colors hover:bg-surface-container-low ' + (estExterne(rdv) ? 'border-l-indigo-400' : 'border-l-teal-400')}
              >
                <div className="text-center min-w-[50px]">
                  <p className="text-xs font-bold tracking-widest uppercase text-primary">
                    {(rdv.heureDebut || '').slice(0, 5)}
                  </p>
                </div>
                <div className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs bg-teal-100 text-teal-700">
                  {(rdv.patient?.prenom?.[0] || '') +
                    (rdv.patient?.nom?.[0] || '')}
                </div>
                <p className="font-semibold text-on-surface flex-shrink-0">
                  {rdv.patient
                    ? `${rdv.patient.prenom} ${rdv.patient.nom}`
                    : 'Patient non identifié'}
                </p>
                <p className="text-sm text-on-surface-variant truncate flex-1">
                  {rdv.motif}
                </p>
                {rdv.statut === 'effectue' && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full flex-shrink-0 bg-emerald-100 text-emerald-700">
                    Effectué
                  </span>
                )}
                <span className={'text-[11px] font-bold px-2.5 py-1 rounded-full flex-shrink-0 ' + couleurOrigine(rdv.patient?.serviceOrigine)}>
                  {libelleOrigine(rdv.patient?.serviceOrigine)}
                </span>
                <span className="material-symbols-outlined text-on-surface-variant text-lg flex-shrink-0">
                  chevron_right
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  )
}
