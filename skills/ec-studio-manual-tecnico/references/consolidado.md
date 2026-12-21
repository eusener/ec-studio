# Como revisar `manual_tecnico/dados/consolidado.html`

O consolidado é o único texto do índice escrito à mão: a síntese transversal que nenhum resumo de módulo isolado dá. Ele envelhece a cada atualização. Por isso a revisão faz parte do modo `atualizar` da skill.

## Fontes

- `manual_tecnico/dados/resumos/*.txt`: problemas atuais (PROBLEMAS) e corrigidos (CORRIGIDOS) de cada módulo.
- Para ter a lista de críticos à mão, rode:

```bash
grep -H '^- Crítica' manual_tecnico/dados/resumos/*.txt
```

## Seções e critérios

| Seção (id) | O que manter |
|---|---|
| parágrafo inicial | Tese geral. Mude só se o quadro mudar de fato, por exemplo se uma área deixar de concentrar os críticos. |
| `acertos-gerais` | Padrões bons que se repetem entre módulos. Acrescente um quando aparecer em 2 ou mais módulos. |
| `erros-gerais` | Tabela de padrões ruins recorrentes. Atualize a coluna "Onde aparece" com os números dos módulos que ainda têm o padrão. Remova a linha quando nenhum módulo o tiver mais. |
| `imediato` | Lista numerada dos críticos **distintos**. O mesmo problema citado em vários módulos (por exemplo, a mesma rota sem permissão nos módulos 01 e 04) vira um item só, com os módulos entre parênteses. A sub-aba Manual do ec-studio e o `painel --json` já agrupam os críticos assim. Atualize o número no título e no texto. |
| `plano` | Tabela de urgência e prazo. Ajuste o foco de cada faixa conforme o que restou. |
| recomendação estrutural (callout `why`) | Mude só se a causa raiz dominante mudar. |

## Cuidados

- Mantenha os ids das seções. O TOC do índice aponta para eles.
- Não copie a tabela completa de problemas para cá: o script a gera.
- Use as mesmas classes CSS do restante (`callout`, `sev`, `table-wrap`, `ok-list`).
- Escreva em pt-BR, com acentos.
