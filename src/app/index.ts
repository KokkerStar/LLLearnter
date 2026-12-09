import { createActivityService, type ActivityService } from './activity.ts';
import { createChangeEmitter } from './events.ts';
import { createSessionService, type SessionService } from './sessions.ts';
import { createSubjectService, type AppDeps, type SubjectService } from './subjects.ts';
import { createTimerService, type TimerService } from './timer.ts';

export * from './activity.ts';
export * from './events.ts';
export * from './sessions.ts';
export * from './subjects.ts';
export * from './timer.ts';

export type AppServices = {
  subjects: SubjectService;
  timer: TimerService;
  sessions: SessionService;
  activity: ActivityService;
  now: () => number;
};

export function createAppServices(deps: AppDeps): AppServices {
  const sessionEvents = createChangeEmitter();
  return {
    subjects: createSubjectService(deps),
    timer: createTimerService(deps, sessionEvents),
    sessions: createSessionService(deps, sessionEvents),
    activity: createActivityService(deps, sessionEvents),
    now: deps.now,
  };
}
