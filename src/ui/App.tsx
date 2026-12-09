import type { AppServices } from '../app/index.ts';
import { ActivityPage } from './activity/ActivityPage.tsx';
import { AppServicesContext } from './appServices.ts';
import { DataPage } from './data/DataPage.tsx';
import { WeeklyGoalsPage } from './goals/WeeklyGoalsPage.tsx';
import { SessionsPage } from './sessions/SessionsPage.tsx';
import { SubjectsPage } from './subjects/SubjectsPage.tsx';
import { SummaryPage } from './summary/SummaryPage.tsx';
import { TimerPanel } from './timer/TimerPanel.tsx';

type AppProps = {
  services: AppServices;
};

export function App({ services }: AppProps) {
  return (
    <AppServicesContext value={services}>
      <main className="app-shell">
        <header className="app-header">
          <h1 className="app-title">Study Tracker</h1>
        </header>
        <div className="app-content">
          <TimerPanel />
          <WeeklyGoalsPage />
          <ActivityPage />
          <SummaryPage />
          <SessionsPage />
          <SubjectsPage />
          <DataPage />
        </div>
      </main>
    </AppServicesContext>
  );
}
