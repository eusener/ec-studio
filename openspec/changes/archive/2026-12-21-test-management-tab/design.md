# Design

## Context

A lógica da referência está quase toda em `skills/qualidade/scripts/qualidade.py` (1062 linhas, com testes em Python). O mod só chama o script e desenha.

## Goals / Non-Goals

**Goals:**

- Manter o script igual ao da referência, salvo as diferenças registradas em `skills/ORIGEM.md`.
- Impedir que abrir um projeto execute código dele.

**Non-Goals:**

- Reescrever o script em TypeScript.

## Decisions

### D1. Copiar o script e fixar a origem

`qualidade.py` e os seus testes são copiados sem mudança. `skills/ORIGEM.md` guarda o commit e o hash de cada arquivo copiado, e um teste falha se o hash mudar sem atualizar esse registro. Mudanças de comportamento continuam possíveis, mas explícitas.

Há duas, aprovadas pelo usuário em 2026-12-21, depois da validação com projetos reais: o filtro do `x` que serve ao Vitest 5, e `--coverage.reportOnFailure` no config detectado do Vitest. Nenhuma muda o formato gravado nem a trava.

### D2. Formato compartilhado

O script grava no mesmo formato e com a mesma trava em `qualidade/tmp/`. Por isso Claude e OpenCode abertos juntos não rodam duas execuções.

### D3. Aprovação

Os hashes aprovados ficam no `store` do plugin, por projeto, e não valem entre Claude e OpenCode: cada um pede a sua. O hash vai ao script, que confere de novo antes de rodar.

### D4. Execução separada

O script roda destacado do painel. Fechar o painel não o para. Ao reabrir, a trava diz se ainda roda.

### D5. Caminho da skill

O plugin acha o script a partir do próprio arquivo (`import.meta.url`), seguindo o link, e não pela pasta de configuração.

### D6. Quem faz o quê

O `qualidade.py` detecta, roda, encerra a árvore de processos aos 585 segundos, normaliza, calcula cobertura, lentos, instáveis e cenários, e guarda as 30 execuções. A TUI aprova, dispara, espera até 600 segundos (os 15 de folga são para o script gravar) e desenha. O script grava mesmo se o OpenCode fechar.

### D7. Hash

O script já aceita `rodar --hash <sha256>` e recusa se o config lido for outro, então D1 e D3 não se contradizem. Um config trazido por um clone com conteúdo idêntico ao aprovado roda o mesmo comando já aprovado naquele projeto, e isso é aceito. A chave é a raiz real do git; ficam os 20 hashes mais recentes.

### D8. Interoperabilidade

O contrato é o formato gravado pelo script, que é o mesmo formato nos dois lados. Um teste lê uma execução gravada pela cópia da referência com a daqui, e o contrário.

### D9. Runners sem caminho

Quando o resultado não traz o arquivo do teste, `a` avisa que não há arquivo no cursor. Pest vem antes de PHPUnit e Vitest antes de Jest: vale o primeiro marcador da ordem.

## Risks / Trade-offs

- [Suíte lenta ou presa] → Limite de 585 segundos no script e encerramento da árvore de processos.
- [Mensagens de teste com dados sensíveis em `qualidade/`] → Aviso no README, como na referência.
