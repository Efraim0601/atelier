// Données de démonstration — reprennent exactement celles du prototype (design/prototype).
// Les dates sont relatives au jour courant : le prototype est daté du 13 déc. 2026
// (« Demain · 14 déc. »), les tests de régression visuelle figent l'horloge à cette date.
import {
  addDays,
  champsGabarit,
  ETAPES_DEFAUT,
  type Atelier,
  type Client,
  type Commande,
  type EtapesAtelier,
  type JeuMesures,
  type ModeleMessage,
  type Paiement,
  type TableName,
  type TypeMessage,
  type Utilisateur,
  toISODate,
} from '@atelier/core';
import { MODELES_DEFAUT } from '@atelier/messages';
import { db, setMeta, tableOf } from '../db/db';
import { horloge } from '../db/repo';

export const DEMO_ATELIER_ID = '0d0a0000-0000-4000-8000-000000000001';
export const DEMO_PATRON_ID = '0d0b0000-0000-4000-8000-000000000001';
const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const IDS = {
  abena: id('0dc10000', 1),
  essomba: id('0dc10000', 2),
  fotso: id('0dc10000', 3),
  nkolo: id('0dc10000', 4),
  tchouta: id('0dc10000', 5),
  mbarga: id('0dc10000', 6),
  bertrand: id('0d0b0000', 2),
  aicha: id('0d0b0000', 3),
  paul: id('0d0b0000', 4),
  cmdAbena: id('0dc20000', 48),
  cmdFotso: id('0dc20000', 41),
  cmdNkolo: id('0dc20000', 44),
  cmdTchouta: id('0dc20000', 46),
  cmdEssomba: id('0dc20000', 47),
  jeuAbenaRobe: id('0dc30000', 1),
  jeuAbenaCostume: id('0dc30000', 2),
};

export function seedData(aujourdhui: string) {
  const J = (n: number) => addDays(aujourdhui, n);
  const annee = aujourdhui.slice(0, 4);
  const ts = (d: string, h = '09:00') => new Date(`${d}T${h}:00`).toISOString();
  const base = (idv: string, cree: string) => ({
    id: idv,
    atelier_id: DEMO_ATELIER_ID,
    created_at: ts(cree),
    updated_at: ts(cree),
    deleted_at: null,
    version: 1,
    field_updated_at: {},
    conflits: [],
  });

  const atelier: Atelier = {
    ...base(DEMO_ATELIER_ID, J(-60)),
    nom: 'Atelier Ngono',
    logo_url: null,
    ville: 'Yaoundé',
    quartier: 'Mvog-Ada',
    telephone: '+237677001122',
    devise: 'XAF',
    palier: 'gratuit',
    date_expiration: null,
    slug_public: 'ngono',
  };

  const u = (idv: string, nom: string, role: 'patron' | 'membre', fonction: string, initiales: string, couleur: string): Utilisateur => ({
    ...base(idv, J(-60)),
    nom,
    telephone: null,
    role,
    fonction,
    initiales,
    couleur_avatar: couleur,
    auth_user_id: null,
  });
  const utilisateurs = [
    u(DEMO_PATRON_ID, 'Ngono', 'patron', 'Patronne', 'N', '#155E4A'),
    u(IDS.bertrand, 'Bertrand M.', 'membre', 'Tailleur', 'BM', '#1B4F8F'),
    u(IDS.aicha, 'Aïcha D.', 'membre', 'Tailleuse', 'AD', '#8A3B6E'),
    u(IDS.paul, 'Paul (apprenti)', 'membre', 'Apprenti', 'P', '#4A6B2A'),
  ];

  const cl = (idv: string, nom: string, civilite: string | null, tel: string | null, genre: 'F' | 'H' | 'E', couleur: string, parent: string | null = null): Client => ({
    ...base(idv, J(-50)),
    nom,
    civilite,
    telephone: tel,
    genre,
    notes: null,
    couleur_avatar: couleur,
    parent_id: parent,
  });
  const clients = [
    cl(IDS.abena, 'Abena Clarisse', 'Mme', '+237677123456', 'F', '#155E4A'),
    cl(IDS.essomba, 'Essomba Jean', 'M.', '+237699801122', 'H', '#1B4F8F'),
    cl(IDS.fotso, 'Fotso Patrick', 'M.', '+237655432109', 'H', '#7A4E2D'),
    cl(IDS.nkolo, 'Nkolo Sandrine', 'Mlle', '+237670556677', 'F', '#8A3B6E'),
    cl(IDS.tchouta, 'Tchouta Rose', 'Mme', '+237694102030', 'F', '#B4551F'),
    cl(IDS.mbarga, 'Mbarga Lucie (fille)', null, null, 'E', '#4A6B2A', IDS.tchouta),
  ];

  const note = { note_vocale_url: null, note_vocale_duree_s: 42, note_vocale_legende: 'Décolleté bateau, fente côté gauche 18 cm…' };
  const jeu = (idv: string, client: string, g: 'F' | 'H' | 'E', titre: string, vals: number[], date: string, avecNote = false): JeuMesures => ({
    ...base(idv, date),
    client_id: client,
    gabarit: g,
    titre,
    champs: champsGabarit(g, vals),
    ...(avecNote ? note : { note_vocale_url: null, note_vocale_duree_s: null, note_vocale_legende: null }),
    date,
  });
  const F = [38, 96, 82, 78, 104, 142, 58, 30, 37, 62];
  const H = [46, 102, 90, 74, 64, 41, 106, 58, 20, 80];
  const E = [28, 64, 58, 66, 72, 34, 28, 20];
  const jeux = [
    jeu(IDS.jeuAbenaRobe, IDS.abena, 'F', 'Robe kaba', F, J(-11), true),
    jeu(IDS.jeuAbenaCostume, IDS.abena, 'H', 'Costume', H, J(-11), true),
    jeu(id('0dc30000', 3), IDS.essomba, 'H', 'Chemises', [44, 100, 88, 72, 62, 40, 104, 56, 19, 78], J(-10)),
    jeu(id('0dc30000', 4), IDS.fotso, 'H', 'Costume', [47, 104, 92, 75, 65, 42, 108, 60, 21, 82], J(-25)),
    jeu(id('0dc30000', 5), IDS.fotso, 'H', 'Boubou', [47, 104, 92, 75, 65, 42, 108, 60, 21, 82], J(-90)),
    jeu(id('0dc30000', 6), IDS.fotso, 'H', 'Chemise', [46, 103, 91, 74, 64, 42, 107, 59, 20, 81], J(-200)),
    jeu(id('0dc30000', 7), IDS.nkolo, 'F', 'Ensemble', [36, 88, 76, 68, 96, 138, 56, 27, 35, 60], J(-30)),
    jeu(id('0dc30000', 8), IDS.tchouta, 'F', 'Boubou', [40, 104, 90, 88, 112, 150, 60, 33, 39, 64], J(-20)),
    jeu(id('0dc30000', 9), IDS.tchouta, 'F', 'Kaba', [40, 103, 90, 87, 111, 148, 60, 33, 39, 64], J(-120)),
    jeu(id('0dc30000', 10), IDS.mbarga, 'E', 'Robe de fête', E, J(-70)),
  ];

  const etapesDe = (statut: number, recue: string) =>
    ETAPES_DEFAUT.map((libelle, ordre) => ({ libelle, ordre, fait_le: ordre <= statut ? ts(addDays(recue, ordre), '10:00') : null }));
  const cmd = (idv: string, numero: number, client: string, titre: string, description: string, remise: string, prix: number, statut: number, recue: string, extra: Partial<Commande> = {}): Commande => ({
    ...base(idv, recue),
    numero: `${annee}-${String(numero).padStart(3, '0')}`,
    client_id: client,
    titre,
    description,
    photo_modele_url: null,
    photo_tissu_url: null,
    jeu_mesures_id: null,
    date_remise: remise,
    prix_total: prix,
    statut_index: statut,
    assigne_a: null,
    etapes: etapesDe(statut, recue),
    livree_le: statut === 6 ? ts(remise, '17:00') : null,
    ...extra,
  });
  const commandes: Commande[] = [
    cmd(IDS.cmdAbena, 48, IDS.abena, 'Robe kaba', 'Robe kaba, pagne wax bleu, manches ballon', J(1), 45000, 3, J(-11), { jeu_mesures_id: IDS.jeuAbenaRobe, assigne_a: IDS.bertrand }),
    cmd(IDS.cmdFotso, 41, IDS.fotso, 'Costume', 'Costume 2 pièces, lin beige', J(-2), 88000, 1, J(-23), { jeu_mesures_id: id('0dc30000', 4) }),
    cmd(IDS.cmdNkolo, 44, IDS.nkolo, 'Ensemble', 'Ensemble jupe-top, soie', J(3), 51000, 5, J(-23), { jeu_mesures_id: id('0dc30000', 7), assigne_a: IDS.aicha }),
    cmd(IDS.cmdTchouta, 46, IDS.tchouta, 'Boubou brodé', 'Boubou brodé + foulard', J(7), 53000, 2, J(-14), { jeu_mesures_id: id('0dc30000', 8), assigne_a: IDS.bertrand }),
    cmd(IDS.cmdEssomba, 47, IDS.essomba, 'Chemises ×2', 'Chemise africaine ×2', J(9), 24000, 0, J(-6), { jeu_mesures_id: id('0dc30000', 3), assigne_a: IDS.paul }),
    // historique livré et soldé
    cmd(id('0dc20000', 43), 43, IDS.nkolo, 'Ensemble', 'Ensemble pagne, col claudine', J(-3), 32000, 6, J(-28)),
    cmd(id('0dc20000', 40), 40, IDS.fotso, 'Boubou', 'Boubou homme, bazin blanc', J(-12), 75000, 6, J(-40)),
    cmd(id('0dc20000', 39), 39, IDS.fotso, 'Costume', 'Costume 3 pièces, laine grise', J(-10), 90000, 6, J(-45)),
    cmd(id('0dc20000', 25), 25, IDS.fotso, 'Chemise', 'Chemise lin, col mao', J(-150), 15000, 6, J(-160)),
    cmd(id('0dc20000', 12), 12, IDS.fotso, 'Chemise', 'Chemise wax, manches courtes', J(-250), 12000, 6, J(-260)),
    cmd(id('0dc20000', 42), 42, IDS.tchouta, 'Kaba', 'Kaba ample, pagne wax vert', J(-9), 60000, 6, J(-35)),
    cmd(id('0dc20000', 38), 38, IDS.tchouta, 'Robe', 'Robe sirène, dentelle', J(-7), 50000, 6, J(-42)),
    cmd(id('0dc20000', 20), 20, IDS.tchouta, 'Foulard', 'Foulard brodé', J(-180), 8000, 6, J(-190)),
    cmd(id('0dc20000', 37), 37, IDS.abena, 'Kaba', 'Kaba de cérémonie, bazin', J(-8), 50000, 6, J(-44)),
    cmd(id('0dc20000', 18), 18, IDS.abena, 'Jupe', 'Jupe droite, pagne', J(-200), 10000, 6, J(-210)),
    cmd(id('0dc20000', 36), 36, IDS.mbarga, 'Robe de fête', 'Robe de fête enfant, satin', J(-7), 40000, 6, J(-30)),
  ];

  let np = 0;
  const pay = (commande: string, type: Paiement['type'], montant: number, moyen: Paiement['moyen'], date: string): Paiement => ({
    ...base(id('0dc40000', ++np), date),
    commande_id: commande,
    type,
    montant,
    moyen,
    statut: 'recu',
    ref_transaction: null,
    date,
    a_distance: false,
  });
  // Semaine du prototype (lun. → dim.) : 12 / 28 / 10 / 20 / 36 / 28 / 4 mille F = 138 000 F
  const paiements: Paiement[] = [
    pay(IDS.cmdAbena, 'acompte', 20000, 'especes', J(-11)),
    pay(IDS.cmdAbena, 'versement', 10000, 'momo', J(-4)),
    pay(IDS.cmdFotso, 'acompte', 20000, 'especes', J(-23)),
    pay(IDS.cmdFotso, 'versement', 28000, 'om', J(-1)),
    pay(IDS.cmdNkolo, 'acompte', 15000, 'especes', J(-23)),
    pay(IDS.cmdNkolo, 'solde', 36000, 'momo', J(-2)),
    pay(IDS.cmdTchouta, 'acompte', 28000, 'especes', J(-5)),
    pay(IDS.cmdEssomba, 'acompte', 12000, 'especes', J(-6)),
    pay(IDS.cmdEssomba, 'versement', 4000, 'especes', J(0)),
    pay(id('0dc20000', 43), 'acompte', 12000, 'especes', J(-28)),
    pay(id('0dc20000', 43), 'solde', 20000, 'om', J(-3)),
    pay(id('0dc20000', 40), 'acompte', 15000, 'especes', J(-40)),
    pay(id('0dc20000', 40), 'solde', 60000, 'especes', J(-12)),
    pay(id('0dc20000', 39), 'acompte', 40000, 'especes', J(-45)),
    pay(id('0dc20000', 39), 'solde', 50000, 'momo', J(-10)),
    pay(id('0dc20000', 25), 'solde', 15000, 'especes', J(-150)),
    pay(id('0dc20000', 12), 'solde', 12000, 'especes', J(-250)),
    pay(id('0dc20000', 42), 'acompte', 15000, 'especes', J(-35)),
    pay(id('0dc20000', 42), 'solde', 45000, 'om', J(-9)),
    pay(id('0dc20000', 38), 'acompte', 16000, 'especes', J(-42)),
    pay(id('0dc20000', 38), 'solde', 34000, 'especes', J(-7)),
    pay(id('0dc20000', 20), 'solde', 8000, 'especes', J(-180)),
    pay(id('0dc20000', 37), 'acompte', 15000, 'especes', J(-44)),
    pay(id('0dc20000', 37), 'solde', 35000, 'momo', J(-8)),
    pay(id('0dc20000', 18), 'solde', 10000, 'especes', J(-200)),
    pay(id('0dc20000', 36), 'acompte', 10000, 'especes', J(-30)),
    pay(id('0dc20000', 36), 'solde', 30000, 'especes', J(-7)),
  ];

  const etapes: EtapesAtelier = { ...base(id('0dc50000', 1), J(-60)), etapes: [...ETAPES_DEFAUT] };
  const messages: ModeleMessage[] = (Object.keys(MODELES_DEFAUT) as TypeMessage[]).map((type, i) => ({
    ...base(id('0dc60000', i + 1), J(-60)),
    type,
    texte: MODELES_DEFAUT[type],
  }));

  return { atelier: [atelier], utilisateur: utilisateurs, client: clients, jeu_mesures: jeux, commande: commandes, paiement: paiements, etapes_atelier: [etapes], modele_message: messages };
}

/**
 * Charge la démo dans la base locale et ouvre la session du patron.
 * `enAttente` : nombre d'éléments laissés dans l'outbox (« Hors ligne · 3 à synchroniser »).
 */
export async function chargerDemo(opts: { enAttente?: number; membre?: boolean } = {}) {
  const maintenant = horloge.now();
  const aujourdhui = toISODate(maintenant);
  const data = seedData(aujourdhui);
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
    for (const [table, rows] of Object.entries(data)) {
      await tableOf(table as TableName).bulkPut(rows.map((r) => ({ ...r, base_fua: null })) as never);
    }
    const enAttente = opts.enAttente ?? 3;
    const aPousser: [TableName, { id: string; version: number }][] = [
      ['commande', data.commande[0]!],
      ['paiement', data.paiement[1]!],
      ['jeu_mesures', data.jeu_mesures[0]!],
    ];
    for (const [table, row] of aPousser.slice(0, enAttente)) {
      await db.outbox.add({ table, id: row.id, op: 'upsert', payload: row, version: row.version, queued_at: maintenant.toISOString() });
    }
    const derniere = new Date(maintenant);
    derniere.setHours(18, 42, 0, 0);
    await setMeta('derniere_synchro', (derniere > maintenant ? maintenant : derniere).toISOString());
    await setMeta('session', { atelier_id: DEMO_ATELIER_ID, utilisateur_id: opts.membre ? IDS.bertrand : DEMO_PATRON_ID, demo: true });
  });
}
