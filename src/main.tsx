import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAppServices } from './app/index.ts';
import { openIndexedDbRepositories } from './storage/index.ts';
import { App } from './ui/App.tsx';
import './ui/styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root not found');
}

const root = createRoot(rootElement);

void openIndexedDbRepositories()
  .then((repos) => {
    const services = createAppServices({
      repos,
      now: () => Date.now(),
      newId: () => crypto.randomUUID(),
    });

    root.render(
      <StrictMode>
        <App services={services} />
      </StrictMode>,
    );
  })
  .catch(() => {
    root.render(
      <StrictMode>
        <main className="app-shell">
          <p className="app-alert" role="alert">
            Nie udało się otworzyć lokalnej bazy danych.
          </p>
        </main>
      </StrictMode>,
    );
  });
