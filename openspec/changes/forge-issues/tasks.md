# Tasks

## 1. Provedores

- [x] 1.1 Copiar as fixtures e escrever o CLI simulado que confere o argv (D2); verificar que um comando não previsto falha o teste.
- [x] 1.2 Portar `forge/` (D1) e a escolha de provedor e remoto; verificar com os cenários de provedor, host desconhecido, remoto escolhido removido, `t` e `p`, e `tea` sem `api`.
- [x] 1.3 Implementar os estados sem CLI, sem login, sem permissão e tempo esgotado; verificar um teste por causa e provedor.

## 2. Lista e vínculos

- [x] 2.1 Desenhar a sub-aba com grupos, filtro, corte em 1000 e atualização; verificar com testes de tela em 46 e 100 colunas, dos cenários de urgência, do corte com 1001 issues nos três provedores e de `l` levando à change.
- [x] 2.2 Mostrar vínculos nas outras sub-abas e o aviso de duplicado; verificar com duas changes citando a mesma issue.
- [x] 2.3 Pôr no prompt o pedido de nova change (D3); verificar com corpo acima de 8000 caracteres, marca no texto e rascunho existente.

## 3. Escrita

- [x] 3.1 Fazer o campo, os limites e a publicação da issue nova, com a proteção contra duplicata; verificar com tempo esgotado antes e depois de a issue existir.
- [x] 3.2 Fazer a issue a partir da change e gravar o número no INTENT.md; verificar lista inline, lista YAML, forma desconhecida e arquivo em edição (o rascunho aberto que a sub-aba Docs guarda no estado da aba Specs).
- [x] 3.3 Fazer comentar, abrir e fechar, com falha parcial; verificar comentário feito e fechamento recusado.
- [x] 3.4 Fazer o aviso de issues prontas (D4); verificar com a aba Specs escondida.

## 4. Fluxo e documentação

- [x] 4.1 Incluir a issue ligada na skill `ec-studio-review`; verificar com uma change de teste com `issues`.
- [x] 4.2 Atualizar README e ajuda, com a nota sobre GitLab e Gitea; verificar que as teclas da sub-aba estão no README.
- [x] 4.3 Validar num repositório do GitHub indicado pelo usuário: listar, criar, comentar, e fechar pelo aviso depois de arquivar uma change de teste com `issues`, num projeto temporário, com o título `[teste ec-studio]`, deixando a issue fechada; registrar o resultado em `docs/validacao-real.md`.
- [x] 4.4 Rodar `node scripts/check-scenarios.mjs forge-issues`; verificar que nenhum cenário fica sem teste ou passo manual.
