#!/usr/bin/env bash
# Läuft auf dem Server (über "aufsetzen"). Richtet Zertifikate auf Abruf für Domains ein,
# die einer Welt im Multiversum zugeordnet sind. Macht vorher eine Sicherung und spielt sie
# zurück, wenn Caddy die neue Konfiguration ablehnt.
set -euo pipefail
cd /home/anton/docker-container/caddy
if grep -q 'domain-pruefen' Caddyfile; then echo "   schon eingerichtet"; exit 0; fi
cp Caddyfile Caddyfile.vor-multiversum-domains

# globale Option on_demand_tls in den globalen Block, oder einen neuen globalen Block an den Anfang
awk -v ins="    on_demand_tls {\n        ask http://multiversum:8130/domain-pruefen\n    }" '
  !fertig && $0 ~ /^[[:space:]]*($|#)/ { print; next }
  !fertig && $0 ~ /^[[:space:]]*\{[[:space:]]*$/ { print; print ins; fertig = 1; next }
  !fertig { print "{"; print ins; print "}"; print ""; fertig = 1 }
  { print }' Caddyfile > Caddyfile.neu

printf '%s\n' '' \
  '# Multiversum: fremde Domains, die einer Welt zugeordnet sind (Prüfung über /domain-pruefen)' \
  'https:// {' \
  '    tls {' \
  '        on_demand' \
  '        issuer acme' \
  '    }' \
  '    encode gzip' \
  '    reverse_proxy multiversum:8130 {' \
  '        flush_interval -1' \
  '    }' \
  '}' >> Caddyfile.neu

# Inhalt überschreiben statt Datei ersetzen: das Caddyfile ist einzeln in den Container eingebunden
cat Caddyfile.neu > Caddyfile && rm Caddyfile.neu
if docker exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
  docker exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
  echo "   eingerichtet (Sicherung: Caddyfile.vor-multiversum-domains)"
else
  docker exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile 2>&1 | tail -3 >&2 || true
  cat Caddyfile.vor-multiversum-domains > Caddyfile
  echo "   Caddy lehnt die Änderung ab, alte Fassung wiederhergestellt." >&2
  exit 1
fi
