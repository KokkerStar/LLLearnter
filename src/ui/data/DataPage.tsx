import { useId, useRef, useState, type ChangeEvent } from 'react';
import { parseBackup, type Backup, type BackupError } from '../../domain/index.ts';
import { useAppServices } from '../appServices.ts';
import { formatDateTime } from '../format.ts';

const INTRO_TEXT =
  'Dane są zapisane tylko na tym urządzeniu. Eksport tworzy plik kopii, który możesz wczytać tutaj albo na innym urządzeniu.';
const EXPORT_ERROR_MESSAGE = 'Nie udało się wyeksportować danych.';
const IMPORT_ERROR_MESSAGE = 'Nie udało się zaimportować danych. Dane na urządzeniu są bez zmian.';
const IMPORT_WARNING_TEXT = 'Import zastąpi wszystkie dane na tym urządzeniu.';

const PARSE_ERROR_MESSAGES: Record<BackupError, string> = {
  notJson: 'To nie jest plik kopii LLLearnter.',
  notBackup: 'To nie jest plik kopii LLLearnter.',
  unsupportedVersion: 'Plik pochodzi z nowszej wersji aplikacji.',
  invalidData: 'Plik kopii jest uszkodzony.',
};

type DataPageProps = {
  onImported?: () => void;
};

function defaultOnImported(): void {
  window.location.reload();
}

export function DataPage({ onImported = defaultOnImported }: DataPageProps) {
  const { backup } = useAppServices();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [busy, setBusy] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Backup | null>(null);

  function clearFileInput(): void {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function handleExport(): Promise<void> {
    setBusy(true);
    setError(null);
    setExportStatus(null);
    try {
      const { fileName, json } = await backup.exportData();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
      } finally {
        URL.revokeObjectURL(url);
      }
      setExportStatus(`Zapisano plik ${fileName}.`);
    } catch {
      setError(EXPORT_ERROR_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setError(null);
    setExportStatus(null);

    try {
      const text = await file.text();
      const parsed = parseBackup(text);
      if (!parsed.ok) {
        setPending(null);
        setError(PARSE_ERROR_MESSAGES[parsed.error]);
        clearFileInput();
        return;
      }
      setPending(parsed.backup);
    } catch {
      setPending(null);
      setError(PARSE_ERROR_MESSAGES.notJson);
      clearFileInput();
    }
  }

  function handleCancelImport(): void {
    setPending(null);
    clearFileInput();
  }

  async function handleConfirmImport(): Promise<void> {
    if (!pending) {
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await backup.importData(pending);
      setPending(null);
      clearFileInput();
      onImported();
    } catch {
      setError(IMPORT_ERROR_MESSAGE);
      clearFileInput();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-section" aria-labelledby="data-heading">
      <h2 className="section-heading" id="data-heading">
        Dane
      </h2>

      <div className="data-card">
        <p className="data-intro">{INTRO_TEXT}</p>

        <div className="data-controls">
          <div className="data-export-row">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={() => void handleExport()}
            >
              Eksportuj dane
            </button>
          </div>

          <div className="data-import-field">
            <label className="form-label" htmlFor={inputId}>
              Importuj z pliku
            </label>
            <input
              ref={fileInputRef}
              id={inputId}
              className="data-file-input"
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(event) => void handleFileChange(event)}
            />
          </div>
        </div>

        {exportStatus ? (
          <p className="data-status" role="status">
            {exportStatus}
          </p>
        ) : null}

        {error ? (
          <p className="app-alert" role="alert">
            {error}
          </p>
        ) : null}

        {pending ? (
          <div className="data-confirm">
            <p className="data-confirm-summary">
              {`Kopia z ${formatDateTime(pending.exportedAt)}. Przedmioty: ${pending.subjects.length}, sesje: ${pending.sessions.length}.`}
            </p>
            <p className="data-confirm-warning">{IMPORT_WARNING_TEXT}</p>
            <div className="data-confirm-actions">
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={() => void handleConfirmImport()}
              >
                Zastąp dane
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={handleCancelImport}
              >
                Anuluj
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
