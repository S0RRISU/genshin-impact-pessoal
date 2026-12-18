'use client';

import { useEffect, useState } from 'react';
import type { ElementType } from '@/types/nexus';

interface ElementIconProps {
  element: ElementType;
  className?: string;
  color?: string;
}

const OFFICIAL_ELEMENT_ICON: Record<ElementType, string> = {
  Pyro: 'https://enka.network/ui/UI_Buff_Element_Fire.png',
  Hydro: 'https://enka.network/ui/UI_Buff_Element_Water.png',
  Cryo: 'https://gi.yatta.moe/assets/UI/UI_Buff_Element_Ice.png',
  Electro: 'https://enka.network/ui/UI_Buff_Element_Electric.png',
  Anemo: 'https://enka.network/ui/UI_Buff_Element_Wind.png',
  Geo: 'https://enka.network/ui/UI_Buff_Element_Rock.png',
  Dendro: 'https://enka.network/ui/UI_Buff_Element_Grass.png'
};

/** Fallback vetorial fiel aos 7 símbolos elementais (nunca vira bolinha) */
function ElementSvgFallback({
  element,
  className,
  color
}: {
  element: ElementType;
  className: string;
  color: string;
}) {
  switch (element) {
    case 'Cryo':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-label="Cryo">
          {/* Símbolo oficial Cryo do Genshin Impact: cristal losangular simétrico com 4 pontas cardeais e 4 facetas diagonais */}
          <path d="M12 1.2L14.2 7.2L12 9.4L9.8 7.2L12 1.2ZM12 22.8L9.8 16.8L12 14.6L14.2 16.8L12 22.8ZM1.2 12L7.2 9.8L9.4 12L7.2 14.2L1.2 12ZM22.8 12L16.8 14.2L14.6 12L16.8 9.8L22.8 12Z" />
          <path d="M4.6 4.6L9.4 6.7L8.1 8.1L6.7 9.4L4.6 4.6ZM19.4 4.6L17.3 9.4L15.9 8.1L14.6 6.7L19.4 4.6ZM4.6 19.4L6.7 14.6L8.1 15.9L9.4 17.3L4.6 19.4ZM19.4 19.4L14.6 17.3L15.9 15.9L17.3 14.6L19.4 19.4Z" fillOpacity="0.88" />
          <polygon points="12,9.8 14.2,12 12,14.2 9.8,12" />
        </svg>
      );
    case 'Pyro':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-label="Pyro">
          <path d="M12.4 2.2c.8 3.2-1.8 5.2-1.2 8.1.4 1.9 2.2 2.4 3.2 1.2.6-.7.8-1.9.7-2.9 2.7 1.8 4.4 4.8 4.4 8 0 3.6-2.9 6.2-7.5 6.2S4.5 20.1 4.5 16c0-4.2 3-7.6 5.2-10.4.9-1.2 1.8-2.2 2.7-3.4zm-.4 12.2c-1.8 1.2-2.6 2.6-2.6 4.1 0 1.6 1.2 2.7 2.8 2.7s2.8-1.1 2.8-2.8c0-1.6-1.1-2.8-3-4z" />
        </svg>
      );
    case 'Hydro':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-label="Hydro">
          <path d="M12 2.3C9.2 6.4 5 11 5 15.2a7 7 0 0 0 14 0C19 11 14.8 6.4 12 2.3zm0 16.5a3.5 3.5 0 0 1-3.5-3.5c0-1.4.9-3.1 2.1-4.8-.1 2 .8 3.4 2.5 4.2.9.4 1.8.4 2.4.1-.2 2.2-1.6 4-3.5 4z" />
        </svg>
      );
    case 'Electro':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-label="Electro">
          <path d="M13.6 2L5.5 13h5.4l-1.5 9L18.5 11h-5.4l.5-9z" />
        </svg>
      );
    case 'Anemo':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" aria-label="Anemo">
          <path d="M4 10h11a3 3 0 1 0-3-3" />
          <path d="M3 14h14.5a2.5 2.5 0 1 1-2.5 2.5" />
          <path d="M7 18h5.5" />
        </svg>
      );
    case 'Geo':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-label="Geo">
          <path d="M12 2.2L20.5 7v10L12 21.8 3.5 17V7L12 2.2zm0 4L7 9v6l5 2.8L17 15V9l-5-2.8z" />
        </svg>
      );
    case 'Dendro':
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-label="Dendro">
          <path d="M12 2.5C7 5.6 4.5 9.8 5.2 14.6c.5 3.4 3.2 6.1 6.8 6.9 3.6-.8 6.3-3.5 6.8-6.9.7-4.8-1.8-9-6.8-12.1zm0 4.5c2.2 2 3.3 4.5 3 7.3-.2 1.8-1.3 3.2-3 3.9V7z" />
        </svg>
      );
  }
}

/** Ícone oficial dos 7 elementos do Genshin Impact (com fallback SVG nítido) */
export function ElementIcon({
  element,
  className = 'h-4 w-4',
  color = 'currentColor'
}: ElementIconProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [element]);

  if (!failed && OFFICIAL_ELEMENT_ICON[element]) {
    return (
      <img
        key={element}
        src={OFFICIAL_ELEMENT_ICON[element]}
        alt={element}
        className={`${className} object-contain drop-shadow-[0_0_4px_rgba(0,0,0,0.75)]`}
        onError={() => setFailed(true)}
      />
    );
  }

  return <ElementSvgFallback element={element} className={className} color={color} />;
}
