#!/usr/bin/env bash
# Testa as migrações num Postgres limpo: cria um banco temporário, imita o Supabase,
# aplica as migrações, roda os testes e apaga o banco.
# Uso: DATABASE_URL=postgres://postgres@localhost:5432/postgres scripts/testar-banco.sh
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
base="${DATABASE_URL:?defina DATABASE_URL (Postgres local, nunca o do Supabase)}"
nome="central_teste_$$"

psql "$base" -qAt -v ON_ERROR_STOP=1 -c "create database $nome" >/dev/null
trap 'psql "$base" -qAt -c "drop database if exists $nome with (force)" >/dev/null' EXIT
url="$(python3 -c 'import sys,urllib.parse as u;p=u.urlparse(sys.argv[1]);print(p._replace(path="/"+sys.argv[2]).geturl())' "$base" "$nome")"

psql "$url" -qAt -v ON_ERROR_STOP=1 -f "$raiz/supabase/tests/supabase_local.sql" >/dev/null
for m in "$raiz"/supabase/migrations/*.sql; do
  psql "$url" -qAt -v ON_ERROR_STOP=1 -f "$m" >/dev/null
  echo "migração ok: $(basename "$m")"
done
for t in "$raiz"/supabase/tests/*.test.sql; do
  psql "$url" -qAt -v ON_ERROR_STOP=1 -f "$t" | grep -v '^$' | tail -1
done
