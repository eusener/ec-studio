#!/usr/bin/env bash
# Grava as saídas reais do `gh api` para a sub-aba Segurança (change
# security-alerts, tarefa 1.1). Cada fixture é `github-security-<op>.json` =
# { argv, exitCode, stdout, stderr }, o formato de `$.process.run`.
#
# Uso: record-security-github.sh <dono>/<repo>
#
# Só lê. As projeções `--jq` são as de src/forge/github-security.ts (D2 e D3 do
# design): o teste confere que o argv gravado é o que o painel roda. A do
# secret scanning nunca pede o campo do valor do segredo. O dono e o
# repositório viram `pessoa/teste`.
set -u
R=$1; dir=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)

rec() {
  local op=$1; shift
  (cd "$tmp" && "$@") > "$tmp/out" 2> "$tmp/err" < /dev/null; local rc=$?
  python3 -I - "$dir/github-security-$op.json" "$rc" "$tmp/out" "$tmp/err" "$R" "$@" <<'PY'
import json, sys
path, rc, out, err, repo, *argv = sys.argv[1:]
swap = lambda text: text.replace(repo, 'pessoa/teste')
json.dump({'argv': [swap(a) for a in argv], 'exitCode': int(rc), 'stdout': swap(open(out, errors='replace').read()), 'stderr': swap(open(err, errors='replace').read())},
          open(path, 'w'), ensure_ascii=False, indent=1)
PY
}

DEPENDABOT='.[] | {number, html_url, severity: .security_advisory.severity, ecosystem: .dependency.package.ecosystem, package: .dependency.package.name, manifest: .dependency.manifest_path, scope: .dependency.scope, ghsa: .security_advisory.ghsa_id, cve: .security_advisory.cve_id, cvss: .security_advisory.cvss.score, range: .security_vulnerability.vulnerable_version_range, patched: .security_vulnerability.first_patched_version.identifier, summary: .security_advisory.summary, description: .security_advisory.description}'
CODE='.[] | {number, html_url, rule: .rule.id, rule_name: .rule.name, rule_description: .rule.description, security_severity: .rule.security_severity_level, tool: .tool.name, path: .most_recent_instance.location.path, line: .most_recent_instance.location.start_line, message: .most_recent_instance.message.text}'
SECRET='.[] | {number, html_url, secret_type, secret_type_display_name, validity, push_protection_bypassed, created_at}'
H=(-H 'Accept: application/vnd.github+json')

rec dependabot gh api --paginate "${H[@]}" "repos/$R/dependabot/alerts?state=open&per_page=100" --jq "$DEPENDABOT"
# The open list may be empty: the fixed ones give the shape of a real alert.
rec dependabot-fixed gh api --paginate "${H[@]}" "repos/$R/dependabot/alerts?state=fixed&per_page=100" --jq "$DEPENDABOT"
rec code-scanning gh api --paginate "${H[@]}" "repos/$R/code-scanning/alerts?state=open&per_page=100" --jq "$CODE"
rec secret-scanning gh api --paginate "${H[@]}" "repos/$R/secret-scanning/alerts?state=open&per_page=100" --jq "$SECRET"
rm -rf "$tmp"
