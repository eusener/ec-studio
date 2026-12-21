# Tasks

## 1. Skill e script

- [x] 1.1 Copiar `qualidade.py`, testes e fixtures, com `skills/ORIGEM.md` (D1); verificar que os testes em Python passam aqui, incluindo retenção de 30, cobertura e instáveis, e o teste de interoperabilidade (D8).
- [x] 1.2 Escrever `skills/ec-studio-qualidade/SKILL.md` para o OpenCode; verificar que o texto não contém `/ec-studio:`, `ec-studio:`, `CLAUDE_` nem `~/.claude`, e que o plugin acha o script pelo link da instalação (D5).

## 2. Execução

- [x] 2.1 Portar `../ec-studio-claude/mods/ec-studio/hooks/tests/{run,state}.ts` para `src/tests-tab/`, com aprovação (D3) e execução destacada (D4); verificar config alheio, config que muda entre os toques, confirmação expirada, o 21º hash, armazenamento ilegível, outra execução em andamento, trava morta, e tempo esgotado com processos filhos (`QUALIDADE_LIMITE_S` baixo).
- [x] 2.2 Ligar as teclas `t`, `a`, `x`, `c` e a aba 6; verificar com os cenários de `studio-modal-keyboard` e do requisito "Rodar os testes".

## 3. Telas

- [x] 3.1 Desenhar Execução e Cobertura; verificar com testes de tela e dos cenários sem resultado, sem ferramenta e sem comparação.
- [x] 3.2 Desenhar Lentos e Specs; verificar com teste instável, projeto sem OpenSpec e cenário com acento.
- [x] 3.3 Fazer o detalhe no Workbench, o filtro, o Helix e a falha no prompt; verificar com os cenários correspondentes.

## 4. Fechamento

- [x] 4.1 Atualizar README e ajuda; verificar que as teclas estão no README.
- [x] 4.2 Rodar a aba de verdade em dois projetos temporários, um Vitest e um pytest, com falha e cobertura; verificar que a execução aparece depois de reiniciar o OpenCode.
- [x] 4.3 Rodar `node scripts/check-scenarios.mjs test-management-tab`; verificar que nenhum cenário fica sem teste ou passo manual.
