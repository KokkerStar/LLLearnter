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

type OpenPanel = 'add' | 'history' | null;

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

  function handleAdded() {
    setStatus('Dodano sesję.');
    setOpenPanel(null);
  }

  return (
    <AppServicesContext value={services}>
      <main className="app-shell">
        <header className="app-header">
          <div className="app-header-row">
            <h1 className="app-title">Study Tracker</h1>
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
            </div>
          </div>
          <p className="app-status" role="status">
            {status}
          </p>
        </header>
        <div className="app-content">
          <TimerPanel />
          <WeeklyGoalsPage />
          <ActivityPage />
          <SummaryPage />
          <SubjectsPage />
          <DataPage />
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
      </main>
    </AppServicesContext>
  );
}
