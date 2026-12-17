// npm run apk — APK debug Android à partir du build web (Capacitor).
// 1. build web (mode Supabase si configuré) ; 2. `cap add android` si besoin ; 3. `cap sync` ;
// 4. icônes et écran de démarrage (resources/) ; 5. `gradlew assembleDebug` si le SDK Android est présent.
// Sans SDK : tout est préparé et la marche à suivre s'affiche (le reste du projet n'est pas bloqué).
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const racine = new URL('../../../', import.meta.url).pathname;
const mobile = join(racine, 'apps/mobile');
const run = (cmd, cwd = mobile) => execSync(cmd, { stdio: 'inherit', cwd });

run('npm run build -w apps/web', racine);
if (!existsSync(join(mobile, 'android'))) run('npx cap add android');
run('npx cap sync android');

// Icônes : lanceur (toutes densités, rendu par Android à partir du 1024 px) et splash.
const res = join(mobile, 'android/app/src/main/res');
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  mkdirSync(join(res, `mipmap-${d}`), { recursive: true });
  copyFileSync(join(mobile, 'resources/icon.png'), join(res, `mipmap-${d}/ic_launcher.png`));
  copyFileSync(join(mobile, 'resources/icon.png'), join(res, `mipmap-${d}/ic_launcher_round.png`));
  copyFileSync(join(mobile, 'resources/icon-foreground.png'), join(res, `mipmap-${d}/ic_launcher_foreground.png`));
}
mkdirSync(join(res, 'drawable'), { recursive: true });
copyFileSync(join(mobile, 'resources/splash.png'), join(res, 'drawable/splash.png'));
copyFileSync(join(mobile, 'resources/icon-foreground.png'), join(res, 'drawable/ic_stat_atelier.png'));

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
if (!sdk) {
  console.log(`
Projet Android prêt dans apps/mobile/android, mais aucun SDK Android trouvé (ANDROID_HOME).
Pour produire l'APK debug :
  1. Installer Android Studio (ou les command-line tools) et un JDK 21 ;
  2. export ANDROID_HOME=$HOME/Android/Sdk
  3. npm run apk            (ou : cd apps/mobile/android && ./gradlew assembleDebug)
APK : apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
`);
  process.exit(0);
}
run('./gradlew assembleDebug', join(mobile, 'android'));
console.log('APK : apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk');
