#!/bin/sh
# Compiles the Blood engine to WebAssembly. Needs Blood 0.0.25, Clang and wasm-ld (package lld).
# The result is committed, so the site builds without Blood. CI checks that it matches the source.
set -eu
cd "$(dirname "$0")/.."
out=${1:-blood/sales.wasm}
mkdir -p "$(dirname "$out")"
out=$(cd "$(dirname "$out")" && pwd)/$(basename "$out")
want="0.0.25"
have=$(blood --version | cut -d' ' -f2)
[ "$have" = "$want" ] || { echo "This project is pinned to Blood $want, found $have" >&2; exit 1; }
cd blood/engine
blood build sales.root --target wasm32-unknown-unknown --emit cdylib -o "$out"
ls -l "$out"
