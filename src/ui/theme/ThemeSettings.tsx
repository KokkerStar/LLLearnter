import type React from 'react';
import { useContext, useId, useSyncExternalStore } from 'react';
import { ThemeContext } from './ThemeContext.ts';
import { ACCENT_IDS, ACCENTS, resolveMode, type ThemeController, type ThemeMode } from './theme.ts';

const MODE_OPTIONS: readonly { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'Systemowy' },
  { value: 'light', label: 'Jasny' },
  { value: 'dark', label: 'Ciemny' },
];

function ThemeSettingsContent({ controller }: { controller: ThemeController }): React.JSX.Element {
  const settings = useSyncExternalStore(controller.subscribe, controller.get);
  const idPrefix = useId();
  const resolved = resolveMode(settings.mode, document.documentElement.dataset.theme === 'dark');

  return (
    <section aria-labelledby="theme-heading" className="theme-section">
      <h2 id="theme-heading" className="section-heading">
        Wygląd
      </h2>
      <div className="theme-card">
        <fieldset className="theme-fieldset">
          <legend className="theme-legend">Motyw</legend>
          <div className="theme-options">
            {MODE_OPTIONS.map((option) => (
              <label key={option.value} className="theme-option">
                <input
                  type="radio"
                  name={`${idPrefix}-mode`}
                  value={option.value}
                  checked={settings.mode === option.value}
                  onChange={() => controller.set({ ...settings, mode: option.value })}
                />
                <span className="theme-option-label">{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="theme-fieldset">
          <legend className="theme-legend">Kolor akcentu</legend>
          <div className="theme-options">
            {ACCENT_IDS.map((id) => (
              <label key={id} className="theme-option">
                <input
                  type="radio"
                  name={`${idPrefix}-accent`}
                  value={id}
                  checked={settings.accent === id}
                  onChange={() => controller.set({ ...settings, accent: id })}
                />
                <span
                  className="theme-swatch"
                  style={{ backgroundColor: ACCENTS[id][resolved].accent }}
                  aria-hidden="true"
                />
                <span className="theme-option-label">{ACCENTS[id].label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}

export function ThemeSettings(): React.JSX.Element | null {
  const controller = useContext(ThemeContext);
  if (!controller) {
    return null;
  }
  return <ThemeSettingsContent controller={controller} />;
}
