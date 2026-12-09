import {
  isNameTaken,
  normalizeSubjectInput,
  validateSubjectInput,
  type Subject,
  type SubjectErrors,
  type SubjectInput,
} from '../domain/index.ts';
import type { Repositories } from '../storage/index.ts';

export type AppDeps = {
  repos: Repositories;
  now: () => number;
  newId: () => string;
  timeZone?: () => string;
};

export type SubjectResult = { ok: true; subject: Subject } | { ok: false; errors: SubjectErrors };

export type SubjectService = {
  list(opts?: { includeArchived?: boolean }): Promise<Subject[]>;
  create(input: SubjectInput): Promise<SubjectResult>;
  update(id: string, input: SubjectInput): Promise<SubjectResult>;
  archive(id: string): Promise<void>;
  restore(id: string): Promise<SubjectResult>;
  subscribe(listener: () => void): () => void;
};

function hasErrors(errors: SubjectErrors): boolean {
  return Object.keys(errors).length > 0;
}

function buildSubject(fields: {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  weeklyGoalMinutes?: number;
  archivedAt?: number;
}): Subject {
  const record: Subject = {
    id: fields.id,
    name: fields.name,
    color: fields.color,
    createdAt: fields.createdAt,
  };

  if (fields.weeklyGoalMinutes !== undefined) {
    record.weeklyGoalMinutes = fields.weeklyGoalMinutes;
  }

  if (fields.archivedAt !== undefined) {
    record.archivedAt = fields.archivedAt;
  }

  return record;
}

export function createSubjectService(deps: AppDeps): SubjectService {
  const { repos, now, newId } = deps;
  const listeners = new Set<() => void>();

  function notify() {
    for (const listener of listeners) {
      listener();
    }
  }

  return {
    list(opts) {
      return repos.subjects.list(opts);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async create(input) {
      const normalized = normalizeSubjectInput(input);
      const existing = await repos.subjects.list({ includeArchived: true });
      const errors = validateSubjectInput(normalized, existing);

      if (hasErrors(errors)) {
        return { ok: false, errors };
      }

      const subject = buildSubject({
        id: newId(),
        name: normalized.name,
        color: normalized.color,
        createdAt: now(),
        weeklyGoalMinutes: normalized.weeklyGoalMinutes,
      });

      await repos.subjects.save(subject);
      notify();
      return { ok: true, subject };
    },

    async update(id, input) {
      const current = await repos.subjects.get(id);
      if (!current) {
        throw new Error(`Subject not found: ${id}`);
      }

      const normalized = normalizeSubjectInput(input);
      const existing = await repos.subjects.list({ includeArchived: true });
      const errors = validateSubjectInput(normalized, existing, id);

      if (hasErrors(errors)) {
        return { ok: false, errors };
      }

      const subject = buildSubject({
        id: current.id,
        name: normalized.name,
        color: normalized.color,
        createdAt: current.createdAt,
        weeklyGoalMinutes: normalized.weeklyGoalMinutes,
        archivedAt: current.archivedAt,
      });

      await repos.subjects.save(subject);
      notify();
      return { ok: true, subject };
    },

    async archive(id) {
      const current = await repos.subjects.get(id);
      if (!current) {
        throw new Error(`Subject not found: ${id}`);
      }

      if (current.archivedAt !== undefined) {
        return;
      }

      const subject = buildSubject({
        id: current.id,
        name: current.name,
        color: current.color,
        createdAt: current.createdAt,
        weeklyGoalMinutes: current.weeklyGoalMinutes,
        archivedAt: now(),
      });

      await repos.subjects.save(subject);
      notify();
    },

    async restore(id) {
      const current = await repos.subjects.get(id);
      if (!current) {
        throw new Error(`Subject not found: ${id}`);
      }

      const active = await repos.subjects.list();
      if (isNameTaken(current.name, active, id)) {
        return { ok: false, errors: { name: 'nameTaken' } };
      }

      const subject = buildSubject({
        id: current.id,
        name: current.name,
        color: current.color,
        createdAt: current.createdAt,
        weeklyGoalMinutes: current.weeklyGoalMinutes,
      });

      await repos.subjects.save(subject);
      notify();
      return { ok: true, subject };
    },
  };
}
