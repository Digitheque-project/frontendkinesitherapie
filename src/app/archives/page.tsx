'use client'

import { useEffect, useMemo, useState } from 'react'
import AppShell from '@/components/layout/AppShell'
import ArchiveModele, { infosPatientArchive, LignesArchive, texteDe, type ElementArchive } from '@/components/archive/ArchiveModele'
import { useLanguage } from '@/context/LanguageContext'
import { getSeances, type Seance } from '@/lib/api'

/**
 * Archives de la Kinésithérapie (21/12/2026) : présentation commune à tous les
 * services (ArchiveModele). Une ligne par patient, toutes ses séances dans le détail.
 */

const FILTRES: [string, string][] = [['kine', 'Kinésithérapeute']]

// Champs du bilan : portés par la séance, sinon par la fiche du patient.
type Complements = Partial<Record<'nomMedecinPrescripteur' | 'objectifs' | 'diagnostic' | 'diagnosticKine' | 'bilan' | 'bilanFonctionnel' | 'bilanIncapacite', string | null>>

function versElement(s: Seance): ElementArchive {
  const p = s.patient!
  const deSeance = s as unknown as Complements
  const duPatient = p as unknown as Complements
  const de = (k: keyof Complements) => deSeance[k] || duPatient[k] || null
  const horaire = [s.heureDebut, s.heureFin].map((h) => (h || '').slice(0, 5)).filter(Boolean).join(' - ')
  const bilan = deSeance.bilan || [duPatient.bilanFonctionnel, duPatient.bilanIncapacite].filter(Boolean).join(' — ') || null
  return {
    cle: String(s.id),
    patient: { id: String(s.patientId), nom: p.nom, prenom: p.prenom, infos: infosPatientArchive(p) },
    date: s.date || s.createdAt,
    heureMurale: Boolean(s.date),
    type: 'Séance de kinésithérapie',
    resume: [horaire, de('diagnosticKine') || de('diagnostic'), s.kine].filter(Boolean).join(' · '),
    statut: { texte: 'Validée', ton: 'ok' },
    criteres: { kine: s.kine },
    texte: texteDe(s),
    contenu: () => (
      <>
        <LignesArchive
          titre="Prescription et bilan"
          lignes={[
            ['Médecin prescripteur', de('nomMedecinPrescripteur')],
            ['Objectif du prescripteur', de('objectifs')],
            ['Diagnostic', de('diagnostic')],
            ['Diagnostic kinésithérapique', de('diagnosticKine')],
            ['Bilan', bilan],
          ]}
        />
        <LignesArchive
          titre="Séance"
          lignes={[
            ['Horaire', horaire],
            ['Kinésithérapeute', s.kine],
            ['Traitement', s.traitement],
            ['Évolution et suivi', s.evolution],
            ['Conseil', s.conseil],
          ]}
        />
      </>
    ),
  }
}

export default function ArchivesPage() {
  const { t } = useLanguage()
  const [seances, setSeances] = useState<Seance[] | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    getSeances()
      .then((data) => setSeances(Array.isArray(data) ? data : []))
      .catch(() => { setSeances([]); setErreur('Impossible de charger les archives.') })
  }, [])

  const elements = useMemo(() => (seances ?? []).filter((s) => s.patient).map(versElement), [seances])

  return (
    <AppShell searchPlaceholder={t('arc_rechercherPlaceholder')} showSearch={false}>
      <h2 className="mb-5 text-2xl font-black text-[#004A66] tracking-tight">{t('arc_titre')}</h2>
      <ArchiveModele
        service="Kinésithérapie"
        elements={elements}
        chargement={seances === null}
        erreur={erreur}
        motElement="séance"
        motPassage="jour"
        exemples="Nom du patient, diagnostic, traitement, kinésithérapeute…"
        filtres={FILTRES}
      />
    </AppShell>
  )
}
