#!/usr/bin/env bash
# Grava as saídas reais do `glab` (change git-providers, tarefa 1.1) contra um
# projeto de teste do GitLab, com os argv que o painel usa. Cada fixture é
# `gitlab-<operação>.json` = { argv, exitCode, stdout, stderr }, o formato que
# `$.process.run` devolve ao painel.
#
# Uso: record-gitlab.sh <host>/<caminho-do-projeto>     ex.: gitlab.com/pessoa/teste
#
# Cria rótulos e issues no projeto, grava, e apaga o que criou. Desliga as
# issues do projeto por um instante (o caso "issues desativadas") e religa.
# O usuário, o caminho e o id do projeto viram `pessoa`, `pessoa/teste` e 1.
set -u
R=$1; host=${R%%/*}; path=${R#*/}; dir=$(cd "$(dirname "$0")" && pwd)
enc=$(python3 -Ic "import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=''))" "$path")
user=$(glab api --hostname "$host" user | python3 -Ic "import json,sys;print(json.load(sys.stdin)['username'])")
tmp=$(mktemp -d)

rec() {
  local op=$1; shift
  "$@" > "$tmp/out" 2> "$tmp/err" < /dev/null; local rc=$?
  python3 -I - "$dir/gitlab-$op.json" "$rc" "$tmp/out" "$tmp/err" "$@" <<'PY'
import json, re, sys
path, rc, out, err, *argv = sys.argv[1:]
clean = lambda t: re.sub(r'(?mi)^(date|x-request-id|x-runtime|cf-ray|set-cookie|x-gitlab-meta|etag|gitlab-lb|gitlab-sv|report-to|nel|ratelimit-reset|ratelimit-resettime|x-ratelimit-reset).*\r?\n', '', t)
json.dump({'argv': argv, 'exitCode': int(rc), 'stdout': clean(open(out).read()), 'stderr': clean(open(err).read())},
          open(path, 'w'), ensure_ascii=False, indent=1)
PY
}
iid() { python3 -Ic "import re,sys;m=re.search(r'/(?:issues|work_items)/(\d+)',sys.stdin.read());print(m.group(1) if m else '')"; }

rec version glab --version
rec auth-status glab auth status --hostname "$host"
rec repo-view glab repo view -R "$R" -F json
rec repo-view-missing glab repo view -R "$host/$user/nao-existe-ec" -F json
rec label-list-empty glab label list -R "$R" -F json --per-page 100
rec label-create glab label create -R "$R" --name manual-tecnico --color '#5319e7' --description 'Problema do manual técnico'
rec label-create-again glab label create -R "$R" --name manual-tecnico --color '#5319e7' --description 'Problema do manual técnico'
glab label create -R "$R" --name 'urgência: alta' --color '#d93f0b' --description 'Urgência alta' > /dev/null
rec label-list glab label list -R "$R" -F json --per-page 100

rec issue-create glab issue create -R "$R" --title 'Problema do manual' \
  --description=$'-começa com hífen\n\n<!-- ec-studio:manual-problema 03:7e81f050b9d2 -->' --label 'manual-tecnico,urgência: alta' --yes
one=$(python3 -Ic "import json,sys;print(json.load(open(sys.argv[1]))['stdout'])" "$dir/gitlab-issue-create.json" | iid)
[ -n "$one" ] || { echo "erro: número da issue criada não lido; apague à mão as issues de teste" >&2; exit 1; }
two=$(glab issue create -R "$R" --title 'Segunda issue' --description='Outra' --yes 2>/dev/null | iid)
rec issue-list glab issue list -R "$R" -O json --order created_at --sort desc --per-page 100 --page 1
rec issue-list-label glab issue list -R "$R" -O json --label manual-tecnico --all --per-page 100 --page 1
rec issue-recent glab issue list -R "$R" -O json --author "$user" --created-after -10m --per-page 50
rec issue-view glab issue view "$one" -R "$R" -F json --comments
rec issue-view-missing glab issue view 999999 -R "$R" -F json
rec issue-note glab issue note "$one" -R "$R" -m 'Resolvida pela change OpenSpec `x` (arquivada).'
rec issue-note-missing glab issue note 999999 -R "$R" -m x
rec issue-view-comments glab issue view "$one" -R "$R" -F json --comments
rec issue-close glab issue close "$one" -R "$R"
rec issue-view-closed glab issue view "$one" -R "$R" -F json
rec issue-close-missing glab issue close 999999 -R "$R"
rec api-issues glab api --hostname "$host" -i "projects/$enc/issues?state=opened&order_by=created_at&sort=desc&per_page=100&page=1"
rec api-missing glab api --hostname "$host" -i "projects/$enc/issues/999999"

glab api --hostname "$host" -X PUT "projects/$enc" -f issues_access_level=disabled > /dev/null
rec repo-view-noissues glab repo view -R "$R" -F json
rec issue-list-noissues glab issue list -R "$R" -O json --per-page 100 --page 1
glab api --hostname "$host" -X PUT "projects/$enc" -f issues_access_level=enabled > /dev/null

rec no-login-host glab issue list -R "gitlab.example.test/grupo/projeto" -O json
GLAB_CONFIG_DIR=$tmp/cfg rec no-login-config glab issue list -R "$R" -O json

for n in $one $two; do glab api --hostname "$host" -X DELETE "projects/$enc/issues/$n" > /dev/null; done
for l in manual-tecnico 'urgência: alta'; do
  glab api --hostname "$host" -X DELETE "projects/$enc/labels/$(python3 -Ic "import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe=''))" "$l")" > /dev/null
done
rm -rf "$tmp"

# Nada da pessoa nas fixtures: usuário, caminho, id e nome do projeto trocados.
pid=$(glab api --hostname "$host" "projects/$enc" | python3 -Ic "import json,sys;print(json.load(sys.stdin)['id'])")
uid=$(glab api --hostname "$host" user | python3 -Ic "import json,sys;d=json.load(sys.stdin);print(d['id']);print(d['name'])")
python3 -I - "$dir" "$user" "$path" "$pid" "$uid" <<'PY'
import pathlib, re, sys
d, user, path, pid, uid = sys.argv[1:]
uid, name = uid.split('\n', 1)
for f in pathlib.Path(d).glob('gitlab-*.json'):
    t = f.read_text()
    t = t.replace(path, 'pessoa/teste').replace(path.replace('/', '%2F'), 'pessoa%2Fteste')
    t = re.sub(rf'\b{re.escape(user)}\b', 'pessoa', t)
    if name.strip():
        t = t.replace(name.strip(), 'Pessoa de Teste')
    t = re.sub(rf'\b{pid}\b', '1', t)
    t = re.sub(rf'\b{uid}\b', '2', t)
    t = re.sub(r'https://secure\.gravatar\.com/avatar/[0-9a-f]+[^"\\]*', 'https://gravatar.example.test/avatar', t)
    t = re.sub(r'https://gitlab\.com/uploads/-/system/user/avatar/\d+/[^"\\]*', 'https://gravatar.example.test/avatar', t)
    f.write_text(t)
PY
python3 -I "$dir/scrub-gitlab.py" "$dir"
echo "gravado: gitlab ($R; issues $one e $two apagadas)"

# O módulo que os testes importam.
python3 -I "$dir/bundle.py"
