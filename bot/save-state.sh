#!/usr/bin/env bash
# Комітить bot/state.json, якщо бот щось опублікував (журнал: який день гайду вже вийшов).
set -e
git diff --quiet -- bot/state.json && { echo "Журнал без змін."; exit 0; }
git config user.name "Школярик (бот)"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add bot/state.json
git commit -m "Бот: журнал гайду [skip ci]"
for i in 1 2 3; do
  git pull --rebase -q origin main && git push -q origin HEAD:main && { echo "Журнал збережено."; exit 0; }
  sleep 5
done
echo "::error title=Журнал гайду не збережено::не вдалося відправити bot/state.json"; exit 1
