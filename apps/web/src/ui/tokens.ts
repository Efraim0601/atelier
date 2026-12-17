// Système de design extrait du prototype (design/prototype/*.dc.html).
// Toute couleur utilisée dans un écran doit figurer ici (vérifié par tokens.test.ts).

export const couleurs = {
  fond: '#F5F2EC',
  surface: '#FFFFFF',
  surfaceAlt: '#fff',
  bordure: '#E6E1D6',
  bordureChamp: '#D9D3C7',
  bordurePointillee: '#B9B2A4',
  texte: '#1A1A1A',
  texte2: '#5B5750',
  texteAttenue: '#6B675F',
  texteAttenue2: '#8A857B',
  placeholder: '#A39E94',
  primaire: '#155E4A',
  primaireFonce: '#0E3F31',
  primaireClair: '#E3F0EA',
  accent: '#D9822B',
  accentOmbre: 'rgba(217,130,43,.35)',
  caisse: '#1A1A1A',
  caisseJaune: '#F3C96B',
  whatsapp: '#25D366',
  whatsappTexte: '#073B1E',
  whatsappFond: '#E3F5EB',
  whatsappIcone: '#0B6B3F',
  whatsappBordure: '#BFE3CC',
  retard: '#B42318',
  retardBadgeFond: '#FDECEA',
  retardBadgeTexte: '#9A1F12',
  retardCompteurFond: '#FBE3D6',
  retardCompteurTexte: '#8A2A12',
  preteFond: '#E3F5EB',
  preteTexte: '#0B6B3F',
  coursFond: '#E6EEF8',
  coursTexte: '#1B4F8F',
  alerteFond: '#FFF1E0',
  alerteTexte: '#8A4B10',
  alerteBordure: '#F1D5A8',
  noteFond: '#FFF7EC',
  noteBordure: '#F1DDBE',
  reste: '#B4551F',
  photoFond: '#D7E3F2',
  jaugeFond: '#EDE9E0',
  badgeV11Fond: '#F6E7D8',
  badgeV11Texte: '#7A4E2D',
  orangeMoney: '#F28C1E',
  mtnMomo: '#F5C400',
  barre: 'rgba(255,255,255,.45)',
} as const;

export const avatars = ['#155E4A', '#1B4F8F', '#7A4E2D', '#8A3B6E', '#B4551F', '#4A6B2A'] as const;

export const tailles = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 26] as const;
export const rayons = [3, 4, 6, 8, 9, 10, 12, 14, 16, 18, 999] as const;
export const police = 'Inter,system-ui,sans-serif';
