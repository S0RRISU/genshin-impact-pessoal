'use client';

interface NexusCrestProps {
  className?: string;
}

export function NexusCrest({ className = 'h-10 w-10' }: NexusCrestProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="nxCrestGold" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="48%" stopColor="#f1c775" />
          <stop offset="100%" stopColor="#b8842a" />
        </linearGradient>
        <radialGradient id="nxCrestGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#f1c775" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#f1c775" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="url(#nxCrestGlow)" />
      <circle cx="32" cy="32" r="26" stroke="url(#nxCrestGold)" strokeWidth="1.5" strokeOpacity="0.85" />
      <circle cx="32" cy="32" r="21" stroke="url(#nxCrestGold)" strokeWidth="1" strokeDasharray="3 3" strokeOpacity="0.6" />
      <path
        d="M32 6L36.8 27.2L58 32L36.8 36.8L32 58L27.2 36.8L6 32L27.2 27.2L32 6Z"
        fill="url(#nxCrestGold)"
      />
      <path
        d="M32 16L34.5 29.5L48 32L34.5 34.5L32 48L29.5 34.5L16 32L29.5 29.5L32 16Z"
        fill="#fffbeb"
        fillOpacity="0.85"
      />
      <circle cx="32" cy="32" r="3.2" fill="#091124" stroke="#f1c775" strokeWidth="1.2" />
    </svg>
  );
}
