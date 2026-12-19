#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
tsc --strict --target ES2022 --module commonjs --outDir "$out" src/pages/fanzone/model.ts src/pages/fanzone/demo.ts
node tests/rules.cjs "$out"
