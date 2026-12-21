# Design

## Context

A referência tem `skills/manual-tecnico/` (`manual.py`, 1159 linhas, com testes), `hooks/project/` e `hooks/issues/{manual-problems,problems,draft}`. A parte do manual das issues é a mais delicada: grava em lote num serviço externo com limite de requisições.

## Goals / Non-Goals

**Goals:**

- Manter o formato do manual igual nos dois agentes.
- Nunca criar a mesma issue duas vezes.

**Non-Goals:**

- Rodar a atualização dos módulos dentro do painel.

## Decisions

### D1. Copiar o script com origem fixada

Igual ao D1 da change `test-management-tab`: `manual.py`, templates e testes copiados, com hash em `skills/ORIGEM.md`. Todos os requisitos de `tech-manual` sobre o script (`config.json`, saída 3, valores conferidos, `alteracoes: null`, segredo omitido, tema neutro, raiz em subpasta) já existem na versão 0.12.0 e têm teste lá; aqui são contrato, não trabalho novo.

### D2. Atualização com subagentes do OpenCode

A referência pede um agente por módulo. O texto da skill passa a usar os subagentes do OpenCode, em paralelo, e a fazer um módulo por vez se a ferramenta de subagente não estiver disponível na sessão. O restante do fluxo não muda.

### D3. Pedidos como texto

Os pedidos usam `use a skill ec-studio-manual-tecnico: <modo>`, porque skills do OpenCode não são comandos de barra garantidos.

### D4. Marca de identidade

A marca é `<!-- ec-studio:manual-problema <NN>:<12 hex> -->`, na última linha do corpo. Os 12 dígitos são o começo do FNV-1a de 64 bits do texto do problema em UTF-8, depois de NFC e espaços reduzidos a um; a segunda ocorrência do mesmo texto no módulo acrescenta `\n#2` antes do cálculo. Um teste compara os identificadores com os da função `problemId` da referência. Issues criadas pelo Claude são reconhecidas aqui, e não se duplicam.

### D5. Lote

O lote roda em memória, com ritmo, espera e releitura portados da referência. Um reinício o interrompe, e retomar começa pela conferência das ligações.

### D6. Prazos

30 segundos para ler o manual e para cada chamada ao provedor; 120 para o índice. No lote: 2 segundos entre issues, até 3 esperas de 60 segundos no limite do provedor. O nome do provedor no texto acompanha o repositório. A "busca do título" é a conferência de "Falha ambígua não duplica".

### D7. Achar o script

A skill manda usar o caminho da pasta da própria skill, que o OpenCode 2.5.1 informa ao carregá-la (`Base directory for this skill:`, lido no binário). O painel usa o caminho a partir do plugin.

### D8. Formato antigo

A igualdade com o script original é provada pelos testes copiados (`tests/fixtures/original` e `fixtures/core`), não por um manual de fora.

### D9. Estado do git num lugar só

Esta change retira do Resumo e da linha de status o que repetir o git. O resumo da sidebar mostra a branch, porque fica fora do painel: é uma diferença aceita em relação à referência.

## Risks / Trade-offs

- [Lote cria issues demais] → Dois toques com a contagem no rótulo, parada no primeiro erro.
- [Atualizar o manual custa caro] → O rótulo mostra tempo e tokens estimados, e nada é enviado sozinho.
