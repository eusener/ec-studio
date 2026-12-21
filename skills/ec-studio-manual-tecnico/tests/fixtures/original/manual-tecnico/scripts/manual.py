#!/usr/bin/env python3
"""Automação determinística do Manual Técnico (corePlatform/manual_tecnico).

Subcomandos:
  status     Quais módulos ficaram desatualizados desde a última análise (git diff no escopo).
  cobertura  Arquivos de domínio que nenhum módulo cobre (candidatos a módulo novo).
  indice     Regenera manual_tecnico/index.html a partir de dados/resumos/*.txt e dos benchmarks em docs/.
  validar    Confere estrutura das páginas (módulos e benchmarks), formato dos resumos e ausência de segredos.
  marcar     Registra em dados/modulos.json o commit atual como "analisado" para módulos.
  prompt     Imprime o prompt pronto para o subagente atualizar um módulo.

Só usa a biblioteca padrão. Nunca toca no banco de dados.
"""
from __future__ import annotations

import argparse
import datetime as dt
import fnmatch
import html
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
SEVERIDADES = ["Crítica", "Alta", "Média", "Baixa"]
SEV_CLASSE = {"Crítica": "critica", "Alta": "alta", "Média": "media", "Baixa": "baixa"}
SECOES = ["visao-geral", "componentes", "fluxos", "regras", "exemplos", "decisoes", "analise", "resumo"]
# Benchmarks / documentos de mudança (manual_tecnico/docs/*.html): seções e metadados obrigatórios.
SECOES_BENCHMARK = ["resumo", "metodo", "antes", "depois", "comparacao"]
META_BENCHMARK_OBRIGATORIAS = ["tipo", "titulo", "data", "resumo"]
META_RE = re.compile(r'<meta\s+name="manual:([a-z-]+)"\s+content="([^"]*)"\s*/?>', re.IGNORECASE)
RAIZES_DOMINIO = ["app/Http/Controllers/", "app/Services/", "app/Models/", "app/Classes/", "routes/"]
PADROES_SEGREDO = [
    (re.compile(r"\b\d+\|[A-Za-z0-9]{40}\b"), "token Sanctum"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "chave AWS"),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"), "chave OpenAI"),
    (re.compile(r"Bearer\s+[A-Za-z0-9._|-]{30,}"), "Bearer literal"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"), "chave privada"),
]


# --------------------------------------------------------------------------- utilidades

def raiz_backend() -> Path:
    try:
        saida = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True, check=True)
        raiz = Path(saida.stdout.strip())
    except subprocess.CalledProcessError:
        raiz = Path.cwd()
    if not (raiz / "manual_tecnico").is_dir() and (raiz / "corePlatform" / "manual_tecnico").is_dir():
        raiz = raiz / "corePlatform"
    if not (raiz / "manual_tecnico").is_dir():
        sys.exit(f"manual_tecnico/ não encontrado a partir de {raiz}. Rode dentro de corePlatform.")
    return raiz


RAIZ = raiz_backend()
MANUAL = RAIZ / "manual_tecnico"
DADOS = MANUAL / "dados"
MANIFESTO = DADOS / "modulos.json"
DOCS = MANUAL / "docs"


def carregar_manifesto() -> dict:
    return json.loads(MANIFESTO.read_text(encoding="utf-8"))


def salvar_manifesto(dados: dict) -> None:
    MANIFESTO.write_text(json.dumps(dados, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def repo_dir(manifesto: dict, lado: str) -> Path | None:
    caminho = (RAIZ / manifesto["repositorios"][lado]).resolve()
    return caminho if (caminho / ".git").exists() else None


def git(repo: Path, *args: str) -> str:
    r = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or f"git {' '.join(args)} falhou")
    return r.stdout


def head(repo: Path) -> str:
    return git(repo, "rev-parse", "--short", "HEAD").strip()


def arquivos_alterados(repo: Path, desde: str) -> dict[str, str]:
    """Arquivos alterados desde o commit `desde` (commitados + working tree). Valor = origem."""
    alterados: dict[str, str] = {}
    try:
        for linha in git(repo, "diff", "--name-only", f"{desde}..HEAD").splitlines():
            if linha:
                alterados[linha] = "commit"
    except RuntimeError as erro:
        print(f"  aviso: não foi possível comparar com {desde} em {repo.name}: {erro}", file=sys.stderr)
    for linha in git(repo, "status", "--porcelain", "--untracked-files=all").splitlines():
        caminho = linha[3:].split(" -> ")[-1].strip('"')
        if caminho:
            alterados.setdefault(caminho, "local")
    return alterados


def casa(caminho: str, padroes: list[str]) -> bool:
    return any(fnmatch.fnmatch(caminho, p) for p in padroes)


def no_escopo(caminho: str, modulo: dict, lado: str) -> bool:
    escopo = modulo["escopo"]
    return casa(caminho, escopo.get(lado, [])) and not (lado == "backend" and casa(caminho, escopo.get("excluir", [])))


def selecionar(manifesto: dict, nums: list[str]) -> list[dict]:
    if not nums or nums == ["todos"]:
        return manifesto["modulos"]
    alvo = {n.zfill(2) for n in nums}
    escolhidos = [m for m in manifesto["modulos"] if m["num"] in alvo]
    faltando = alvo - {m["num"] for m in escolhidos}
    if faltando:
        sys.exit(f"Módulo(s) inexistente(s) no manifesto: {', '.join(sorted(faltando))}")
    return escolhidos


# --------------------------------------------------------------------------- status

def cmd_status(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    repos = {lado: repo_dir(manifesto, lado) for lado in ("backend", "frontend")}
    cache: dict[tuple[str, str], dict[str, str]] = {}
    resultado = []
    for m in selecionar(manifesto, args.modulos):
        mudancas: list[tuple[str, str, str]] = []
        for lado, repo in repos.items():
            base = m.get("analisado", {}).get(lado)
            if not repo or not base:
                continue
            chave = (lado, base)
            if chave not in cache:
                cache[chave] = arquivos_alterados(repo, base)
            for caminho, origem in cache[chave].items():
                if no_escopo(caminho, m, lado):
                    mudancas.append((lado, caminho, origem))
        resultado.append({"num": m["num"], "titulo": m["titulo"], "arquivo": m["arquivo"],
                          "analisado": m.get("analisado", {}), "alteracoes": len(mudancas),
                          "arquivos": [f"{l}:{c} ({o})" for l, c, o in sorted(mudancas)]})

    if args.json:
        print(json.dumps(resultado, ensure_ascii=False, indent=2))
        return

    atuais = {lado: head(repo) if repo else "-" for lado, repo in repos.items()}
    print(f"HEAD backend {atuais['backend']} · frontend {atuais['frontend']}\n")
    print(f"{'Mód':<4} {'Alter.':>6}  {'Analisado em':<24} Título")
    for r in resultado:
        a = r["analisado"]
        marca = "DESATUALIZADO" if r["alteracoes"] >= args.limiar else ("leve" if r["alteracoes"] else "ok")
        base = f"{a.get('backend', '-')}/{a.get('frontend', '-')} {a.get('data', '')}"
        print(f"{r['num']:<4} {r['alteracoes']:>6}  {base:<24} {r['titulo']}  [{marca}]")
        if args.detalhe and r["arquivos"]:
            for f in r["arquivos"][: args.max_arquivos]:
                print(f"       · {f}")
            if len(r["arquivos"]) > args.max_arquivos:
                print(f"       … +{len(r['arquivos']) - args.max_arquivos} arquivos")
    desat = [r["num"] for r in resultado if r["alteracoes"] >= args.limiar]
    print(f"\nDesatualizados (≥{args.limiar} arquivos): {' '.join(desat) if desat else 'nenhum'}")


# --------------------------------------------------------------------------- cobertura

def cmd_cobertura(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    repo = repo_dir(manifesto, "backend")
    arquivos = [a for a in git(repo, "ls-files").splitlines() if a.startswith(tuple(RAIZES_DOMINIO)) and a.endswith(".php")]
    arquivos += [a for a in git(repo, "ls-files", "--others", "--exclude-standard").splitlines()
                 if a.startswith(tuple(RAIZES_DOMINIO)) and a.endswith(".php")]
    sem_dono: dict[str, list[str]] = {}
    for a in sorted(set(arquivos)):
        if not any(no_escopo(a, m, "backend") for m in manifesto["modulos"]):
            grupo = "/".join(a.split("/")[: args.profundidade])
            sem_dono.setdefault(grupo, []).append(a)
    total = sum(len(v) for v in sem_dono.values())
    print(f"{total} arquivos de domínio sem módulo no manifesto ({len(arquivos)} analisados)\n")
    for grupo, lista in sorted(sem_dono.items(), key=lambda kv: -len(kv[1])):
        print(f"{len(lista):>4}  {grupo}")
        if args.detalhe:
            for a in lista[:10]:
                print(f"        · {a}")
    if total:
        print("\nAmplie o escopo de um módulo existente em dados/modulos.json ou crie um módulo novo (/manual:novo-modulo).")


# --------------------------------------------------------------------------- resumos

def ler_resumo(caminho: Path) -> dict:
    dados = {"acertos": [], "erros": [], "problemas": [], "corrigidos": [], "_avisos": []}
    secao = None
    for n, linha in enumerate(caminho.read_text(encoding="utf-8").splitlines(), 1):
        for chave in ("MODULO", "ARQUIVO", "DESCRICAO", "SUBMODULOS", "NOTA"):
            if linha.startswith(chave + ":"):
                dados[chave.lower()] = linha.split(":", 1)[1].strip()
                secao = None
        cabecalho = linha.rstrip(":").strip()
        if linha.endswith(":") and cabecalho in ("ACERTOS", "ERROS", "PROBLEMAS", "CORRIGIDOS"):
            secao = cabecalho.lower()
        elif linha.startswith("- ") and secao:
            texto = linha[2:].strip()
            if secao in ("problemas", "corrigidos"):
                partes = [p.strip() for p in texto.split(" | ")]
                if len(partes) >= 3 and partes[0] in SEVERIDADES:
                    dados[secao].append({"sev": partes[0], "txt": partes[1], "evid": " | ".join(partes[2:])})
                else:
                    dados["_avisos"].append(f"{caminho.name}:{n} linha fora do formato '<Urgência> | problema | evidência'")
            else:
                dados[secao].append(texto)
    if "modulo" in dados and "·" in dados["modulo"]:
        num, nome = dados["modulo"].split("·", 1)
        dados["num"], dados["nome"] = num.strip(), nome.strip()
    return dados


def carregar_resumos(manifesto: dict) -> list[dict]:
    resumos = []
    for m in manifesto["modulos"]:
        caminho = DADOS / "resumos" / f"{m['num']}.txt"
        if not caminho.exists():
            sys.exit(f"Resumo ausente: {caminho.relative_to(RAIZ)}")
        r = ler_resumo(caminho)
        r.setdefault("num", m["num"])
        r.setdefault("nome", m["titulo"])
        r["arquivo"] = m["arquivo"]
        resumos.append(r)
    return resumos


# --------------------------------------------------------------------------- índice

def ler_metas(texto: str) -> tuple[dict[str, str], list[str]]:
    """Metadados `<meta name="manual:...">` da página; `manual:destaque` pode repetir."""
    metas: dict[str, str] = {}
    destaques: list[str] = []
    for chave, valor in META_RE.findall(texto):
        valor = html.unescape(valor).strip()
        if chave.lower() == "destaque":
            destaques.append(valor)
        else:
            metas[chave.lower()] = valor
    return metas, destaques


def carregar_benchmarks() -> list[dict]:
    """Páginas de docs/ marcadas com `manual:tipo = benchmark`, da mais recente para a mais antiga."""
    docs = []
    for arq in sorted(DOCS.glob("*.html")):
        metas, destaques = ler_metas(arq.read_text(encoding="utf-8"))
        if metas.get("tipo") != "benchmark":
            continue
        docs.append({**metas, "arquivo": arq.name, "destaques": destaques})
    docs.sort(key=lambda d: (d.get("data", ""), d["arquivo"]), reverse=True)
    return docs


def data_br(iso: str) -> str:
    try:
        return dt.date.fromisoformat(iso).strftime("%d/%m/%Y")
    except ValueError:
        return iso


def metricas_codigo() -> str:
    def conta(padrao: str) -> str:
        return f"{len(list(RAIZ.glob(padrao))):,}".replace(",", ".")
    return (f"{conta('app/**/*.php')} arquivos PHP em <code>app/</code>, {conta('routes/*.php')} arquivos de rota, "
            f"{conta('app/Console/Commands/**/*.php')} comandos Artisan, {conta('database/migrations/*.php')} migrations "
            f"e {conta('tests/**/*Test.php')} arquivos de teste")


def cmd_indice(args: argparse.Namespace) -> None:
    e = html.escape
    manifesto = carregar_manifesto()
    modulos = carregar_resumos(manifesto)
    for m in modulos:
        for aviso in m["_avisos"]:
            print("aviso:", aviso, file=sys.stderr)

    todos = [{**p, "mod": m} for m in modulos for p in m["problemas"]]
    todos.sort(key=lambda p: (SEVERIDADES.index(p["sev"]), p["mod"]["num"]))
    cont = {s: sum(1 for p in todos if p["sev"] == s) for s in SEVERIDADES}

    def badge(sev: str, texto: str | None = None) -> str:
        return f'<span class="sev sev-{SEV_CLASSE[sev]}">{e(texto or sev)}</span>'

    def contagens(m: dict) -> str:
        out = []
        for s in SEVERIDADES:
            n = sum(1 for p in m["problemas"] if p["sev"] == s)
            if n:
                out.append(badge(s, f"{n} {s.lower()}{'s' if n > 1 else ''}"))
        return " ".join(out)

    cards = []
    for m in modulos:
        tags = "".join(f'<span class="tag">{e(t.strip())}</span>' for t in m.get("submodulos", "").split(",") if t.strip())
        analisado = next(x for x in manifesto["modulos"] if x["num"] == m["num"]).get("analisado", {})
        cards.append(f"""
      <div class="card module-card">
        <span class="num">Módulo {e(m['num'])} · analisado em {e(analisado.get('data', '?'))}</span>
        <a class="title" href="modulos/{e(m['arquivo'])}">{e(m['nome'])}</a>
        <p>{e(m.get('descricao', ''))}</p>
        <div>{tags}</div>
        <div class="counts">{contagens(m)}</div>
      </div>""")

    linhas = [
        f'<tr data-sev="{SEV_CLASSE[p["sev"]]}"><td>{i}</td><td>{badge(p["sev"])}</td>'
        f'<td><a href="modulos/{e(p["mod"]["arquivo"])}#resumo">{e(p["mod"]["num"])}</a></td>'
        f'<td>{e(p["txt"])}</td><td><code>{e(p["evid"])}</code></td></tr>'
        for i, p in enumerate(todos, 1)
    ]

    por_modulo = []
    for m in modulos:
        ac = "".join(f"<li>{e(a)}</li>" for a in m["acertos"])
        er = "".join(f"<li>{e(a)}</li>" for a in m["erros"])
        por_modulo.append(f"""
      <details class="card">
        <summary><strong>{e(m['num'])} · {e(m['nome'])}</strong> &nbsp; {contagens(m)}</summary>
        <div class="grid" style="margin-top:10px">
          <div><h4>Acertos</h4><ul class="ok-list">{ac}</ul></div>
          <div><h4>Erros / fragilidades</h4><ul class="bad-list">{er}</ul></div>
        </div>
        <p><a href="modulos/{e(m['arquivo'])}">Abrir o módulo completo →</a></p>
      </details>""")

    corrigidos = [{**p, "mod": m} for m in modulos for p in m["corrigidos"]]
    if corrigidos:
        corpo = "\n".join(
            f'<tr><td>{badge(p["sev"])}</td><td><a href="modulos/{e(p["mod"]["arquivo"])}#resumo">{e(p["mod"]["num"])}</a></td>'
            f'<td>{e(p["txt"])}</td><td><code>{e(p["evid"])}</code></td></tr>' for p in corrigidos)
        bloco_corrigidos = (f'<h3 id="corrigidos">Corrigidos desde a análise anterior ({len(corrigidos)})</h3>\n'
                            '    <div class="table-wrap"><table><thead><tr><th>Urgência</th><th>Mód.</th><th>Problema</th>'
                            f'<th>Como foi verificado</th></tr></thead><tbody>\n{corpo}\n</tbody></table></div>')
    else:
        bloco_corrigidos = ('<h3 id="corrigidos">Corrigidos desde a análise anterior</h3>\n'
                            '    <p class="meta">Nenhum problema marcado como corrigido nas atualizações registradas.</p>')

    benchmarks = carregar_benchmarks()
    titulos_modulo = {m["num"]: (m["arquivo"], m["nome"].split("(")[0].strip()) for m in modulos}
    cartoes_bench = []
    for b in benchmarks:
        destaques = []
        for d in b["destaques"]:
            valor, _, rotulo = d.partition("|")
            destaques.append(f"<li><b>{e(valor.strip())}</b> {e(rotulo.strip())}</li>" if rotulo else f"<li>{e(valor.strip())}</li>")
        lista = f'<ul class="ok-list">{"".join(destaques)}</ul>' if destaques else ""
        tags = []
        if b.get("change"):
            tags.append(f'<span class="tag">change {e(b["change"])}</span>')
        for num in (n.strip() for n in b.get("modulos", "").split(",") if n.strip()):
            if num in titulos_modulo:
                arquivo_mod, nome_mod = titulos_modulo[num]
                tags.append(f'<a class="tag" href="modulos/{e(arquivo_mod)}">Módulo {e(num)} · {e(nome_mod)}</a>')
        cartoes_bench.append(f"""
      <div class="card module-card">
        <span class="num">Benchmark · {e(data_br(b.get('data', '?')))}</span>
        <a class="title" href="docs/{e(b['arquivo'])}">{e(b.get('titulo', b['arquivo']))}</a>
        <p>{e(b.get('resumo', ''))}</p>
        {lista}
        <div>{"".join(tags)}</div>
      </div>""")
    if cartoes_bench:
        bloco_benchmarks = f'<div class="grid">{"".join(cartoes_bench)}\n    </div>'
    else:
        bloco_benchmarks = '<p class="meta">Nenhum benchmark registrado em <code>docs/</code>.</p>'
    toc_benchmarks = "".join(f'<li><a href="docs/{e(b["arquivo"])}">{e(b.get("titulo", b["arquivo"]))}</a></li>' for b in benchmarks)

    toc = "".join(f'<li><a href="modulos/{e(m["arquivo"])}">{e(m["num"])} · {e(m["nome"].split("(")[0].strip())}</a></li>'
                  for m in modulos)

    repo_b, repo_f = repo_dir(manifesto, "backend"), repo_dir(manifesto, "frontend")
    branch = git(repo_b, "rev-parse", "--abbrev-ref", "HEAD").strip() if repo_b else "?"
    datas = sorted({m.get("analisado", {}).get("data", "?") for m in manifesto["modulos"]})
    periodo = datas[0] if len(datas) == 1 else f"{datas[0]} a {datas[-1]}"
    hoje = dt.date.today().strftime("%d/%m/%Y")
    meta = (f"Análise estática do código (módulos analisados em {e(periodo)}). Índice gerado em {hoje} no branch "
            f"<code>{e(branch)}</code>, backend <code>{e(head(repo_b)) if repo_b else '?'}</code>"
            f"{', frontend <code>' + e(head(repo_f)) + '</code>' if repo_f else ''}. Nenhum comando foi executado contra o banco.")

    consolidado = (DADOS / "consolidado.html").read_text(encoding="utf-8")
    template = (SKILL_DIR / "assets" / "index_template.html").read_text(encoding="utf-8")
    trocas = {
        "{{CARDS}}": "".join(cards), "{{LINHAS}}": "\n".join(linhas), "{{POR_MODULO}}": "".join(por_modulo),
        "{{TOC_MODULOS}}": toc, "{{TOTAL}}": str(len(todos)), "{{CRITICA}}": str(cont["Crítica"]),
        "{{ALTA}}": str(cont["Alta"]), "{{MEDIA}}": str(cont["Média"]), "{{BAIXA}}": str(cont["Baixa"]),
        "{{NMOD}}": str(len(modulos)), "{{CONSOLIDADO}}": consolidado, "{{CORRIGIDOS}}": bloco_corrigidos,
        "{{META_GERACAO}}": meta, "{{METRICAS}}": metricas_codigo(), "{{DATA}}": hoje,
        "{{BENCHMARKS}}": bloco_benchmarks, "{{TOC_BENCHMARKS}}": toc_benchmarks, "{{NBENCH}}": str(len(benchmarks)),
    }
    for chave, valor in trocas.items():
        template = template.replace(chave, valor)
    sobra = re.findall(r"\{\{[A-Z_]+\}\}", template)
    if sobra:
        sys.exit(f"Placeholders não substituídos: {sobra}")
    destino = MANUAL / "index.html"
    destino.write_text(template, encoding="utf-8")
    print(f"index.html regenerado: {len(modulos)} módulos, {len(todos)} problemas "
          f"({', '.join(f'{v} {k.lower()}' for k, v in cont.items())}), {len(corrigidos)} corrigidos, "
          f"{len(benchmarks)} benchmark(s).")


# --------------------------------------------------------------------------- validar

class Balanco(HTMLParser):
    VAZIAS = {"meta", "link", "br", "hr", "img", "input", "source", "wbr", "col", "area", "base", "embed", "param", "track"}
    OPCIONAIS = {"li", "p", "td", "th", "tr", "option", "thead", "tbody", "dt", "dd", "summary"}

    def __init__(self) -> None:
        super().__init__()
        self.pilha: list[str] = []
        self.erros: list[str] = []
        self.ids: list[str] = []

    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if k == "id" and v:
                self.ids.append(v)
        if tag not in self.VAZIAS:
            self.pilha.append(tag)

    def handle_endtag(self, tag):
        if tag in self.VAZIAS:
            return
        while self.pilha and self.pilha[-1] != tag and self.pilha[-1] in self.OPCIONAIS:
            self.pilha.pop()
        if self.pilha and self.pilha[-1] == tag:
            self.pilha.pop()
        else:
            self.erros.append(f"</{tag}> sem abertura correspondente (linha {self.getpos()[0]})")


def cmd_validar(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    problemas: list[str] = []
    avisos: list[str] = []

    for m in selecionar(manifesto, args.modulos):
        pagina = MANUAL / "modulos" / m["arquivo"]
        if not pagina.exists():
            problemas.append(f"{m['num']}: página ausente {pagina.relative_to(RAIZ)}")
            continue
        texto = pagina.read_text(encoding="utf-8")
        p = Balanco()
        p.feed(texto)
        faltam = [s for s in SECOES if s not in p.ids]
        if faltam:
            problemas.append(f"{m['num']}: seções ausentes {faltam}")
        duplicados = sorted({i for i in p.ids if p.ids.count(i) > 1})
        if duplicados:
            avisos.append(f"{m['num']}: ids duplicados {duplicados}")
        for trecho in ("../assets/style.css", "mermaid.min.js", "../assets/diagramas.js"):
            if trecho not in texto:
                problemas.append(f"{m['num']}: não inclui {trecho}")
        if p.erros:
            avisos.append(f"{m['num']}: {len(p.erros)} tag(s) desbalanceada(s), ex.: {p.erros[0]}")
        if "<pre class=\"mermaid\">" not in texto:
            avisos.append(f"{m['num']}: nenhum diagrama Mermaid")
        if not re.search(r"sev-(critica|alta|media|baixa)", texto):
            avisos.append(f"{m['num']}: tabela de problemas sem badges de urgência")

        resumo = DADOS / "resumos" / f"{m['num']}.txt"
        if not resumo.exists():
            problemas.append(f"{m['num']}: resumo ausente dados/resumos/{m['num']}.txt")
        else:
            r = ler_resumo(resumo)
            avisos.extend(r["_avisos"])
            for campo in ("modulo", "descricao", "submodulos"):
                if campo not in r:
                    problemas.append(f"{m['num']}: resumo sem {campo.upper()}")
            if not r["problemas"]:
                avisos.append(f"{m['num']}: resumo sem PROBLEMAS")
            if r.get("arquivo") and r["arquivo"] != m["arquivo"]:
                problemas.append(f"{m['num']}: ARQUIVO do resumo ({r['arquivo']}) difere do manifesto ({m['arquivo']})")

    for arq in sorted(DOCS.glob("*.html")):
        rotulo = f"docs/{arq.name}"
        texto = arq.read_text(encoding="utf-8")
        metas, _ = ler_metas(texto)
        if not metas.get("tipo"):
            avisos.append(f"{rotulo}: sem <meta name=\"manual:tipo\">; a página não aparece no índice")
            continue
        if metas["tipo"] != "benchmark":
            avisos.append(f"{rotulo}: manual:tipo \"{metas['tipo']}\" desconhecido; a página não aparece no índice")
            continue
        for chave in META_BENCHMARK_OBRIGATORIAS:
            if not metas.get(chave):
                problemas.append(f"{rotulo}: falta <meta name=\"manual:{chave}\">")
        if metas.get("data") and data_br(metas["data"]) == metas["data"]:
            problemas.append(f"{rotulo}: manual:data deve ser AAAA-MM-DD (veio {metas['data']})")
        p = Balanco()
        p.feed(texto)
        faltam = [sec for sec in SECOES_BENCHMARK if sec not in p.ids]
        if faltam:
            problemas.append(f"{rotulo}: seções ausentes {faltam}")
        ancoras = sorted({a for a in re.findall(r'href="#([^"]+)"', texto) if a not in p.ids})
        if ancoras:
            problemas.append(f"{rotulo}: links internos sem destino {ancoras}")
        if "../assets/style.css" not in texto:
            problemas.append(f"{rotulo}: não inclui ../assets/style.css")
        if p.erros:
            avisos.append(f"{rotulo}: {len(p.erros)} tag(s) desbalanceada(s), ex.: {p.erros[0]}")

    alvos = [MANUAL / "index.html", DADOS / "consolidado.html", *(MANUAL / "modulos").glob("*.html"),
             *(DADOS / "resumos").glob("*.txt"), *DOCS.glob("*.html")]
    for arq in alvos:
        if not arq.exists():
            continue
        conteudo = arq.read_text(encoding="utf-8")
        for padrao, nome in PADROES_SEGREDO:
            if padrao.search(conteudo):
                problemas.append(f"possível segredo ({nome}) em {arq.relative_to(RAIZ)}")

    indice = MANUAL / "index.html"
    if indice.exists():
        texto = indice.read_text(encoding="utf-8")
        for alvo in sorted(set(re.findall(r'href="((?:modulos|docs)/[^"#]+)', texto))):
            if not (MANUAL / alvo).exists():
                problemas.append(f"index.html aponta para página inexistente: {alvo}")

    for a in avisos:
        print("aviso:", a)
    for p in problemas:
        print("ERRO:", p)
    print(f"\n{len(problemas)} erro(s), {len(avisos)} aviso(s).")
    sys.exit(1 if problemas else 0)


# --------------------------------------------------------------------------- marcar

def cmd_marcar(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    shas = {lado: head(r) for lado in ("backend", "frontend") if (r := repo_dir(manifesto, lado))}
    hoje = dt.date.today().isoformat()
    for m in selecionar(manifesto, args.modulos):
        m["analisado"] = {**shas, "data": hoje}
        print(f"{m['num']} marcado como analisado em {hoje} ({', '.join(f'{k} {v}' for k, v in shas.items())})")
    salvar_manifesto(manifesto)


# --------------------------------------------------------------------------- prompt

def cmd_prompt(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    (m,) = selecionar(manifesto, [args.modulo])
    base = (SKILL_DIR / "references" / "prompt-modulo.md").read_text(encoding="utf-8")
    bloco = base.split("<!-- PROMPT -->", 1)[1].strip()
    escopo_b = "\n".join(f"  - {p}" for p in m["escopo"].get("backend", []))
    escopo_f = "\n".join(f"  - {p}" for p in m["escopo"].get("frontend", [])) or "  - (sem frontend)"
    excluir = ", ".join(m["escopo"].get("excluir", [])) or "nenhum"
    pagina = MANUAL / "modulos" / m["arquivo"]
    modo = "ATUALIZAÇÃO" if pagina.exists() and not args.do_zero else "CRIAÇÃO"
    alteracoes = "(não aplicável)"
    if modo == "ATUALIZAÇÃO":
        mudancas = []
        for lado in ("backend", "frontend"):
            repo, base_sha = repo_dir(manifesto, lado), m.get("analisado", {}).get(lado)
            if repo and base_sha:
                mudancas += [f"  - {lado}: {c} ({o})" for c, o in sorted(arquivos_alterados(repo, base_sha).items())
                             if no_escopo(c, m, lado)]
        alteracoes = "\n".join(mudancas[:200]) or "  - nenhuma alteração detectada no escopo (revise mesmo assim)"
    trocas = {
        "{{MODO}}": modo, "{{ACAO}}": "atualizar" if modo == "ATUALIZAÇÃO" else "criar", "{{NUM}}": m["num"], "{{TITULO}}": m["titulo"], "{{ARQUIVO}}": m["arquivo"],
        "{{RAIZ}}": str(RAIZ), "{{FRONTEND}}": str((RAIZ / manifesto["repositorios"]["frontend"]).resolve()),
        "{{ESCOPO_BACKEND}}": escopo_b, "{{ESCOPO_FRONTEND}}": escopo_f, "{{EXCLUIR}}": excluir,
        "{{ANALISADO}}": json.dumps(m.get("analisado", {}), ensure_ascii=False), "{{ALTERACOES}}": alteracoes,
        "{{OUTROS_MODULOS}}": "; ".join(f"{x['num']} {x['titulo']}" for x in manifesto["modulos"] if x["num"] != m["num"]),
    }
    for chave, valor in trocas.items():
        bloco = bloco.replace(chave, valor)
    print(bloco)


# --------------------------------------------------------------------------- CLI

def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("status", help="módulos desatualizados desde a última análise")
    s.add_argument("modulos", nargs="*", help="números dos módulos (padrão: todos)")
    s.add_argument("--detalhe", action="store_true", help="lista os arquivos alterados")
    s.add_argument("--max-arquivos", type=int, default=15)
    s.add_argument("--limiar", type=int, default=3, help="nº mínimo de arquivos para marcar DESATUALIZADO")
    s.add_argument("--json", action="store_true")
    s.set_defaults(func=cmd_status)

    c = sub.add_parser("cobertura", help="arquivos de domínio sem módulo")
    c.add_argument("--profundidade", type=int, default=4)
    c.add_argument("--detalhe", action="store_true")
    c.set_defaults(func=cmd_cobertura)

    i = sub.add_parser("indice", help="regenera index.html")
    i.set_defaults(func=cmd_indice)

    v = sub.add_parser("validar", help="valida páginas, resumos e segredos")
    v.add_argument("modulos", nargs="*")
    v.set_defaults(func=cmd_validar)

    m = sub.add_parser("marcar", help="registra o commit atual como analisado")
    m.add_argument("modulos", nargs="+", help="números dos módulos ou 'todos'")
    m.set_defaults(func=cmd_marcar)

    pr = sub.add_parser("prompt", help="prompt do subagente para um módulo")
    pr.add_argument("modulo")
    pr.add_argument("--do-zero", action="store_true", help="reescreve a página inteira em vez de atualizar")
    pr.set_defaults(func=cmd_prompt)

    args = p.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
