import type { Abwesenheitsantraege, Mitarbeiterverwaltung, Vertretungsregelungen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { IconPencil } from '@tabler/icons-react';
import { format, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';

function formatDate(d?: string) {
  if (!d) return '—';
  try { return format(parseISO(d), 'dd.MM.yyyy', { locale: de }); } catch { return d; }
}

interface AbwesenheitsantraegeViewDialogProps {
  open: boolean;
  onClose: () => void;
  record: Abwesenheitsantraege | null;
  onEdit: (record: Abwesenheitsantraege) => void;
  mitarbeiterverwaltungList: Mitarbeiterverwaltung[];
  vertretungsregelungenList: Vertretungsregelungen[];
}

export function AbwesenheitsantraegeViewDialog({ open, onClose, record, onEdit, mitarbeiterverwaltungList, vertretungsregelungenList }: AbwesenheitsantraegeViewDialogProps) {
  function getMitarbeiterverwaltungDisplayName(url?: unknown) {
    if (!url) return '—';
    const id = extractRecordId(url);
    return mitarbeiterverwaltungList.find(r => r.record_id === id)?.fields.vorname ?? '—';
  }

  function getVertretungsregelungenDisplayName(url?: unknown) {
    if (!url) return '—';
    const id = extractRecordId(url);
    return vertretungsregelungenList.find(r => r.record_id === id)?.fields.bemerkungen_vertretung ?? '—';
  }

  if (!record) return null;

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Abwesenheitsanträge anzeigen</DialogTitle>
        </DialogHeader>
        <div className="flex justify-end">
          <Button size="sm" onClick={() => { onClose(); onEdit(record); }}>
            <IconPencil className="h-3.5 w-3.5 mr-1.5" />
            Bearbeiten
          </Button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Abwesenheit von</Label>
            <p className="text-sm">{formatDate(record.fields.abwesenheit_von)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Abwesenheit bis</Label>
            <p className="text-sm">{formatDate(record.fields.abwesenheit_bis)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Abwesenheitsgrund</Label>
            <Badge variant="secondary">{record.fields.abwesenheitsgrund?.label ?? '—'}</Badge>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Bemerkungen / Begründung</Label>
            <p className="text-sm whitespace-pre-wrap">{record.fields.bemerkungen_antrag ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Genehmigungsstatus</Label>
            <Badge variant="secondary">{record.fields.genehmigungsstatus?.label ?? '—'}</Badge>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Kommentar der Vorgesetzten</Label>
            <p className="text-sm whitespace-pre-wrap">{record.fields.kommentar_vorgesetzter ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Antragstellerin / Antragsteller</Label>
            <p className="text-sm">{getMitarbeiterverwaltungDisplayName(record.fields.antragsteller)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Zugehörige Vertretungsregelung</Label>
            <p className="text-sm">{getVertretungsregelungenDisplayName(record.fields.vertretungsregelung)}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}