import type { EnrichedAbwesenheitsantraege, EnrichedMitarbeiterverwaltung, EnrichedVertretungsregelungen } from '@/types/enriched';
import type { Abwesenheitsantraege, Mitarbeiterverwaltung, Vertretungsregelungen } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => String(r.fields[f] ?? '')).join(' ').trim();
}

interface MitarbeiterverwaltungMaps {
  mitarbeiterverwaltungMap: Map<string, Mitarbeiterverwaltung>;
}

export function enrichMitarbeiterverwaltung(
  mitarbeiterverwaltung: Mitarbeiterverwaltung[],
  maps: MitarbeiterverwaltungMaps
): EnrichedMitarbeiterverwaltung[] {
  return mitarbeiterverwaltung.map(r => ({
    ...r,
    vorgesetzterName: resolveDisplay(r.fields.vorgesetzter, maps.mitarbeiterverwaltungMap, 'vorname', 'nachname'),
  }));
}

interface VertretungsregelungenMaps {
  mitarbeiterverwaltungMap: Map<string, Mitarbeiterverwaltung>;
}

export function enrichVertretungsregelungen(
  vertretungsregelungen: Vertretungsregelungen[],
  maps: VertretungsregelungenMaps
): EnrichedVertretungsregelungen[] {
  return vertretungsregelungen.map(r => ({
    ...r,
    zu_vertretende_personName: resolveDisplay(r.fields.zu_vertretende_person, maps.mitarbeiterverwaltungMap, 'vorname', 'nachname'),
    vertretung_personName: resolveDisplay(r.fields.vertretung_person, maps.mitarbeiterverwaltungMap, 'vorname', 'nachname'),
  }));
}

interface AbwesenheitsantraegeMaps {
  mitarbeiterverwaltungMap: Map<string, Mitarbeiterverwaltung>;
  vertretungsregelungenMap: Map<string, Vertretungsregelungen>;
}

export function enrichAbwesenheitsantraege(
  abwesenheitsantraege: Abwesenheitsantraege[],
  maps: AbwesenheitsantraegeMaps
): EnrichedAbwesenheitsantraege[] {
  return abwesenheitsantraege.map(r => ({
    ...r,
    antragstellerName: resolveDisplay(r.fields.antragsteller, maps.mitarbeiterverwaltungMap, 'vorname', 'nachname'),
    vertretungsregelungName: resolveDisplay(r.fields.vertretungsregelung, maps.vertretungsregelungenMap, 'bemerkungen_vertretung'),
  }));
}
