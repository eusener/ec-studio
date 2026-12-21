# Tasks

## 1. Leitura

- [x] 1.1 Portar a parte de CI dos provedores com as fixtures; verificar argv e resultado por provedor, incluindo a tabela de disponibilidade (D7) com o que falta no Forgejo e no GitLab.
- [x] 1.2 Implementar o commit lido, a ordem e o relógio (D2); verificar com HEAD não enviado, HEAD solto, sem upstream e sub-aba escondida.
- [x] 1.3 Desenhar lista, detalhe e log, com resumo no cabeçalho e na sidebar; verificar com testes de tela em 46 e 100 colunas no painel, em 160 no Workbench com as duas colunas (a partir de 100), e do log acima de 16 MiB.

## 2. Ações

- [x] 2.1 Pôr o log no prompt (D5); verificar com marca `ci-log` dentro do log, sequência de controle e rascunho existente, que só sai no segundo toque.
- [x] 2.2 Fazer rodar de novo e cancelar; verificar com run terminado, rodando e sem falha.
- [x] 2.3 Portar os inputs e o disparo; verificar com `choice`, `boolean`, bloco ilegível e arquivo local diferente do upstream.
- [x] 2.4 Fazer histórico, artefatos, workflows e cache; verificar pasta existente, acima de 500 MB, nome malicioso, subgrupo do GitLab, e que o GitLab não oferece ligar workflows e só limpa o cache inteiro.
- [x] 2.5 Fazer o acompanhamento; verificar com o fim do run, três erros seguidos, o sexto run e as 6 horas, com relógio simulado.
- [x] 2.6 Testar "Sem segredos no painel": nenhum comando montado pelo painel cita `secret` ou `variable`, salvo o campo `variables` da pipeline criada num disparo do GitLab, só com as variáveis digitadas; verificar com o argv de todas as ações nos três provedores.

## 3. Fechamento

- [x] 3.1 Atualizar README e ajuda, com a tabela do que falta em cada provedor; verificar que as teclas da sub-aba estão no README.
- [x] 3.2 Validar leitura, log e pedido ao agente num repositório real do GitHub; rodar de novo, cancelar e disparar só com autorização do usuário.
- [x] 3.3 Rodar `node scripts/check-scenarios.mjs ci-runs-tab`; verificar que nenhum cenário fica sem teste ou passo manual.
