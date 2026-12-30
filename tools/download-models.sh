#!/bin/sh
# "ad url" satırlarını okuyup art/raw/tripo altına indirir. İmzalı bağlantılar ekrana yazılmaz.
while read -r name url; do [ -n "$url" ] && printf 'url = "%s"\n' "$url" | curl --http2 -fsS -m 90 -o "art/raw/tripo/$name.glb" --config - && echo "OK $name" & done
wait
