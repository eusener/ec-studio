# Design

## Context

A referência publica por marketplace do Claude Code. O OpenCode carrega este plugin por link para o repositório, então atualizar é avançar o repositório e religar.

## Goals / Non-Goals

**Goals:**

- Falhar antes de mudar qualquer coisa.
- Testar os scripts sem rede.

**Non-Goals:**

- Integração contínua no GitHub para este repositório.

## Decisions

### D1. Conferir, depois mudar

`release.sh` roda todas as conferências, em paralelo onde são independentes, e só então muda o `package.json`. O envio usa `git push --atomic` com o branch e a tag. Se falhar, commit e tag ficam na máquina, e rodar de novo retoma: HEAD com a tag da versão do `package.json`, ausente no `origin`, é o sinal de publicação pendente.

### D2. Página de release reaproveitada

`forge-release.sh` é portado da referência, com os seus testes de CLI simulado. A regra de provedor é a da capability `github-issues`, criada pela change `forge-issues`.

### D3. Atualização por avanço simples

`update.sh` usa `git pull --ff-only` e o `scripts/install.sh` da change `native-panel-foundation`. Nunca descarta nem guarda mudanças locais.

### D4. Manual gerado pela própria skill

O manual é criado com a skill desta versão, o que também a testa num projeto real. Módulos: núcleo e painel, Arquivos e Diffs, Git, Specs, Issues, CI, Segurança, Testes, Projeto e Manual, skills e agentes, distribuição.

### D5. Paridade conferida

`scripts/check-parity.ts` lê os mapas de teclas e os nomes dos requisitos da referência, só leitura, e lista o que falta aqui. Fontes na referência: `CHORDS`, `COMMON_KEYS` e `TAB_KEYS` de `mods/ec-studio/hooks/tabs.ts`, e as linhas `### Requirement:` de `openspec/specs/*/spec.md`. Aqui: `src/tabs.ts` e `openspec/specs/`. Roda sob demanda, fora do `npm run check`, porque precisa do repositório vizinho; o caminho vem do primeiro argumento (padrão `../ec-studio-claude`), e a ausência dele é erro com essa explicação. As diferenças aceitas ficam em `docs/diferencas.md`, numa tabela `| tipo | nome | motivo |`, com tipo `tecla` (`aba:tecla`) ou `requisito` (`capability/nome`); uma linha sem motivo não conta. O script mostra quantas teclas e requisitos leu de cada fonte e sai com erro se alguma vier vazia.

## Risks / Trade-offs

- [Publicar por engano] → Só no `main`, com a árvore limpa, e sem rodar em nenhuma tarefa sem autorização.
- [O manual custa tempo e tokens] → O usuário confirma a estimativa antes.
