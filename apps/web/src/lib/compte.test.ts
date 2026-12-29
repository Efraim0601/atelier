import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMeta } from '../db/db';

const rpc = vi.fn();
let ligne: { id: string; atelier_id: string } | null = null;
vi.mock('./supabase', () => {
  const requete = { select: () => requete, eq: () => requete, is: () => requete, maybeSingle: async () => ({ data: ligne, error: null }) };
  return { getSupabase: async () => ({ auth: { verifyOtp: async () => ({ data: { user: { id: 'auth-1' } }, error: null }) }, from: () => requete, rpc }) };
});
const { verifierCode } = await import('./compte');

describe('connexion d’un compte existant', () => {
  beforeEach(() => rpc.mockClear());
  it('rouvre l’atelier lié au compte, sans invitation', async () => {
    ligne = { id: 'u1', atelier_id: 'a1' };
    await verifierCode('a@b.cm', '123456', { existant: true });
    expect(await getMeta('session', null)).toEqual({ atelier_id: 'a1', utilisateur_id: 'u1' });
    expect(rpc).not.toHaveBeenCalled();
  });
  it('message clair si aucun atelier n’est lié', async () => {
    ligne = null;
    await expect(verifierCode('a@b.cm', '123456', { existant: true })).rejects.toThrow(/Aucun atelier/);
  });
});
