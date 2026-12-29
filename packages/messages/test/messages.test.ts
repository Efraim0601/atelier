import { describe, expect, it } from 'vitest';
import { texteAEnvoyer, MODELES_DEFAUT, rendreMessage, typePourEtape } from '../src/index';

const vars = { nom: 'Mme Abena', modele: 'robe kaba', atelier: 'Atelier Ngono', montant: '15 000 F', date: '14 déc.' };

describe('modèles de message', () => {
  it('reproduisent mot pour mot le prototype', () => {
    expect(rendreMessage(MODELES_DEFAUT.rappel_essayage, vars)).toBe('Bonjour Mme Abena, votre robe kaba est prête pour l’essayage. Passez à l’atelier quand vous voulez. — Atelier Ngono');
    expect(rendreMessage(MODELES_DEFAUT.pret, vars)).toBe('Bonjour Mme Abena, bonne nouvelle : votre robe kaba est prête ! Reste à payer : 15 000 F. Vous pouvez régler ici : [lien]. — Atelier Ngono');
    expect(rendreMessage(MODELES_DEFAUT.livre, vars)).toBe('Merci Mme Abena pour votre confiance ! N’hésitez pas à nous envoyer une photo. — Atelier Ngono');
    expect(rendreMessage(MODELES_DEFAUT.etape, { ...vars, etape: 'Coupe' })).toBe('Bonjour Mme Abena, votre commande avance : étape « Coupe ». Remise prévue le 14 déc. — Atelier Ngono');
  });
  it('insère le lien quand il existe', () => {
    expect(rendreMessage(MODELES_DEFAUT.pret, { ...vars, lien: 'https://p/x' })).toContain('régler ici : https://p/x.');
    expect(rendreMessage('{inconnu}', {})).toBe('[inconnu]');
  });
  it('type selon l’étape', () => {
    expect(typePourEtape('Essayage', false)).toBe('rappel_essayage');
    expect(typePourEtape('Prête', false)).toBe('pret');
    expect(typePourEtape('Livrée', true)).toBe('livre');
    expect(typePourEtape('Coupe', false)).toBe('etape');
  });
});

describe('texteAEnvoyer', () => {
  it('retire la phrase du lien manquant, garde le reste', () => {
    const m = rendreMessage(MODELES_DEFAUT.pret, vars);
    expect(texteAEnvoyer(m)).toBe('Bonjour Mme Abena, bonne nouvelle : votre robe kaba est prête ! Reste à payer : 15 000 F. — Atelier Ngono');
    const avec = rendreMessage(MODELES_DEFAUT.pret, { ...vars, lien: 'https://a.cm/p/x/1?t=z' });
    expect(texteAEnvoyer(avec)).toBe(avec);
  });
  it('pas de double point après un mois abrégé', () => {
    expect(rendreMessage(MODELES_DEFAUT.confirmation, { ...vars, date: '5 janv.' })).toContain('le 5 janv. Reste');
  });
});
