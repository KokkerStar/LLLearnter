import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createAppServices } from './app/index.ts';
import { openIndexedDbRepositories } from './storage/index.ts';
import { App } from './ui/App.tsx';
import { createThemeController } from './ui/theme/theme.ts';
import './ui/styles.css';

const FALLBACK_STORAGE: Pick<Storage, 'getItem' | 'setItem'> = {
  getItem: () => null,
  setItem: () => {},
};

function getThemeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    return window.localStorage;
  } catch {
    return FALLBACK_STORAGE;
  }
}

const themeController = createThemeController({
  storage: getThemeStorage(),
  root: document.documentElement,
  media: window.matchMedia('(prefers-color-scheme: dark)'),
});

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
        <App services={services} theme={themeController} />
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
