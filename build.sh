#!/bin/sh
# Builds cat.wasm from Blood into dist/.
set -eu
cd "$(dirname "$0")"
PATH="$HOME/.blood/bin:$PATH:/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/lld/bin"
command -v blood >/dev/null || { echo "Blood is not installed (expected ~/.blood/bin/blood)"; exit 1; }
mkdir -p dist
(cd cat && blood check . && blood build cat --cdylib --opt 3 --target wasm32-unknown-unknown -o ../dist/cat.wasm)
# VERSION: one hash for all parts, so a browser never pairs an old page with a new cat.
v=$(cat dist/cat.wasm web/main.js web/index.html web/purr.mp3 | shasum -a 256 | cut -c1-10)
sed "s/src=\"main\.js\"/src=\"main.js?v=$v\"/" web/index.html > dist/index.html
sed "s/fetch('cat\.wasm')/fetch('cat.wasm?v=$v')/;s/fetch('purr\.mp3')/fetch('purr.mp3?v=$v')/" web/main.js > dist/main.js
cp web/purr.mp3 dist/
