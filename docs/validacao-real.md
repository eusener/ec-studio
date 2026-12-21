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

## CI no GitHub (2026-12-21)

Só leitura, no repositório público `cli/cli`, commit `c74e78b` da `trunk`, com o `gh` e o login do usuário. O painel rodou no OpenCode simulado dos testes, e um `gh` intermediário recusava qualquer comando de escrita.

| Passo | Resultado |
| --- | --- |
| Aba Git, sem abrir a sub-aba CI | `CI ✓ 13` no cabeçalho |
| Sub-aba CI | Um run por workflow, com `+43` no que rodou mais vezes no mesmo commit |
| `t`, Issue Triage | O histórico, do mais novo ao mais antigo, com o run que falhou |
| `l` no run que falhou | Os 7 jobs, com o que falhou no topo |
| `v` no job que falhou | `últimas 200 de 2839 linhas`, aberto no fim |
| `y` | O pedido no prompt, com 8 mil caracteres de log dentro de `<ci-log>`, sem enviar |
| `b`, `w` e `c` | Os artefatos com o tamanho, os workflows ligados e desligados, e o cache |
| Outro commit, com três runs que falharam sem nenhum job | `CI ✗ 3/4`, e `nenhum job neste run`, o mesmo que o `gh` diz |

Não conferido no GitHub real: rodar de novo, cancelar, disparar, baixar, ligar e desligar workflows, e apagar cache.

GitLab, Gitea e Forgejo não foram conferidos em servidor real.

## Aba Testes no OpenCode (2026-12-21)

OpenCode 2.5.1 isolado, com configuração e servidor próprios, em dois projetos temporários: um com Vitest 5.1.2 e um com pytest 9.2.0, cada um com um teste que falha.

| Passo | Vitest | pytest |
| --- | --- | --- |
| Abrir a aba | `vitest` detectado, config gravado, nada roda | `pytest` detectado, config gravado, nada roda |
| `t` | `1 passaram · 1 falharam · 1 pulados`, sem pedir confirmação | `2 passaram · 1 falharam · 0 pulados` |
| Cursor na falha | A mensagem inteira na coluna direita | Não conferido |
| `c` | Não gravada, por causa do teste que falha; corrigido, ver abaixo | `92,9% das linhas`, com as linhas sem cobertura |
| `x` | Todos pulados; corrigido, ver abaixo | Só o que falhou |
| Fechar o OpenCode durante `t` | A execução terminou e foi gravada | A execução terminou e foi gravada |
| Abrir de novo | O último resultado aparece, sem rodar nada | O último resultado aparece, sem rodar nada |
| Mudar o comando no config e `t` | Não conferido | O comando inteiro, à espera do segundo toque; nada rodou |

Os dois problemas do Vitest vinham do script da referência e foram corrigidos na cópia daqui ([ORIGEM.md](../skills/ORIGEM.md)). Conferido depois, com o script direto, no Vitest 5.1.2 e no 4.1.12: `x` roda só o que falhou, e `c` grava `80%` mesmo com a falha.

Pest, PHPUnit, Jest, `go test` e `claude plugin test` não foram rodados de verdade aqui: os testes usam saídas gravadas deles.

## Sub-aba Segurança no GitHub real (2026-12-21)

Repositório `eusener/ec-studio`, público, indicado pelo dono, só com leituras (`gh api` GET). OpenCode 2.5.1 isolado, no Workbench.

| Tipo | Resposta do GitHub | Na sub-aba |
| --- | --- | --- |
| Dependabot | Nenhum alerta, aberto ou corrigido | Nada, e nenhuma falha |
| Code scanning | 404, sem análise | `o code scanning não está configurado: nenhuma análise (HTTP 404)` |
| Secret scanning | 404, desligado | `secret scanning: desligado neste repositório (HTTP 404)` |

O resumo no rótulo foi `?`, e não `✓`, porque dois tipos não puderam ser lidos. As três leituras levaram cerca de meio segundo cada uma.

**Não conferido no GitHub real:** a lista, os grupos e o detalhe com alertas de verdade, e qualquer alerta de segredo com os locais dele. O repositório não tem nenhum. A garantia de que o valor de um segredo não chega ao painel fica nos testes, com respostas gravadas e escritas à mão.
