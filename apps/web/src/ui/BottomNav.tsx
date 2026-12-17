import { Link } from 'react-router-dom';
import { css } from './css';
import { IconAssigner, IconAtelierRoue, IconAtelierSoleil, IconCaisse, IconClients, IconCommandes } from './icons';
import { useSession } from '../lib/session';

export type Onglet = 'commandes' | 'clients' | 'caisse' | 'atelier' | 'taches';

const actif = 'display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;font-weight:700;color:#155E4A;padding:6px 0';
const inactif = 'display:flex;flex-direction:column;align-items:center;gap:3px;font-size:11px;font-weight:500;color:#6B675F;padding:6px 0';

/**
 * Barre du bas : 4 onglets. L'icône « Atelier » diffère selon l'écran dans le prototype
 * (roue sur Main, soleil ailleurs) : reproduit tel quel via `roue`.
 * Un membre (tailleur) ne voit ni la Caisse ni l'Atelier.
 */
export function BottomNav({ onglet, roue = false }: { onglet: Onglet; roue?: boolean }) {
  const { estPatron } = useSession();
  const s = (o: Onglet) => css(o === onglet ? actif : inactif);
  const cur = (o: Onglet) => (o === onglet ? ('page' as const) : undefined);
  const cols = estPatron ? 4 : 3;
  return (
    <nav aria-label="Navigation principale" style={css(`display:grid;grid-template-columns:repeat(${cols}, minmax(0, 1fr));background:#fff;border-top:1px solid #E6E1D6;padding:8px 6px 22px`)}>
      <Link to="/" style={s('commandes')} aria-current={cur('commandes')}>
        <IconCommandes />
        Commandes
      </Link>
      <Link to="/clients" style={s('clients')} aria-current={cur('clients')}>
        <IconClients />
        Clients
      </Link>
      {estPatron && (
        <Link to="/caisse" style={s('caisse')} aria-current={cur('caisse')}>
          <IconCaisse />
          Caisse
        </Link>
      )}
      {!estPatron && (
        <Link to="/equipe" style={s('taches')} aria-current={cur('taches')}>
          <IconAssigner size={22} sw={2} />
          Mes tâches
        </Link>
      )}
      {estPatron && (
        <Link to="/atelier" style={s('atelier')} aria-current={cur('atelier')}>
          {roue ? <IconAtelierRoue /> : <IconAtelierSoleil />}
          Atelier
        </Link>
      )}
    </nav>
  );
}

/** Cadre d'écran du prototype : 390×844 devient plein écran (100 % × 100dvh). */
export const ECRAN = 'width:100%;height:100dvh;box-sizing:border-box;background:#F5F2EC;color:#1A1A1A;display:flex;flex-direction:column;overflow:hidden;position:relative';
