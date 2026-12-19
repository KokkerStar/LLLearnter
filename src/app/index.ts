import { createActivityService, type ActivityService } from './activity.ts';
import { createBackupService, type BackupService } from './backup.ts';
import { createChangeEmitter } from './events.ts';
import { createGoalsService, type GoalsService } from './goals.ts';
import { createSessionService, type SessionService } from './sessions.ts';
import { createStatsService, type StatsService } from './stats.ts';
import { createSubjectService, type AppDeps, type SubjectService } from './subjects.ts';
import { createSummaryService, type SummaryService } from './summary.ts';
import { createTimerService, type TimerService } from './timer.ts';
import { createTopicService, type TopicService } from './topics.ts';

export * from './activity.ts';
export * from './backup.ts';
export * from './events.ts';
export * from './goals.ts';
export * from './sessions.ts';
export * from './stats.ts';
export * from './subjects.ts';
export * from './summary.ts';
export * from './timer.ts';
export * from './timeZone.ts';
export * from './topics.ts';

export type AppServices = {
  subjects: SubjectService;
  timer: TimerService;
  sessions: SessionService;
  activity: ActivityService;
  summary: SummaryService;
  stats: StatsService;
  goals: GoalsService;
  backup: BackupService;
  topics: TopicService;
  now: () => number;
};

export function createAppServices(deps: AppDeps): AppServices {
  const sessionEvents = createChangeEmitter();
  return {
    subjects: createSubjectService(deps),
    timer: createTimerService(deps, sessionEvents),
    sessions: createSessionService(deps, sessionEvents),
    activity: createActivityService(deps, sessionEvents),
    summary: createSummaryService(deps, sessionEvents),
    stats: createStatsService(deps, sessionEvents),
    goals: createGoalsService(deps, sessionEvents),
    backup: createBackupService(deps),
    topics: createTopicService(deps, sessionEvents),
    now: deps.now,
  };
}
