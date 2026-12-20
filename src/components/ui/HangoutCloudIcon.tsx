import React from 'react';

interface HangoutCloudIconProps {
  className?: string;
}

/**
 * Ícone vetorial da nuvem oficial do HANGOUT (inspirado no logo /hangout-logo.jpg).
 */
export const HangoutCloudIcon: React.FC<HangoutCloudIconProps> = ({ className = 'h-4 w-4' }) => {
  return (
    <svg
      viewBox="0 0 64 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M15 38H47.5C53.6 38 58 33.4 58 27.6C58 22.8 54.8 18.8 50.2 17.5C48.8 17.1 47.7 17.9 47.0 19.3L43.5 25.8C42.9 26.8 41.3 26.5 41.5 25.3C43.1 14.5 36.7 5.5 27.2 5.5C19.2 5.5 13.0 10.9 11.7 18.5C7.1 19.6 4 23.4 4 28.1C4 33.6 8.6 38 15 38Z"
        fill="currentColor"
      />
    </svg>
  );
};
