import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { lookupKey } from '@/lib/formatters';

// Empty PROXY_BASE → relative URLs (dashboard and form-proxy share the domain).
const PROXY_BASE = '';
const APP_ID = '6a901b82754d311db2c0682a';
const SUBMIT_PATH = `/rest/apps/${APP_ID}/records`;
const ALTCHA_SCRIPT_SRC = 'https://cdn.jsdelivr.net/npm/altcha/dist/altcha.min.js';

async function submitPublicForm(fields: Record<string, unknown>, captchaToken: string) {
  const res = await fetch(`${PROXY_BASE}/api${SUBMIT_PATH}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Captcha-Token': captchaToken,
    },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || 'Submission failed');
  }
  return res.json();
}


function cleanFields(fields: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value == null) continue;
    if (typeof value === 'object' && !Array.isArray(value) && 'key' in (value as any)) {
      cleaned[key] = (value as any).key;
    } else if (Array.isArray(value)) {
      cleaned[key] = value.map(item =>
        typeof item === 'object' && item !== null && 'key' in item ? item.key : item
      );
    } else {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export default function PublicFormAbwesenheitsantraege() {
  const [fields, setFields] = useState<Record<string, any>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const captchaRef = useRef<HTMLElement | null>(null);

  // Load the ALTCHA web component script once per page.
  useEffect(() => {
    if (document.querySelector(`script[src="${ALTCHA_SCRIPT_SRC}"]`)) return;
    const s = document.createElement('script');
    s.src = ALTCHA_SCRIPT_SRC;
    s.defer = true;
    document.head.appendChild(s);
  }, []);

  useEffect(() => {
    const hash = window.location.hash;
    const qIdx = hash.indexOf('?');
    if (qIdx === -1) return;
    const params = new URLSearchParams(hash.slice(qIdx + 1));
    const prefill: Record<string, any> = {};
    params.forEach((value, key) => { prefill[key] = value; });
    if (Object.keys(prefill).length) setFields(prev => ({ ...prefill, ...prev }));
  }, []);

  function readCaptchaToken(): string | null {
    const el = captchaRef.current as any;
    if (!el) return null;
    return el.value || el.getAttribute('value') || null;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = readCaptchaToken();
    if (!token) {
      setError('Bitte warte auf die Spam-Prüfung und versuche es erneut.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await submitPublicForm(cleanFields(fields), token);
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message || 'Etwas ist schiefgelaufen. Bitte versuche es erneut.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="text-center space-y-4 max-w-md">
          <div className="h-16 w-16 mx-auto rounded-full bg-primary/10 flex items-center justify-center">
            <svg className="h-8 w-8 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold">Vielen Dank!</h2>
          <p className="text-muted-foreground">Deine Eingabe wurde erfolgreich übermittelt.</p>
          <Button variant="outline" className="mt-4" onClick={() => { setSubmitted(false); setFields({}); }}>
            Weitere Eingabe
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-foreground">Abwesenheitsanträge — Formular</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 bg-card rounded-xl border border-border p-6 shadow-md">
          <div className="space-y-2">
            <Label htmlFor="abwesenheit_von">Abwesenheit von</Label>
            <Input
              id="abwesenheit_von"
              type="date"
              value={fields.abwesenheit_von ?? ''}
              onChange={e => setFields(f => ({ ...f, abwesenheit_von: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="abwesenheit_bis">Abwesenheit bis</Label>
            <Input
              id="abwesenheit_bis"
              type="date"
              value={fields.abwesenheit_bis ?? ''}
              onChange={e => setFields(f => ({ ...f, abwesenheit_bis: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="abwesenheitsgrund">Abwesenheitsgrund</Label>
            <Select
              value={lookupKey(fields.abwesenheitsgrund) ?? 'none'}
              onValueChange={v => setFields(f => ({ ...f, abwesenheitsgrund: v === 'none' ? undefined : v as any }))}
            >
              <SelectTrigger id="abwesenheitsgrund"><SelectValue placeholder="Auswählen..." /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                <SelectItem value="todesfall_familie">Todesfall in der Familie</SelectItem>
                <SelectItem value="familienereignis">Hochzeit / Familiäres Ereignis</SelectItem>
                <SelectItem value="arzttermin">Arzttermin / Untersuchung</SelectItem>
                <SelectItem value="behoerdengang">Behördengang</SelectItem>
                <SelectItem value="sonstiger_wichtiger_grund">Sonstiger wichtiger Grund (nicht verschiebbar)</SelectItem>
                <SelectItem value="sonstiges">Sonstiges</SelectItem>
                <SelectItem value="erholungsurlaub">Erholungsurlaub</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="bemerkungen_antrag">Bemerkungen / Begründung</Label>
            <Textarea
              id="bemerkungen_antrag"
              value={fields.bemerkungen_antrag ?? ''}
              onChange={e => setFields(f => ({ ...f, bemerkungen_antrag: e.target.value }))}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="genehmigungsstatus">Genehmigungsstatus</Label>
            <div role="radiogroup" className="flex flex-wrap gap-1.5">
              <button
                type="button"
                role="radio"
                aria-checked={lookupKey(fields.genehmigungsstatus) === 'ausstehend'}
                onClick={() => setFields(f => ({ ...f, genehmigungsstatus: (lookupKey(f.genehmigungsstatus) === 'ausstehend' ? undefined : 'ausstehend') as any }))}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                  lookupKey(fields.genehmigungsstatus) === 'ausstehend'
                    ? 'bg-foreground text-background border-foreground'
                    : 'bg-background text-foreground border-input hover:bg-accent'
                }`}
              >
                Ausstehend
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={lookupKey(fields.genehmigungsstatus) === 'genehmigt'}
                onClick={() => setFields(f => ({ ...f, genehmigungsstatus: (lookupKey(f.genehmigungsstatus) === 'genehmigt' ? undefined : 'genehmigt') as any }))}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                  lookupKey(fields.genehmigungsstatus) === 'genehmigt'
                    ? 'bg-foreground text-background border-foreground'
                    : 'bg-background text-foreground border-input hover:bg-accent'
                }`}
              >
                Genehmigt
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={lookupKey(fields.genehmigungsstatus) === 'abgelehnt'}
                onClick={() => setFields(f => ({ ...f, genehmigungsstatus: (lookupKey(f.genehmigungsstatus) === 'abgelehnt' ? undefined : 'abgelehnt') as any }))}
                className={`inline-flex items-center rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                  lookupKey(fields.genehmigungsstatus) === 'abgelehnt'
                    ? 'bg-foreground text-background border-foreground'
                    : 'bg-background text-foreground border-input hover:bg-accent'
                }`}
              >
                Abgelehnt
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="kommentar_vorgesetzter">Kommentar der Vorgesetzten</Label>
            <Textarea
              id="kommentar_vorgesetzter"
              value={fields.kommentar_vorgesetzter ?? ''}
              onChange={e => setFields(f => ({ ...f, kommentar_vorgesetzter: e.target.value }))}
              rows={3}
            />
          </div>

          <altcha-widget
            ref={captchaRef as any}
            challengeurl={`${PROXY_BASE}/api/_challenge?path=${encodeURIComponent(SUBMIT_PATH)}`}
            auto="onsubmit"
            hidefooter
          />

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 rounded-lg p-3">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? 'Wird gesendet...' : 'Absenden'}
          </Button>
        </form>

        <p className="text-xs text-muted-foreground text-center mt-4">
          Powered by Klar
        </p>
      </div>
    </div>
  );
}
