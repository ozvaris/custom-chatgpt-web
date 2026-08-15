#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "Hata: Node.js bulunamadı. Node.js 22 veya üzerini kurun." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
if (( NODE_MAJOR < 22 )); then
  echo "Hata: Node.js 22 veya üzeri gerekli. Mevcut: $(node --version)" >&2
  exit 1
fi

if ! command -v corepack >/dev/null 2>&1; then
  echo "Hata: Corepack bulunamadı. Node.js kurulumunuzu kontrol edin." >&2
  exit 1
fi

corepack enable
corepack prepare pnpm@11.18.0 --activate
pnpm install

echo
echo "Kurulum tamamlandı."
echo "Geliştirme: pnpm dev"
echo "Statik çıktı: pnpm build"
echo "Çıktıyı önizleme: pnpm preview"
