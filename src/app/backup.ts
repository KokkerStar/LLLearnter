import { backupFileName, createBackup, type Backup } from '../domain/index.ts';
import type { AppDeps } from './subjects.ts';
import { resolveTimeZone } from './timeZone.ts';

export type BackupService = {
  exportData(): Promise<{ fileName: string; json: string }>;
  importData(backup: Backup): Promise<void>;
};

export function createBackupService(deps: AppDeps): BackupService {
  const { repos, now } = deps;

  return {
    async exportData() {
      const [subjects, sessions, topics] = await Promise.all([
        repos.subjects.list({ includeArchived: true }),
        repos.sessions.listAll(),
        repos.topics.listAll(),
      ]);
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
  };
}
