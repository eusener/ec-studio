# Tasks

## 1. Scripts

- [x] 1.1 Escrever `check-docs.ts` e ligá-lo ao `npm run check`; verificar com uma tecla sem documentação e um atalho inexistente no README.
- [x] 1.2 Escrever `release.sh` e portar `forge-release.sh`; verificar com remoto local e CLIs simulados: teste falhando, fora do `main`, árvore suja, base desatualizada, tag existente, envio que falha e é retomado, commits depois da tag pendente, sem rede, `--dry-run`, sem terminal e sem `--yes`, sem CLI e release existente.
- [x] 1.3 Escrever `update.sh`; verificar com remoto local: versão nova com skill nova, mudanças locais, histórico divergente, sem rede e sem upstream.
- [x] 1.4 Documentar publicação e atualização no README; verificar rodando os comandos documentados no ambiente de teste.

## 2. Paridade

- [x] 2.1 Escrever `check-parity.ts` e `docs/diferencas.md` (D5); verificar com uma tecla ausente, uma linha sem motivo e uma fonte vazia, que devem falhar.
- [x] 2.2 Corrigir ou registrar cada diferença; verificar que o script termina sem pendências.

## 3. Manual do projeto

- [x] 3.1 Mostrar ao usuário a estimativa e, com a confirmação, criar `manual_tecnico/` com a skill; verificar que a validação passa e que `manual.py status` não lista módulo desatualizado.
- [x] 3.2 Rodar `manual.py status`, atualizar o que estiver desatualizado, mostrar o `--dry-run`, pedir autorização e publicar a primeira release com `release.sh`; verificar a tag, a página e o `update.sh` numa cópia limpa do repositório.
- [x] 3.3 Rodar `node scripts/check-scenarios.mjs release-and-own-manual`; verificar que nenhum cenário fica sem teste ou passo manual.
