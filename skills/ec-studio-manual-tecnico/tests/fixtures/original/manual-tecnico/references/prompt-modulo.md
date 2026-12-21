# Prompt do subagente por módulo

Use `python3 .claude/skills/manual-tecnico/scripts/manual.py prompt <NN>`: o script preenche os campos `{{...}}` a partir de `manual_tecnico/dados/modulos.json` e lista os arquivos alterados desde a última análise. Passe a saída **inteira** como `prompt` de um subagente `general-purpose`.

O texto abaixo do marcador é o modelo. Para mudar o comportamento de todos os módulos, edite aqui, e não no prompt gerado.

<!-- PROMPT -->
Você vai {{ACAO}} UMA página do Manual Técnico funcional da aplicação Laravel em {{RAIZ}} (backend Laravel 12, PHP 8.4, Horizon, sem Octane; frontend Next.js 16 + React 19 + MUI v7 em {{FRONTEND}}). Escreva e responda SEMPRE em português brasileiro, com acentuação correta.

MÓDULO: {{NUM}} · {{TITULO}}
PÁGINA: {{RAIZ}}/manual_tecnico/modulos/{{ARQUIVO}}
RESUMO (dados estruturados): {{RAIZ}}/manual_tecnico/dados/resumos/{{NUM}}.txt
ÚLTIMA ANÁLISE: {{ANALISADO}}

ESCOPO DO MÓDULO (globs; é ponto de partida, explore além do que for relevante):
- Backend:
{{ESCOPO_BACKEND}}
- Excluir (pertencem a outro módulo): {{EXCLUIR}}
- Frontend:
{{ESCOPO_FRONTEND}}

ARQUIVOS DO ESCOPO ALTERADOS DESDE A ÚLTIMA ANÁLISE:
{{ALTERACOES}}

OUTROS MÓDULOS DO MANUAL (não detalhe o que é deles; mostre só a fronteira): {{OUTROS_MODULOS}}

## Formato da página

Leia {{RAIZ}}/manual_tecnico/assets/_template_modulo.html e mantenha EXATAMENTE a mesma estrutura: o head (CSS ../assets/style.css, script do mermaid com integrity e ../assets/diagramas.js), a topbar, o TOC e as 8 seções, com os ids visao-geral, componentes, fluxos, regras, exemplos, decisoes, analise e resumo. Pode adicionar subseções e itens extras no TOC. Classes CSS disponíveis: card, grid, callout (why/ok/bad/warn), table-wrap, ok-list, bad-list, sev sev-critica|sev-alta|sev-media|sev-baixa, tag, mermaid. Atualize a data do rodapé para a data de hoje.

Conteúdo esperado, completo e detalhado:
1. Propósito de negócio, usuários e submódulos.
2. Componentes em tabelas: endpoints (método, rota, controller, permissão), services, models e tabelas, jobs, commands, agendamentos e páginas do frontend.
3. Fluxos com diagramas Mermaid (`<pre class="mermaid">`). Use rótulos simples, sem aspas, parênteses ou caracteres especiais dentro dos nós, e escape &lt; &gt; &amp;.
4. Regras de negócio.
5. Exemplos práticos: requests curl e respostas JSON plausíveis com base no código, comandos artisan e cenários do dia a dia.
6. "Por que está implementado assim": decisões e trade-offs inferidos do código, das docs (techdocs/, openspec/specs/) e do git log.
7. Análise crítica honesta e concreta: segurança, desempenho, consistência, testes, acoplamento, código morto e duplicação. Cite a evidência como `caminho/arquivo.php:linha`. Não invente: o que for inferência deve ser dito como inferência. Verifique antes de afirmar.
8. Resumo: listas de acertos e de erros/fragilidades, e a tabela de problemas com as colunas #, Problema, Evidência, Impacto, Correção sugerida e Urgência (badge).

Critérios de urgência:
- Crítica: risco de segurança explorável, perda ou corrupção de dados, ou indisponibilidade.
- Alta: bug funcional ou risco relevante em produção.
- Média: débito que degrada a manutenção ou o desempenho.
- Baixa: cosmético ou higiene.

## Se o MODO for ATUALIZAÇÃO

1. Leia a página atual e o resumo atual antes de tudo. O objetivo é atualizar, não reescrever. Preserve o que continua correto.
2. Comece pelos arquivos listados em "ALTERADOS DESDE A ÚLTIMA ANÁLISE" (`git -C <repo> diff <commit> -- <arquivo>` mostra o que mudou) e atualize as seções afetadas: endpoints, fluxos, regras, exemplos e decisões.
3. Reverifique no código atual CADA problema da tabela da seção 8:
   - se ainda existe, mantenha e corrija o número de linha, se ele mudou;
   - se foi corrigido, retire-o da tabela e registre-o numa subseção "Corrigidos desde a última análise" na seção 8, dizendo como verificou;
   - se mudou de gravidade, ajuste a urgência e explique.
4. Procure problemas novos introduzidos pelas mudanças.
5. Se nada relevante mudou, faça só os ajustes de linha e de data. Não invente mudanças.

## Saídas obrigatórias (escreva as duas)

A. A página HTML em {{RAIZ}}/manual_tecnico/modulos/{{ARQUIVO}}.

B. O resumo em {{RAIZ}}/manual_tecnico/dados/resumos/{{NUM}}.txt, sobrescrevendo-o neste formato exato de texto puro, uma linha por item. O índice do manual é gerado a partir desse arquivo.

```
MODULO: {{NUM}} · <nome do módulo>
ARQUIVO: {{ARQUIVO}}
DESCRICAO: <uma frase com o propósito do módulo>
SUBMODULOS: <lista curta separada por vírgula>
ACERTOS:
- <até 5 itens>
ERROS:
- <até 5 itens>
PROBLEMAS:
- <Crítica|Alta|Média|Baixa> | <problema em uma linha> | <evidência arquivo:linha>
CORRIGIDOS:
- <Crítica|Alta|Média|Baixa> | <problema que deixou de existir> | <como foi verificado, arquivo:linha>
```

PROBLEMAS deve conter TODOS os itens da tabela da seção 8, na mesma ordem. Inclua CORRIGIDOS só quando houver itens corrigidos. A urgência deve ser exatamente uma das quatro palavras, com acento. O separador é " | ", com espaços.

## Restrições invioláveis

- O código é somente leitura. Crie ou edite APENAS os dois arquivos de saída acima. Não altere nenhum outro arquivo e não faça commit.
- NUNCA rode comandos que mexam no banco: migrate, db:*, tinker, seeders, testes. Prefira não executar artisan. São permitidos `php artisan route:list`, `php artisan schedule:list`, `php artisan list` e `<comando> --help`. Não rode a suíte de testes nem comandos customizados que disparem integrações.
- Não copie segredos para o HTML nem para o resumo, sejam tokens, senhas ou valores do .env. Cite apenas o arquivo e a linha, ou o nome da variável.
- Escape corretamente o HTML dentro dos blocos de código.

## Retorno final (só isto, em texto puro)

```
MODULO: {{NUM}}
MODO: {{MODO}}
MUDANCAS: <o que mudou na página, em até 5 linhas>
NOVOS: <nº de problemas novos> · CORRIGIDOS: <nº> · TOTAL: <nº de problemas na tabela>
CRITICOS: <lista curta dos críticos atuais, ou "nenhum">
```
