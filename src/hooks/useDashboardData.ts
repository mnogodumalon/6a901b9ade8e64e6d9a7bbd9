import { useState, useEffect, useMemo, useCallback } from 'react';
import type { Mitarbeiterverwaltung, Vertretungsregelungen, Abwesenheitsantraege } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';

export function useDashboardData() {
  const [mitarbeiterverwaltung, setMitarbeiterverwaltung] = useState<Mitarbeiterverwaltung[]>([]);
  const [vertretungsregelungen, setVertretungsregelungen] = useState<Vertretungsregelungen[]>([]);
  const [abwesenheitsantraege, setAbwesenheitsantraege] = useState<Abwesenheitsantraege[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchAll = useCallback(async () => {
    setError(null);
    try {
      const [mitarbeiterverwaltungData, vertretungsregelungenData, abwesenheitsantraegeData] = await Promise.all([
        LivingAppsService.getMitarbeiterverwaltung(),
        LivingAppsService.getVertretungsregelungen(),
        LivingAppsService.getAbwesenheitsantraege(),
      ]);
      setMitarbeiterverwaltung(mitarbeiterverwaltungData);
      setVertretungsregelungen(vertretungsregelungenData);
      setAbwesenheitsantraege(abwesenheitsantraegeData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Fehler beim Laden der Daten'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Silent background refresh (no loading state change → no flicker)
  useEffect(() => {
    async function silentRefresh() {
      try {
        const [mitarbeiterverwaltungData, vertretungsregelungenData, abwesenheitsantraegeData] = await Promise.all([
          LivingAppsService.getMitarbeiterverwaltung(),
          LivingAppsService.getVertretungsregelungen(),
          LivingAppsService.getAbwesenheitsantraege(),
        ]);
        setMitarbeiterverwaltung(mitarbeiterverwaltungData);
        setVertretungsregelungen(vertretungsregelungenData);
        setAbwesenheitsantraege(abwesenheitsantraegeData);
      } catch {
        // silently ignore — stale data is better than no data
      }
    }
    function handleRefresh() { void silentRefresh(); }
    window.addEventListener('dashboard-refresh', handleRefresh);
    return () => window.removeEventListener('dashboard-refresh', handleRefresh);
  }, []);

  const mitarbeiterverwaltungMap = useMemo(() => {
    const m = new Map<string, Mitarbeiterverwaltung>();
    mitarbeiterverwaltung.forEach(r => m.set(r.record_id, r));
    return m;
  }, [mitarbeiterverwaltung]);

  const vertretungsregelungenMap = useMemo(() => {
    const m = new Map<string, Vertretungsregelungen>();
    vertretungsregelungen.forEach(r => m.set(r.record_id, r));
    return m;
  }, [vertretungsregelungen]);

  return { mitarbeiterverwaltung, setMitarbeiterverwaltung, vertretungsregelungen, setVertretungsregelungen, abwesenheitsantraege, setAbwesenheitsantraege, loading, error, fetchAll, mitarbeiterverwaltungMap, vertretungsregelungenMap };
}