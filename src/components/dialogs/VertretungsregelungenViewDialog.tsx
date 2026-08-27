import type { Vertretungsregelungen, Mitarbeiterverwaltung } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  Dialog, DialogContent, DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { IconPencil } from '@tabler/icons-react';
import { format, parseISO } from 'date-fns';
import { de } from 'date-fns/locale';

function formatDate(d?: string) {
  if (!d) return '—';
  try { return format(parseISO(d), 'dd.MM.yyyy', { locale: de }); } catch { return d; }
}

interface VertretungsregelungenViewDialogProps {
  open: boolean;
  onClose: () => void;
  record: Vertretungsregelungen | null;
  onEdit: (record: Vertretungsregelungen) => void;
  mitarbeiterverwaltungList: Mitarbeiterverwaltung[];
}

export function VertretungsregelungenViewDialog({ open, onClose, record, onEdit, mitarbeiterverwaltungList }: VertretungsregelungenViewDialogProps) {
  function getMitarbeiterverwaltungDisplayName(url?: unknown) {
    if (!url) return '—';
    const id = extractRecordId(url);
    return mitarbeiterverwaltungList.find(r => r.record_id === id)?.fields.vorname ?? '—';
  }

  if (!record) return null;

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Vertretungsregelungen anzeigen</DialogTitle>
        </DialogHeader>
        <div className="flex justify-end">
          <Button size="sm" onClick={() => { onClose(); onEdit(record); }}>
            <IconPencil className="h-3.5 w-3.5 mr-1.5" />
            Bearbeiten
          </Button>
        </div>

        <div className="space-y-4">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Verfügbar von</Label>
            <p className="text-sm">{formatDate(record.fields.verfuegbar_von)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Verfügbar bis</Label>
            <p className="text-sm">{formatDate(record.fields.verfuegbar_bis)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Bemerkungen</Label>
            <p className="text-sm whitespace-pre-wrap">{record.fields.bemerkungen_vertretung ?? '—'}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Zu vertretende Person</Label>
            <p className="text-sm">{getMitarbeiterverwaltungDisplayName(record.fields.zu_vertretende_person)}</p>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Vertretung</Label>
            <p className="text-sm">{getMitarbeiterverwaltungDisplayName(record.fields.vertretung_person)}</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}