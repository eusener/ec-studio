---
name: ec-spec-intent
description: Cria ou atualiza o INTENT.md de uma change do OpenSpec, registrando o pedido original do usuário, objetivo, fora de escopo, critérios de sucesso e depends_on. Use antes do proposal, quando o usuário disser "intent", "INTENT.md", ou quando a skill openspec-propose pedir.
---

O INTENT.md é a âncora da change: guarda o que o usuário quer, nas palavras dele, antes de qualquer decisão de design. Os revisores goldfish (skill `ec-spec-review`) julgam a proposta contra ele, e o painel `/ec-spec` lê dele as dependências entre changes.

## Onde

`<changeRoot>/INTENT.md`, ao lado do `proposal.md`. Pegue o `changeRoot` em `openspec status --change "<nome>" --json` (respeite `--store` se houver). Se a change ainda não existe e você está dentro do fluxo `openspec-propose`, escreva o INTENT.md logo depois do `openspec new change`, antes do proposal.

## Passos

1. Recupere o pedido original do usuário, literal, da conversa. Não resuma esta parte.
2. Se faltar algo que mude escopo ou critério de aceite (o que é "pronto", o que fica de fora), pergunte ao usuário antes de escrever. Detalhes menores viram premissas declaradas.
3. Rode `openspec list --json` e veja as outras changes ativas. Se esta change só puder ser implementada depois de outra (usa algo que a outra cria, altera a mesma capability de forma dependente), ponha o nome dela em `depends_on`. Não invente dependências.
4. Escreva o arquivo no formato abaixo. Se ele já existir, atualize preservando o "Pedido original" e acrescente o novo pedido com data.

## Formato

```markdown
---
change: <nome-da-change>
created: <AAAA-MM-DD>
depends_on: []
---

# Intent: <título curto>

## Pedido original

> <as palavras do usuário, literais>

## Problema

<o que dói hoje e para quem; por que agora>

## Objetivo

<uma frase: o resultado que o usuário quer ver>

## Fora de escopo

- <o que explicitamente não será feito>

## Critérios de sucesso

- <condições observáveis que dizem que terminou>

## Premissas e restrições

- <o que foi assumido sem perguntar; limites técnicos ou de negócio>
```

`depends_on` aceita lista inline (`[a, b]`) ou uma lista YAML com `- nome`. Use o nome da change como aparece em `openspec list`.

O INTENT.md descreve intenção, não solução: nada de arquitetura, tabelas ou tarefas aqui. Isso é do proposal/design/tasks.
