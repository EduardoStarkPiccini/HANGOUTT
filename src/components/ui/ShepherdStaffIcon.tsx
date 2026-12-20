import React from 'react';

/** Cajado de pastor (símbolo de pastoreio), no mesmo traço dos ícones do sistema */
export const ShepherdStaffIcon: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="5 2.5 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M11 22V8a4 4 0 1 1 8 0v1.5" />
    <path d="M19 9.5a1.5 1.5 0 0 1-3 0" />
  </svg>
);
