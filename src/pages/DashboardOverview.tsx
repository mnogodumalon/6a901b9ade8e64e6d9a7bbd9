import { useDashboardData } from '@/hooks/useDashboardData';
import { enrichMitarbeiterverwaltung, enrichAbwesenheitsantraege } from '@/lib/enrich';
import type { EnrichedAbwesenheitsantraege } from '@/types/enriched';
import { APP_IDS, LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService, createRecordUrl, extractRecordId } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { useState, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { IconAlertCircle, IconTool, IconRefresh, IconCheck, IconPlus, IconPencil, IconTrash, IconCalendar, IconUser, IconClock, IconCircleCheck, IconCircleX, IconHourglass, IconUsers, IconBeach, IconChevronRight, IconClipboardCheck } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AbwesenheitsantraegeDialog } from '@/components/dialogs/AbwesenheitsantraegeDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import type { CreateAbwesenheitsantraege } from '@/types/app';

const APPGROUP_ID = '6a901b9ade8e64e6d9a7bbd9';
const REPAIR_ENDPOINT = '/claude/build/repair';

type StatusKey = 'ausstehend' | 'genehmigt' | 'abgelehnt';

const STATUS_CONFIG: Record<StatusKey, { label: string; color: string; headerColor: string; icon: React.ReactNode }> = {
  ausstehend: {
    label: 'Ausstehend',
    color: 'bg-amber-50 border-amber-200',
    headerColor: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: <IconHourglass size={16} className="shrink-0" />,
  },
  genehmigt: {
    label: 'Genehmigt',
    color: 'bg-green-50 border-green-200',
    headerColor: 'bg-green-100 text-green-800 border-green-200',
    icon: <IconCircleCheck size={16} className="shrink-0" />,
  },
  abgelehnt: {
    label: 'Abgelehnt',
    color: 'bg-red-50 border-red-200',
    headerColor: 'bg-red-100 text-red-800 border-red-200',
    icon: <IconCircleX size={16} className="shrink-0" />,
  },
};

function countWorkdays(from: string | undefined, to: string | undefined): number {
  if (!from || !to) return 0;
  try {
    const start = new Date(from);
    const end = new Date(to);
    let count = 0;
    const cur = new Date(start);
    while (cur <= end) {
      const day = cur.getDay();
      if (day !== 0 && day !== 6) count++;
      cur.setDate(cur.getDate() + 1);
    }
    return count;
  } catch {
    return 0;
  }
}

export default function DashboardOverview() {
  const {
    mitarbeiterverwaltung, vertretungsregelungen, abwesenheitsantraege,
    mitarbeiterverwaltungMap, vertretungsregelungenMap,
    loading, error, fetchAll,
  } = useDashboardData();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<EnrichedAbwesenheitsantraege | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EnrichedAbwesenheitsantraege | null>(null);
  const [filterMitarbeiter, setFilterMitarbeiter] = useState<string>('all');

  const enrichedMitarbeiterverwaltung = enrichMitarbeiterverwaltung(mitarbeiterverwaltung, { mitarbeiterverwaltungMap });
  const enrichedAbwesenheitsantraege = enrichAbwesenheitsantraege(abwesenheitsantraege, { mitarbeiterverwaltungMap, vertretungsregelungenMap });

  const filteredAntraege = useMemo(() => {
    if (filterMitarbeiter === 'all') return enrichedAbwesenheitsantraege;
    return enrichedAbwesenheitsantraege.filter(a => {
      const id = extractRecordId(a.fields.antragsteller);
      return id === filterMitarbeiter;
    });
  }, [enrichedAbwesenheitsantraege, filterMitarbeiter]);

  const byStatus = useMemo(() => {
    const groups: Record<StatusKey, EnrichedAbwesenheitsantraege[]> = {
      ausstehend: [],
      genehmigt: [],
      abgelehnt: [],
    };
    filteredAntraege.forEach(a => {
      const key = (a.fields.genehmigungsstatus?.key ?? 'ausstehend') as StatusKey;
      if (key in groups) groups[key].push(a);
      else groups.ausstehend.push(a);
    });
    return groups;
  }, [filteredAntraege]);

  const kpiStats = useMemo(() => {
    const gesamt = abwesenheitsantraege.length;
    const ausstehend = abwesenheitsantraege.filter(a => (a.fields.genehmigungsstatus?.key ?? 'ausstehend') === 'ausstehend').length;
    const genehmigt = abwesenheitsantraege.filter(a => a.fields.genehmigungsstatus?.key === 'genehmigt').length;
    const mitarbeiterCount = mitarbeiterverwaltung.length;
    return { gesamt, ausstehend, genehmigt, mitarbeiterCount };
  }, [abwesenheitsantraege, mitarbeiterverwaltung]);

  const handleCreate = async (fields: CreateAbwesenheitsantraege) => {
    await LivingAppsService.createAbwesenheitsantraegeEntry(fields);
    fetchAll();
  };

  const handleEdit = async (fields: CreateAbwesenheitsantraege) => {
    if (!editRecord) return;
    await LivingAppsService.updateAbwesenheitsantraegeEntry(editRecord.record_id, fields);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await LivingAppsService.deleteAbwesenheitsantraegeEntry(deleteTarget.record_id);
    setDeleteTarget(null);
    fetchAll();
  };

  const handleApprove = async (antrag: EnrichedAbwesenheitsantraege) => {
    const opt = LOOKUP_OPTIONS.abwesenheitsantraege?.genehmigungsstatus?.find(o => o.key === 'genehmigt');
    await LivingAppsService.updateAbwesenheitsantraegeEntry(antrag.record_id, {
      genehmigungsstatus: opt ?? 'genehmigt',
    } as CreateAbwesenheitsantraege);
    fetchAll();
  };

  const handleReject = async (antrag: EnrichedAbwesenheitsantraege) => {
    const opt = LOOKUP_OPTIONS.abwesenheitsantraege?.genehmigungsstatus?.find(o => o.key === 'abgelehnt');
    await LivingAppsService.updateAbwesenheitsantraegeEntry(antrag.record_id, {
      genehmigungsstatus: opt ?? 'abgelehnt',
    } as CreateAbwesenheitsantraege);
    fetchAll();
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  return (
    <div className="space-y-6">
      {/* Workflow Navigation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <a href="#/intents/abwesenheit-beantragen" className="block bg-card border border-border border-l-4 border-l-primary rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <IconBeach size={18} className="text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-sm truncate">Abwesenheit beantragen</div>
              <div className="text-xs text-muted-foreground truncate">Mitarbeiter wählen, Zeitraum + Vertretung einrichten</div>
            </div>
            <IconChevronRight size={16} className="text-muted-foreground shrink-0" />
          </div>
        </a>
        <a href="#/intents/antrag-genehmigen" className="block bg-card border border-border border-l-4 border-l-primary rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <IconClipboardCheck size={18} className="text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-sm truncate">Anträge genehmigen</div>
              <div className="text-xs text-muted-foreground truncate">Ausstehende Anträge prüfen, kommentieren & entscheiden</div>
            </div>
            <IconChevronRight size={16} className="text-muted-foreground shrink-0" />
          </div>
        </a>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Anträge gesamt"
          value={String(kpiStats.gesamt)}
          description="Alle Abwesenheitsanträge"
          icon={<IconCalendar size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Ausstehend"
          value={String(kpiStats.ausstehend)}
          description="Warten auf Entscheidung"
          icon={<IconHourglass size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Genehmigt"
          value={String(kpiStats.genehmigt)}
          description="Bewilligte Anträge"
          icon={<IconCircleCheck size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Mitarbeiter"
          value={String(kpiStats.mitarbeiterCount)}
          description="Im System erfasst"
          icon={<IconUsers size={18} className="text-muted-foreground" />}
        />
      </div>

      {/* Header with filter and add button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <IconBeach size={20} className="text-primary shrink-0" />
          <h2 className="font-semibold text-lg truncate">Abwesenheitsanträge</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="text-sm border border-input rounded-lg px-3 py-1.5 bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            value={filterMitarbeiter}
            onChange={e => setFilterMitarbeiter(e.target.value)}
          >
            <option value="all">Alle Mitarbeiter</option>
            {enrichedMitarbeiterverwaltung.map(m => (
              <option key={m.record_id} value={m.record_id}>
                {m.fields.vorname} {m.fields.nachname}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => { setEditRecord(null); setDialogOpen(true); }}>
            <IconPlus size={16} className="shrink-0 mr-1" />
            <span className="hidden sm:inline">Neuer Antrag</span>
            <span className="sm:hidden">Neu</span>
          </Button>
        </div>
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(Object.entries(STATUS_CONFIG) as [StatusKey, typeof STATUS_CONFIG[StatusKey]][]).map(([status, config]) => {
          const cards = byStatus[status];
          return (
            <div key={status} className={`rounded-2xl border ${config.color} overflow-hidden flex flex-col`}>
              {/* Column header */}
              <div className={`flex items-center justify-between px-4 py-3 border-b ${config.headerColor}`}>
                <div className="flex items-center gap-2">
                  {config.icon}
                  <span className="font-semibold text-sm">{config.label}</span>
                </div>
                <span className="text-xs font-bold bg-white/60 rounded-full px-2 py-0.5">
                  {cards.length}
                </span>
              </div>

              {/* Cards */}
              <div className="flex flex-col gap-2 p-3 overflow-y-auto" style={{ maxHeight: '60vh' }}>
                {cards.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-8 gap-2 text-muted-foreground">
                    <IconCalendar size={28} stroke={1.5} />
                    <p className="text-xs text-center">Keine Anträge</p>
                  </div>
                )}
                {cards.map(antrag => {
                  const tage = countWorkdays(antrag.fields.abwesenheit_von, antrag.fields.abwesenheit_bis);
                  return (
                    <div
                      key={antrag.record_id}
                      className="bg-white rounded-xl border border-white/80 shadow-sm p-3 flex flex-col gap-2"
                    >
                      {/* Antragsteller */}
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                            <IconUser size={14} className="text-primary" />
                          </div>
                          <span className="font-semibold text-sm truncate">
                            {antrag.antragstellerName || 'Unbekannt'}
                          </span>
                        </div>
                        {tage > 0 && (
                          <span className="text-xs font-medium text-muted-foreground shrink-0 bg-muted px-2 py-0.5 rounded-full">
                            {tage}T
                          </span>
                        )}
                      </div>

                      {/* Grund */}
                      {antrag.fields.abwesenheitsgrund && (
                        <Badge variant="secondary" className="self-start text-xs truncate max-w-full">
                          {antrag.fields.abwesenheitsgrund.label}
                        </Badge>
                      )}

                      {/* Datum */}
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <IconClock size={13} className="shrink-0" />
                        <span className="truncate">
                          {formatDate(antrag.fields.abwesenheit_von)}
                          {antrag.fields.abwesenheit_bis && antrag.fields.abwesenheit_bis !== antrag.fields.abwesenheit_von
                            ? ` – ${formatDate(antrag.fields.abwesenheit_bis)}`
                            : ''}
                        </span>
                      </div>

                      {/* Bemerkungen */}
                      {antrag.fields.bemerkungen_antrag && (
                        <p className="text-xs text-muted-foreground line-clamp-2 italic">
                          {antrag.fields.bemerkungen_antrag}
                        </p>
                      )}

                      {/* Actions */}
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {status === 'ausstehend' && (
                          <>
                            <Button
                              size="sm"
                              variant="default"
                              className="h-7 text-xs px-2 gap-1 bg-green-600 hover:bg-green-700"
                              onClick={() => handleApprove(antrag)}
                            >
                              <IconCircleCheck size={13} className="shrink-0" />
                              <span className="hidden sm:inline">Genehmigen</span>
                              <span className="sm:hidden">Ok</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs px-2 gap-1 border-red-200 text-red-600 hover:bg-red-50"
                              onClick={() => handleReject(antrag)}
                            >
                              <IconCircleX size={13} className="shrink-0" />
                              <span className="hidden sm:inline">Ablehnen</span>
                              <span className="sm:hidden">Nein</span>
                            </Button>
                          </>
                        )}
                        <div className="ml-auto flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => { setEditRecord(antrag); setDialogOpen(true); }}
                          >
                            <IconPencil size={14} />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteTarget(antrag)}
                          >
                            <IconTrash size={14} />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mitarbeiter Urlaubsübersicht */}
      {enrichedMitarbeiterverwaltung.length > 0 && (
        <div className="rounded-2xl border bg-card overflow-hidden">
          <div className="px-5 py-3 border-b flex items-center gap-2">
            <IconUsers size={18} className="text-primary shrink-0" />
            <h3 className="font-semibold text-sm">Urlaubskontingente</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground whitespace-nowrap">Mitarbeiter</th>
                  <th className="text-left px-4 py-2.5 font-medium text-muted-foreground whitespace-nowrap hidden sm:table-cell">Abteilung</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground whitespace-nowrap">Gesamt</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground whitespace-nowrap">Genommen</th>
                  <th className="text-right px-4 py-2.5 font-medium text-muted-foreground whitespace-nowrap">Verbleibend</th>
                  <th className="px-4 py-2.5 whitespace-nowrap hidden md:table-cell"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {enrichedMitarbeiterverwaltung.map(m => {
                  const gesamt = m.fields.urlaubstage_gesamt ?? 0;
                  const genommen = m.fields.urlaubstage_genommen ?? 0;
                  const verbleibend = m.fields.urlaubstage_verbleibend ?? (gesamt - genommen);
                  const pct = gesamt > 0 ? Math.min(100, Math.round((genommen / gesamt) * 100)) : 0;
                  return (
                    <tr key={m.record_id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                            <IconUser size={14} className="text-primary" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium truncate">{m.fields.vorname} {m.fields.nachname}</div>
                            {m.fields.position && <div className="text-xs text-muted-foreground truncate">{m.fields.position}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground hidden sm:table-cell truncate max-w-[120px]">
                        {m.fields.abteilung || '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium">{gesamt > 0 ? gesamt : '—'}</td>
                      <td className="px-4 py-2.5 text-right text-muted-foreground">{genommen > 0 ? genommen : '0'}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span className={`font-semibold ${verbleibend <= 0 ? 'text-destructive' : verbleibend <= 5 ? 'text-amber-600' : 'text-green-600'}`}>
                          {verbleibend}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 hidden md:table-cell">
                        {gesamt > 0 && (
                          <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${pct >= 80 ? 'bg-destructive' : pct >= 60 ? 'bg-amber-500' : 'bg-green-500'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dialogs */}
      <AbwesenheitsantraegeDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditRecord(null); }}
        onSubmit={async (fields) => {
          if (editRecord) {
            await handleEdit(fields);
          } else {
            await handleCreate(fields);
          }
        }}
        defaultValues={editRecord?.fields}
        mitarbeiterverwaltungList={mitarbeiterverwaltung}
        vertretungsregelungenList={vertretungsregelungen}
        enablePhotoScan={AI_PHOTO_SCAN['Abwesenheitsantraege']}
        enablePhotoLocation={AI_PHOTO_LOCATION['Abwesenheitsantraege']}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Antrag löschen"
        description={`Möchtest du den Abwesenheitsantrag von ${deleteTarget?.antragstellerName || 'diesem Mitarbeiter'} wirklich löschen?`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) {
            setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          }
          if (content.startsWith('[DONE]')) {
            setRepairDone(true);
            setRepairing(false);
          }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) {
            setRepairFailed(true);
          }
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte laden Sie die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktieren Sie den Support.</p>}
    </div>
  );
}
