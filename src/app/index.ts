import { createSubjectService, type AppDeps, type SubjectService } from './subjects.ts';
import { createTimerService, type TimerService } from './timer.ts';

export * from './subjects.ts';
export * from './timer.ts';

export type AppServices = {
  subjects: SubjectService;
  timer: TimerService;
  now: () => number;
};

export function createAppServices(deps: AppDeps): AppServices {
  return {
    subjects: createSubjectService(deps),
    timer: createTimerService(deps),
    now: deps.now,
  };
}
