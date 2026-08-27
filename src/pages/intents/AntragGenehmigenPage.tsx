import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { StatusBadge } from '@/components/StatusBadge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  IconCheck,
  IconX,
  IconClipboardList,
  IconCalendar,
  IconUser,
  IconArrowLeft,
  IconChevronRight,
} from '@tabler/icons-react';
import { useDashboardData } from '@/hooks/useDashboardData';
import type { Abwesenheitsantraege, Mitarbeiterverwaltung, Vertretungsregelungen } from '@/types/app';
import { LivingAppsService, extractRecordId } from '@/services/livingAppsService';

const WIZARD_STEPS = [
  { label: 'Ausstehende Anträge' },
  { label: 'Antrag prüfen' },
  { label: 'Ergebnis' },
];

function countArbeitstage(von: string, bis: string): number {
  if (!von || !bis) return 0;
  const start = new Date(von);
  const end = new Date(bis);
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function formatDate(dateStr: string | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getMitarbeiterName(m: Mitarbeiterverwaltung | undefined): string {
  if (!m) return 'Unbekannt';
  const parts = [m.fields.vorname, m.fields.nachname].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : 'Unbekannt';
}

export default function AntragGenehmigenPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { abwesenheitsantraege, loading, error, fetchAll, mitarbeiterverwaltungMap, vertretungsregelungenMap } = useDashboardData();

  const initialStep = (() => {
    const s = parseInt(searchParams.get('step') ?? '', 10);
    if (s >= 1 && s <= 3) return s;
    return 1;
  })();

  const [currentStep, setCurrentStep] = useState(initialStep);
  const [selectedAntrag, setSelectedAntrag] = useState<Abwesenheitsantraege | null>(null);
  const [kommentar, setKommentar] = useState('');
  const [decision, setDecision] = useState<'genehmigt' | 'abgelehnt' | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync step to URL
  useEffect(() => {
    const params = new URLSearchParams(searchParams);
    if (currentStep > 1) {
      params.set('step', String(currentStep));
    } else {
      params.delete('step');
    }
    setSearchParams(params, { replace: true });
  }, [currentStep, searchParams, setSearchParams]);

  // Deep-linking: antragId in URL
  useEffect(() => {
    if (loading) return;
    const antragId = searchParams.get('antragId');
    if (antragId && abwesenheitsantraege.length > 0) {
      const found = abwesenheitsantraege.find(a => a.record_id === antragId);
      if (found) {
        setSelectedAntrag(found);
        setCurrentStep(2);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, abwesenheitsantraege]);

  const ausstehend = useMemo(() => {
    return abwesenheitsantraege.filter(a => {
      const key = a.fields.genehmigungsstatus?.key;
      return !key || key === 'ausstehend';
    });
  }, [abwesenheitsantraege]);

  const selectedMitarbeiter = useMemo((): Mitarbeiterverwaltung | undefined => {
    if (!selectedAntrag) return undefined;
    const id = extractRecordId(selectedAntrag.fields.antragsteller);
    if (!id) return undefined;
    return mitarbeiterverwaltungMap.get(id);
  }, [selectedAntrag, mitarbeiterverwaltungMap]);

  const selectedVertretung = useMemo((): Vertretungsregelungen | undefined => {
    if (!selectedAntrag) return undefined;
    const id = extractRecordId(selectedAntrag.fields.vertretungsregelung);
    if (!id) return undefined;
    return vertretungsregelungenMap.get(id);
  }, [selectedAntrag, vertretungsregelungenMap]);

  const arbeitstage = useMemo(() => {
    if (!selectedAntrag?.fields.abwesenheit_von || !selectedAntrag?.fields.abwesenheit_bis) return 0;
    return countArbeitstage(selectedAntrag.fields.abwesenheit_von, selectedAntrag.fields.abwesenheit_bis);
  }, [selectedAntrag]);

  function handleSelectAntrag(antrag: Abwesenheitsantraege) {
    setSelectedAntrag(antrag);
    setKommentar('');
    setSaveError(null);
    setCurrentStep(2);
  }

  async function handleEntscheidung(entscheidung: 'genehmigt' | 'abgelehnt') {
    if (!selectedAntrag) return;
    setSaving(true);
    setSaveError(null);
    try {
      await LivingAppsService.updateAbwesenheitsantraegeEntry(selectedAntrag.record_id, {
        genehmigungsstatus: entscheidung,
        kommentar_vorgesetzter: kommentar,
      });

      if (entscheidung === 'genehmigt' && selectedMitarbeiter) {
        const currentGenommen = selectedMitarbeiter.fields.urlaubstage_genommen ?? 0;
        const gesamt = selectedMitarbeiter.fields.urlaubstage_gesamt ?? 0;
        const newGenommen = currentGenommen + arbeitstage;
        const newVerbleibend = gesamt - newGenommen;
        await LivingAppsService.updateMitarbeiterverwaltungEntry(selectedMitarbeiter.record_id, {
          urlaubstage_genommen: newGenommen,
          urlaubstage_verbleibend: newVerbleibend,
        });
      }

      await fetchAll();
      setDecision(entscheidung);
      setCurrentStep(3);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Fehler beim Speichern');
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setSelectedAntrag(null);
    setKommentar('');
    setDecision(null);
    setSaveError(null);
    setCurrentStep(1);
    const params = new URLSearchParams(searchParams);
    params.delete('antragId');
    params.delete('step');
    setSearchParams(params, { replace: true });
  }

  // --- Step 1: Ausstehende Anträge ---
  function renderStep1() {
    if (ausstehend.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center">
            <IconClipboardList size={26} className="text-muted-foreground" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground mb-1">Keine ausstehenden Anträge</h3>
            <p className="text-sm text-muted-foreground">Alle Anträge wurden bereits bearbeitet.</p>
          </div>
          <a href="#/" className="text-sm text-primary hover:underline">Zum Dashboard</a>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {ausstehend.length} {ausstehend.length === 1 ? 'Antrag wartet' : 'Anträge warten'} auf deine Entscheidung.
        </p>
        <div className="grid grid-cols-1 gap-3">
          {ausstehend.map(antrag => {
            const mitarbeiterId = extractRecordId(antrag.fields.antragsteller);
            const mitarbeiter = mitarbeiterId ? mitarbeiterverwaltungMap.get(mitarbeiterId) : undefined;
            const name = getMitarbeiterName(mitarbeiter);
            const von = antrag.fields.abwesenheit_von;
            const bis = antrag.fields.abwesenheit_bis;
            const tage = von && bis ? countArbeitstage(von, bis) : 0;
            return (
              <div
                key={antrag.record_id}
                className="rounded-2xl border bg-card p-4 flex flex-col gap-3 overflow-hidden"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <IconUser size={16} className="text-primary" />
                      </div>
                      <span className="font-semibold text-foreground truncate">{name}</span>
                    </div>
                    {mitarbeiter?.fields.abteilung && (
                      <p className="text-xs text-muted-foreground mt-1 ml-10 truncate">
                        {mitarbeiter.fields.abteilung}
                        {mitarbeiter.fields.position ? ` · ${mitarbeiter.fields.position}` : ''}
                      </p>
                    )}
                  </div>
                  <StatusBadge statusKey="ausstehend" label="Ausstehend" />
                </div>

                <div className="flex flex-wrap gap-3 text-sm text-muted-foreground ml-0">
                  <span className="flex items-center gap-1">
                    <IconCalendar size={14} className="shrink-0" />
                    {formatDate(von)} – {formatDate(bis)}
                  </span>
                  <span className="font-medium text-foreground">{tage} Arbeitstag{tage !== 1 ? 'e' : ''}</span>
                </div>

                {antrag.fields.abwesenheitsgrund && (
                  <div className="text-sm">
                    <span className="text-muted-foreground">Grund: </span>
                    <span className="text-foreground">{antrag.fields.abwesenheitsgrund.label}</span>
                  </div>
                )}

                {antrag.fields.bemerkungen_antrag && (
                  <p className="text-sm text-muted-foreground line-clamp-2 italic">
                    "{antrag.fields.bemerkungen_antrag}"
                  </p>
                )}

                <Button
                  className="w-full mt-1"
                  onClick={() => handleSelectAntrag(antrag)}
                >
                  Prüfen
                  <IconChevronRight size={16} className="ml-1" />
                </Button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // --- Step 2: Antrag prüfen & entscheiden ---
  function renderStep2() {
    if (!selectedAntrag) return null;
    const von = selectedAntrag.fields.abwesenheit_von;
    const bis = selectedAntrag.fields.abwesenheit_bis;

    return (
      <div className="space-y-4">
        {/* Mitarbeiter Card */}
        {selectedMitarbeiter && (
          <div className="rounded-2xl border bg-card p-4 space-y-2 overflow-hidden">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Antragsteller</h3>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                <IconUser size={20} className="text-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-foreground truncate">{getMitarbeiterName(selectedMitarbeiter)}</p>
                {(selectedMitarbeiter.fields.abteilung || selectedMitarbeiter.fields.position) && (
                  <p className="text-xs text-muted-foreground truncate">
                    {[selectedMitarbeiter.fields.abteilung, selectedMitarbeiter.fields.position].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t mt-2">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Gesamt</p>
                <p className="font-bold text-lg text-foreground">{selectedMitarbeiter.fields.urlaubstage_gesamt ?? '—'}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Genommen</p>
                <p className="font-bold text-lg text-foreground">{selectedMitarbeiter.fields.urlaubstage_genommen ?? 0}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Verbleibend</p>
                <p className={`font-bold text-lg ${(selectedMitarbeiter.fields.urlaubstage_verbleibend ?? 0) < arbeitstage ? 'text-destructive' : 'text-foreground'}`}>
                  {selectedMitarbeiter.fields.urlaubstage_verbleibend ?? '—'}
                </p>
              </div>
            </div>
            {(selectedMitarbeiter.fields.urlaubstage_verbleibend ?? 0) < arbeitstage && (
              <p className="text-xs text-destructive font-medium">
                Achtung: Nicht genug Urlaubstage verbleibend ({arbeitstage} beantragt, {selectedMitarbeiter.fields.urlaubstage_verbleibend ?? 0} verfügbar)
              </p>
            )}
          </div>
        )}

        {/* Zeitraum & Grund */}
        <div className="rounded-2xl border bg-card p-4 space-y-3 overflow-hidden">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Abwesenheitsdetails</h3>
          <div className="flex flex-wrap gap-4 text-sm">
            <div>
              <p className="text-muted-foreground text-xs mb-0.5">Zeitraum</p>
              <p className="font-medium text-foreground">{formatDate(von)} – {formatDate(bis)}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs mb-0.5">Arbeitstage</p>
              <p className="font-medium text-foreground">{arbeitstage} Tag{arbeitstage !== 1 ? 'e' : ''}</p>
            </div>
            {selectedAntrag.fields.abwesenheitsgrund && (
              <div>
                <p className="text-muted-foreground text-xs mb-0.5">Grund</p>
                <p className="font-medium text-foreground">{selectedAntrag.fields.abwesenheitsgrund.label}</p>
              </div>
            )}
          </div>
          {selectedAntrag.fields.bemerkungen_antrag && (
            <div>
              <p className="text-muted-foreground text-xs mb-0.5">Bemerkungen des Antragstellers</p>
              <p className="text-sm text-foreground bg-muted/50 rounded-lg p-3 italic">
                "{selectedAntrag.fields.bemerkungen_antrag}"
              </p>
            </div>
          )}
        </div>

        {/* Vertretungsregelung */}
        {selectedVertretung && (
          <div className="rounded-2xl border bg-card p-4 space-y-2 overflow-hidden">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Vertretungsregelung</h3>
            <div className="flex flex-wrap gap-4 text-sm">
              {selectedVertretung.fields.verfuegbar_von && (
                <div>
                  <p className="text-muted-foreground text-xs mb-0.5">Verfügbar von</p>
                  <p className="font-medium text-foreground">{formatDate(selectedVertretung.fields.verfuegbar_von)}</p>
                </div>
              )}
              {selectedVertretung.fields.verfuegbar_bis && (
                <div>
                  <p className="text-muted-foreground text-xs mb-0.5">Verfügbar bis</p>
                  <p className="font-medium text-foreground">{formatDate(selectedVertretung.fields.verfuegbar_bis)}</p>
                </div>
              )}
            </div>
            {selectedVertretung.fields.bemerkungen_vertretung && (
              <div>
                <p className="text-muted-foreground text-xs mb-0.5">Bemerkungen zur Vertretung</p>
                <p className="text-sm text-foreground bg-muted/50 rounded-lg p-3">{selectedVertretung.fields.bemerkungen_vertretung}</p>
              </div>
            )}
          </div>
        )}

        {/* Kommentar */}
        <div className="rounded-2xl border bg-card p-4 space-y-2 overflow-hidden">
          <Label htmlFor="kommentar" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Kommentar (optional)
          </Label>
          <Textarea
            id="kommentar"
            placeholder="Dein Kommentar zur Entscheidung..."
            value={kommentar}
            onChange={e => setKommentar(e.target.value)}
            rows={3}
            className="resize-none w-full"
          />
        </div>

        {saveError && (
          <p className="text-sm text-destructive font-medium px-1">{saveError}</p>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <Button
            variant="outline"
            onClick={() => setCurrentStep(1)}
            disabled={saving}
            className="sm:w-auto"
          >
            <IconArrowLeft size={16} className="mr-1" />
            Zurück
          </Button>
          <div className="flex flex-col sm:flex-row gap-3 sm:ml-auto w-full sm:w-auto">
            <Button
              variant="destructive"
              onClick={() => handleEntscheidung('abgelehnt')}
              disabled={saving}
              className="w-full sm:w-auto"
            >
              <IconX size={16} className="mr-1" />
              {saving && decision === null ? 'Speichern...' : 'Ablehnen'}
            </Button>
            <Button
              className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white"
              onClick={() => handleEntscheidung('genehmigt')}
              disabled={saving}
            >
              <IconCheck size={16} className="mr-1" />
              {saving ? 'Speichern...' : 'Genehmigen'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // --- Step 3: Ergebnis ---
  function renderStep3() {
    const approved = decision === 'genehmigt';
    const name = getMitarbeiterName(selectedMitarbeiter);
    const von = selectedAntrag?.fields.abwesenheit_von;
    const bis = selectedAntrag?.fields.abwesenheit_bis;

    return (
      <div className="flex flex-col items-center justify-center py-12 gap-6 text-center">
        <div className={`w-20 h-20 rounded-full flex items-center justify-center ${approved ? 'bg-green-100' : 'bg-muted'}`}>
          {approved
            ? <IconCheck size={40} className="text-green-600" stroke={2.5} />
            : <IconX size={40} className="text-muted-foreground" stroke={2.5} />
          }
        </div>

        <div className="space-y-2">
          <h2 className={`text-2xl font-bold ${approved ? 'text-green-700' : 'text-foreground'}`}>
            {approved ? 'Antrag genehmigt' : 'Antrag abgelehnt'}
          </h2>
          {approved && selectedAntrag && (
            <div className="space-y-1">
              <p className="text-muted-foreground text-sm">
                Der Antrag von <span className="font-semibold text-foreground">{name}</span> wurde genehmigt.
              </p>
              <p className="text-muted-foreground text-sm">
                Zeitraum: {formatDate(von)} – {formatDate(bis)} ({arbeitstage} Arbeitstag{arbeitstage !== 1 ? 'e' : ''})
              </p>
            </div>
          )}
          {!approved && (
            <p className="text-muted-foreground text-sm">
              Der Antrag von <span className="font-semibold text-foreground">{name}</span> wurde abgelehnt.
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <Button onClick={handleReset} variant="outline">
            Nächsten Antrag prüfen
          </Button>
          <Button asChild>
            <a href="#/">Zum Dashboard</a>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <IntentWizardShell
      title="Anträge genehmigen"
      subtitle="Prüfe und entscheide über ausstehende Abwesenheitsanträge deiner Mitarbeiter."
      steps={WIZARD_STEPS}
      currentStep={currentStep}
      onStepChange={setCurrentStep}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {currentStep === 1 && renderStep1()}
      {currentStep === 2 && renderStep2()}
      {currentStep === 3 && renderStep3()}
    </IntentWizardShell>
  );
}
