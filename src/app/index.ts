import { createSubjectService, type AppDeps, type SubjectService } from './subjects.ts';

export * from './subjects.ts';

export type AppServices = {
  subjects: SubjectService;
};

export function createAppServices(deps: AppDeps): AppServices {
  return {
    subjects: createSubjectService(deps),
  };
}
