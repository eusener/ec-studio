#!/usr/bin/env bash
# Grava as saídas reais do `tea` (change git-providers, tarefa 1.1) contra um
# Gitea ou um Forgejo de teste, com os argv que o painel usa. Cada fixture é
# `<provedor>-<operação>.json` = { argv, exitCode, stdout, stderr }, o mesmo
# formato que `$.process.run` devolve ao painel.
#
# Uso: record-gitea.sh <login-do-tea> <provedor>
#   record-gitea.sh gitea-local gitea   |   record-gitea.sh forgejo-local forgejo
#
# Cria dois repositórios de teste do usuário do login, grava, e apaga os dois.
# Pede um login do `tea` já feito; um segundo token, revogado no meio, é
# criado por `tea api` com o mesmo login (para o caso "token revogado").
set -u
login=$1; p=$2; dir=$(cd "$(dirname "$0")" && pwd)
user=$(tea login list -o json | python3 -Ic "import json,sys;print(next(l['user'] for l in json.load(sys.stdin) if l['name']==sys.argv[1]))" "$login")
url=$(tea login list -o json | python3 -Ic "import json,sys;print(next(l['url'] for l in json.load(sys.stdin) if l['name']==sys.argv[1]))" "$login")
name=ec-fixture-$RANDOM; repo=$user/$name
tmp=$(mktemp -d)

# rec <operação> <argv...>: roda e grava o JSON da execução.
rec() {
  local op=$1; shift
  "$@" > "$tmp/out" 2> "$tmp/err"; local rc=$?
  python3 -I - "$dir/$p-$op.json" "$rc" "$tmp/out" "$tmp/err" "$@" <<'PY'
import json, re, sys
path, rc, out, err, *argv = sys.argv[1:]
clean = lambda t: re.sub(r'(?m)^Date: .*\r?\n', '', t)
json.dump({'argv': argv, 'exitCode': int(rc), 'stdout': clean(open(out).read()), 'stderr': clean(open(err).read())},
          open(path, 'w'), ensure_ascii=False, indent=1)
PY
}

tea api -l "$login" -X POST /user/repos -F auto_init=true -f name="$name" > /dev/null
tea api -l "$login" -X POST /user/repos -F auto_init=true -f name="$name-noissues" > /dev/null
tea api -l "$login" -X PATCH "/repos/$repo-noissues" -F has_issues=false > /dev/null

rec version tea --version
rec login-list tea login list -o json
rec settings-api tea api -l "$login" -i /settings/api
rec repo-view tea api -l "$login" -i "/repos/$repo"
rec repo-view-noissues tea api -l "$login" -i "/repos/$repo-noissues"
rec repo-view-missing tea api -l "$login" -i "/repos/$user/nao-existe"

rec label-list-empty tea api -l "$login" -i "/repos/$repo/labels?limit=50&page=1"
rec label-create tea labels create --login "$login" --repo "$repo" --name manual-tecnico --color '#5319e7' --description 'Problema do manual técnico'
rec label-create-again tea labels create --login "$login" --repo "$repo" --name manual-tecnico --color '#5319e7' --description 'Problema do manual técnico'
tea labels create --login "$login" --repo "$repo" --name 'urgência: alta' --color '#d93f0b' --description 'Urgência alta' > /dev/null
rec label-list tea api -l "$login" -i "/repos/$repo/labels?limit=50&page=1"

rec issue-create tea issues create --login "$login" --repo "$repo" --title 'Problema do manual' \
  --description=$'-começa com hífen\n\n<!-- ec-studio:manual-problema 03:7e81f050b9d2 -->' --labels 'manual-tecnico,urgência: alta'
tea issues create --login "$login" --repo "$repo" --title 'Segunda issue' --description='Outra' > /dev/null
rec issue-list tea api -l "$login" -i "/repos/$repo/issues?state=open&type=issues&limit=50&page=1"
# Anti-duplicata: as do usuário criadas nos últimos 10 minutos (o `q` depende do indexador, que no Forgejo atrasa).
since=$(date -u -d '-10 min' +%Y-%m-%dT%H:%M:%SZ)
rec issue-recent tea api -l "$login" -i "/repos/$repo/issues?state=open&type=issues&created_by=$user&since=$since&limit=50"
rec issue-list-label tea api -l "$login" -i "/repos/$repo/issues?state=all&type=issues&labels=manual-tecnico&limit=50&page=1"
rec issue-view tea api -l "$login" -i "/repos/$repo/issues/1"
rec issue-comments tea api -l "$login" -i "/repos/$repo/issues/1/comments"
rec issue-view-missing tea api -l "$login" -i "/repos/$repo/issues/999"
rec comment tea comment --login "$login" --repo "$repo" 1 'Resolvida pela change OpenSpec `x` (arquivada).'
rec comment-missing tea comment --login "$login" --repo "$repo" 999 'x'
rec issue-close tea issues close --login "$login" --repo "$repo" 1
rec issue-view-closed tea api -l "$login" -i "/repos/$repo/issues/1"
rec issue-close-missing tea issues close --login "$login" --repo "$repo" 999
rec issue-list-noissues tea api -l "$login" -i "/repos/$repo-noissues/issues?state=open&type=issues&limit=50&page=1"
rec login-missing tea api -l nao-existe -i "/repos/$repo"
XDG_CONFIG_HOME=$tmp rec no-login tea api -i "/repos/$repo"

# Token revogado: um segundo token do usuário, criado e apagado com a senha
# (o Gitea só cria token com senha). Sem EC_FORGE_PASSWORD, o caso fica de fora.
if [ -n "${EC_FORGE_PASSWORD:-}" ]; then
  tok=$(curl -sf -u "$user:$EC_FORGE_PASSWORD" -H 'Content-Type: application/json' -X POST "$url/api/v1/users/$user/tokens" \
    -d "{\"name\":\"revogar-$name\",\"scopes\":[\"all\"]}" | python3 -Ic "import json,sys;print(json.load(sys.stdin)['sha1'])")
  tea login add --name "$p-revogado" --url "$url" --token "$tok" > /dev/null
  curl -sf -u "$user:$EC_FORGE_PASSWORD" -X DELETE "$url/api/v1/users/$user/tokens/revogar-$name"
  rec token-revoked tea api -l "$p-revogado" -i "/repos/$repo"
  rec token-revoked-command tea issues list --login "$p-revogado" --repo "$repo" -o json
  tea logout "$p-revogado" > /dev/null 2>&1
else
  echo "aviso: sem EC_FORGE_PASSWORD, o caso do token revogado não foi gravado" >&2
fi

tea api -l "$login" -X DELETE "/repos/$repo" > /dev/null
tea api -l "$login" -X DELETE "/repos/$repo-noissues" > /dev/null
rm -rf "$tmp"
# Nada da máquina nas fixtures: o host do login vira `forge.example.test`
# (com e sem a porta, que o ssh_url não leva).
python3 -I - "$dir" "$p" "$url" <<'PY'
import pathlib, re, sys
d, p, url = sys.argv[1:]
bare = re.escape(url.split('://', 1)[1].split('/')[0].split(':')[0])
for f in pathlib.Path(d).glob(f'{p}-*.json'):
    f.write_text(re.sub(bare + r'(:\d+)?', 'forge.example.test', f.read_text()))
PY
echo "gravado: $p ($repo, apagado)"

# O módulo que os testes importam.
python3 -I "$dir/bundle.py"
