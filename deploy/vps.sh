#!/usr/bin/env bash
# Déploie la version web sur un VPS Ubuntu/Debian (Caddy + HTTPS automatique) et affiche le lien.
#   sudo bash vps.sh                    → adresse gratuite https://<ip>.sslip.io
#   sudo bash vps.sh atelier.mondomaine.com
# Relancer le script met le site à jour (le domaine est mémorisé).
set -euo pipefail

DEPOT="${DEPOT:-https://github.com/Efraim0601/atelier.git}"
BRANCHE="${BRANCHE:-claude/cool-cray-8n29a0}"
BASE=/opt/atelier
NODE_MAJEURE=22
CONF=/etc/caddy/conf.d/atelier.caddy

etape() { printf '\n\033[1;32m▶ %s\033[0m\n' "$*"; }
erreur() { printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

main() {
  [ "$(id -u)" = 0 ] || erreur "Lancez ce script avec sudo (ou en root)."
  command -v apt-get >/dev/null || erreur "Ubuntu ou Debian requis."

  etape "Installation des outils"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  apt-get install -yq git curl ca-certificates xz-utils gnupg iproute2
  # Un autre serveur web occupe déjà les ports : on n'y touche pas.
  local occupant
  occupant=$(ss -Hltnp '( sport = :80 or sport = :443 )' 2>/dev/null | grep -v '"caddy"' || true)
  [ -z "$occupant" ] || erreur "Le port 80 ou 443 est déjà utilisé par un autre programme. Le site n'a pas été installé.
$occupant"

  if ! command -v caddy >/dev/null; then
    if ! apt-cache show caddy >/dev/null 2>&1; then
      # Dépôt officiel de Caddy (absent des anciennes versions d'Ubuntu/Debian).
      curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
      curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
      chmod a+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
      apt-get update -q
    fi
    apt-get install -yq caddy
  fi

  etape "Adresse du site"
  mkdir -p "$BASE"
  local domaine="${1:-}"
  [ -n "$domaine" ] || domaine=$(cat "$BASE/domaine" 2>/dev/null || true)
  if [ -z "$domaine" ]; then
    local ip
    ip="${IP_PUBLIQUE:-$(curl -4fsS -m 10 https://api.ipify.org || curl -4fsS -m 10 https://ifconfig.me/ip || true)}"
    [[ "$ip" =~ ^[0-9]+(\.[0-9]+){3}$ ]] || erreur "IP publique introuvable. Relancez avec un domaine : sudo bash vps.sh mondomaine.com"
    domaine="${ip//./-}.sslip.io"
  fi
  domaine="${domaine#http://}"; domaine="${domaine#https://}"; domaine="${domaine%%/*}"
  [[ "$domaine" =~ ^[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$ ]] || erreur "Domaine invalide : $domaine"
  echo "$domaine"

  etape "Construction du site (quelques minutes)"
  id atelier >/dev/null 2>&1 || useradd --system --home-dir "$BASE/build" --shell /usr/sbin/nologin atelier
  install -d -o atelier -g atelier "$BASE/build"
  installer_node
  local src="$BASE/build/src"
  if [ -d "$src/.git" ]; then
    en_atelier git -C "$src" remote set-url origin "$DEPOT"
    en_atelier git -C "$src" fetch -q --depth 1 origin "$BRANCHE"
    en_atelier git -C "$src" checkout -q --detach FETCH_HEAD
  else
    en_atelier git clone -q --depth 1 --branch "$BRANCHE" "$DEPOT" "$src"
  fi
  (cd "$src" && en_atelier npm ci --no-audit --no-fund && en_atelier npm run build:site)
  [ -s "$src/dist-site/index.html" ] && [ -s "$src/dist-site/_p/index.html" ] || erreur "Le build n'a pas produit le site."

  etape "Mise en service"
  local version
  version="$BASE/versions/$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$version"
  cp -r "$src/dist-site/." "$version/"
  chown -R root:root "$version"; chmod -R a+rX "$version"; chmod a+rx "$BASE" "$BASE/versions"
  configurer_caddy "$domaine"
  ln -sfn "$version" "$BASE/actuel.tmp" && mv -T "$BASE/actuel.tmp" "$BASE/actuel"
  echo "$domaine" > "$BASE/domaine"
  # On garde les 3 dernières versions.
  find "$BASE/versions" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort -r | tail -n +4 | xargs -r rm -rf --
  if command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; then
    ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null
  fi
  systemctl enable -q caddy
  systemctl reload-or-restart caddy

  etape "Vérification de https://$domaine"
  local i
  for i in $(seq 1 30); do
    if curl -fsS -m 5 "https://$domaine/" 2>/dev/null | grep -q 'id="root"'; then
      printf '\n\033[1;32m✔ Site en ligne\033[0m\n\n   Lien  : https://%s\n   Démo  : https://%s/?demo=1\n\n' "$domaine" "$domaine"
      echo "À reporter dans Supabase (Auth › URL configuration › Site URL) : https://$domaine"
      return 0
    fi
    sleep 3
  done
  erreur "Site installé, mais https://$domaine ne répond pas encore. À vérifier :
  - les ports 80 et 443 sont ouverts dans le pare-feu de l'hébergeur du VPS ;
  - le domaine pointe vers l'IP de ce serveur ;
  - le journal : journalctl -u caddy -n 50 --no-pager
Puis relancez le script."
}

en_atelier() { runuser -u atelier -- env HOME="$BASE/build" PATH="$BASE/node/bin:/usr/local/bin:/usr/bin:/bin" "$@"; }

# Node privé dans /opt/atelier/node : la version éventuellement installée sur le serveur n'est pas touchée.
installer_node() {
  [ "$("$BASE/node/bin/node" -p 'process.versions.node.split(".")[0]' 2>/dev/null)" != "$NODE_MAJEURE" ] || return 0
  local arch url fichier tmp
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    aarch64 | arm64) arch=arm64 ;;
    *) erreur "Processeur non pris en charge : $(uname -m)" ;;
  esac
  url="https://nodejs.org/dist/latest-v$NODE_MAJEURE.x"
  tmp=$(mktemp -d)
  curl -fsSL "$url/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"
  fichier=$(awk -v s="linux-$arch.tar.xz" 'index($2, s) {print $2}' "$tmp/SHASUMS256.txt")
  curl -fsSL "$url/$fichier" -o "$tmp/$fichier"
  (cd "$tmp" && grep " $fichier\$" SHASUMS256.txt | sha256sum -c --quiet -)
  rm -rf "$BASE/node"; mkdir -p "$BASE/node"
  tar -xJf "$tmp/$fichier" -C "$BASE/node" --strip-components=1 --no-same-owner
  rm -rf "$tmp"
}

# Ajoute le site à Caddy sans toucher aux autres ; revient en arrière si la configuration est refusée.
configurer_caddy() {
  local sauvegarde
  sauvegarde=$(mktemp -d)
  mkdir -p /etc/caddy/conf.d
  touch /etc/caddy/Caddyfile
  cp -p /etc/caddy/Caddyfile "$sauvegarde/Caddyfile"
  [ ! -f "$CONF" ] || cp -p "$CONF" "$sauvegarde/atelier.caddy"
  grep -qF 'import /etc/caddy/conf.d/*.caddy' /etc/caddy/Caddyfile || printf '\nimport /etc/caddy/conf.d/*.caddy\n' >> /etc/caddy/Caddyfile
  cat > "$CONF" <<CADDY
$1 {
	root * $BASE/actuel
	encode gzip
	header {
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		Referrer-Policy strict-origin-when-cross-origin
		Cache-Control no-cache
	}
	@fichiers path /assets/* /_p/*
	handle @fichiers {
		header /assets/* Cache-Control "public, max-age=31536000, immutable"
		header /_p/assets/* Cache-Control "public, max-age=31536000, immutable"
		file_server
	}
	handle /p/* {
		rewrite * /_p/index.html
		file_server
	}
	handle {
		try_files {path} /index.html
		file_server
	}
	handle_errors {
		header Cache-Control no-store
		respond "{err.status_code}"
	}
}
CADDY
  if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >"$sauvegarde/log" 2>&1; then
    cp -p "$sauvegarde/Caddyfile" /etc/caddy/Caddyfile
    if [ -f "$sauvegarde/atelier.caddy" ]; then cp -p "$sauvegarde/atelier.caddy" "$CONF"; else rm -f "$CONF"; fi
    tail -n 5 "$sauvegarde/log" >&2
    erreur "Configuration Caddy refusée : l'ancienne a été remise en place."
  fi
  rm -rf "$sauvegarde"
}

main "$@"
