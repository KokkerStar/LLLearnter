import { useMemo, useSyncExternalStore } from 'react';

export type Route = { view: 'home' } | { view: 'subject'; subjectId: string };

const SUBJECT_HASH_RE = /^#\/przedmiot\/(.+)$/;

export function parseRoute(hash: string): Route {
  const match = SUBJECT_HASH_RE.exec(hash);
  if (!match) {
    return { view: 'home' };
  }
  const encoded = match[1];
  if (!encoded) {
    return { view: 'home' };
  }
  try {
    const subjectId = decodeURIComponent(encoded);
    if (subjectId === '') {
      return { view: 'home' };
    }
    return { view: 'subject', subjectId };
  } catch {
    return { view: 'home' };
  }
}

export function routeHref(route: Route): string {
  if (route.view === 'subject') {
    return `#/przedmiot/${encodeURIComponent(route.subjectId)}`;
  }
  return '#/';
}

function subscribeHash(onStoreChange: () => void): () => void {
  window.addEventListener('hashchange', onStoreChange);
  return () => {
    window.removeEventListener('hashchange', onStoreChange);
  };
}

function getHashSnapshot(): string {
  return window.location.hash;
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribeHash, getHashSnapshot);
  return useMemo(() => parseRoute(hash), [hash]);
}

export function replaceRoute(route: Route): void {
  window.history.replaceState(null, '', routeHref(route));
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
