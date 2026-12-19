import { createContext } from 'react';
import type { ThemeController } from './theme.ts';

export const ThemeContext = createContext<ThemeController | null>(null);
