#!/usr/bin/env bash
# Teste ponta a ponta do redirecionador: Worker de verdade (runtime da Cloudflare, `wrangler dev`)
# + KV local + função SQL de verdade num Postgres temporário. O Supabase é imitado por um servidor
# pequeno que chama a função no Postgres (apps/redirecionador/e2e/supabase-falso.mjs).
# Uso: DATABASE_URL=postgres://postgres@localhost:5432/postgres scripts/testar-redirecionador.sh
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
base="${DATABASE_URL:?defina DATABASE_URL (Postgres local, nunca o do Supabase)}"
nome="redirecionador_teste_$$"
porta_banco=54329
porta_worker=8799
w="http://127.0.0.1:$porta_worker"
estado="$(mktemp -d)"
pids=()

limpar() {
  # cada processo roda no próprio grupo (setsid): mata o wrangler e o workerd juntos
  for p in "${pids[@]}"; do kill -- "-$p" 2>/dev/null || kill "$p" 2>/dev/null || true; done
  psql "$base" -qAt -c "drop database if exists $nome with (force)" >/dev/null 2>&1 || true
  rm -rf "$estado"
}
trap limpar EXIT

psql "$base" -qAt -v ON_ERROR_STOP=1 -c "create database $nome" >/dev/null
url="$(python3 -c 'import sys,urllib.parse as u;p=u.urlparse(sys.argv[1]);print(p._replace(path="/"+sys.argv[2]).geturl())' "$base" "$nome")"
psql "$url" -qAt -v ON_ERROR_STOP=1 -f "$raiz/supabase/tests/supabase_local.sql" >/dev/null
for m in "$raiz"/supabase/migrations/*.sql; do psql "$url" -qAt -v ON_ERROR_STOP=1 -f "$m" >/dev/null; done
psql "$url" -qAt -v ON_ERROR_STOP=1 -f "$raiz/apps/redirecionador/e2e/semente.sql" >/dev/null

# Pasta "celular" do Storage: um story válido e um de dois dias atrás (vencido).
storage="$estado/storage"
mkdir -p "$storage"
codigo='Ab3_kQ9-xYz12345678901'
vencido='Vencido0000000000000_1'
python3 -c 'import sys,zlib,struct
def bloco(t,d): return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
png=b"\x89PNG\r\n\x1a\n"+bloco(b"IHDR",struct.pack(">IIBBBBB",1,1,8,2,0,0,0))+bloco(b"IDAT",zlib.compress(b"\x00\x1f\x6f\x5c"))+bloco(b"IEND",b"")
open(sys.argv[1],"wb").write(png)' "$storage/$codigo.png"
printf '{"link":"http://127.0.0.1:%s/ta-st","nome":"fone-story","criadoEm":"agora"}' "$porta_worker" >"$storage/$codigo.json"
cp "$storage/$codigo.png" "$storage/$vencido.png"
cp "$storage/$codigo.json" "$storage/$vencido.json"
touch -d '2 days ago' "$storage/$vencido.png" "$storage/$vencido.json"
fila='Fila000000000000000001'
printf '{"tipo":"fila","criadoEm":"agora","itens":[{"imagem":"%s","nome":"Perfume <Floral>","arquivo":"perfume-feed","whatsapp":"Oferta zap","telegram":"Oferta tg"}]}' "$codigo" >"$storage/$fila.json"

setsid node "$raiz/apps/redirecionador/e2e/supabase-falso.mjs" "$url" "$porta_banco" "$storage" &
pids+=($!)
(
  cd "$raiz/apps/redirecionador"
  WRANGLER_SEND_METRICS=false exec setsid pnpm exec wrangler dev --port "$porta_worker" --ip 127.0.0.1 \
    --test-scheduled --persist-to "$estado" \
    --var "SUPABASE_URL:http://127.0.0.1:$porta_banco" \
    --var "SUPABASE_CHAVE_PUBLICA:sb_publishable_local" \
    --var "CHAVE_REDIRECIONADOR:segredo-local-de-teste-com-mais-de-32-caracteres"
) >"$estado/worker.log" 2>&1 &
pids+=($!)

if curl -s -o /dev/null "$w/saude"; then echo "FALHA: já existe algo na porta $porta_worker"; exit 1; fi
for _ in $(seq 1 60); do curl -sf -o /dev/null "$w/saude" && break; sleep 1; done
curl -sf -o /dev/null "$w/saude" || { cat "$estado/worker.log"; echo "FALHA: o Worker não subiu"; exit 1; }

falhas=0
confere() { # descrição, esperado, obtido
  if [[ "$2" == "$3" ]]; then echo "ok    $1"; else echo "FALHA $1: esperado '$2', veio '$3'"; falhas=$((falhas + 1)); fi
}
abrir() { curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$@"; }
contar() { psql "$url" -qAt -c "select count(*) from public.cliques where $1"; }
esperar_cliques() { # condição, quantidade (o clique é gravado em segundo plano)
  for _ in $(seq 1 30); do [[ "$(contar "$1")" == "$2" ]] && return 0; sleep 0.3; done
}

celular='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101'
destino='https://s.shopee.com.br/abc?smtt=1'

confere "saúde" '{"ok":true,"servico":"redirecionador","versao":"0.5.0","configurado":true}' "$(curl -s "$w/saude")"
confere "primeiro clique redireciona" "302 $destino" "$(abrir -A "$celular" -e 'https://l.instagram.com/?u=x' "$w/ta-st")"
esperar_cliques "tipo = 'valido'" 1
confere "clique gravado com aparelho e origem (só domínio)" "1" "$(contar "tipo = 'valido' and aparelho = 'celular' and origem = 'l.instagram.com'")"
confere "segundo clique (cópia no KV, maiúsculas)" "302 $destino" "$(abrir -A "$celular" "$w/TA-ST/")"
esperar_cliques "tipo = 'valido'" 2
confere "segundo clique gravado" "2" "$(contar "tipo = 'valido'")"
confere "link desativado" "410 " "$(abrir -A "$celular" "$w/ta-tg")"
confere "link que não existe" "404 " "$(abrir -A "$celular" "$w/nao-existe")"
confere "prévia do Telegram redireciona" "302 $destino" "$(abrir -A 'TelegramBot (like TwitterBot)' "$w/ta-st")"
confere "prévia do WhatsApp redireciona" "302 $destino" "$(abrir -A 'WhatsApp/2.24.25.80 A' "$w/ta-st")"
esperar_cliques "tipo = 'previa'" 2
confere "prévias marcadas como prévia" "2" "$(contar "tipo = 'previa'")"
confere "script (curl) redireciona" "302 $destino" "$(abrir "$w/ta-st")"
esperar_cliques "tipo = 'robo'" 1
confere "script marcado como robô" "1" "$(contar "tipo = 'robo'")"
confere "nenhum clique do link desativado" "0" "$(psql "$url" -qAt -c "select count(*) from public.cliques c join public.links l on l.id = c.link_id where l.slug = 'ta-tg'")"

curl -s -X POST "http://127.0.0.1:$porta_banco/__cair" >/dev/null
confere "Supabase fora: link com cópia continua funcionando" "302 $destino" "$(abrir -A "$celular" "$w/ta-st")"
confere "Supabase fora: segundo clique também" "302 $destino" "$(abrir -A "$celular" "$w/ta-st")"
confere "Supabase fora: link sem cópia pede para tentar de novo" "503 " "$(abrir -A "$celular" "$w/outro-link")"
sleep 1
confere "cliques com Supabase fora ainda não gravados" "2" "$(contar "tipo = 'valido'")"
curl -s -X POST "http://127.0.0.1:$porta_banco/__voltar" >/dev/null
curl -s -o /dev/null "$w/__scheduled?cron=*/10+*+*+*+*"
esperar_cliques "tipo = 'valido'" 4
confere "agendamento envia a fila" "4" "$(contar "tipo = 'valido'")"
curl -s -o /dev/null "$w/__scheduled?cron=*/10+*+*+*+*"
sleep 1
confere "fila não reenvia (sem contar duas vezes)" "4" "$(contar "tipo = 'valido'")"
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
pagina="$(curl -s -A "$celular" "$w/c/$codigo")"
confere "celular: página do story abre" "200" "$(status -A "$celular" "$w/c/$codigo")"
confere "celular: página mostra o link do adesivo" "1" "$(grep -c ">http://127.0.0.1:$porta_worker/ta-st</textarea>" <<<"$pagina")"
confere "celular: botão salva com o nome do arquivo" "1" "$(grep -c 'download="fone-story.png"' <<<"$pagina")"
confere "celular: validade em horário de Brasília" "1" "$(grep -cE 'Disponível até [0-9]{2}/[0-9]{2}, [0-9]{2}:[0-9]{2}' <<<"$pagina")"
confere "celular: imagem vem igual ao arquivo" "$(sha256sum <"$storage/$codigo.png")" "$(curl -s "$w/c/$codigo/story.png" | sha256sum)"
confere "celular: imagem como PNG" "image/png" "$(curl -s -o /dev/null -w '%{content_type}' "$w/c/$codigo/story.png")"
confere "celular: script da página" "200" "$(status "$w/c/pagina.js")"
fila_pagina="$(curl -s -A "$celular" "$w/f/$fila")"
confere "fila: página abre" "200" "$(status -A "$celular" "$w/f/$fila")"
confere "fila: mostra a arte da oferta" "1" "$(grep -c "src=\"/c/$codigo/story.png\"" <<<"$fila_pagina")"
confere "fila: nome escapado" "1" "$(grep -c '1. Perfume &#60;Floral&#62;' <<<"$fila_pagina")"
confere "fila: script da página" "200" "$(status "$w/f/pagina.js")"
confere "celular: story de dois dias atrás expirou" "410" "$(status "$w/c/$vencido")"
confere "celular: imagem vencida também" "410" "$(status "$w/c/$vencido/story.png")"
confere "celular: código que não existe" "404" "$(status "$w/c/Naoexiste000000000000_")"
confere "celular: nenhum clique contado por abrir a página" "4" "$(contar "tipo = 'valido'")"
confere "IP não é guardado em lugar nenhum" "0" "$(psql "$url" -qAt -c "select count(*) from information_schema.columns where table_name = 'cliques' and column_name ~ '(^|_)ip($|_)'")"

if ((falhas > 0)); then
  echo "--- log do Worker"; tail -40 "$estado/worker.log"
  echo "$falhas falha(s)"; exit 1
fi
echo "ok: redirecionador ponta a ponta conferido"
