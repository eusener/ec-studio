# agent-requests Specification

## Purpose

Define como as ações do ec-studio levam um pedido ao agente do OpenCode: quando o texto só é posto no prompt, para a pessoa revisar, e quando é enviado direto.

## Requirements

### Requirement: Pedidos postos no prompt
As ações que levam ao agente um arquivo, um diff, um conflito ou texto escrito por terceiros (log de CI, issue, alerta) SHALL pôr o pedido no prompt da sessão, sem enviar, e devolver o foco ao prompt. Pedidos curtos entram na posição do cursor, separados por um espaço, e mantêm o texto que já estava lá. Todo pedido ou referência termina com um espaço. O pedido de conflito é curto. Pedidos com um bloco de texto de terceiros substituem o conteúdo do prompt e, com texto lá, MUST pedir dois toques.

#### Scenario: Prompt vazio
- **WHEN** o prompt está vazio e a pessoa tecla `y` no diff de `src/a.ts`
- **THEN** o prompt recebe `Revise o diff de @src/a.ts `, nada é enviado, e o foco está no prompt

#### Scenario: Diff com texto no prompt
- **WHEN** o prompt contém `depois do teste,` e a pessoa tecla `y` no diff de `src/a.ts`
- **THEN** o prompt passa a `depois do teste, Revise o diff de @src/a.ts `, sem pedir confirmação

#### Scenario: Bloco de terceiros com texto no prompt
- **WHEN** uma ação vai pôr um bloco de terceiros e o prompt já tem texto, ou não pode ser lido
- **THEN** o primeiro toque mostra `substituir rascunho? <tecla> de novo`, e só o segundo substitui

#### Scenario: Referência com texto no prompt
- **WHEN** o prompt contém `explique` e a pessoa tecla `@` em `src/git.ts`
- **THEN** o prompt passa a `explique @src/git.ts `

### Requirement: Pedidos enviados direto
As ações da change (`executar`, `revisar`, `reconciliar`, `arquivar` e a nova change digitada no campo) SHALL enviar o pedido à sessão atual, como pedido da pessoa. Sem sessão aberta, o ec-studio cria uma, envia o pedido nela e a mostra.

#### Scenario: Executar na tela inicial
- **WHEN** a pessoa executa uma change pelo Workbench aberto da tela inicial
- **THEN** uma sessão nova abre com o pedido enviado

### Requirement: Prompt fora de alcance
Quando o ec-studio não consegue escrever no prompt, SHALL mostrar o pedido inteiro numa janela, para a pessoa copiar, e dizer que ele não foi enviado. Ele MUST NOT enviar o pedido no lugar de escrevê-lo.

#### Scenario: Escrita recusada
- **WHEN** a pessoa tecla `y` num diff e o OpenCode não aceita a escrita no prompt
- **THEN** uma janela mostra o pedido para copiar, e nenhuma mensagem é enviada
