import { useState } from 'react';
import type { AppServices } from '../app/index.ts';
import { ActivityPage } from './activity/ActivityPage.tsx';
import { AppServicesContext } from './appServices.ts';
import { Dialog } from './common/Dialog.tsx';
import { DataPage } from './data/DataPage.tsx';
import { WeeklyGoalsPage } from './goals/WeeklyGoalsPage.tsx';
import { AddSessionPanel } from './sessions/AddSessionPanel.tsx';
import { SessionsPage } from './sessions/SessionsPage.tsx';
import { SubjectsPage } from './subjects/SubjectsPage.tsx';
import { SummaryPage } from './summary/SummaryPage.tsx';
import { TimerPanel } from './timer/TimerPanel.tsx';

type AppProps = {
  services: AppServices;
};

type OpenPanel = 'add' | 'history' | 'settings' | null;

const SETTINGS_ICON = (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

export function App({ services }: AppProps) {
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const [addMounted, setAddMounted] = useState(false);
  const [status, setStatus] = useState('');

  function close() {
    setOpenPanel(null);
  }

  function openAdd() {
    setStatus('');
    setAddMounted(true);
    setOpenPanel('add');
  }

  function openHistory() {
    setOpenPanel('history');
  }

  function openSettings() {
    setOpenPanel('settings');
  }

  function handleAdded() {
    setStatus('Dodano sesję.');
    setOpenPanel(null);
  }

  return (
    <AppServicesContext value={services}>
      <main className="app-shell">
        <header className="app-header">
          <div className="app-header-row">
            <h1 className="app-title">Learnter</h1>
            <div className="app-actions">
              <button
                className="btn btn-primary"
                type="button"
                aria-label="Dodaj sesję"
                aria-haspopup="dialog"
                onClick={openAdd}
              >
                Dodaj
              </button>
              <button
                className="btn btn-secondary"
                type="button"
                aria-haspopup="dialog"
                onClick={openHistory}
              >
                Historia
              </button>
              <button
                className="btn btn-secondary app-icon-btn"
                type="button"
                aria-label="Ustawienia"
                aria-haspopup="dialog"
                onClick={openSettings}
              >
                {SETTINGS_ICON}
              </button>
            </div>
          </div>
          <p className="app-status" role="status">
            {status}
          </p>
        </header>
        <div className="app-content">
          <ActivityPage />
          <TimerPanel onAddSubject={openSettings} />
          <div className="app-secondary">
            <WeeklyGoalsPage />
            <SummaryPage />
          </div>
        </div>
        <Dialog
          open={openPanel === 'add'}
          labelledBy="add-session-heading"
          initialFocus="select"
          onClose={close}
        >
          {addMounted ? <AddSessionPanel onAdded={handleAdded} onCancel={close} /> : null}
        </Dialog>
        <Dialog open={openPanel === 'history'} labelledBy="sessions-heading" onClose={close}>
          <SessionsPage />
        </Dialog>
        <Dialog
          open={openPanel === 'settings'}
          labelledBy="settings-heading"
          initialFocus="input"
          onClose={close}
        >
          <div className="settings-panel">
            <h2 id="settings-heading" className="section-heading">
              Ustawienia
            </h2>
            <SubjectsPage />
            <DataPage />
          </div>
        </Dialog>
      </main>
    </AppServicesContext>
  );
}
