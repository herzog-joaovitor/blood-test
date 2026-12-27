#!/bin/sh
# Compiles the C control used by the benchmark. Needs Clang and wasm-ld (package lld).
set -eu
cd "$(dirname "$0")/.."
clang --target=wasm32-unknown-unknown -O3 -msimd128 -mbulk-memory -nostdlib -Wall \
  ${BLOOD_WASM_LD:+-fuse-ld="$BLOOD_WASM_LD"} \
  -Wl,--no-entry,-z,stack-size=1048576,--stack-first,--strip-all \
  -o "${1:-bench/control/control.wasm}" bench/control/engine.c
