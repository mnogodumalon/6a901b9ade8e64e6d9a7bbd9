import type { Abwesenheitsantraege, Mitarbeiterverwaltung, Vertretungsregelungen } from './app';

export type EnrichedMitarbeiterverwaltung = Mitarbeiterverwaltung & {
  vorgesetzterName: string;
};

export type EnrichedVertretungsregelungen = Vertretungsregelungen & {
  zu_vertretende_personName: string;
  vertretung_personName: string;
};

export type EnrichedAbwesenheitsantraege = Abwesenheitsantraege & {
  antragstellerName: string;
  vertretungsregelungName: string;
};
