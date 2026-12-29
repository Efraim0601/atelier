// Configuration d'exécution (variables VITE_* du fichier .env à la racine).
export const config = {
  /** mock : serveur tools/mock-server · supabase : projet distant · off : local uniquement */
  syncMode: (import.meta.env.VITE_SYNC_MODE ?? 'mock') as 'mock' | 'supabase' | 'off',
  mockUrl: (import.meta.env.VITE_MOCK_URL as string | undefined) ?? 'http://localhost:8787',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
  /** Site de la page de paiement ; « auto » : même site que l'app ; absent : URL du serveur inchangée. */
  publicPayUrl: import.meta.env.VITE_PUBLIC_PAY_URL as string | undefined,
};
