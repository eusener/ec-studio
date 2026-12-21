# Design

## Context

A referência tem `hooks/security/` (cerca de 1100 linhas) e `agents/security.md`. O campo `alerts` já é lido desde a change `openspec-panel-parity`.

## Goals / Non-Goals

**Goals:**

- Impedir por construção que um segredo entre no plugin.
- Isolar a falha de um tipo de alerta.

**Non-Goals:**

- Avisos por toast.

## Decisions

### D1. Segredo filtrado no `gh`

As leituras de secret scanning passam `--jq` com uma lista fechada de campos, sem `secret`. Assim o valor nem chega ao processo do plugin. Um teste confere o argv, e outro põe um valor falso na resposta e procura por ele no estado, na tela e no prompt.

### D2. Erros sem o texto do `gh`

A saída de erro só é usada para classificar a causa; nunca é mostrada nem gravada.

### D3. Agente só leitura

`agents/ec-studio-security.md` e o registro na parte servidor permitem ler, buscar por nome e por conteúdo, e negam o resto. O texto é o da referência com os nomes de ferramenta do OpenCode, e um teste compara as duas declarações.

### D4. Leitura rara

Primeira abertura da aba Git, abertura da sub-aba com mais de 5 minutos, e `r`.

### D5. Fixtures

São as da referência: as gravadas por `record-security-github.sh`, que já aplica a lista de campos ao gravar, e as `sintetico-*` para limite, SSO, sem permissão, desligado, sem Advanced Security e locais. As de mais de 1000 alertas são geradas no teste.

### D6. Campos e causas

Toda leitura de segredo, da lista e dos locais, usa `--jq`: `SECURITY_JQ` e `LOCATIONS_JQ` da referência; os locais trazem só tipo, caminho, linha e commit. As causas são testadas nesta ordem, como em `securityCauseOf` da referência: 429, ou 403 com `rate limit`; 403 com `SAML` ou `SSO`; `disabled`; no code scanning, 404 com `no analysis found` e 403 com `Advanced Security`; outro 403, ou 404 com `Not Found`, é falta de permissão; tempo esgotado; o resto vira `o gh falhou (HTTP n)`. Se o GitHub mudar um texto, um 403 cai em falta de permissão. Limite de 60 segundos por tipo.

### D7. Locais no pedido

Só os 20 primeiros alertas do grupo são lidos, 5 por vez, e uma página de 20 locais cada. Enquanto lê, a linha mostra `lendo locais…` e outro `n` não faz nada.

### D8. Resumo e detalhe

Alertas desatualizados contam no resumo, com `· ?`. Durante uma releitura fica o resumo anterior. No detalhe, textos longos quebram na largura e rolam com o cursor.

### D9. Limite do agente

"Parte servidor" é o `src/index.ts`, que registra o agente na configuração do OpenCode. As permissões negam tudo e liberam só `read`, `glob` e `grep`; isso cobre rede, subagentes e MCP. Não repetir um segredo que ele mesmo leia no código é instrução, não garantia: o critério de sucesso fala do painel.

## Risks / Trade-offs

- [Repositório sem Advanced Security] → Causa própria por tipo, sem afetar os outros.
- [Texto do alerta tenta dar ordens ao agente] → Bloco marcado, marcas neutralizadas e agente sem escrita.
