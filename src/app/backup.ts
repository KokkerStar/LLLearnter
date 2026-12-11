import {
  backupFileName,
  createBackup,
  mergeData as mergeDomainData,
  type Backup,
  type DataSet,
  type MergeSummary,
} from '../domain/index.ts';
import type { Repositories } from '../storage/index.ts';
import type { AppDeps } from './subjects.ts';
import { resolveTimeZone } from './timeZone.ts';

export type BackupService = {
  exportData(): Promise<{ fileName: string; json: string }>;
  importData(backup: Backup): Promise<void>;
  previewMerge(backup: Backup): Promise<MergeSummary>;
  mergeData(backup: Backup): Promise<MergeSummary>;
};

async function readAll(repos: Repositories): Promise<DataSet> {
  const [subjects, sessions, topics] = await Promise.all([
    repos.subjects.list({ includeArchived: true }),
    repos.sessions.listAll(),
    repos.topics.listAll(),
  ]);
  return { subjects, sessions, topics };
}

function toIncomingDataSet(backup: Backup): DataSet {
  return {
    subjects: backup.subjects,
    sessions: backup.sessions,
    topics: backup.topics,
  };
}

export function createBackupService(deps: AppDeps): BackupService {
  const { repos, now } = deps;

  return {
    async exportData() {
      const { subjects, sessions, topics } = await readAll(repos);
      const exportedAt = now();
      const json = JSON.stringify(createBackup(subjects, sessions, exportedAt, topics), null, 2);
      const fileName = backupFileName(exportedAt, resolveTimeZone(deps));
      return { fileName, json };
    },

    async importData(backup) {
      await repos.replaceAll({
        subjects: backup.subjects,
        sessions: backup.sessions,
        topics: backup.topics,
      });
    },

    async previewMerge(backup) {
      const local = await readAll(repos);
      return mergeDomainData(local, toIncomingDataSet(backup)).summary;
    },

    async mergeData(backup) {
      const local = await readAll(repos);
      const { data, summary } = mergeDomainData(local, toIncomingDataSet(backup));
      await repos.replaceAll({
        subjects: data.subjects,
        sessions: data.sessions,
        topics: data.topics,
      });
      return summary;
    },
  };
}
