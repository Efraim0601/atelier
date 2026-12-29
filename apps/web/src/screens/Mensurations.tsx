// Fiche client + mensurations. Source : design/prototype/Mensurations.dc.html
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ajouterChampPerso, champsGabarit, fmtCm, fmtDateLongue, fmtDuree, fmtTelephone, GENRE_LIBELLE, mesureValide, parseCm, toISODate, waLink, type Genre, type JeuMesures } from '@atelier/core';
import { db } from '../db/db';
import { horloge, nouvelle, write } from '../db/repo';
import { css } from '../ui/css';
import { BottomNav, ECRAN } from '../ui/BottomNav';
import { FeuilleClient } from './Feuilles';
import { IconFleche, IconMicro, IconNuageOk, IconPlus, IconRetour, IconWhatsAppTel, Onde } from '../ui/icons';
import { useSession, useSync } from '../lib/session';
import { demarrerEnregistrement, stockerMedia, urlMedia } from '../lib/medias';

const GAB: [Genre, string][] = [
  ['F', 'Femme'],
  ['H', 'Homme'],
  ['E', 'Enfant'],
];

export function Mensurations() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const { session, engine, estPatron } = useSession();
  const [modifier, setModifier] = useState(false);
  const sync = useSync();
  const client = useLiveQuery(async () => (await db.client.get(id)) ?? null, [id]);
  const jeux = useLiveQuery(async () => (await db.jeu_mesures.where('client_id').equals(id).toArray()).filter((j) => !j.deleted_at).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at)), [id]);
  const [gabarit, setGabarit] = useState<Genre | null>(null);
  const [menuJeux, setMenuJeux] = useState(false);
  const [persoOuvert, setPersoOuvert] = useState(false);
  const [persoNom, setPersoNom] = useState('');

  // Jeu courant : ?jeu=…, sinon le plus récent du gabarit choisi, sinon le plus récent.
  const jeuParam = sp.get('jeu');
  const g = gabarit ?? (jeux?.find((j) => j.id === jeuParam)?.gabarit ?? jeux?.[0]?.gabarit ?? client?.genre ?? 'F');
  const jeu = jeux?.find((j) => j.id === jeuParam && j.gabarit === g) ?? jeux?.find((j) => j.gabarit === g) ?? null;
  const champs = jeu?.champs ?? champsGabarit(g);

  async function enregistrerJeu(maj: Partial<JeuMesures>): Promise<JeuMesures | null> {
    if (!session || !client) return null;
    const base: JeuMesures =
      jeu ??
      nouvelle(session.atelier_id, {
        client_id: client.id,
        gabarit: g,
        titre: GENRE_LIBELLE[g],
        champs: champsGabarit(g),
        note_vocale_url: null,
        note_vocale_duree_s: null,
        note_vocale_legende: null,
        date: toISODate(horloge.now()),
      });
    const saved = await write('jeu_mesures', { ...base, ...maj });
    if (!jeu) setSp({ jeu: saved.id }, { replace: true });
    return saved;
  }

  async function nouveauJeu() {
    if (!session || !client) return;
    const src = jeu;
    const j: JeuMesures = nouvelle(session.atelier_id, {
      client_id: client.id,
      gabarit: g,
      titre: src ? `${src.titre} (copie)` : GENRE_LIBELLE[g],
      champs: src ? src.champs.map((c) => ({ ...c })) : champsGabarit(g),
      note_vocale_url: null,
      note_vocale_duree_s: null,
      note_vocale_legende: null,
      date: toISODate(horloge.now()),
    });
    await write('jeu_mesures', j);
    setMenuJeux(false);
    setSp({ jeu: j.id }, { replace: true });
  }

  function choisirGabarit(n: Genre) {
    setGabarit(n);
    const j = jeux?.find((x) => x.gabarit === n);
    setSp(j ? { jeu: j.id } : {}, { replace: true });
  }

  if (client === null || client?.deleted_at) {
    return (
      <div style={css(ECRAN)}>
        <div style={css('flex:1;padding:50px 16px;font-size:15px')}>Client introuvable.</div>
        <BottomNav onglet="clients" />
      </div>
    );
  }

  const nbJeux = jeux?.length ?? 0;
  const enregistre = !sync.enLigne || sync.enAttente > 0 ? 'Sauvegardé sur le téléphone · copie cloud à la prochaine connexion' : 'Sauvegardé sur le téléphone · copie cloud à jour';

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:50px 16px 12px;background:#fff;border-bottom:1px solid #E6E1D6;display:flex;flex-direction:column;gap:12px')}>
        <div style={css('display:flex;align-items:center;gap:10px')}>
          <Link to="/clients" aria-label="Retour" style={css('width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#1A1A1A')}>
            <IconRetour />
          </Link>
          <div style={css('flex:1;display:flex;flex-direction:column;gap:1px;min-width:0')}>
            <h1 style={css('margin:0;font-size:18px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{client?.nom ?? ''}</h1>
            <div style={css('font-size:12px;color:#5B5750')}>
              {client?.telephone ? `${fmtTelephone(client.telephone)} · ` : ''}
              {client ? GENRE_LIBELLE[client.genre] : ''} · {nbJeux} jeu{nbJeux > 1 ? 'x' : ''} de mesures
            </div>
          </div>
          {client?.telephone && (
            <a href={waLink(client.telephone)} target="_blank" rel="noreferrer" aria-label="Ouvrir WhatsApp" style={css('width:40px;height:40px;border-radius:12px;background:#E3F5EB;display:flex;align-items:center;justify-content:center')}>
              <IconWhatsAppTel />
            </a>
          )}
        </div>
        <div role="group" aria-label="Gabarit" style={css('display:flex;gap:6px;background:#F5F2EC;border-radius:12px;padding:4px')}>
          {GAB.map(([gid, label]) => (
            <button
              key={gid}
              type="button"
              aria-pressed={g === gid}
              onClick={() => choisirGabarit(gid)}
              style={css(`flex:1;border:0;border-radius:9px;background:${g === gid ? '#fff' : 'transparent'};color:${g === gid ? '#155E4A' : '#5B5750'};font:600 13px Inter,sans-serif;height:38px;cursor:pointer`)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="scroll" style={css('flex:1;overflow:hidden;padding:14px 16px 0;display:flex;flex-direction:column;gap:12px;overflow-y:auto')}>
        <div style={css('display:flex;align-items:center;justify-content:space-between;position:relative')}>
          <button
            type="button"
            aria-expanded={menuJeux}
            onClick={() => setMenuJeux(!menuJeux)}
            style={css('font-size:13px;font-weight:600;border:0;background:transparent;padding:0;color:#1A1A1A;font-family:Inter,sans-serif;cursor:pointer;text-align:left')}
          >
            Jeu « {jeu?.titre ?? 'Nouveau'} » · {fmtDateLongue(jeu?.date ?? toISODate(horloge.now()))}
          </button>
          <span style={css('font-size:11px;color:#5B5750')}>en cm</span>
          {menuJeux && (
            <div style={css('position:absolute;top:24px;left:0;right:0;z-index:5;background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:6px;display:flex;flex-direction:column;gap:2px;box-shadow:0 8px 20px rgba(26,26,26,.12)')}>
              {(jeux ?? []).map((j) => (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => {
                    setGabarit(j.gabarit);
                    setSp({ jeu: j.id }, { replace: true });
                    setMenuJeux(false);
                  }}
                  style={css(`display:flex;justify-content:space-between;border:0;border-radius:10px;background:${j.id === jeu?.id ? '#E3F0EA' : 'transparent'};padding:10px 12px;font:600 13px Inter,sans-serif;color:#1A1A1A;cursor:pointer;text-align:left`)}
                >
                  <span>
                    « {j.titre} » · {GENRE_LIBELLE[j.gabarit]}
                  </span>
                  <span style={css('font-size:11px;color:#5B5750')}>{fmtDateLongue(j.date)}</span>
                </button>
              ))}
              <RenommerJeu jeu={jeu} onRenommer={(titre) => void enregistrerJeu({ titre })} />
              <button type="button" onClick={() => void nouveauJeu()} style={css('display:flex;align-items:center;gap:6px;border:0;border-radius:10px;background:transparent;padding:10px 12px;font:700 13px Inter,sans-serif;color:#155E4A;cursor:pointer')}>
                <IconPlus size={16} />
                Nouveau jeu
              </button>
            </div>
          )}
        </div>

        <div style={css('display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:8px')}>
          {champs
            .slice()
            .sort((a, b) => a.ordre - b.ordre)
            .map((c) => (
              <ChampCm
                key={`${jeu?.id ?? 'nouveau'}-${c.ordre}`}
                label={c.label}
                valeur={c.valeur_cm}
                onSave={(v) => {
                  if (v === c.valeur_cm) return;
                  void enregistrerJeu({ champs: champs.map((x) => (x.ordre === c.ordre ? { ...x, valeur_cm: v } : x)) });
                }}
              />
            ))}
          {persoOuvert ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (persoNom.trim()) void enregistrerJeu({ champs: ajouterChampPerso(champs, persoNom) });
                setPersoNom('');
                setPersoOuvert(false);
              }}
              style={css('display:flex;flex-direction:column;gap:3px;background:#fff;border:1.5px dashed #B9B2A4;border-radius:12px;padding:8px 12px;min-height:56px;box-sizing:border-box')}
            >
              <label htmlFor="perso" style={css('font-size:11px;color:#5B5750;font-weight:600')}>
                Nom du champ
              </label>
              <input id="perso" autoFocus value={persoNom} onChange={(e) => setPersoNom(e.target.value)} onBlur={(e) => e.currentTarget.form?.requestSubmit()} placeholder="Ex. Fente" style={css('border:0;background:transparent;font:700 15px Inter,sans-serif;color:#1A1A1A;outline:none;width:100%;padding:0')} />
            </form>
          ) : (
            <button type="button" onClick={() => setPersoOuvert(true)} style={css('display:flex;align-items:center;justify-content:center;gap:6px;border:1.5px dashed #B9B2A4;border-radius:12px;background:transparent;color:#155E4A;font:600 13px Inter,sans-serif;min-height:56px;cursor:pointer')}>
              <IconPlus size={16} />
              Champ perso
            </button>
          )}
        </div>

        <NoteVocale jeu={jeu} onSave={enregistrerJeu} atelierId={session?.atelier_id ?? ''} />

        <div role="status" style={css('display:flex;align-items:center;gap:8px;font-size:12px;color:#0B6B3F;font-weight:600')}>
          <IconNuageOk />
          {enregistre}
        </div>
        {client && (
          <button type="button" onClick={() => setModifier(true)} aria-label="Modifier le client" style={css('align-self:flex-start;border:0;background:transparent;color:#155E4A;font:600 13px Inter,sans-serif;cursor:pointer;padding:8px 0')}>
            Modifier la fiche client
          </button>
        )}
        <div style={{ height: 12, flexShrink: 0 }} />
      </div>

      <div style={css('padding:12px 16px 28px;background:#fff;border-top:1px solid #E6E1D6;display:flex;gap:10px')}>
        <button
          type="button"
          onClick={() => {
            (document.activeElement as HTMLElement | null)?.blur();
            void engine.synchroniser();
          }}
          style={css('flex:1;height:52px;border-radius:14px;border:1.5px solid #D9D3C7;background:#fff;color:#1A1A1A;font:600 15px Inter,sans-serif;cursor:pointer')}
        >
          Enregistrer
        </button>
        <button
          type="button"
          onClick={() => nav(`/commandes/nouvelle?client=${id}${jeu ? `&jeu=${jeu.id}` : ''}`)}
          style={css('flex:1.4;height:52px;border-radius:14px;border:0;background:#155E4A;color:#fff;font:700 15px Inter,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer')}
        >
          Nouvelle commande
          <IconFleche />
        </button>
      </div>
      {modifier && client && <FeuilleClient client={client} peutSupprimer={estPatron} onFermer={() => setModifier(false)} onSupprime={() => nav('/clients', { replace: true })} />}
    </div>
  );
}

/** Champ en cm : saisie décimale, sauvegarde automatique à la perte de focus. */
function ChampCm({ label, valeur, onSave }: { label: string; valeur: number | null; onSave: (v: number | null) => void }) {
  const [txt, setTxt] = useState(fmtCm(valeur));
  const [refus, setRefus] = useState(false);
  const focus = useRef(false);
  useEffect(() => {
    if (!focus.current) setTxt(fmtCm(valeur));
  }, [valeur]);
  return (
    <label style={css('display:flex;flex-direction:column;gap:3px;background:#fff;border:1px solid #E6E1D6;border-radius:12px;padding:8px 12px;min-height:56px;box-sizing:border-box')}>
      <span style={css('font-size:11px;color:#5B5750;font-weight:600')}>{label}</span>
      {refus && (
        <span role="alert" style={css('font-size:11px;color:#9A1F12;font-weight:600')}>
          Entre 1 et 300 cm
        </span>
      )}
      <input
        value={txt}
        inputMode="decimal"
        placeholder="—"
        onFocus={() => (focus.current = true)}
        onChange={(e) => setTxt(e.target.value.replace(/[^\d.,]/g, ''))}
        onBlur={() => {
          focus.current = false;
          const v = parseCm(txt);
          setRefus(!mesureValide(v));
          if (mesureValide(v)) onSave(v);
          else setTxt(fmtCm(valeur));
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        style={css('border:0;background:transparent;font:700 20px Inter,sans-serif;color:#1A1A1A;outline:none;width:100%;padding:0')}
      />
    </label>
  );
}

function RenommerJeu({ jeu, onRenommer }: { jeu: JeuMesures | null; onRenommer: (t: string) => void }) {
  const [t, setT] = useState(jeu?.titre ?? '');
  if (!jeu) return null;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (t.trim()) onRenommer(t.trim());
      }}
      style={css('display:flex;gap:6px;padding:4px 6px')}
    >
      <label className="sr" htmlFor="titre-jeu">
        Nom du jeu
      </label>
      <input id="titre-jeu" value={t} onChange={(e) => setT(e.target.value)} style={css('flex:1;height:36px;border:1px solid #D9D3C7;border-radius:10px;padding:0 10px;font:500 13px Inter,sans-serif;color:#1A1A1A;outline:none;min-width:0')} />
      <button type="submit" style={css('height:36px;border-radius:10px;border:0;background:#155E4A;color:#fff;font:700 12px Inter,sans-serif;padding:0 12px;cursor:pointer')}>
        Renommer
      </button>
    </form>
  );
}

/** Note vocale : enregistrement MediaRecorder (Opus 24 kbps), durée, onde 8 barres, lecture au tap, légende saisie. */
function NoteVocale({ jeu, onSave, atelierId }: { jeu: JeuMesures | null; onSave: (m: Partial<JeuMesures>) => Promise<JeuMesures | null>; atelierId: string }) {
  const [rec, setRec] = useState<null | { arreter: () => Promise<{ blob: Blob; duree: number }> }>(null);
  const [secondes, setSecondes] = useState(0);
  const [lecture, setLecture] = useState(false);
  const [legende, setLegende] = useState(jeu?.note_vocale_legende ?? '');
  const [editLegende, setEditLegende] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => setLegende(jeu?.note_vocale_legende ?? ''), [jeu?.id, jeu?.note_vocale_legende]);
  useEffect(() => {
    if (!rec) return;
    const t = setInterval(() => setSecondes((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [rec]);

  async function basculer() {
    if (rec) {
      const { blob, duree } = await rec.arreter();
      setRec(null);
      const j = await onSave({});
      if (!j) return;
      const ref = await stockerMedia(atelierId, 'jeu_mesures', j.id, 'note_vocale_url', blob);
      await onSave({ note_vocale_url: ref, note_vocale_duree_s: duree });
      return;
    }
    try {
      setSecondes(0);
      setRec(await demarrerEnregistrement());
    } catch {
      alert('Micro indisponible : autorisez l’accès au micro pour enregistrer une note.');
    }
  }

  async function lire() {
    if (lecture) {
      audio.current?.pause();
      setLecture(false);
      return;
    }
    const url = await urlMedia(jeu?.note_vocale_url);
    if (!url) return;
    audio.current = new Audio(url);
    audio.current.onended = () => setLecture(false);
    setLecture(true);
    await audio.current.play().catch(() => setLecture(false));
  }

  const duree = rec ? secondes : (jeu?.note_vocale_duree_s ?? 0);
  return (
    <div style={css('display:flex;align-items:center;gap:12px;background:#FFF7EC;border:1px solid #F1DDBE;border-radius:14px;padding:12px 14px')}>
      <button type="button" onClick={() => void basculer()} aria-label={rec ? 'Arrêter l’enregistrement' : 'Enregistrer une note vocale'} aria-pressed={!!rec} style={css(`width:44px;height:44px;border-radius:50%;background:${rec ? '#B42318' : '#D9822B'};border:0;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0`)}>
        <IconMicro />
      </button>
      <div style={css('display:flex;flex-direction:column;gap:2px;flex:1;min-width:0')}>
        <div style={css('font-size:13px;font-weight:700')}>
          {rec ? 'Enregistrement' : 'Note vocale'} · {fmtDuree(duree)}
        </div>
        {editLegende ? (
          <input
            autoFocus
            aria-label="Légende de la note"
            value={legende}
            placeholder="Légende de la note"
            onChange={(e) => setLegende(e.target.value)}
            onBlur={() => {
              setEditLegende(false);
              if (legende !== (jeu?.note_vocale_legende ?? '')) void onSave({ note_vocale_legende: legende || null });
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            style={css('border:0;border-bottom:1px solid #F1DDBE;background:transparent;font:400 12px Inter,sans-serif;color:#5B5750;outline:none;padding:0')}
          />
        ) : (
          <button type="button" onClick={() => setEditLegende(true)} style={css('font-size:12px;color:#5B5750;border:0;background:transparent;padding:0;text-align:left;font-family:Inter,sans-serif;cursor:text')}>
            « {jeu?.note_vocale_legende || 'Légende de la note'} »
          </button>
        )}
      </div>
      <button type="button" onClick={() => void lire()} aria-label={lecture ? 'Pause' : 'Écouter la note'} disabled={!jeu?.note_vocale_url} style={css('border:0;background:transparent;padding:0;cursor:pointer;display:flex')}>
        <Onde actif={lecture || !!rec} />
      </button>
    </div>
  );
}
