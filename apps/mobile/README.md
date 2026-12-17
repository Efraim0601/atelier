# apps/mobile — APK Android (Capacitor)

Enveloppe native du build web `apps/web/dist`, sans code spécifique : mêmes écrans, même base locale.

```bash
npm run apk
```

- Construit le web, crée le projet `android/` (ignoré par git) au premier lancement, synchronise, pose
  l'icône et l'écran de démarrage (`resources/`, générés par `node tools/gen-icons.mjs`).
- Si `ANDROID_HOME` est défini : produit `android/app/build/outputs/apk/debug/app-debug.apk`.
- Sinon : le projet est prêt et la marche à suivre s'affiche (SDK Android + JDK 21).

Notifications d'échéance : dans l'APK, `@capacitor/local-notifications` planifie à l'avance les
rappels J-2 / J-1 / jour J (alarmes Android, même application fermée et hors ligne) — voir
`apps/web/src/lib/rappels.ts`. Le plugin n'est importé que si `window.Capacitor` est natif.
