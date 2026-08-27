// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
export type GeoLocation = { lat: number; long: number; info?: string };

export interface Mitarbeiterverwaltung {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    vorgesetzter?: string; // applookup -> URL zu 'Mitarbeiterverwaltung' Record
    vorname?: string;
    nachname?: string;
    email?: string;
    telefon?: string;
    abteilung?: string;
    position?: string;
    urlaubstage_gesamt?: number;
    urlaubstage_genommen?: number;
    urlaubstage_verbleibend?: number;
  };
}

export interface Vertretungsregelungen {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    verfuegbar_von?: string; // Format: YYYY-MM-DD oder ISO String
    verfuegbar_bis?: string; // Format: YYYY-MM-DD oder ISO String
    bemerkungen_vertretung?: string;
    zu_vertretende_person?: string; // applookup -> URL zu 'Mitarbeiterverwaltung' Record
    vertretung_person?: string; // applookup -> URL zu 'Mitarbeiterverwaltung' Record
  };
}

export interface Abwesenheitsantraege {
  record_id: string;
  createdat: string;
  updatedat: string | null;
  fields: {
    abwesenheit_von?: string; // Format: YYYY-MM-DD oder ISO String
    abwesenheit_bis?: string; // Format: YYYY-MM-DD oder ISO String
    abwesenheitsgrund?: LookupValue;
    bemerkungen_antrag?: string;
    genehmigungsstatus?: LookupValue;
    kommentar_vorgesetzter?: string;
    antragsteller?: string; // applookup -> URL zu 'Mitarbeiterverwaltung' Record
    vertretungsregelung?: string; // applookup -> URL zu 'Vertretungsregelungen' Record
  };
}

export const APP_IDS = {
  MITARBEITERVERWALTUNG: '6a901b7ef3bd9ea8afe3c8a0',
  VERTRETUNGSREGELUNGEN: '6a901b8107a178f8877d6218',
  ABWESENHEITSANTRAEGE: '6a901b82754d311db2c0682a',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'abwesenheitsantraege': {
    abwesenheitsgrund: [{ key: "todesfall_familie", label: "Todesfall in der Familie" }, { key: "familienereignis", label: "Hochzeit / Familiäres Ereignis" }, { key: "arzttermin", label: "Arzttermin / Untersuchung" }, { key: "behoerdengang", label: "Behördengang" }, { key: "sonstiger_wichtiger_grund", label: "Sonstiger wichtiger Grund (nicht verschiebbar)" }, { key: "sonstiges", label: "Sonstiges" }, { key: "erholungsurlaub", label: "Erholungsurlaub" }],
    genehmigungsstatus: [{ key: "ausstehend", label: "Ausstehend" }, { key: "genehmigt", label: "Genehmigt" }, { key: "abgelehnt", label: "Abgelehnt" }],
  },
};

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'mitarbeiterverwaltung': {
    'vorgesetzter': 'applookup/select',
    'vorname': 'string/text',
    'nachname': 'string/text',
    'email': 'string/email',
    'telefon': 'string/tel',
    'abteilung': 'string/text',
    'position': 'string/text',
    'urlaubstage_gesamt': 'number',
    'urlaubstage_genommen': 'number',
    'urlaubstage_verbleibend': 'number',
  },
  'vertretungsregelungen': {
    'verfuegbar_von': 'date/date',
    'verfuegbar_bis': 'date/date',
    'bemerkungen_vertretung': 'string/textarea',
    'zu_vertretende_person': 'applookup/select',
    'vertretung_person': 'applookup/select',
  },
  'abwesenheitsantraege': {
    'abwesenheit_von': 'date/date',
    'abwesenheit_bis': 'date/date',
    'abwesenheitsgrund': 'lookup/select',
    'bemerkungen_antrag': 'string/textarea',
    'genehmigungsstatus': 'lookup/select',
    'kommentar_vorgesetzter': 'string/textarea',
    'antragsteller': 'applookup/select',
    'vertretungsregelung': 'applookup/select',
  },
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateMitarbeiterverwaltung = StripLookup<Mitarbeiterverwaltung['fields']>;
export type CreateVertretungsregelungen = StripLookup<Vertretungsregelungen['fields']>;
export type CreateAbwesenheitsantraege = StripLookup<Abwesenheitsantraege['fields']>;