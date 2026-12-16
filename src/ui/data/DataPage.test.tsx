// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppServices, type AppServices } from '../../app/index.ts';
import {
  BACKUP_VERSION,
  createBackup,
  type ReviewTopic,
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

async function openSettings(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Ustawienia' }));
  return screen.getByRole('dialog', { name: 'Ustawienia' });
}

describe('DataPage', () => {
  it('U1: renders Dane region in App with export button and import file input', async () => {
    const { user } = await renderApp();
    await openSettings(user);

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
    expect(status.textContent).toBe('Zapisano plik learnter-2026-06-14.json.');

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blobArg = createObjectURL.mock.calls[0]?.[0];
    expect(blobArg).toBeInstanceOf(Blob);
    expect((blobArg as Blob).type).toBe('application/json');
    expect(clicked).toEqual(['learnter-2026-06-14.json']);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });

  it('U3: displays specific Polish error alerts for invalid JSON, unsupported version, and corrupted data without mutating repos', async () => {
    const { repos, user } = await renderDataPage(seedExisting);
    const region = screen.getByRole('region', { name: 'Dane' });
    const input = within(region).getByLabelText('Importuj z pliku');

    await user.upload(input, makeJsonFile('abc'));
    expect((await within(region).findByRole('alert')).textContent).toBe(
      'To nie jest plik kopii Learnter.',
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

  function sampleM2Data() {
    const baseCreated = Date.UTC(2026, 5, 1, 8, 0);
    const localSubjects: Subject[] = [
      {
        id: 'L1',
        name: 'Matematyka',
        color: '#3b82f6',
        weeklyGoalMinutes: 120,
        createdAt: baseCreated,
      },
    ];
    const localSessions: StudySession[] = [
      {
        id: 'Ls1',
        subjectId: 'L1',
        startedAt: Date.UTC(2026, 5, 10, 10, 0),
        endedAt: Date.UTC(2026, 5, 10, 11, 0),
        pausedMs: 0,
        source: 'manual',
        note: 'Pochodne',
      },
    ];
    const localTopics: ReviewTopic[] = [
      {
        id: 'Lt1',
        subjectId: 'L1',
        text: 'Granice funkcji',
        createdAt: baseCreated + 10 * MIN,
      },
    ];

    const incomingBackup = createBackup(
      [
        { id: 'P1', name: ' matematyka ', color: '#ef4444', createdAt: baseCreated },
        { id: 'P2', name: 'Fizyka', color: '#10b981', createdAt: baseCreated },
      ],
      [
        {
          id: 'Ps1',
          subjectId: 'P1',
          startedAt: Date.UTC(2026, 5, 11, 10, 0),
          endedAt: Date.UTC(2026, 5, 11, 11, 0),
          pausedMs: 0,
          source: 'manual',
          note: 'Całki',
        },
      ],
      CLOCK,
      [
        {
          id: 'Pt1',
          subjectId: 'P1',
          text: 'Szeregi',
          createdAt: baseCreated + 20 * MIN,
        },
      ],
    );

    return {
      local: { subjects: localSubjects, sessions: localSessions, topics: localTopics },
      incomingBackup,
    };
  }

  it('T17-U1: shows merge preview counts, joined subjects line, and ordered actions without mutating repos', async () => {
    const { local, incomingBackup } = sampleM2Data();
    const { repos, user } = await renderDataPage(async ({ repos: targetRepos }) => {
      await targetRepos.replaceAll(local);
    });

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(
      within(region).getByLabelText('Importuj z pliku'),
      makeJsonFile(JSON.stringify(incomingBackup)),
    );

    expect(
      await within(region).findByText('Scalenie doda: przedmioty 1, sesje 1, zagadnienia 1.'),
    ).toBeTruthy();
    expect(within(region).getByText('Połączy przedmioty o tej samej nazwie: 1.')).toBeTruthy();
    expect(within(region).queryByText(/^Pominie:/)).toBeNull();

    const mergeButton = within(region).getByRole('button', { name: 'Scal z danymi' });
    const replaceButton = within(region).getByRole('button', { name: 'Zastąp dane' });
    const cancelButton = within(region).getByRole('button', { name: 'Anuluj' });
    const buttons = within(region).getAllByRole('button');
    expect(buttons.indexOf(mergeButton)).toBeLessThan(buttons.indexOf(replaceButton));
    expect(buttons.indexOf(replaceButton)).toBeLessThan(buttons.indexOf(cancelButton));

    expect(await repos.subjects.list({ includeArchived: true })).toEqual(local.subjects);
    expect(await repos.sessions.listAll()).toEqual(local.sessions);
    expect(await repos.topics.listAll()).toEqual(local.topics);
  });

  it('T17-U2: merges backup into repositories and calls onImported once on Scal z danymi', async () => {
    const { local, incomingBackup } = sampleM2Data();
    const { repos, onImported, user } = await renderDataPage(async ({ repos: targetRepos }) => {
      await targetRepos.replaceAll(local);
    });

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(
      within(region).getByLabelText('Importuj z pliku'),
      makeJsonFile(JSON.stringify(incomingBackup)),
    );
    await user.click(await within(region).findByRole('button', { name: 'Scal z danymi' }));

    expect(onImported).toHaveBeenCalledTimes(1);
    const subjects = await repos.subjects.list({ includeArchived: true });
    expect(subjects.filter((s) => s.name.trim().toLowerCase() === 'matematyka')).toHaveLength(1);
    expect(subjects.map((s) => s.id)).toEqual(['L1', 'P2']);

    const sessions = await repos.sessions.listAll();
    expect(sessions.map((s) => ({ id: s.id, subjectId: s.subjectId }))).toEqual([
      { id: 'Ls1', subjectId: 'L1' },
      { id: 'Ps1', subjectId: 'L1' },
    ]);
  });

  it('T17-U3: renders only non-zero skipped categories for existing and active sessions', async () => {
    const { local } = sampleM2Data();
    const { user } = await renderDataPage(async ({ repos: targetRepos }) => {
      await targetRepos.replaceAll(local);
    });

    const baseCreated = Date.UTC(2026, 5, 1, 8, 0);
    const backupWithSkipped = createBackup(
      [{ id: 'L1', name: 'Inna nazwa', color: '#000000', createdAt: baseCreated }],
      [
        {
          id: 'Ls1',
          subjectId: 'L1',
          startedAt: Date.UTC(2026, 5, 10, 12, 0),
          endedAt: Date.UTC(2026, 5, 10, 13, 0),
          pausedMs: 0,
          source: 'manual',
        },
        {
          id: 'Ps-active',
          subjectId: 'L1',
          startedAt: Date.UTC(2026, 5, 14, 11, 30),
          pausedMs: 0,
          source: 'timer',
        },
      ],
      CLOCK,
      [{ id: 'Lt1', subjectId: 'L1', text: 'Inny temat', createdAt: baseCreated + 10 * MIN }],
    );

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(
      within(region).getByLabelText('Importuj z pliku'),
      makeJsonFile(JSON.stringify(backupWithSkipped)),
    );

    expect(
      await within(region).findByText('Scalenie doda: przedmioty 0, sesje 0, zagadnienia 0.'),
    ).toBeTruthy();
    expect(
      within(region).getByText('Pominie: już na urządzeniu 3, trwające sesje 1.'),
    ).toBeTruthy();
    expect(within(region).queryByText(/nakładające się sesje/)).toBeNull();
    const mergeButton = within(region).getByRole('button', {
      name: 'Scal z danymi',
    }) as HTMLButtonElement;
    expect(mergeButton.disabled).toBe(false);
  });

  it('T17-U4: shows alert and hides merge button when previewMerge rejects while keeping Zastąp dane available', async () => {
    const { local, incomingBackup } = sampleM2Data();
    const { services, user } = await renderDataPage(async ({ repos: targetRepos }) => {
      await targetRepos.replaceAll(local);
    });
    vi.spyOn(services.backup, 'previewMerge').mockRejectedValue(new Error('preview failed'));

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(
      within(region).getByLabelText('Importuj z pliku'),
      makeJsonFile(JSON.stringify(incomingBackup)),
    );

    const alert = await within(region).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się przygotować scalenia.');
    expect(within(region).queryByRole('button', { name: 'Scal z danymi' })).toBeNull();
    expect(within(region).queryByText(/^Scalenie doda:/)).toBeNull();
    expect(within(region).getByRole('button', { name: 'Zastąp dane' })).toBeTruthy();
  });

  it('T17-U5: shows error alert and skips onImported when repos.replaceAll rejects during merge', async () => {
    const { local, incomingBackup } = sampleM2Data();
    const { repos, onImported, user } = await renderDataPage(async ({ repos: targetRepos }) => {
      await targetRepos.replaceAll(local);
    });

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(
      within(region).getByLabelText('Importuj z pliku'),
      makeJsonFile(JSON.stringify(incomingBackup)),
    );
    const mergeButton = await within(region).findByRole('button', { name: 'Scal z danymi' });

    vi.spyOn(repos, 'replaceAll').mockRejectedValue(new Error('write error'));
    await user.click(mergeButton);

    const alert = await within(region).findByRole('alert');
    expect(alert.textContent).toBe('Nie udało się scalić danych.');
    expect(onImported).not.toHaveBeenCalled();
  });

  it('T18-A1: places replace warning after Scal z danymi and before Zastąp dane inside .data-replace and groups merge preview with Scal z danymi in .data-merge', async () => {
    const { local, incomingBackup } = sampleM2Data();
    const { user } = await renderDataPage(async ({ repos: targetRepos }) => {
      await targetRepos.replaceAll(local);
    });

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(
      within(region).getByLabelText('Importuj z pliku'),
      makeJsonFile(JSON.stringify(incomingBackup)),
    );

    const mergePreviewLine = await within(region).findByText(
      'Scalenie doda: przedmioty 1, sesje 1, zagadnienia 1.',
    );
    const mergeButton = within(region).getByRole('button', { name: 'Scal z danymi' });
    const warning = within(region).getByText('Import zastąpi wszystkie dane na tym urządzeniu.');
    const replaceButton = within(region).getByRole('button', { name: 'Zastąp dane' });

    expect(
      mergeButton.compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(
      warning.compareDocumentPosition(replaceButton) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);

    const replaceContainer = warning.closest('.data-replace');
    expect(replaceContainer).not.toBeNull();
    expect(replaceButton.closest('.data-replace')).toBe(replaceContainer);

    const mergeContainer = mergeButton.closest('.data-merge');
    expect(mergeContainer).not.toBeNull();
    expect(mergePreviewLine.closest('.data-merge')).toBe(mergeContainer);
  });

  it('T18-A2: hides merge button and preview lines when previewMerge rejects while keeping warning and Zastąp dane visible', async () => {
    const { local, incomingBackup } = sampleM2Data();
    const { services, user } = await renderDataPage(async ({ repos: targetRepos }) => {
      await targetRepos.replaceAll(local);
    });
    vi.spyOn(services.backup, 'previewMerge').mockRejectedValue(new Error('preview failed'));

    const region = screen.getByRole('region', { name: 'Dane' });
    await user.upload(
      within(region).getByLabelText('Importuj z pliku'),
      makeJsonFile(JSON.stringify(incomingBackup)),
    );

    await within(region).findByRole('alert');
    expect(within(region).queryByRole('button', { name: 'Scal z danymi' })).toBeNull();
    expect(within(region).queryByText(/^Scalenie doda:/)).toBeNull();
    expect(within(region).queryByText(/^Połączy przedmioty/)).toBeNull();
    expect(within(region).queryByText(/^Pominie:/)).toBeNull();

    const warning = within(region).getByText('Import zastąpi wszystkie dane na tym urządzeniu.');
    const replaceButton = within(region).getByRole('button', { name: 'Zastąp dane' });
    expect(warning).toBeTruthy();
    expect(replaceButton).toBeTruthy();
    const replaceContainer = warning.closest('.data-replace');
    expect(replaceContainer).not.toBeNull();
    expect(replaceButton.closest('.data-replace')).toBe(replaceContainer);
  });
});
