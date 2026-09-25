import React from 'react';

interface PeppyDuckLogoProps {
  className?: string;
  size?: number;
  withContainer?: boolean;
}

/**
 * PeppyDuck Logo: The adorable white duck silhouette with a peppy orange bill
 */
export const PeppyDuckLogo: React.FC<PeppyDuckLogoProps> = ({
  className = '',
  size = 32,
  withContainer = false,
}) => {
  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Duck Body & Head Silhouette */}
      <path
        d="M62 20C52 20 44 26 42 35C41 40 43 45 46 48C38 50 28 55 22 63C16 71 18 82 25 87C32 92 46 93 58 91C73 89 84 81 87 70C89 62 86 54 81 49C80 43 78 36 75 30C72 24 67 20 62 20Z"
        fill="#FFFFFF"
        stroke="#4F46E5"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Cute Duck Beak */}
      <path
        d="M44 32C36 32 30 35 28 38C26 41 31 43 38 43C41 43 43 41 44 39L44 32Z"
        fill="#F97316"
        stroke="#EA580C"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Duck Eye */}
      <circle cx="52" cy="30" r="3.2" fill="#1E1B4B" />
      <circle cx="53" cy="29" r="1.1" fill="#FFFFFF" />
      {/* Wing detail */}
      <path
        d="M48 64C55 62 67 63 73 70C68 76 56 77 47 73C44 71 44 66 48 64Z"
        fill="#EEF2FF"
        stroke="#818CF8"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      {/* Little Water ripples / sparkles */}
      <path
        d="M18 89C28 92 40 93 54 93C68 93 80 90 90 87"
        stroke="#818CF8"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );

  if (withContainer) {
    return (
      <div
        className="rounded-xl bg-indigo-600 flex items-center justify-center shadow-xs p-1"
        style={{ width: size + 8, height: size + 8 }}
      >
        {svg}
      </div>
    );
  }

  return svg;
};
