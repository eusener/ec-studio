# Tasks

## 1. Leitura e grupos

- [x] 1.1 Portar leitura, grupos, ordem e filtro com as fixtures; verificar com os cenários de grupo, severidade e mais de 1000 alertas.
- [x] 1.2 Aplicar D1 e D2; verificar com os dois testes de segredo (a resposta falsa traz o valor também nos locais e no erro, e o teste o procura no estado, na tela, no prompt e em tudo o que o plugin gravou) e um teste por causa de falha.
- [x] 1.3 Ligar os alertas às changes ativas e arquivadas; verificar com change ativa, arquivada e duas changes.

## 2. Tela e pedido

- [x] 2.1 Desenhar a sub-aba, o detalhe e o Workbench, com resumo no rótulo e na sidebar; verificar com testes de tela em 46 e 100 colunas, sequência de escape na descrição, `t`, `r` durante a leitura, releitura de 5 minutos e provedor que não é o GitHub.
- [x] 2.2 Pôr no prompt o pedido de correção; verificar com mais de 20 alertas, marca no texto, rascunho, change já existente, `n` repetido durante a leitura e falha ao ler os locais.
- [x] 2.3 Criar o agente (D3); verificar com um teste automático das permissões declaradas e com um passo do roteiro manual, no OpenCode, que pede cada ação proibida e confirma que ele não edita, não roda comando, não acessa a rede e não chama MCP nem subagente.

## 3. Fechamento

- [x] 3.1 Atualizar README e ajuda; verificar que as teclas da sub-aba estão no README.
- [x] 3.2 Validar a leitura num repositório real do GitHub indicado pelo usuário (`eusener/ec-studio`), que não tem alertas; verificar a resposta de cada tipo na tela e registrar em `docs/validacao-real.md` que a lista e o detalhe com alertas reais, e os alertas de segredo, não foram conferidos: a garantia fica nos testes de 1.1 e 1.2.
- [x] 3.3 Rodar `node scripts/check-scenarios.mjs security-alerts-tab`; verificar que nenhum cenário fica sem teste ou passo manual.
