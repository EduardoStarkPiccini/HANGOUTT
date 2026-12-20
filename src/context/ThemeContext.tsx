'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setActiveUserKey: (userKey: string | null | undefined, remoteTheme?: ThemeMode | null, isAuthenticated?: boolean) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_PREFIX = 'hangout_theme_';

function isValidTheme(val: unknown): val is ThemeMode {
  return val === 'light' || val === 'dark';
}

function applyThemeToDom(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.colorScheme = mode;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userKey, setUserKey] = useState<string>('guest');
  const [isAuthUser, setIsAuthUser] = useState<boolean>(false);
  const [theme, setThemeState] = useState<ThemeMode>('light');

  // Inicializa com preferência salva do convidado/último acesso no cliente
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`${STORAGE_PREFIX}guest`);
      const initial: ThemeMode = isValidTheme(saved) ? saved : 'light';
      setThemeState(initial);
      applyThemeToDom(initial);
    } catch {
      applyThemeToDom('light');
    }
  }, []);

  // Sempre que o tema mudar, garante aplicação no DOM
  useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  const setActiveUserKey = useCallback(
    (newUserKey: string | null | undefined, remoteTheme?: ThemeMode | null, isAuthenticated = false) => {
      const resolvedKey = newUserKey && newUserKey.trim() ? newUserKey.trim() : 'guest';
      setUserKey(resolvedKey);
      setIsAuthUser(isAuthenticated);

      try {
        const localSaved = localStorage.getItem(`${STORAGE_PREFIX}${resolvedKey}`);
        if (isValidTheme(localSaved)) {
          setThemeState(localSaved);
          applyThemeToDom(localSaved);
          return;
        }
        if (isValidTheme(remoteTheme)) {
          localStorage.setItem(`${STORAGE_PREFIX}${resolvedKey}`, remoteTheme);
          setThemeState(remoteTheme);
          applyThemeToDom(remoteTheme);
          return;
        }
      } catch {
        // ignore storage errors
      }

      const fallback: ThemeMode = isValidTheme(remoteTheme) ? remoteTheme : 'light';
      setThemeState(fallback);
      applyThemeToDom(fallback);
    },
    []
  );

  const setTheme = useCallback(
    (nextTheme: ThemeMode) => {
      setThemeState(nextTheme);
      applyThemeToDom(nextTheme);

      try {
        localStorage.setItem(`${STORAGE_PREFIX}${userKey}`, nextTheme);
      } catch {
        // ignore storage errors
      }

      // Se for usuário autenticado no Supabase, salva também no perfil de metadados
      if (isAuthUser) {
        supabase.auth.updateUser({ data: { theme: nextTheme } }).catch(() => {
          // Ignora falha silenciosa de sincronização remota; localStorage já garantiu persistência
        });
      }
    },
    [userKey, isAuthUser]
  );

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, setActiveUserKey }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme deve ser usado dentro de ThemeProvider');
  }
  return context;
}
