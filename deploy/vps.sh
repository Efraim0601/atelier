#!/usr/bin/env bash
# Déploie la version web sur un VPS Ubuntu/Debian (Caddy + HTTPS automatique) et affiche le lien.
#   sudo bash vps.sh                    → adresse gratuite https://<ip>.sslip.io
#   sudo bash vps.sh atelier.mondomaine.com
# Relancer le script met le site à jour (le domaine est mémorisé).
# Si les ports 80/443 appartiennent déjà à un Caddy dans Docker, l'atelier tourne dans son propre conteneur
# et un bloc est ajouté au Caddyfile existant (sauvegarde, validation, retour arrière en cas d'échec).
set -euo pipefail

DEPOT="${DEPOT:-https://github.com/Efraim0601/atelier.git}"
BRANCHE="${BRANCHE:-claude/cool-cray-8n29a0}"
BASE=/opt/atelier
NODE_MAJEURE=22
CONF=/etc/caddy/conf.d/atelier.caddy
CONTENEUR=atelier-web
PORT_INTERNE="${PORT_INTERNE:-8790}"
PROXY="" # conteneur Caddy existant, le cas échéant

etape() { printf '\n\033[1;32m▶ %s\033[0m\n' "$*"; }
erreur() { printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

main() {
  [ "$(id -u)" = 0 ] || erreur "Lancez ce script avec sudo (ou en root)."
  command -v apt-get >/dev/null || erreur "Ubuntu ou Debian requis."

  etape "Installation des outils"
  # Ni mise à niveau de paquets déjà présents, ni redémarrage de services du serveur.
  export DEBIAN_FRONTEND=noninteractive NEEDRESTART_SUSPEND=1
  apt-get update -q
  apt-get install -yq --no-upgrade git curl ca-certificates xz-utils iproute2
  # Un autre serveur web occupe déjà les ports : on n'y touche pas.
  local occupant
  occupant=$(ss -Hltnp '( sport = :80 or sport = :443 )' 2>/dev/null | grep -v '"caddy"' || true)
  if [ -n "$occupant" ] && ! grep -qv '"docker-proxy"' <<<"$occupant"; then trouver_proxy; fi
  [ -z "$occupant" ] || [ -n "$PROXY" ] || erreur "Le port 80 ou 443 est déjà utilisé par un autre programme. Le site n'a pas été installé.
$occupant"

  if [ -z "$PROXY" ] && ! command -v caddy >/dev/null; then
    if ! apt-cache show caddy >/dev/null 2>&1; then
      # Dépôt officiel de Caddy (absent des anciennes versions d'Ubuntu/Debian).
      apt-get install -yq --no-upgrade gnupg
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
  [ -n "$PROXY" ] || configurer_caddy "$domaine"
  ln -sfn "$version" "$BASE/actuel.tmp" && mv -T "$BASE/actuel.tmp" "$BASE/actuel"
  # On garde les 3 dernières versions.
  find "$BASE/versions" -mindepth 1 -maxdepth 1 -type d -name '20*' | sort -r | tail -n +4 | xargs -r rm -rf --
  if [ -n "$PROXY" ]; then
    demarrer_conteneur
    brancher_proxy "$domaine"
  else
    if pare_feu_actif; then ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; fi
    systemctl enable -q caddy
    systemctl reload-or-restart caddy
  fi

  echo "$domaine" > "$BASE/domaine"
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
  - le journal : $([ -n "$PROXY" ] && echo "docker logs --tail 50 $PROXY" || echo "journalctl -u caddy -n 50 --no-pager")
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

# Configuration Caddy du site ; $1 = adresse servie.
bloc_site() {
  cat <<CADDY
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
  bloc_site "$1" > "$CONF"
  if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >"$sauvegarde/log" 2>&1; then
    cp -p "$sauvegarde/Caddyfile" /etc/caddy/Caddyfile
    if [ -f "$sauvegarde/atelier.caddy" ]; then cp -p "$sauvegarde/atelier.caddy" "$CONF"; else rm -f "$CONF"; fi
    tail -n 5 "$sauvegarde/log" >&2
    erreur "Configuration Caddy refusée : l'ancienne a été remise en place."
  fi
  rm -rf "$sauvegarde"
}

pare_feu_actif() { command -v ufw >/dev/null && ufw status | grep -q '^Status: active'; }

# Le port 443 est-il publié par un conteneur Caddy dont le Caddyfile est un fichier du serveur ?
trouver_proxy() {
  local id
  id=$(docker ps -q --filter publish=443 | head -n 1)
  [ -n "$id" ] && docker exec "$id" caddy version >/dev/null 2>&1 || return 0
  CADDYFILE=$(docker inspect "$id" --format '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}')
  [ -n "$CADDYFILE" ] && [ -f "$CADDYFILE" ] || return 0
  PROXY=$(docker inspect "$id" --format '{{.Name}}'); PROXY="${PROXY#/}"
  PASSERELLE=$(docker inspect "$id" --format '{{range .NetworkSettings.Networks}}{{println .Gateway}}{{end}}' | grep -m 1 . || true)
  SOUS_RESEAU=$(docker network inspect -f '{{range .IPAM.Config}}{{println .Subnet .Gateway}}{{end}}' $(docker inspect "$id" --format '{{range $n, $v := .NetworkSettings.Networks}}{{println $n}}{{end}}') | awk -v g="$PASSERELLE" '$2 == g {print $1; exit}')
  [ -n "$PASSERELLE" ] || erreur "Réseau Docker de $PROXY introuvable."
  echo "Proxy existant : $PROXY ($CADDYFILE)"
}

# Le site dans son propre conteneur, joignable seulement depuis le réseau Docker du proxy (pas depuis Internet).
demarrer_conteneur() {
  local image i
  image=$(docker inspect "$PROXY" --format '{{.Config.Image}}')
  if docker inspect "$CONTENEUR" >/dev/null 2>&1; then
    [ "$(docker inspect "$CONTENEUR" --format '{{index .Config.Labels "atelier"}}')" = site ] || erreur "Un autre conteneur s'appelle déjà $CONTENEUR."
    docker rm -f "$CONTENEUR" >/dev/null
  fi
  [ -z "$(ss -Hltn "( sport = :$PORT_INTERNE )")" ] || erreur "Port $PORT_INTERNE occupé. Relancez avec : PORT_INTERNE=8791 bash vps.sh"
  { printf '{\n\tadmin off\n\tauto_https off\n}\n'; bloc_site ":8080"; } > "$BASE/Caddyfile"
  docker run -d --name "$CONTENEUR" --label atelier=site --restart unless-stopped --memory 128m \
    --read-only --tmpfs /data --tmpfs /config \
    -v "$BASE:$BASE:ro" -p "$PASSERELLE:$PORT_INTERNE:8080" \
    "$image" caddy run --config "$BASE/Caddyfile" --adapter caddyfile >/dev/null
  for i in 1 2 3 4 5; do proxy_voit_site && return 0; sleep 1; done
  if pare_feu_actif; then
    # Le pare-feu bloque le proxy : on ouvre ce seul port, à ce seul réseau Docker.
    ufw allow from "$SOUS_RESEAU" to "$PASSERELLE" port "$PORT_INTERNE" proto tcp >/dev/null
    for i in 1 2 3; do proxy_voit_site && return 0; sleep 1; done
  fi
  docker logs --tail 10 "$CONTENEUR" >&2 || true
  erreur "$PROXY n'arrive pas à joindre l'atelier. La configuration du proxy n'a pas été modifiée."
}

proxy_voit_site() { docker exec "$PROXY" wget -q -T 3 -O - "http://$PASSERELLE:$PORT_INTERNE/" 2>/dev/null | grep -q 'id="root"'; }

recharger_proxy() { docker exec "$PROXY" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile; }

# Ajoute (ou remplace) le bloc de l'atelier dans le Caddyfile du proxy, puis le recharge sans coupure.
brancher_proxy() {
  local tmp sauvegarde
  tmp=$(mktemp -d)
  docker exec "$PROXY" cat /etc/caddy/Caddyfile > "$tmp/avant"
  cmp -s "$tmp/avant" "$CADDYFILE" || erreur "$CADDYFILE a changé depuis le démarrage de $PROXY. Rien n'a été modifié dans le proxy."
  sed '/^# >>> atelier$/,/^# <<< atelier$/d' "$tmp/avant" > "$tmp/apres"
  # Saut de ligne final garanti avant d'ajouter le bloc.
  [ -z "$(tail -c 1 "$tmp/apres")" ] || echo >> "$tmp/apres"
  printf '# >>> atelier\n%s {\n\treverse_proxy %s:%s\n}\n# <<< atelier\n' "$1" "$PASSERELLE" "$PORT_INTERNE" >> "$tmp/apres"
  if cmp -s "$tmp/avant" "$tmp/apres"; then rm -rf "$tmp"; return 0; fi

  docker exec -i "$PROXY" sh -c 'cat > /tmp/atelier.Caddyfile' < "$tmp/apres"
  if ! docker exec "$PROXY" caddy validate --config /tmp/atelier.Caddyfile --adapter caddyfile >"$tmp/log" 2>&1; then
    tail -n 5 "$tmp/log" >&2
    erreur "Configuration refusée par $PROXY. Rien n'a été modifié dans le proxy."
  fi
  docker exec "$PROXY" rm -f /tmp/atelier.Caddyfile

  mkdir -p "$BASE/sauvegardes"
  sauvegarde="$BASE/sauvegardes/Caddyfile.$(date +%Y%m%d-%H%M%S)"
  cp -p "$CADDYFILE" "$sauvegarde"
  # Écriture sur place : le conteneur garde le même fichier monté.
  cat "$tmp/apres" > "$CADDYFILE"
  if ! recharger_proxy >"$tmp/log" 2>&1; then
    cat "$sauvegarde" > "$CADDYFILE"
    recharger_proxy >/dev/null 2>&1 || true
    tail -n 5 "$tmp/log" >&2
    erreur "$PROXY a refusé le rechargement : l'ancien Caddyfile est remis en place."
  fi
  rm -rf "$tmp"
  echo "Bloc ajouté à $CADDYFILE (sauvegarde : $sauvegarde)"
}

main "$@"
