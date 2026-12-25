#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! git remote get-url origin >/dev/null 2>&1; then
  echo "origin リモートが設定されていません。" >&2
  exit 1
fi

npm run build

if [ ! -f dist/index.html ]; then
  echo "dist/index.html が生成されませんでした。" >&2
  exit 1
fi

REMOTE="$(git remote get-url origin)"
EXPECTED="$(git ls-remote "$REMOTE" refs/heads/gh-pages | awk '{print $1}')"
TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

git -C "$TMP" init --quiet -b gh-pages
git -C "$TMP" config user.name "$(git config user.name || echo 'Night Hotel Publisher')"
git -C "$TMP" config user.email "$(git config user.email || echo 'noreply@github.com')"

cp -a dist/. "$TMP/"
touch "$TMP/.nojekyll"

git -C "$TMP" add --all
git -C "$TMP" commit --quiet -m "GitHub Pages 公開物を更新"

if [ -n "$EXPECTED" ]; then
  git -C "$TMP" push --force-with-lease="refs/heads/gh-pages:$EXPECTED" "$REMOTE" HEAD:refs/heads/gh-pages
else
  git -C "$TMP" push --force-with-lease="refs/heads/gh-pages:" "$REMOTE" HEAD:refs/heads/gh-pages
fi

echo "gh-pages ブランチへ公開物を反映しました。"
