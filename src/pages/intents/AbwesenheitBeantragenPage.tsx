import { useState, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IntentWizardShell } from '@/components/IntentWizardShell';
import { EntitySelectStep } from '@/components/EntitySelectStep';
import { useDashboardData } from '@/hooks/useDashboardData';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import type { Mitarbeiterverwaltung, Vertretungsregelungen } from '@/types/app';
import { LivingAppsService, createRecordUrl, extractRecordId } from '@/services/livingAppsService';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import { MitarbeiterverwaltungDialog } from '@/components/dialogs/MitarbeiterverwaltungDialog';
import { VertretungsregelungenDialog } from '@/components/dialogs/VertretungsregelungenDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  IconUser,
  IconCalendar,
  IconCheck,
  IconAlertTriangle,
  IconPlus,
  IconArrowLeft,
  IconArrowRight,
  IconCircleCheck,
  IconUsers,
  IconClipboardList,
} from '@tabler/icons-react';

const WIZARD_STEPS = [
  { label: 'Mitarbeiter' },
  { label: 'Zeitraum & Grund' },
  { label: 'Vertretung' },
  { label: 'Zusammenfassung' },
];

function countWorkingDays(von: string, bis: string): number {
  if (!von || !bis) return 0;
  const start = new Date(von);
  const end = new Date(bis);
  if (end < start) return 0;
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const day = cur.getDay();
    if (day !== 0 && day !== 6) count++;
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function formatDateDE(dateStr: string): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-');
  return `${d}.${m}.${y}`;
}

export default function AbwesenheitBeantragenPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialStep = (() => {
    const s = parseInt(searchParams.get('step') ?? '', 10);
    return s >= 1 && s <= 4 ? s : 1;
  })();

  const initialMitarbeiterId = searchParams.get('mitarbeiterId') ?? null;

  const { mitarbeiterverwaltung, vertretungsregelungen, loading, error, fetchAll } = useDashboardData();

  // Wizard state
  const [currentStep, setCurrentStep] = useState<number>(initialStep);
  const [selectedMitarbeiterId, setSelectedMitarbeiterId] = useState<string | null>(initialMitarbeiterId);

  // Step 2 state
  const [abwesenheitVon, setAbwesenheitVon] = useState('');
  const [abwesenheitBis, setAbwesenheitBis] = useState('');
  const [abwesenheitsgrund, setAbwesenheitsgrund] = useState('');
  const [bemerkungenAntrag, setBemerkungenAntrag] = useState('');

  // Step 3 state
  const [selectedVertretungId, setSelectedVertretungId] = useState<string | null>(null);
  const [vertretungDialogOpen, setVertretungDialogOpen] = useState(false);

  // Step 1 dialog
  const [mitarbeiterDialogOpen, setMitarbeiterDialogOpen] = useState(false);

  // Success state
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleStepChange = useCallback((step: number) => {
    setCurrentStep(step);
    const params = new URLSearchParams(searchParams);
    if (step > 1) {
      params.set('step', String(step));
    } else {
      params.delete('step');
    }
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const selectedMitarbeiter: Mitarbeiterverwaltung | null = useMemo(() => {
    if (!selectedMitarbeiterId) return null;
    return mitarbeiterverwaltung.find(m => m.record_id === selectedMitarbeiterId) ?? null;
  }, [selectedMitarbeiterId, mitarbeiterverwaltung]);

  // If we had an initial mitarbeiterId from URL and data is now loaded, auto-advance to step 2
  const handleSelectMitarbeiter = useCallback((id: string) => {
    setSelectedMitarbeiterId(id);
    handleStepChange(2);
  }, [handleStepChange]);

  const grundOptions = LOOKUP_OPTIONS['abwesenheitsantraege']?.['abwesenheitsgrund'] ?? [];

  const workingDays = useMemo(() => countWorkingDays(abwesenheitVon, abwesenheitBis), [abwesenheitVon, abwesenheitBis]);

  const verbleibend = selectedMitarbeiter?.fields.urlaubstage_verbleibend ?? 0;
  const gesamt = selectedMitarbeiter?.fields.urlaubstage_gesamt ?? 0;
  const genommen = selectedMitarbeiter?.fields.urlaubstage_genommen ?? 0;
  const warnOverBudget = workingDays > verbleibend && abwesenheitsgrund === 'erholungsurlaub';

  // Vertretungsregelungen for this employee
  const relevantVertretungen: Vertretungsregelungen[] = useMemo(() => {
    if (!selectedMitarbeiterId) return [];
    return vertretungsregelungen.filter(v => {
      const id = extractRecordId(v.fields.zu_vertretende_person);
      return id === selectedMitarbeiterId;
    });
  }, [vertretungsregelungen, selectedMitarbeiterId]);

  const selectedVertretung: Vertretungsregelungen | null = useMemo(() => {
    if (!selectedVertretungId) return null;
    return vertretungsregelungen.find(v => v.record_id === selectedVertretungId) ?? null;
  }, [selectedVertretungId, vertretungsregelungen]);

  // Vertretung person lookup
  const vertretungPersonName = useMemo(() => {
    if (!selectedVertretung) return null;
    const personId = extractRecordId(selectedVertretung.fields.vertretung_person);
    if (!personId) return null;
    const person = mitarbeiterverwaltung.find(m => m.record_id === personId);
    if (!person) return null;
    return `${person.fields.vorname ?? ''} ${person.fields.nachname ?? ''}`.trim();
  }, [selectedVertretung, mitarbeiterverwaltung]);

  const grundLabel = useMemo(() => {
    const opt = grundOptions.find(o => o.key === abwesenheitsgrund);
    return opt?.label ?? abwesenheitsgrund;
  }, [abwesenheitsgrund, grundOptions]);

  const handleSubmit = useCallback(async () => {
    if (!selectedMitarbeiterId) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const fields: Record<string, unknown> = {
        antragsteller: createRecordUrl(APP_IDS.MITARBEITERVERWALTUNG, selectedMitarbeiterId),
        abwesenheit_von: abwesenheitVon,
        abwesenheit_bis: abwesenheitBis,
        abwesenheitsgrund: abwesenheitsgrund,
        genehmigungsstatus: 'ausstehend',
      };
      if (bemerkungenAntrag.trim()) {
        fields.bemerkungen_antrag = bemerkungenAntrag.trim();
      }
      if (selectedVertretungId) {
        fields.vertretungsregelung = createRecordUrl(APP_IDS.VERTRETUNGSREGELUNGEN, selectedVertretungId);
      }
      await LivingAppsService.createAbwesenheitsantraegeEntry(fields as Parameters<typeof LivingAppsService.createAbwesenheitsantraegeEntry>[0]);
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unbekannter Fehler beim Absenden.');
    } finally {
      setSubmitting(false);
    }
  }, [selectedMitarbeiterId, abwesenheitVon, abwesenheitBis, abwesenheitsgrund, bemerkungenAntrag, selectedVertretungId]);

  const canProceedStep2 = abwesenheitVon && abwesenheitBis && abwesenheitsgrund && abwesenheitBis >= abwesenheitVon;

  // Vacation usage progress for display
  const urlaubPercent = gesamt > 0 ? Math.min(Math.round(((genommen + (abwesenheitsgrund === 'erholungsurlaub' ? workingDays : 0)) / gesamt) * 100), 100) : 0;
  const urlaubPercentCurrent = gesamt > 0 ? Math.min(Math.round((genommen / gesamt) * 100), 100) : 0;

  // Success screen
  if (submitted) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-col items-center justify-center py-24 gap-6 text-center">
          <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
            <IconCircleCheck size={32} className="text-green-600" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Antrag erfolgreich gestellt!</h2>
            <p className="text-muted-foreground max-w-sm">
              Der Abwesenheitsantrag für{' '}
              <span className="font-semibold text-foreground">
                {selectedMitarbeiter?.fields.vorname} {selectedMitarbeiter?.fields.nachname}
              </span>{' '}
              wurde eingereicht und wartet auf Genehmigung.
            </p>
          </div>
          <div className="flex gap-3 flex-wrap justify-center">
            <a href="#/">
              <Button variant="default">Zurück zum Dashboard</Button>
            </a>
            <Button
              variant="outline"
              onClick={() => {
                setSubmitted(false);
                setSelectedMitarbeiterId(null);
                setAbwesenheitVon('');
                setAbwesenheitBis('');
                setAbwesenheitsgrund('');
                setBemerkungenAntrag('');
                setSelectedVertretungId(null);
                handleStepChange(1);
              }}
            >
              Weiteren Antrag stellen
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <IntentWizardShell
      title="Abwesenheit beantragen"
      subtitle="Beantrage Urlaub oder Abwesenheit in wenigen Schritten."
      steps={WIZARD_STEPS}
      currentStep={currentStep}
      onStepChange={handleStepChange}
      loading={loading}
      error={error}
      onRetry={fetchAll}
    >
      {/* STEP 1: Mitarbeiter auswählen */}
      {currentStep === 1 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold mb-1">Mitarbeiter auswählen</h2>
            <p className="text-sm text-muted-foreground">Wähle den Mitarbeiter aus, für den du die Abwesenheit beantragen möchtest.</p>
          </div>
          <EntitySelectStep
            items={mitarbeiterverwaltung.map(m => ({
              id: m.record_id,
              title: `${m.fields.vorname ?? ''} ${m.fields.nachname ?? ''}`.trim() || '(Kein Name)',
              subtitle: [m.fields.abteilung, m.fields.position].filter(Boolean).join(' · '),
              icon: <IconUser size={18} className="text-primary" />,
              stats: m.fields.urlaubstage_verbleibend !== undefined
                ? [{ label: 'Verbleibende Urlaubstage', value: m.fields.urlaubstage_verbleibend }]
                : [],
            }))}
            onSelect={handleSelectMitarbeiter}
            searchPlaceholder="Mitarbeiter suchen..."
            emptyIcon={<IconUsers size={40} />}
            emptyText="Keine Mitarbeiter gefunden."
            createLabel="Neuen Mitarbeiter anlegen"
            onCreateNew={() => setMitarbeiterDialogOpen(true)}
            createDialog={
              <MitarbeiterverwaltungDialog
                open={mitarbeiterDialogOpen}
                onClose={() => setMitarbeiterDialogOpen(false)}
                onSubmit={async (fields) => {
                  const result = await LivingAppsService.createMitarbeiterverwaltungEntry(fields);
                  await fetchAll();
                  // Auto-select the newly created record
                  const entries = Object.entries(result as Record<string, unknown>);
                  if (entries.length > 0) {
                    const newId = entries[0][0] as string;
                    setSelectedMitarbeiterId(newId);
                    setMitarbeiterDialogOpen(false);
                    handleStepChange(2);
                  }
                }}
                mitarbeiterverwaltungList={mitarbeiterverwaltung}
                enablePhotoScan={AI_PHOTO_SCAN['Mitarbeiterverwaltung']}
                enablePhotoLocation={AI_PHOTO_LOCATION['Mitarbeiterverwaltung']}
              />
            }
          />
        </div>
      )}

      {/* STEP 2: Zeitraum & Grund */}
      {currentStep === 2 && selectedMitarbeiter && (
        <div className="space-y-5">
          {/* Selected employee summary */}
          <div className="rounded-xl border bg-card p-4 flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <IconUser size={18} className="text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate">
                {selectedMitarbeiter.fields.vorname} {selectedMitarbeiter.fields.nachname}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {[selectedMitarbeiter.fields.abteilung, selectedMitarbeiter.fields.position].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-muted-foreground">Resturlaub</p>
              <p className="text-lg font-bold text-primary">{verbleibend ?? '—'}</p>
              <p className="text-xs text-muted-foreground">von {gesamt} Tagen</p>
            </div>
          </div>

          {/* Vacation progress bar */}
          {gesamt > 0 && (
            <div className="rounded-xl border bg-card p-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-muted-foreground">Urlaubstage</span>
                <span className="font-semibold">{urlaubPercentCurrent}% verbraucht</span>
              </div>
              <div className="h-2.5 rounded-full bg-muted overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${urlaubPercent >= 100 ? 'bg-red-500' : urlaubPercent >= 80 ? 'bg-amber-500' : 'bg-primary'}`}
                  style={{ width: `${urlaubPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Genommen: <span className="font-semibold text-foreground">{genommen}</span></span>
                <span>Gesamt: {gesamt} Tage</span>
              </div>
            </div>
          )}

          {/* Date pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="von">Abwesenheit von <span className="text-destructive">*</span></Label>
              <Input
                id="von"
                type="date"
                value={abwesenheitVon}
                onChange={e => {
                  setAbwesenheitVon(e.target.value);
                  if (abwesenheitBis && e.target.value > abwesenheitBis) {
                    setAbwesenheitBis(e.target.value);
                  }
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bis">Abwesenheit bis <span className="text-destructive">*</span></Label>
              <Input
                id="bis"
                type="date"
                value={abwesenheitBis}
                min={abwesenheitVon || undefined}
                onChange={e => setAbwesenheitBis(e.target.value)}
              />
            </div>
          </div>

          {/* Live calculation */}
          {abwesenheitVon && abwesenheitBis && abwesenheitBis >= abwesenheitVon && (
            <div className={`rounded-xl border p-4 flex items-center gap-3 ${warnOverBudget ? 'border-amber-300 bg-amber-50' : 'border-green-200 bg-green-50'}`}>
              {warnOverBudget
                ? <IconAlertTriangle size={20} className="text-amber-600 shrink-0" />
                : <IconCalendar size={20} className="text-green-600 shrink-0" />
              }
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-semibold ${warnOverBudget ? 'text-amber-800' : 'text-green-800'}`}>
                  {workingDays} Arbeitstag{workingDays !== 1 ? 'e' : ''} ausgewählt
                  ({formatDateDE(abwesenheitVon)} – {formatDateDE(abwesenheitBis)})
                </p>
                {warnOverBudget && (
                  <p className="text-xs text-amber-700 mt-0.5">
                    Achtung: Du beantragst mehr Urlaubstage ({workingDays}) als noch verfügbar ({verbleibend}).
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Grund */}
          <div className="space-y-1.5">
            <Label htmlFor="grund">Abwesenheitsgrund <span className="text-destructive">*</span></Label>
            <select
              id="grund"
              value={abwesenheitsgrund}
              onChange={e => setAbwesenheitsgrund(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            >
              <option value="">— Bitte auswählen —</option>
              {grundOptions.map(opt => (
                <option key={opt.key} value={opt.key}>{opt.label}</option>
              ))}
            </select>
          </div>

          {/* Bemerkungen */}
          <div className="space-y-1.5">
            <Label htmlFor="bemerkungen">Bemerkungen (optional)</Label>
            <Textarea
              id="bemerkungen"
              placeholder="Zusätzliche Informationen zum Antrag..."
              value={bemerkungenAntrag}
              onChange={e => setBemerkungenAntrag(e.target.value)}
              rows={3}
            />
          </div>

          {/* Navigation */}
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => handleStepChange(1)} className="gap-2">
              <IconArrowLeft size={16} /> Zurück
            </Button>
            <Button
              onClick={() => handleStepChange(3)}
              disabled={!canProceedStep2}
              className="gap-2 flex-1 sm:flex-none"
            >
              Weiter <IconArrowRight size={16} />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Vertretung einrichten */}
      {currentStep === 3 && selectedMitarbeiter && (
        <div className="space-y-5">
          {/* Summary bar */}
          <div className="rounded-xl border bg-card p-4 space-y-1">
            <div className="flex items-center gap-2">
              <IconUser size={16} className="text-muted-foreground shrink-0" />
              <span className="text-sm font-medium truncate">
                {selectedMitarbeiter.fields.vorname} {selectedMitarbeiter.fields.nachname}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <IconCalendar size={16} className="text-muted-foreground shrink-0" />
              <span className="text-sm text-muted-foreground">
                {formatDateDE(abwesenheitVon)} – {formatDateDE(abwesenheitBis)}
                {' '}({workingDays} Arbeitstag{workingDays !== 1 ? 'e' : ''})
              </span>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold mb-1">Vertretung auswählen (optional)</h2>
            <p className="text-sm text-muted-foreground">
              Wähle eine bestehende Vertretungsregelung aus oder lege eine neue an. Du kannst diesen Schritt auch überspringen.
            </p>
          </div>

          {/* Existing Vertretungen */}
          {relevantVertretungen.length === 0 ? (
            <div className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
              <IconUsers size={32} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm">Keine Vertretungsregelungen vorhanden.</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setVertretungDialogOpen(true)}
                className="mt-3 gap-2"
              >
                <IconPlus size={14} /> Neue Vertretung anlegen
              </Button>
            </div>
          ) : (
            <div className="space-y-2">
              {relevantVertretungen.map(v => {
                const personId = extractRecordId(v.fields.vertretung_person);
                const person = personId ? mitarbeiterverwaltung.find(m => m.record_id === personId) : null;
                const personName = person
                  ? `${person.fields.vorname ?? ''} ${person.fields.nachname ?? ''}`.trim()
                  : '(Unbekannte Person)';
                const isSelected = selectedVertretungId === v.record_id;
                return (
                  <button
                    key={v.record_id}
                    onClick={() => setSelectedVertretungId(isSelected ? null : v.record_id)}
                    className={`w-full text-left flex items-center gap-3 p-4 rounded-xl border transition-colors overflow-hidden ${
                      isSelected
                        ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                        : 'bg-card hover:bg-accent hover:border-primary/30'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isSelected ? 'bg-primary' : 'bg-muted'}`}>
                      {isSelected
                        ? <IconCheck size={16} className="text-primary-foreground" />
                        : <IconUsers size={16} className="text-muted-foreground" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">Vertretung: {personName}</p>
                      <p className="text-xs text-muted-foreground">
                        {v.fields.verfuegbar_von && v.fields.verfuegbar_bis
                          ? `${formatDateDE(v.fields.verfuegbar_von)} – ${formatDateDE(v.fields.verfuegbar_bis)}`
                          : 'Zeitraum nicht definiert'
                        }
                      </p>
                      {v.fields.bemerkungen_vertretung && (
                        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{v.fields.bemerkungen_vertretung}</p>
                      )}
                    </div>
                    {isSelected && (
                      <span className="text-xs font-medium text-primary shrink-0">Ausgewählt</span>
                    )}
                  </button>
                );
              })}
              <Button
                variant="outline"
                onClick={() => setVertretungDialogOpen(true)}
                className="w-full gap-2 mt-1"
              >
                <IconPlus size={15} /> Neue Vertretungsregelung anlegen
              </Button>
            </div>
          )}

          <VertretungsregelungenDialog
            open={vertretungDialogOpen}
            onClose={() => setVertretungDialogOpen(false)}
            onSubmit={async (fields) => {
              const result = await LivingAppsService.createVertretungsregelungenEntry(fields);
              await fetchAll();
              const entries = Object.entries(result as Record<string, unknown>);
              if (entries.length > 0) {
                const newId = entries[0][0] as string;
                setSelectedVertretungId(newId);
                setVertretungDialogOpen(false);
              }
            }}
            defaultValues={{
              verfuegbar_von: abwesenheitVon,
              verfuegbar_bis: abwesenheitBis,
              zu_vertretende_person: createRecordUrl(APP_IDS.MITARBEITERVERWALTUNG, selectedMitarbeiter.record_id),
            }}
            mitarbeiterverwaltungList={mitarbeiterverwaltung}
            enablePhotoScan={AI_PHOTO_SCAN['Vertretungsregelungen']}
            enablePhotoLocation={AI_PHOTO_LOCATION['Vertretungsregelungen']}
          />

          {/* Navigation */}
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => handleStepChange(2)} className="gap-2">
              <IconArrowLeft size={16} /> Zurück
            </Button>
            <Button onClick={() => handleStepChange(4)} className="gap-2 flex-1 sm:flex-none">
              Weiter <IconArrowRight size={16} />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: Zusammenfassung & Absenden */}
      {currentStep === 4 && selectedMitarbeiter && (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold mb-1">Zusammenfassung</h2>
            <p className="text-sm text-muted-foreground">Überprüfe deine Angaben und stelle den Antrag.</p>
          </div>

          <div className="rounded-xl border bg-card overflow-hidden divide-y">
            {/* Mitarbeiter */}
            <div className="flex items-start gap-3 p-4">
              <IconUser size={18} className="text-muted-foreground mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">Mitarbeiter</p>
                <p className="text-sm font-semibold truncate">
                  {selectedMitarbeiter.fields.vorname} {selectedMitarbeiter.fields.nachname}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {[selectedMitarbeiter.fields.abteilung, selectedMitarbeiter.fields.position].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>

            {/* Zeitraum */}
            <div className="flex items-start gap-3 p-4">
              <IconCalendar size={18} className="text-muted-foreground mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">Zeitraum</p>
                <p className="text-sm font-semibold">
                  {formatDateDE(abwesenheitVon)} – {formatDateDE(abwesenheitBis)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {workingDays} Arbeitstag{workingDays !== 1 ? 'e' : ''}
                </p>
              </div>
            </div>

            {/* Grund */}
            <div className="flex items-start gap-3 p-4">
              <IconClipboardList size={18} className="text-muted-foreground mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">Abwesenheitsgrund</p>
                <p className="text-sm font-semibold">{grundLabel || '—'}</p>
              </div>
            </div>

            {/* Bemerkungen */}
            {bemerkungenAntrag.trim() && (
              <div className="flex items-start gap-3 p-4">
                <IconClipboardList size={18} className="text-muted-foreground mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-muted-foreground mb-0.5">Bemerkungen</p>
                  <p className="text-sm">{bemerkungenAntrag}</p>
                </div>
              </div>
            )}

            {/* Vertretung */}
            <div className="flex items-start gap-3 p-4">
              <IconUsers size={18} className="text-muted-foreground mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">Vertretung</p>
                {selectedVertretung && vertretungPersonName ? (
                  <>
                    <p className="text-sm font-semibold">{vertretungPersonName}</p>
                    {selectedVertretung.fields.verfuegbar_von && selectedVertretung.fields.verfuegbar_bis && (
                      <p className="text-xs text-muted-foreground">
                        {formatDateDE(selectedVertretung.fields.verfuegbar_von)} – {formatDateDE(selectedVertretung.fields.verfuegbar_bis)}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">Keine Vertretung ausgewählt</p>
                )}
              </div>
            </div>

            {/* Status */}
            <div className="flex items-start gap-3 p-4">
              <IconClipboardList size={18} className="text-muted-foreground mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground mb-0.5">Genehmigungsstatus</p>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                  Ausstehend
                </span>
              </div>
            </div>
          </div>

          {/* Over-budget warning */}
          {warnOverBudget && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex gap-3">
              <IconAlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800">
                Du beantragst {workingDays} Arbeitstage, aber es sind nur noch {verbleibend} Urlaubstage verfügbar.
                Der Antrag wird trotzdem eingereicht und muss genehmigt werden.
              </p>
            </div>
          )}

          {/* Submit error */}
          {submitError && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
              <p className="text-sm text-destructive">{submitError}</p>
            </div>
          )}

          {/* Navigation */}
          <div className="flex gap-3 pt-2">
            <Button variant="outline" onClick={() => handleStepChange(3)} className="gap-2" disabled={submitting}>
              <IconArrowLeft size={16} /> Zurück
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="gap-2 flex-1 sm:flex-none"
            >
              {submitting ? (
                <>Wird gesendet…</>
              ) : (
                <><IconCheck size={16} /> Antrag stellen</>
              )}
            </Button>
          </div>
        </div>
      )}
    </IntentWizardShell>
  );
}
