# Como criar um manual (modo `criar`)

O modo `criar` monta a configuração de um manual novo e para. Ele **não** gera páginas de módulo: cada página custa um subagente longo (por volta de 250 mil tokens e 15 minutos), e a pessoa decide depois quais gerar, pelo modo `atualizar` ou pela tecla `u` da sub-aba Manual do ec-studio.

Se o projeto já tem `manual_tecnico/`, pare e diga isso: o modo `criar` nunca sobrescreve um manual existente.

## 1. Ler o projeto

Sem rodar a aplicação, os testes nem nada que toque no banco:

- `git ls-files` (em cada repositório, se houver mais de um) para a árvore e as linguagens;
- os manifestos de dependência (`package.json`, `pyproject.toml`, `composer.json`, `go.mod`, `Cargo.toml`…) para a stack;
- o README e as specs (`openspec/specs/`), se houver, para os domínios de negócio.

## 2. Propor a configuração e os módulos

Mostre ao usuário, numa resposta só:

- o `config.json` proposto (veja os campos no `SKILL.md`): `repositorios`, `raizes_dominio` (as pastas de código de negócio, sem testes, build nem terceiros), `stack` numa linha, `proibidos` (comandos do projeto que mexem em banco ou em dados, além das regras fixas), `metricas` (de 1 a 3 contagens que dizem o tamanho do código) e `limiar` (3, salvo motivo);
- de **3 a 12 módulos**, cada um com número (`01`, `02`…), título, arquivo (`NN-slug.html`) e escopo em globs fnmatch por repositório. Os escopos não se sobrepõem: o que for de dois módulos vai para o `excluir` de um deles. Junte o que muda junto; separe o que tem usuários ou regras diferentes;
- o custo de gerar as páginas: cerca de 15 min e 250 mil tokens por módulo. Some e escreva o total, com milhões a partir de mil mil (6 módulos: `~90 min, ~1,5 milhão de tokens`).

**Não grave nada antes da resposta do usuário.** Ajuste a proposta ao que ele pedir e mostre de novo, se mudar.

## 3. Gravar, depois da confirmação

1. `manual_tecnico/dados/config.json`, com a configuração confirmada.
2. `manual_tecnico/dados/modulos.json`:

   ```json
   {
     "versao": 1,
     "descricao": "Manifesto do Manual Técnico. Cada módulo declara o escopo de código que cobre (globs fnmatch relativos à raiz de cada repositório) e o commit em que foi analisado pela última vez. Mantido pela skill do manual técnico do ec-studio.",
     "repositorios": { "app": "." },
     "modulos": [
       { "num": "01", "arquivo": "01-slug.html", "titulo": "Título", "escopo": { "app": ["src/x/*"] } }
     ]
   }
   ```

   Sem o campo `analisado`: ele só aparece quando o módulo for analisado (`marcar`).
3. `manual_tecnico/dados/consolidado.html`, com um parágrafo só: `<p class="meta">O consolidado é escrito depois da primeira análise dos módulos.</p>`.
4. Copie os arquivos de `assets/novo/` desta skill para `manual_tecnico/assets/` do projeto (`style.css`, `diagramas.js`, `_template_modulo.html`, `_template_benchmark.html` e `_template_indice.html`). Eles passam a ser o tema do manual, que o projeto pode trocar.
5. Rode `$M indice` e `$M validar`. Os módulos aparecem no índice como "ainda não analisado", e a validação avisa isso, sem erro.

## 4. Parar e relatar

Diga quantos módulos foram criados e o caminho do `index.html`, e que as páginas vêm por `use a skill ec-studio-manual-tecnico: atualizar todos` (com o custo total, por exemplo `~90 min, ~1,5 milhão de tokens` para 6 módulos) ou módulo a módulo, pela tecla `u` na sub-aba Manual do ec-studio. Não dispare subagentes neste modo.
