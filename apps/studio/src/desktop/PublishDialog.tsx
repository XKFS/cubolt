import { useCallback, useEffect, useState } from 'react';
import {
  PUBLISH_ADAPTERS,
  getPublishAdapter,
  mergePublishValues,
  validatePublishValues,
  visiblePublishFields,
} from '@cubolt/publish';
import type {
  PublishAdapterDefinition,
  PublishField,
  PublishHelpLink,
} from '@cubolt/publish';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Pages included in the publish. */
  pageCount?: number;
  getConfig: () => Promise<CuboltPublishConfig | null>;
  saveConfig: (input: CuboltPublishConfigInput) => Promise<CuboltPublishConfig | null>;
  publish: (
    adapter: CuboltPublishAdapterId,
    values: Record<string, string>,
    onProgress: (message: string) => void,
  ) => Promise<CuboltPublishResult>;
}

type ValuesByAdapter = Record<string, Record<string, string>>;
type Status = 'idle' | 'saving' | 'publishing' | 'done' | 'error';

/**
 * Publish through a schema-driven adapter. The user picks a target and sees
 * only the fields that target needs; the same dialog handles Git review
 * branches, direct Netlify/Vercel deploys, and a custom HTTP endpoint.
 */
export function PublishDialog({ open, onClose, pageCount = 1, getConfig, saveConfig, publish }: Props) {
  const [activeAdapter, setActiveAdapter] = useState<CuboltPublishAdapterId>('github-pr');
  const [valuesByAdapter, setValuesByAdapter] = useState<ValuesByAdapter>({});
  const [token, setToken] = useState('');
  const [config, setConfig] = useState<CuboltPublishConfig | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [log, setLog] = useState<string[]>([]);
  const [result, setResult] = useState<CuboltPublishResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    setStatus('idle');
    setLog([]);
    setResult(null);
    setError('');
    setToken('');

    void getConfig()
      .then((loaded) => {
        if (cancelled || !loaded) return;

        const nextValues: ValuesByAdapter = {};
        for (const adapter of PUBLISH_ADAPTERS) {
          nextValues[adapter.id] = mergePublishValues(
            adapter.id,
            loaded.adapters[adapter.id]?.values,
          );
        }

        setConfig(loaded);
        setValuesByAdapter(nextValues);
        setActiveAdapter(loaded.adapter ?? 'github-pr');
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [open, getConfig]);

  const close = useCallback(() => {
    if (status === 'saving' || status === 'publishing') return;
    onClose();
  }, [onClose, status]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, close]);

  if (!open) return null;

  const adapter = getPublishAdapter(activeAdapter);
  if (!adapter) return null;

  const currentValues = valuesByAdapter[activeAdapter] ?? {};
  const adapterState = config?.adapters[activeAdapter];
  const busy = status === 'saving' || status === 'publishing';

  const updateValue = (key: string, value: string) => {
    setValuesByAdapter((current) => ({
      ...current,
      [activeAdapter]: { ...(current[activeAdapter] ?? {}), [key]: value },
    }));
  };

  const switchAdapter = (id: CuboltPublishAdapterId) => {
    if (busy || id === activeAdapter) return;
    setActiveAdapter(id);
    setToken('');
    setResult(null);
    setError('');
    setLog([]);
    setStatus('idle');
  };

  const forgetToken = async () => {
    setError('');
    try {
      const saved = await saveConfig({ adapter: activeAdapter, token: '' });
      if (saved) setConfig(saved);
      setToken('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const submit = async () => {
    setError('');
    setResult(null);
    setLog([]);

    const errors = validatePublishValues(activeAdapter, currentValues);
    if (adapter.tokenRequired && !adapterState?.hasToken && !token.trim()) {
      errors.push(`${adapter.tokenLabel} is required.`);
    }
    if (errors.length) {
      setError(errors.join(' '));
      setStatus('error');
      return;
    }

    setStatus('saving');

    try {
      const saved = await saveConfig({
        adapter: activeAdapter,
        values: currentValues,
        token: token.trim() || undefined,
      });
      if (saved) {
        setConfig(saved);
        setToken('');
      }

      setStatus('publishing');
      const published = await publish(activeAdapter, currentValues, (message) => {
        setLog((current) => [...current, message]);
      });
      setResult(published);
      setStatus('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus('error');
    }
  };

  return (
    <div
      className="publish-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        className="publish-dialog"
        data-ready={config ? 'true' : 'false'}
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-title"
      >
        <header className="publish-head">
          <div>
            <h2 id="publish-title">Publish</h2>
            <p>
              {pageCount > 1
                ? `Publish the whole site — ${pageCount} pages in one deploy.`
                : 'Choose where this page goes. Only the fields that target needs are shown.'}
            </p>
          </div>
          <button
            type="button"
            className="publish-close"
            onClick={close}
            disabled={busy}
            aria-label="Close"
          >
            ✕
          </button>
        </header>

        <div className="publish-body">
          <div className="publish-tabs" role="tablist" aria-label="Publish target">
            {PUBLISH_ADAPTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === activeAdapter}
                data-adapter={item.id}
                className={`publish-tab ${item.id === activeAdapter ? 'is-active' : ''}`}
                onClick={() => switchAdapter(item.id)}
                disabled={busy}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>

          <div className="publish-target">
            <div>
              <strong>{adapter.label}</strong>
              <p>{adapter.description}</p>
            </div>
            <span className={`publish-kind ${adapter.direct ? 'is-direct' : 'is-review'}`}>
              {adapter.direct ? 'Direct deploy' : 'Review branch'}
            </span>
          </div>

          <div className="publish-grid">
            {visiblePublishFields(adapter, currentValues).map((field) => (
              <Field
                key={field.key}
                field={field}
                value={currentValues[field.key] ?? ''}
                disabled={busy}
                onChange={(value) => updateValue(field.key, value)}
              />
            ))}

            <label className="publish-field publish-field-wide" data-field="token">
              <span>{adapter.tokenLabel}</span>
              <input
                type="password"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder={
                  adapterState?.hasToken
                    ? adapterState.tokenPersisted
                      ? 'Stored in the desktop app — leave blank to keep it'
                      : 'Already available — leave blank to use it'
                    : 'Paste your token'
                }
                spellCheck={false}
                autoComplete="off"
                disabled={busy}
              />
              <small>
                {adapter.tokenHelp}{' '}
                {config?.encryptionAvailable
                  ? 'The token is encrypted by the operating system and never enters the editor.'
                  : 'OS encryption is unavailable, so the token is kept for this session only.'}
              </small>
              <HelpLinks links={adapter.tokenHelpLinks} />
              {adapterState?.tokenPersisted && (
                <button
                  type="button"
                  className="publish-forget"
                  onClick={() => void forgetToken()}
                  disabled={busy}
                >
                  Forget stored token
                </button>
              )}
            </label>
          </div>

          <div className="publish-actions">
            <button type="button" className="ghost" onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => void submit()}
              disabled={busy || !config}
            >
              {busy
                ? status === 'saving'
                  ? 'Saving…'
                  : 'Publishing…'
                : adapter.action}
            </button>
          </div>

          {log.length > 0 && (
            <ol className="publish-log">
              {log.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ol>
          )}

          {error && <p className="publish-error">{error}</p>}

          {result && (
            <div className="publish-result">
              <p>{result.message}</p>
              <div className="publish-links">
                {result.links.map((link) => (
                  <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                    {link.label}
                  </a>
                ))}
              </div>
              <small>{resultNote(adapter)}</small>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({
  field,
  value,
  disabled,
  onChange,
}: {
  field: PublishField;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const className = `publish-field ${field.wide || field.type === 'textarea' ? 'publish-field-wide' : ''}`;

  if (field.type === 'select') {
    return (
      <label className={className} data-field={field.key}>
        <span>{field.label}</span>
        <select
          value={value || field.defaultValue || ''}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        >
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <FieldHelp field={field} />
      </label>
    );
  }

  if (field.type === 'textarea') {
    return (
      <label className={className} data-field={field.key}>
        <span>{field.label}</span>
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder}
          rows={3}
          spellCheck={false}
          disabled={disabled}
        />
        <FieldHelp field={field} />
      </label>
    );
  }

  return (
    <label className={className} data-field={field.key}>
      <span>{field.label}</span>
      <input
        type={field.type === 'url' ? 'url' : 'text'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder}
        spellCheck={false}
        disabled={disabled}
      />
      <FieldHelp field={field} />
    </label>
  );
}

function FieldHelp({ field }: { field: PublishField }) {
  if (!field.help && !field.helpLinks?.length) return null;

  return (
    <span className="publish-field-help">
      {field.help && <small>{field.help}</small>}
      <HelpLinks links={field.helpLinks} />
    </span>
  );
}

function HelpLinks({ links }: { links?: PublishHelpLink[] }) {
  if (!links?.length) return null;

  return (
    <span className="publish-help-links">
      {links.map((link) => (
        <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
          {link.label}
        </a>
      ))}
    </span>
  );
}

function resultNote(adapter: PublishAdapterDefinition): string {
  switch (adapter.id) {
    case 'github-pr':
      return 'The preview may take a minute to build. Merge the pull request only when the snapshot should replace the page.';
    case 'netlify':
      return 'A preview deploy is safe to inspect. A production deploy replaces the current Netlify deploy with this page.';
    case 'vercel':
      return 'Preview deployments get a unique URL. Production deployments assign the project domains.';
    case 'cloudflare-pages':
      return 'A preview deployment gets its own URL. Production replaces the live site for the Pages project.';
    default:
      return 'The endpoint returned success. Open its URL to confirm the result.';
  }
}
