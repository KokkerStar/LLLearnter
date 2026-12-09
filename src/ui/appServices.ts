import { createContext, use } from 'react';
import type { AppServices } from '../app/index.ts';

export const AppServicesContext = createContext<AppServices | null>(null);

export function useAppServices(): AppServices {
  const services = use(AppServicesContext);
  if (!services) {
    throw new Error('useAppServices must be used within AppServicesContext');
  }
  return services;
}
