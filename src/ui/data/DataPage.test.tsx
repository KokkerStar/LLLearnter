// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import {
  BACKUP_VERSION,
  createBackup,
  type StudySession,
  type Subject,
} from '../../domain/index.ts';
import { createMemoryRepositories, type Repositories } from '../../storage/index.ts';
import { App } from '../App.tsx';
import { AppServicesContext } from '../appServices.ts';
import { DataPage } from './DataPage.tsx';

const MIN = 60 * 1000;
const CLOCK = Date.UTC(2026, 5, 14, 12, 0);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function sampleE1(): { subjects: Subject[]; sessions: StudySession[] } {
  const subjects: Subject[] = [
    {
      id: 'sub-a',
      name: 'Matematyka',
      color: '#3b82f6',
      weeklyGoalMinutes: 120,
      createdAt: CLOCK - 200 * MIN,
    },
    {
      id: 'sub-b',
      name: 'Fizyka',
      color: '#10b981',
      archivedAt: CLOCK - 10 * MIN,
      createdAt: CLOCK - 150 * MIN,
    },
  ];
  const sessions: StudySession[] = [
    {
      id: 'ses-1',
      subjectId: 'sub-a',
      startedAt: CLOCK - 120 * MIN,
      endedAt: CLOCK - 90 * MIN,
      pausedMs: 0,
      source: 'manual',
      note: 'rozdział 3',
    },
    {
      id: 'ses-2',
      subjectId: 'sub-b',
      startedAt: CLOCK - 80 * MIN,
      endedAt: CLOCK - 60 * MIN,
      pausedMs: 0,
      source: 'timer',
    },
    {
      id: 'ses-3',
      subjectId: 'sub-a',
      startedAt: CLOCK - 30 * MIN,
      pausedMs: 0,
      source: 'timer',
    },
  ];
  return { subjects, sessions };
}

function createServices() {
  let seq = 0;
  const repos = createMemoryRepositories();
  const services = createAppServices({
    repos,
    now: () => CLOCK,
    newId: () => `id-${++seq}`,
    timeZone: () => 'Europe/Warsaw',
  });
  return { repos, services };
}

async function renderApp() {
  const { repos, services } = createServices();
  render(<App services={services} />);
  return { repos, services, user: userEvent.setup() };
}

async function renderDataPage(
  seed?: (ctx: { repos: Repositories; services: AppServices }) => Promise<void>,
) {
  const { repos, services } = createServices();
  if (seed) {
    await seed({ repos, services });
  }
  const onImported = vi.fn();
  render(
    <AppServicesContext value={services}>
      <DataPage onImported={onImported} />
    </AppServicesContext>,
  );
  return { repos, services, onImported, user: userEvent.setup() };
}

async function seedExisting(ctx: { repos: Repositories }) {
  await ctx.repos.subjects.save({
    id: 'sub-existing',
    name: 'Historia',
    color: '#ef4444',
    createdAt: CLOCK - 500 * MIN,
  });
}

function makeJsonFile(text: string): File {
  return new File([text], 'kopia.json', { type: 'application/json' });
}

describe('DataPage', () => {
  it('U1: renders Dane region in App with export button and import file input', async () => {
    await renderApp();

    const region = screen.getByRole('region', { name: 'Dane' });
    expect(within(region).getByRole('button', { name: 'Eksportuj dane' })).toBeTruthy();
    expect(within(region).getByLabelText('Importuj z pliku')).toBeTruthy();
  });

  it('U2: exports E1 data as JSON Blob download, revokes URL, and displays status message', async () => {
    const { subjects, sessions } = sampleE1();
    const { user } = await renderDataPage(async ({ repos }) => {
      for (const item of subjects) {
        await repos.subjects.save(item);
      }
      for (const item of sessions) {
        await repos.sessions.save(item);
      }
    });

    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clicked.push(this.download);
    });

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.click(within(region).getByRole('button', { name: 'Eksportuj dane' }));

    const status = await within(region).findByRole('status');
    expect(status.textContent).toBe('Zapisano plik lllearnter-2026-06-14.json.');

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blobArg = createObjectURL.mock.calls[0]?.[0];
    expect(blobArg).toBeInstanceOf(Blob);
    expect((blobArg as Blob).type).toBe('application/json');
    expect(clicked).toEqual(['lllearnter-2026-06-14.json']);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });

  it('U3: displays specific Polish error alerts for invalid JSON, unsupported version, and corrupted data without mutating repos', async () => {
    const { repos, user } = await renderDataPage(seedExisting);
    const region = screen.getByRole('region', { name: 'Dane' });
    const input = within(region).getByLabelText('Importuj z pliku');

    await user.upload(input, makeJsonFile('abc'));
    expect((await within(region).findByRole('alert')).textContent).toBe(
      'To nie jest plik kopii LLLearnter.',
    );

    const { subjects, sessions } = sampleE1();
    const newerVersion = JSON.stringify({
      ...createBackup(subjects, sessions, CLOCK),
      version: BACKUP_VERSION + 1,
    });
    await user.upload(input, makeJsonFile(newerVersion));
    expect((await within(region).findByRole('alert')).textContent).toBe(
      'Plik pochodzi z nowszej wersji aplikacji.',
    );

    const badColor = structuredClone(createBackup(subjects, sessions, CLOCK));
    badColor.subjects[0]!.color = '#GGGGGG';
    await user.upload(input, makeJsonFile(JSON.stringify(badColor)));
    expect((await within(region).findByRole('alert')).textContent).toBe(
      'Plik kopii jest uszkodzony.',
    );

    expect((await repos.subjects.list({ includeArchived: true })).map((s) => s.id)).toEqual([
      'sub-existing',
    ]);
  });

  it('U4: shows confirmation panel with item counts for valid backup without mutating repos yet', async () => {
    const { repos, user } = await renderDataPage(seedExisting);
    const { subjects, sessions } = sampleE1();
    const json = JSON.stringify(createBackup(subjects, sessions, CLOCK));

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(within(region).getByLabelText('Importuj z pliku'), makeJsonFile(json));

    expect(await within(region).findByText(/Przedmioty: 2, sesje: 3\./)).toBeTruthy();
    expect(
      within(region).getByText('Import zastąpi wszystkie dane na tym urządzeniu.'),
    ).toBeTruthy();
    expect(within(region).getByRole('button', { name: 'Zastąp dane' })).toBeTruthy();
    expect(within(region).getByRole('button', { name: 'Anuluj' })).toBeTruthy();

    expect((await repos.subjects.list({ includeArchived: true })).map((s) => s.id)).toEqual([
      'sub-existing',
    ]);
  });

  it('U5: dismisses confirmation panel on Anuluj without changing data or calling onImported', async () => {
    const { repos, onImported, user } = await renderDataPage(seedExisting);
    const { subjects, sessions } = sampleE1();
    const json = JSON.stringify(createBackup(subjects, sessions, CLOCK));

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(within(region).getByLabelText('Importuj z pliku'), makeJsonFile(json));
    await within(region).findByRole('button', { name: 'Anuluj' });

    await user.click(within(region).getByRole('button', { name: 'Anuluj' }));

    expect(within(region).queryByRole('button', { name: 'Zastąp dane' })).toBeNull();
    expect((await repos.subjects.list({ includeArchived: true })).map((s) => s.id)).toEqual([
      'sub-existing',
    ]);
    expect(onImported).not.toHaveBeenCalled();
  });

  it('U6: replaces repositories and calls onImported once when confirmed with Zastąp dane', async () => {
    const { repos, onImported, user } = await renderDataPage(seedExisting);
    const { subjects, sessions } = sampleE1();
    const json = JSON.stringify(createBackup(subjects, sessions, CLOCK));

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(within(region).getByLabelText('Importuj z pliku'), makeJsonFile(json));
    await user.click(await within(region).findByRole('button', { name: 'Zastąp dane' }));

    expect(onImported).toHaveBeenCalledTimes(1);
    expect(await repos.subjects.list({ includeArchived: true })).toEqual(subjects);
    expect(await repos.sessions.listAll()).toEqual(sessions);
  });

  it('U7: shows error alert and skips onImported when repos.replaceAll rejects', async () => {
    const { repos, onImported, user } = await renderDataPage(seedExisting);
    vi.spyOn(repos, 'replaceAll').mockRejectedValue(new Error('x'));

    const { subjects, sessions } = sampleE1();
    const json = JSON.stringify(createBackup(subjects, sessions, CLOCK));

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(within(region).getByLabelText('Importuj z pliku'), makeJsonFile(json));
    await user.click(await within(region).findByRole('button', { name: 'Zastąp dane' }));

    const alert = await within(region).findByRole('alert');
    expect(alert.textContent).toBe(
      'Nie udało się zaimportować danych. Dane na urządzeniu są bez zmian.',
    );
    expect(onImported).not.toHaveBeenCalled();
  });
});
