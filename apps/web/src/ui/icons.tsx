// Icônes SVG inline extraites telles quelles du prototype (design/prototype/*.dc.html).
import type { ReactNode } from 'react';

interface P {
  size?: number;
  stroke?: string;
  sw?: number | string;
}

function Svg({ size = 24, stroke = 'currentColor', sw = 2, children }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth={sw} aria-hidden="true">
      {children}
    </svg>
  );
}

export const IconCalendrier = (p: P) => (
  <Svg size={14} {...p}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <path d="M16 2v4M8 2v4M3 10h18" />
  </Svg>
);
export const IconPlus = (p: P) => (
  <Svg size={26} sw={2.5} {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);
export const IconCommandes = (p: P) => (
  <Svg size={22} {...p}>
    <path d="M3 7h18M3 12h18M3 17h12" />
  </Svg>
);
export const IconClients = (p: P) => (
  <Svg size={22} {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </Svg>
);
export const IconCaisse = (p: P) => (
  <Svg size={22} {...p}>
    <rect x="2" y="6" width="20" height="12" rx="2" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);
/** Icône « Atelier » de Main.dc.html (roue dentée). */
export const IconAtelierRoue = (p: P) => (
  <Svg size={22} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </Svg>
);
/** Icône « Atelier » des autres écrans (soleil). */
export const IconAtelierSoleil = (p: P) => (
  <Svg size={22} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
  </Svg>
);
export const IconRecherche = (p: P) => (
  <Svg size={18} stroke="#6B675F" {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Svg>
);
export const IconRetour = (p: P) => (
  <Svg size={22} {...p}>
    <path d="m15 18-6-6 6-6" />
  </Svg>
);
export const IconFermer = (p: P) => (
  <Svg size={22} {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
);
/** Bulle WhatsApp avec combiné (fiche client). */
export const IconWhatsAppTel = (p: P) => (
  <Svg size={20} stroke="#0B6B3F" {...p}>
    <path d="M21 12a9 9 0 0 1-13.3 7.9L3 21l1.1-4.6A9 9 0 1 1 21 12z" />
    <path d="M9 10c0 3 2 5 5 5l1-2-2-1-1 1a4 4 0 0 1-2-2l1-1-1-2z" />
  </Svg>
);
/** Bulle WhatsApp simple. */
export const IconWhatsApp = (p: P) => (
  <Svg size={18} {...p}>
    <path d="M21 12a9 9 0 0 1-13.3 7.9L3 21l1.1-4.6A9 9 0 1 1 21 12z" />
  </Svg>
);
export const IconMicro = (p: P) => (
  <Svg size={20} stroke="#fff" {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
  </Svg>
);
export const IconNuageOk = (p: P) => (
  <Svg size={16} {...p}>
    <path d="M7 18a5 5 0 0 1-.9-9.9A7 7 0 0 1 19.6 10 4 4 0 0 1 18 18z" />
    <path d="m9 14 2 2 4-4" />
  </Svg>
);
export const IconFleche = (p: P) => (
  <Svg size={18} sw={2.5} {...p}>
    <path d="M5 12h14m-6-6 6 6-6 6" />
  </Svg>
);
export const IconCoche = (p: P) => (
  <Svg size={18} sw={2.5} {...p}>
    <path d="m5 12 5 5L20 7" />
  </Svg>
);
export const IconPhoto = (p: P) => (
  <Svg size={18} {...p}>
    <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
    <circle cx="12" cy="13" r="3.5" />
  </Svg>
);
export const IconRegle = (p: P) => (
  <Svg size={20} {...p}>
    <path d="M3 17 17 3l4 4L7 21H3z" />
    <path d="m13 7 2 2M10 10l2 2M7 13l2 2" />
  </Svg>
);
export const IconLien = (p: P) => (
  <Svg size={16} sw={2.2} {...p}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </Svg>
);
export const IconHorloge = (p: P) => (
  <Svg size={16} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v4l3 2" />
  </Svg>
);
export const IconAssigner = (p: P) => (
  <Svg size={18} sw={2.2} {...p}>
    <circle cx="9" cy="8" r="4" />
    <path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6" />
  </Svg>
);
export const IconCadenas = (p: P) => (
  <Svg size={16} stroke="#0B6B3F" {...p}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </Svg>
);

/** Onde de la note vocale (8 barres), exactement le prototype. */
export const Onde = ({ actif = false }: { actif?: boolean }) => (
  <svg width="48" height="22" viewBox="0 0 48 22" fill="#D9822B" aria-hidden="true" style={actif ? { opacity: 0.6 } : undefined}>
    <rect x="0" y="8" width="3" height="6" rx="1.5" />
    <rect x="6" y="4" width="3" height="14" rx="1.5" />
    <rect x="12" y="1" width="3" height="20" rx="1.5" />
    <rect x="18" y="6" width="3" height="10" rx="1.5" />
    <rect x="24" y="3" width="3" height="16" rx="1.5" />
    <rect x="30" y="8" width="3" height="6" rx="1.5" />
    <rect x="36" y="5" width="3" height="12" rx="1.5" />
    <rect x="42" y="9" width="3" height="4" rx="1.5" />
  </svg>
);
