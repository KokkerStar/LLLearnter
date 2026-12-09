import type { AppDeps } from './subjects.ts';

export function resolveTimeZone(deps: AppDeps): string {
  return deps.timeZone?.() ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}
