#!/usr/bin/env python3
"""Tira das fixtures do GitLab o que é da conta que as gravou (change git-providers).

O record-gitlab.sh já troca usuário, caminho, nome e os ids do projeto e da
pessoa. Este passo, que ele chama depois, cobre o resto:

- todo campo com `token` no nome vira `redigido` (o `runners_token` do
  projeto vem no `glab repo view`);
- todo id de 5 ou mais dígitos (namespace, issue, rótulo, nota, e o `#note_` de uma URL) vira um número
  pequeno, o mesmo número para o mesmo id em todas as fixtures.

    python3 -I scrub-gitlab.py [pasta]
    python3 -I scrub-gitlab.py --check [pasta]   # sai com 1 se sobrou um token (em qualquer fixture) ou um id longo do GitLab
"""
import pathlib
import re
import sys

args = [one for one in sys.argv[1:] if one != '--check']
d = pathlib.Path(args[0] if args else pathlib.Path(__file__).resolve().parent)
files = sorted(d.glob('gitlab-*.json'))
ids: dict[str, str] = {}
ID = re.compile(r'(\\?"(?:id|[a-z_]+_id)\\?":\s*|#note_)(\d{5,})')
TOKEN = re.compile(r'(\\?"[a-z_]*token[a-z_]*\\?":\s*\\?")([^"\\]+)')


def small(hit: re.Match) -> str:
    return hit.group(1) + ids.setdefault(hit.group(2), str(100 + len(ids)))


if '--check' in sys.argv:
    left = {f.name for f in d.glob('*.json') if any(hit.group(2) != 'redigido' for hit in TOKEN.finditer(f.read_text()))}
    left |= {f.name for f in files if ID.search(f.read_text())}
    if left:
        print('scrub-gitlab: falta limpar ' + ', '.join(sorted(left)))
    sys.exit(1 if left else 0)

for f in files:
    text = f.read_text()
    text = TOKEN.sub(lambda hit: hit.group(1) + 'redigido', text)
    text = ID.sub(small, text)
    f.write_text(text)
print(f'scrub-gitlab: {len(files)} fixtures, {len(ids)} ids trocados')
