# Validação contra serviços reais

O que foi conferido num servidor de verdade, e não com respostas gravadas.

## Issues no GitHub (2026-12-21)

Repositório `eusener/ec-studio`, com o `gh` e o login do usuário, a partir de um projeto temporário já apagado. O painel rodou no OpenCode simulado dos testes; os comandos foram ao GitHub real. A issue de teste é a [#1](https://github.com/eusener/ec-studio/issues/1), que ficou fechada.

| Passo | Resultado |
| --- | --- |
| Listar sem nenhuma issue aberta | `nenhuma issue aberta no eusener/ec-studio` |
| `a` numa change, Enter, `a` | #1 criada com o texto do INTENT.md, uma vez só, e `issues: [1]` gravado nele |
| Listar com a issue | `#1 [teste ec-studio] validação da sub-aba Issues` |
| `c`, Enter, `c` | Comentário publicado, uma vez só |
| Arquivar a change com o painel recolhido | Aviso `#1 pronta para fechar · Issues`, e a issue continuou aberta |
| Clique no aviso, `x`, `x` | Comentário com o nome da change, issue fechada e lista vazia |

Não conferido no GitHub real: tempo esgotado na criação, mais de 1000 issues, falta de permissão, `n`, `o`, e os rótulos.

GitLab, Gitea e Forgejo não foram conferidos em servidor real.
