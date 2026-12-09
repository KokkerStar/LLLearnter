export type ChangeEmitter = {
  subscribe(listener: () => void): () => void;
  emit(): void;
};

export function createChangeEmitter(): ChangeEmitter {
  const listeners = new Set<() => void>();

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    emit() {
      for (const listener of listeners) {
        listener();
      }
    },
  };
}
