#!/usr/bin/env python3
"""Automação determinística do Manual Técnico de um projeto (manual_tecnico/).

Subcomandos:
  status     Quais módulos ficaram desatualizados desde a última análise (git diff no escopo).
  cobertura  Arquivos de domínio que nenhum módulo cobre (candidatos a módulo novo).
  painel     Tudo o que o painel do ec-studio mostra, num JSON só (status, cobertura, problemas, validação).
  indice     Regenera manual_tecnico/index.html a partir de dados/resumos/*.txt e dos benchmarks em docs/.
  validar    Confere estrutura das páginas (módulos e benchmarks), formato dos resumos e ausência de segredos.
  marcar     Registra em dados/modulos.json o commit atual como "analisado" para módulos.
  prompt     Imprime o prompt pronto para o subagente atualizar um módulo.

O que muda de projeto para projeto vem de manual_tecnico/dados/config.json. Sem ele, valem os padrões dos
manuais anteriores à configuração (PADRAO_COREPLATFORM), sem mudar nenhum arquivo do manual.

Só usa a biblioteca padrão. Só lê código: nunca toca no banco de dados.
"""
from __future__ import annotations

import argparse
import datetime as dt
import fnmatch
import html
import json
import os
import re
import subprocess
import sys
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path, PurePosixPath

SKILL_DIR = Path(__file__).resolve().parent.parent
SEVERIDADES = ["Crítica", "Alta", "Média", "Baixa"]
SEV_CLASSE = {"Crítica": "critica", "Alta": "alta", "Média": "media", "Baixa": "baixa"}
SECOES = ["visao-geral", "componentes", "fluxos", "regras", "exemplos", "decisoes", "analise", "resumo"]
# Benchmarks / documentos de mudança (manual_tecnico/docs/*.html): seções e metadados obrigatórios.
SECOES_BENCHMARK = ["resumo", "metodo", "antes", "depois", "comparacao"]
META_BENCHMARK_OBRIGATORIAS = ["tipo", "titulo", "data", "resumo"]
META_RE = re.compile(r'<meta\s+name="manual:([a-z-]+)"\s+content="([^"]*)"\s*/?>', re.IGNORECASE)
HASH_RE = re.compile(r"^[0-9a-f]{7,40}$")
MAX_LINHA_SEGREDO = 10_000
OMITIDO = "[segredo omitido]"
PADROES_SEGREDO = [
    (re.compile(r"\b\d+\|[A-Za-z0-9]{40}\b"), "token Sanctum"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "chave AWS"),
    (re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b"), "chave OpenAI"),
    (re.compile(r"Bearer\s+[A-Za-z0-9._|-]{30,}"), "Bearer literal"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"), "chave privada"),
]
CAMPOS_CONFIG = ("repositorios", "raizes_dominio", "stack", "proibidos", "metricas", "segredos", "limiar")
# Pastas que não são código do projeto: ficam fora da cobertura quando o config.json não diz as raízes.
TERCEIROS = ("vendor/", "node_modules/", "third_party/", "dist/", "build/", "manual_tecnico/", "openspec/")

# Os manuais anteriores ao config.json nasceram no corePlatform (Laravel no backend, Next.js no frontend).
# Sem config.json o script usa estes valores, para um manual desses continuar dando a mesma saída de antes.
# Vale tudo ou nada: com config.json, nenhum destes valores é usado.
PADRAO_COREPLATFORM = {
    "repositorios": None,  # os do modulos.json
    "raizes_dominio": ["app/Http/Controllers/", "app/Services/", "app/Models/", "app/Classes/", "routes/"],
    "sufixo_dominio": ".php",
    "lados_cobertura": ["backend"],
    "lados_excluir": ["backend"],
    "stack": ("da aplicação Laravel em {raiz} (backend Laravel 12, PHP 8.4, Horizon, sem Octane; "
              "frontend Next.js 16 + React 19 + MUI v7 em {frontend})"),
    "exemplos": "requests curl e respostas JSON plausíveis com base no código, comandos artisan e cenários do dia a dia",
    "docs": "techdocs/, openspec/specs/",
    "evidencia": "`caminho/arquivo.php:linha`",
    "regra_banco": ("- NUNCA rode comandos que mexam no banco: migrate, db:*, tinker, seeders, testes. Prefira não "
                    "executar artisan. São permitidos `php artisan route:list`, `php artisan schedule:list`, "
                    "`php artisan list` e `<comando> --help`. Não rode a suíte de testes nem comandos customizados "
                    "que disparem integrações."),
    "proibidos": [],
    "metricas": None,  # metricas_laravel()
    "segredos": [],
    "limiar": 3,
    "dica_cobertura": "/manual:novo-modulo",
    "template_indice": "legado/index_template.html",
}

# Com config.json, o que ele não declara vem daqui, campo a campo.
PADRAO_NEUTRO = {
    "repositorios": {"app": "."},
    "raizes_dominio": [],  # todos os arquivos rastreados fora de TERCEIROS
    "sufixo_dominio": "",
    "lados_cobertura": None,  # todos
    "lados_excluir": None,  # todos
    "stack": "não descrita",
    "exemplos": "chamadas, requests ou comandos plausíveis com base no código e cenários do dia a dia",
    "docs": "documentação do repositório, openspec/specs/",
    "evidencia": "`caminho/arquivo:linha`",
    "regra_banco": ("- NUNCA rode migrations, seeders, testes nem comandos que mexam no banco de dados{extras}. "
                    "Prefira ler o código a executar a aplicação; `<comando> --help` é permitido. Não rode a suíte "
                    "de testes nem comandos que disparem integrações."),
    "proibidos": [],
    "metricas": [],  # arquivos rastreados por extensão
    "segredos": [],
    "limiar": 3,
    "dica_cobertura": "use a skill ec-studio-manual-tecnico: novo-modulo",
    "template_indice": "novo/_template_indice.html",
}


class ConfigInvalida(Exception):
    pass


class Contexto:
    """Onde está o manual e como ele é configurado. Montado em main(), nunca no import."""

    def __init__(self, raiz: Path) -> None:
        self.raiz = raiz
        self.manual = raiz / "manual_tecnico"
        self.dados = self.manual / "dados"
        self.manifesto_arq = self.dados / "modulos.json"
        self.docs = self.manual / "docs"
        self.config_arq = self.dados / "config.json"
        self.erros: list[dict] = []  # da configuração e dos valores do projeto
        self.avisos: list[dict] = []
        self.tem_config = self.config_arq.exists()
        self.cfg = self._ler_config()
        self.segredos = self._padroes_segredo()

    def _ler_config(self) -> dict:
        if not self.tem_config:
            return dict(PADRAO_COREPLATFORM)
        try:
            bruto = json.loads(self.config_arq.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError) as erro:
            raise ConfigInvalida(str(erro).splitlines()[0]) from None
        if not isinstance(bruto, dict):
            raise ConfigInvalida("o topo precisa ser um objeto")
        for campo in bruto:
            if campo not in CAMPOS_CONFIG:
                self.avisar(f'config.json: campo desconhecido "{campo}"', "dados/config.json")
        cfg = dict(PADRAO_NEUTRO)
        cfg.update({k: v for k, v in bruto.items() if k in CAMPOS_CONFIG})
        if not isinstance(cfg["limiar"], int) or cfg["limiar"] < 1:
            self.errar("config.json: limiar precisa ser um inteiro positivo", "dados/config.json")
            cfg["limiar"] = PADRAO_NEUTRO["limiar"]
        if "stack" in bruto and isinstance(bruto["stack"], str) and bruto["stack"].strip():
            cfg["stack"] = bruto["stack"].strip()
        return cfg

    def _padroes_segredo(self) -> list[tuple[re.Pattern, str]]:
        padroes = list(PADROES_SEGREDO)
        for i, item in enumerate(self.cfg.get("segredos") or []):
            regex = item.get("regex") if isinstance(item, dict) else None
            rotulo = (item.get("rotulo") if isinstance(item, dict) else None) or f"padrão {i} do config.json"
            try:
                padroes.append((re.compile(regex), str(rotulo)))
            except (re.error, TypeError):
                self.errar(f"regex inválida em segredos[{i}]", "dados/config.json")
        return padroes

    def errar(self, txt: str, arquivo: str | None = None, linha: int | None = None, segredo: bool = False) -> None:
        self.erros.append({"txt": txt, "arquivo": arquivo, "linha": linha, "segredo": segredo})

    def avisar(self, txt: str, arquivo: str | None = None, linha: int | None = None) -> None:
        self.avisos.append({"txt": txt, "arquivo": arquivo, "linha": linha})


CTX: Contexto


def achar_raiz(arg: str | None) -> Path:
    """A pasta que contém manual_tecnico/: a base (--raiz, a raiz do git ou o cwd) ou a primeira subpasta dela."""
    if arg:
        base = Path(arg).resolve()
    else:
        r = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True)
        base = Path(r.stdout.strip()) if r.returncode == 0 and r.stdout.strip() else Path.cwd()
    if (base / "manual_tecnico").is_dir():
        return base
    if base.is_dir():
        for sub in sorted(p for p in base.iterdir() if p.is_dir() and not p.name.startswith(".")):
            if (sub / "manual_tecnico").is_dir():
                return sub
    print(f"manual_tecnico/ não encontrado a partir de {base}", file=sys.stderr)
    sys.exit(2)


def configurar(raiz: Path) -> Contexto:
    global CTX
    CTX = Contexto(raiz)
    return CTX


# --------------------------------------------------------------------------- utilidades

def carregar_manifesto() -> dict:
    return json.loads(CTX.manifesto_arq.read_text(encoding="utf-8"))


def salvar_manifesto(dados: dict) -> None:
    CTX.manifesto_arq.write_text(json.dumps(dados, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def relativo_seguro(valor: object) -> bool:
    """Caminho ou glob relativo, sem `..` e sem começar por `-`."""
    if not isinstance(valor, str) or not valor or valor.startswith("-"):
        return False
    p = PurePosixPath(valor.replace("\\", "/"))
    return not p.is_absolute() and ".." not in p.parts


def repositorios(manifesto: dict) -> dict[str, str]:
    """Nome → caminho relativo de cada repositório, na ordem declarada."""
    if CTX.tem_config:
        repos = CTX.cfg.get("repositorios")
    else:
        repos = manifesto.get("repositorios")
    return repos if isinstance(repos, dict) and repos else {"app": "."}


def lados(manifesto: dict) -> list[str]:
    """Os repositórios que status, índice, marcar e prompt percorrem, na ordem."""
    return list(repositorios(manifesto)) if CTX.tem_config else ["backend", "frontend"]


def caminho_repo(caminho: str) -> Path | None:
    """O repositório fica na raiz do manual ou ao lado dela (como um frontend irmão do backend)."""
    if not isinstance(caminho, str) or Path(caminho).is_absolute() or caminho.startswith("-"):
        return None
    resolvido = (CTX.raiz / caminho).resolve()
    limite = CTX.raiz.resolve().parent
    if resolvido != limite and limite not in resolvido.parents:
        return None
    return resolvido


def repo_dir(manifesto: dict, lado: str) -> Path | None:
    caminho = caminho_repo(repositorios(manifesto).get(lado, ""))
    return caminho if caminho and (caminho / ".git").exists() else None


def git(repo: Path, *args: str) -> str:
    r = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip() or f"git {' '.join(args)} falhou")
    return r.stdout


def head(repo: Path) -> str:
    return git(repo, "rev-parse", "--short", "HEAD").strip()


def commit_existe(repo: Path, sha: str) -> bool:
    return subprocess.run(["git", "-C", str(repo), "cat-file", "-e", f"{sha}^{{commit}}"],
                          capture_output=True).returncode == 0


def arquivos_alterados(repo: Path, desde: str, avisar: bool = True) -> dict[str, str] | None:
    """Arquivos alterados desde o commit `desde` (commitados + working tree). Valor = origem.

    None quando o `git diff` falha (o commit sumiu, por exemplo): as alterações ficam desconhecidas.
    """
    alterados: dict[str, str] = {}
    falhou = False
    try:
        for linha in git(repo, "diff", "--name-only", f"{desde}..HEAD", "--").splitlines():
            if linha:
                alterados[linha] = "commit"
    except RuntimeError as erro:
        falhou = True
        if avisar:
            print(f"  aviso: não foi possível comparar com {desde} em {repo.name}: {erro}", file=sys.stderr)
    for linha in git(repo, "status", "--porcelain", "--untracked-files=all").splitlines():
        caminho = linha[3:].split(" -> ")[-1].strip('"')
        if caminho:
            alterados.setdefault(caminho, "local")
    return None if falhou and not avisar else alterados


def casa(caminho: str, padroes: list[str]) -> bool:
    return any(fnmatch.fnmatch(caminho, p) for p in padroes if relativo_seguro(p))


def no_escopo(caminho: str, modulo: dict, lado: str) -> bool:
    escopo = modulo["escopo"]
    lados_excluir = CTX.cfg["lados_excluir"]
    exclui = lados_excluir is None or lado in lados_excluir
    return casa(caminho, escopo.get(lado, [])) and not (exclui and casa(caminho, escopo.get("excluir", [])))


def analisado_de(modulo: dict, lado: str) -> str | None:
    """O commit analisado de um lado, só se for um hash; um valor estranho nunca chega ao git."""
    sha = modulo.get("analisado", {}).get(lado)
    return sha if isinstance(sha, str) and HASH_RE.match(sha) else None


def selecionar(manifesto: dict, nums: list[str]) -> list[dict]:
    if not nums or nums == ["todos"]:
        return manifesto["modulos"]
    alvo = {n.zfill(2) for n in nums}
    escolhidos = [m for m in manifesto["modulos"] if m["num"] in alvo]
    faltando = alvo - {m["num"] for m in escolhidos}
    if faltando:
        sys.exit(f"Módulo(s) inexistente(s) no manifesto: {', '.join(sorted(faltando))}")
    return escolhidos


def conferir_valores(manifesto: dict) -> None:
    """Acusa em CTX os valores do projeto que o script não usa: hashes, caminhos e globs suspeitos."""
    nomes = repositorios(manifesto)
    for nome, caminho in nomes.items():
        destino = caminho_repo(caminho)
        if destino is None:
            CTX.errar(f'repositório "{nome}" com caminho inválido: {caminho}', "dados/config.json"
                      if CTX.tem_config else "dados/modulos.json")
        elif not (destino / ".git").exists():
            CTX.errar(f'repositório "{nome}" não encontrado em {caminho}', "dados/config.json"
                      if CTX.tem_config else "dados/modulos.json")
    for m in manifesto.get("modulos", []):
        num = m.get("num", "?")
        for lado, sha in (m.get("analisado") or {}).items():
            if lado != "data" and not (isinstance(sha, str) and HASH_RE.match(sha)):
                CTX.errar(f"analisado inválido no módulo {num}", "dados/modulos.json")
        for lado, globs in (m.get("escopo") or {}).items():
            for g in globs if isinstance(globs, list) else [globs]:
                if not relativo_seguro(g):
                    CTX.errar(f"escopo inválido no módulo {num} ({lado}): {g}", "dados/modulos.json")
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*\.html", str(m.get("arquivo", ""))):
            CTX.errar(f"arquivo inválido no módulo {num}", "dados/modulos.json")
    if CTX.tem_config:
        for raiz in CTX.cfg.get("raizes_dominio") or []:
            if not relativo_seguro(raiz):
                CTX.errar(f"raiz de domínio inválida: {raiz}", "dados/config.json")
        for metrica in CTX.cfg.get("metricas") or []:
            if not (isinstance(metrica, dict) and relativo_seguro(metrica.get("glob"))):
                CTX.errar(f"métrica inválida: {metrica}", "dados/config.json")


# --------------------------------------------------------------------------- status

def calcular_status(manifesto: dict, modulos: list[dict], painel: bool = False) -> list[dict]:
    repos = {lado: repo_dir(manifesto, lado) for lado in lados(manifesto)}
    cache: dict[tuple[str, str], dict[str, str] | None] = {}
    resultado = []
    for m in modulos:
        mudancas: list[tuple[str, str, str]] = []
        desconhecido = False
        avisos = []
        for lado, repo in repos.items():
            bruto = m.get("analisado", {}).get(lado)
            base = analisado_de(m, lado)
            if not repo or not bruto:
                continue
            if not base:
                desconhecido = True
                continue
            if painel and not commit_existe(repo, base):
                desconhecido = True
                avisos.append("commit de análise não encontrado")
                continue
            chave = (lado, base)
            if chave not in cache:
                cache[chave] = arquivos_alterados(repo, base, avisar=not painel)
            if cache[chave] is None:
                desconhecido = True
                avisos.append(f"git diff falhou em {lado}")
                continue
            for caminho, origem in cache[chave].items():
                if no_escopo(caminho, m, lado):
                    mudancas.append((lado, caminho, origem))
        resultado.append({"num": m["num"], "titulo": m["titulo"], "arquivo": m["arquivo"],
                          "analisado": m.get("analisado", {}),
                          "alteracoes": None if desconhecido and painel else len(mudancas),
                          "arquivos": [f"{l}:{c} ({o})" for l, c, o in sorted(mudancas)],
                          "_mudancas": sorted(mudancas), "_avisos": avisos})
    return resultado


def cmd_status(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    limiar = args.limiar if args.limiar is not None else CTX.cfg["limiar"]
    resultado = calcular_status(manifesto, selecionar(manifesto, args.modulos))

    if args.json:
        print(json.dumps([{k: v for k, v in r.items() if not k.startswith("_")} for r in resultado],
                         ensure_ascii=False, indent=2))
        return

    nomes = lados(manifesto)
    atuais = {lado: head(repo) if (repo := repo_dir(manifesto, lado)) else "-" for lado in nomes}
    print("HEAD " + " · ".join(f"{lado} {sha}" for lado, sha in atuais.items()) + "\n")
    print(f"{'Mód':<4} {'Alter.':>6}  {'Analisado em':<24} Título")
    for r in resultado:
        a = r["analisado"]
        marca = "DESATUALIZADO" if r["alteracoes"] >= limiar else ("leve" if r["alteracoes"] else "ok")
        base = f"{'/'.join(str(a.get(lado, '-')) for lado in nomes)} {a.get('data', '')}"
        print(f"{r['num']:<4} {r['alteracoes']:>6}  {base:<24} {r['titulo']}  [{marca}]")
        if args.detalhe and r["arquivos"]:
            for f in r["arquivos"][: args.max_arquivos]:
                print(f"       · {f}")
            if len(r["arquivos"]) > args.max_arquivos:
                print(f"       … +{len(r['arquivos']) - args.max_arquivos} arquivos")
    desat = [r["num"] for r in resultado if r["alteracoes"] >= limiar]
    print(f"\nDesatualizados (≥{limiar} arquivos): {' '.join(desat) if desat else 'nenhum'}")


# --------------------------------------------------------------------------- cobertura

def do_dominio(arquivo: str) -> bool:
    raizes = [r for r in CTX.cfg["raizes_dominio"] or [] if relativo_seguro(r)]
    sufixo = CTX.cfg["sufixo_dominio"]
    if raizes:
        return arquivo.startswith(tuple(raizes)) and arquivo.endswith(sufixo)
    if CTX.cfg["raizes_dominio"]:
        return False  # só raízes inválidas: nada é de domínio
    partes = arquivo.split("/")
    return (arquivo.endswith(sufixo) and not arquivo.startswith(TERCEIROS)
            and not any(p.startswith(".") for p in partes))


def calcular_cobertura(manifesto: dict, profundidade: int) -> tuple[dict[str, list[str]], int]:
    nomes = list(repositorios(manifesto))
    lados = CTX.cfg["lados_cobertura"] or nomes
    varios = len(lados) > 1
    sem_dono: dict[str, list[str]] = {}
    analisados = 0
    for lado in lados:
        repo = repo_dir(manifesto, lado)
        if repo is None:
            continue
        arquivos = [a for a in git(repo, "ls-files").splitlines() if do_dominio(a)]
        arquivos += [a for a in git(repo, "ls-files", "--others", "--exclude-standard").splitlines() if do_dominio(a)]
        analisados += len(arquivos)
        for a in sorted(set(arquivos)):
            if not any(no_escopo(a, m, lado) for m in manifesto["modulos"]):
                grupo = "/".join(a.split("/")[:profundidade])
                if varios:
                    grupo = f"{lado}:{grupo}"
                sem_dono.setdefault(grupo, []).append(a if not varios else f"{lado}:{a}")
    return sem_dono, analisados


def cobertura_json(sem_dono: dict[str, list[str]]) -> dict:
    grupos = sorted(sem_dono.items(), key=lambda kv: (-len(kv[1]), kv[0]))
    return {"total": sum(len(v) for v in sem_dono.values()),
            "grupos": [{"grupo": g, "arquivos": lista} for g, lista in grupos]}


def cmd_cobertura(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    sem_dono, analisados = calcular_cobertura(manifesto, args.profundidade)
    if args.json:
        print(json.dumps(cobertura_json(sem_dono), ensure_ascii=False, indent=2))
        return
    total = sum(len(v) for v in sem_dono.values())
    print(f"{total} arquivos de domínio sem módulo no manifesto ({analisados} analisados)\n")
    for grupo, lista in sorted(sem_dono.items(), key=lambda kv: -len(kv[1])):
        print(f"{len(lista):>4}  {grupo}")
        if args.detalhe:
            for a in lista[:10]:
                print(f"        · {a}")
    if total:
        print("\nAmplie o escopo de um módulo existente em dados/modulos.json ou crie um módulo novo "
              f"({CTX.cfg['dica_cobertura']}).")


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


def pendente(m: dict) -> bool:
    """Módulo de um manual configurado que ainda não foi analisado: sem página, sem resumo e sem `analisado`.

    É o estado logo depois do modo `criar`. Nos manuais sem config.json o caso não existe (vale o erro de antes).
    """
    return (CTX.tem_config and not m.get("analisado")
            and not (CTX.manual / "modulos" / str(m.get("arquivo", ""))).exists()
            and not (CTX.dados / "resumos" / f"{m['num']}.txt").exists())


def carregar_resumos(manifesto: dict) -> list[dict]:
    resumos = []
    for m in manifesto["modulos"]:
        caminho = CTX.dados / "resumos" / f"{m['num']}.txt"
        if not caminho.exists() and pendente(m):
            resumos.append({"num": m["num"], "nome": m["titulo"], "arquivo": m["arquivo"], "_pendente": True,
                            "descricao": f"Ainda não analisado: atualizar {m['num']} gera a página.",
                            "acertos": [], "erros": [], "problemas": [], "corrigidos": [], "_avisos": []})
            continue
        if not caminho.exists():
            sys.exit(f"Resumo ausente: {caminho.relative_to(CTX.raiz)}")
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
    for arq in sorted(CTX.docs.glob("*.html")):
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


def milhar(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def metricas_laravel() -> str:
    def conta(padrao: str) -> str:
        return milhar(len(list(CTX.raiz.glob(padrao))))
    return (f"{conta('app/**/*.php')} arquivos PHP em <code>app/</code>, {conta('routes/*.php')} arquivos de rota, "
            f"{conta('app/Console/Commands/**/*.php')} comandos Artisan, {conta('database/migrations/*.php')} migrations "
            f"e {conta('tests/**/*Test.php')} arquivos de teste")


def juntar(itens: list[str]) -> str:
    return itens[0] if len(itens) == 1 else ", ".join(itens[:-1]) + " e " + itens[-1]


def metricas_codigo(manifesto: dict) -> str:
    e = html.escape
    if CTX.cfg["metricas"] is None:
        return metricas_laravel()
    itens = []
    for metrica in CTX.cfg["metricas"]:
        if isinstance(metrica, dict) and relativo_seguro(metrica.get("glob")):
            achados = [p for p in CTX.raiz.glob(metrica["glob"]) if CTX.raiz.resolve() in p.resolve().parents]
            itens.append(f"{milhar(len(achados))} {e(str(metrica.get('rotulo', metrica['glob'])))}")
    if itens:
        return juntar(itens)
    repo = repo_dir(manifesto, next(iter(repositorios(manifesto))))
    if repo is None:
        return "arquivos não contados"
    extensoes = Counter(Path(a).suffix or Path(a).name for a in git(repo, "ls-files").splitlines()
                        if do_dominio(a))
    return juntar([f"{milhar(n)} arquivos <code>{e(ext)}</code>" for ext, n in extensoes.most_common(5)]) \
        if extensoes else "nenhum arquivo rastreado"


def template_indice() -> Path:
    """O template do índice: o do projeto, se ele tiver um (faz parte do tema), senão o padrão."""
    proprio = CTX.manual / "assets" / "_template_indice.html"
    return proprio if proprio.exists() else SKILL_DIR / "assets" / CTX.cfg["template_indice"]


def gravar_atomico(destino: Path, texto: str) -> None:
    """Escreve num temporário ao lado e renomeia: um processo morto no meio não deixa o arquivo truncado."""
    temporario = destino.with_name(f".{destino.name}.{os.getpid()}.tmp")
    try:
        temporario.write_text(texto, encoding="utf-8")
        os.replace(temporario, destino)
    finally:
        if temporario.exists():
            temporario.unlink()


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
        if m.get("_pendente"):
            cards.append(f"""
      <div class="card module-card">
        <span class="num">Módulo {e(m['num'])} · ainda não analisado</span>
        <span class="title">{e(m['nome'])}</span>
        <p>{e(m['descricao'])}</p>
      </div>""")
            continue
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
        if m.get("_pendente"):
            continue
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
                  if not m.get("_pendente") else f'<li>{e(m["num"])} · {e(m["nome"])} (pendente)</li>'
                  for m in modulos)

    repos = [(nome, repo_dir(manifesto, nome)) for nome in lados(manifesto)]
    principal = repos[0][1]
    branch = git(principal, "rev-parse", "--abbrev-ref", "HEAD").strip() if principal else "?"
    shas = [f"{e(repos[0][0])} <code>{e(head(principal)) if principal else '?'}</code>"]
    shas += [f"{e(nome)} <code>{e(head(repo))}</code>" for nome, repo in repos[1:] if repo]
    datas = sorted({m.get("analisado", {}).get("data", "?") for m in manifesto["modulos"]})
    periodo = datas[0] if len(datas) == 1 else f"{datas[0]} a {datas[-1]}"
    hoje = dt.date.today().strftime("%d/%m/%Y")
    # Um manual recém-criado (config.json, nenhum módulo analisado) não tem período a mostrar.
    analise = ("nenhum módulo analisado ainda" if CTX.tem_config and datas == ["?"]
               else f"módulos analisados em {e(periodo)}")
    meta = (f"Análise estática do código ({analise}). Índice gerado em {hoje} no branch "
            f"<code>{e(branch)}</code>, {', '.join(shas)}. Nenhum comando foi executado contra o banco.")

    consolidado = (CTX.dados / "consolidado.html").read_text(encoding="utf-8")
    template = template_indice().read_text(encoding="utf-8")
    trocas = {
        "{{CARDS}}": "".join(cards), "{{LINHAS}}": "\n".join(linhas), "{{POR_MODULO}}": "".join(por_modulo),
        "{{TOC_MODULOS}}": toc, "{{TOTAL}}": str(len(todos)), "{{CRITICA}}": str(cont["Crítica"]),
        "{{ALTA}}": str(cont["Alta"]), "{{MEDIA}}": str(cont["Média"]), "{{BAIXA}}": str(cont["Baixa"]),
        "{{NMOD}}": str(len(modulos)), "{{CONSOLIDADO}}": consolidado, "{{CORRIGIDOS}}": bloco_corrigidos,
        "{{META_GERACAO}}": meta, "{{METRICAS}}": metricas_codigo(manifesto), "{{DATA}}": hoje,
        "{{BENCHMARKS}}": bloco_benchmarks, "{{TOC_BENCHMARKS}}": toc_benchmarks, "{{NBENCH}}": str(len(benchmarks)),
        "{{PROJETO}}": e(CTX.raiz.name),
    }
    for chave, valor in trocas.items():
        template = template.replace(chave, valor)
    sobra = re.findall(r"\{\{[A-Z_]+\}\}", template)
    if sobra:
        sys.exit(f"Placeholders não substituídos: {sobra}")
    gravar_atomico(CTX.manual / "index.html", template)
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


def achar_segredos(conteudo: str) -> list[tuple[str, int]]:
    """(rótulo, linha) da primeira ocorrência de cada padrão; cada linha é lida até MAX_LINHA_SEGREDO."""
    achados = []
    linhas = [linha[:MAX_LINHA_SEGREDO] for linha in conteudo.splitlines()]
    for padrao, nome in CTX.segredos:
        for n, linha in enumerate(linhas, 1):
            if padrao.search(linha):
                achados.append((nome, n))
                break
    return achados


def omitir_segredos(texto: str) -> str:
    texto = texto[:MAX_LINHA_SEGREDO]
    for padrao, _ in CTX.segredos:
        texto = padrao.sub(OMITIDO, texto)
    return texto


def coletar_validacao(manifesto: dict, modulos: list[dict]) -> tuple[list[dict], list[dict]]:
    """Erros e avisos do manual, em ordem de descoberta, como dicionários {txt, arquivo, linha[, segredo]}."""
    erros: list[dict] = []
    avisos: list[dict] = []

    def erro(txt: str, arquivo: str | None = None, linha: int | None = None, segredo: bool = False) -> None:
        erros.append({"txt": txt, "arquivo": arquivo, "linha": linha, "segredo": segredo})

    def aviso(txt: str, arquivo: str | None = None) -> None:
        avisos.append({"txt": txt, "arquivo": arquivo, "linha": None})

    for m in modulos:
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*\.html", str(m.get("arquivo", ""))):
            continue
        pagina = CTX.manual / "modulos" / m["arquivo"]
        rel = f"modulos/{m['arquivo']}"
        rel_resumo = f"dados/resumos/{m['num']}.txt"
        if pendente(m):
            aviso(f"{m['num']}: ainda não analisado (atualizar {m['num']} gera a página)", rel)
            continue
        if not pagina.exists():
            erro(f"{m['num']}: página ausente {pagina.relative_to(CTX.raiz)}", rel)
            continue
        texto = pagina.read_text(encoding="utf-8")
        p = Balanco()
        p.feed(texto)
        faltam = [s for s in SECOES if s not in p.ids]
        if faltam:
            erro(f"{m['num']}: seções ausentes {faltam}", rel)
        duplicados = sorted({i for i in p.ids if p.ids.count(i) > 1})
        if duplicados:
            aviso(f"{m['num']}: ids duplicados {duplicados}", rel)
        for trecho in ("../assets/style.css", "mermaid.min.js", "../assets/diagramas.js"):
            if trecho not in texto:
                erro(f"{m['num']}: não inclui {trecho}", rel)
        if p.erros:
            aviso(f"{m['num']}: {len(p.erros)} tag(s) desbalanceada(s), ex.: {p.erros[0]}", rel)
        if "<pre class=\"mermaid\">" not in texto:
            aviso(f"{m['num']}: nenhum diagrama Mermaid", rel)
        if not re.search(r"sev-(critica|alta|media|baixa)", texto):
            aviso(f"{m['num']}: tabela de problemas sem badges de urgência", rel)

        resumo = CTX.dados / "resumos" / f"{m['num']}.txt"
        if not resumo.exists():
            erro(f"{m['num']}: resumo ausente {rel_resumo}", rel_resumo)
            continue
        r = ler_resumo(resumo)
        for a in r["_avisos"]:
            aviso(a, rel_resumo)
        for campo in ("modulo", "descricao", "submodulos"):
            if campo not in r:
                erro(f"{m['num']}: resumo sem {campo.upper()}", rel_resumo)
        if not r["problemas"]:
            aviso(f"{m['num']}: resumo sem PROBLEMAS", rel_resumo)
        if r.get("arquivo") and r["arquivo"] != m["arquivo"]:
            erro(f"{m['num']}: ARQUIVO do resumo ({r['arquivo']}) difere do manifesto ({m['arquivo']})", rel_resumo)

    for arq in sorted(CTX.docs.glob("*.html")):
        rotulo = f"docs/{arq.name}"
        texto = arq.read_text(encoding="utf-8")
        metas, _ = ler_metas(texto)
        if not metas.get("tipo"):
            aviso(f"{rotulo}: sem <meta name=\"manual:tipo\">; a página não aparece no índice", rotulo)
            continue
        if metas["tipo"] != "benchmark":
            aviso(f"{rotulo}: manual:tipo \"{metas['tipo']}\" desconhecido; a página não aparece no índice", rotulo)
            continue
        for chave in META_BENCHMARK_OBRIGATORIAS:
            if not metas.get(chave):
                erro(f"{rotulo}: falta <meta name=\"manual:{chave}\">", rotulo)
        if metas.get("data") and data_br(metas["data"]) == metas["data"]:
            erro(f"{rotulo}: manual:data deve ser AAAA-MM-DD (veio {metas['data']})", rotulo)
        p = Balanco()
        p.feed(texto)
        faltam = [sec for sec in SECOES_BENCHMARK if sec not in p.ids]
        if faltam:
            erro(f"{rotulo}: seções ausentes {faltam}", rotulo)
        ancoras = sorted({a for a in re.findall(r'href="#([^"]+)"', texto) if a not in p.ids})
        if ancoras:
            erro(f"{rotulo}: links internos sem destino {ancoras}", rotulo)
        if "../assets/style.css" not in texto:
            erro(f"{rotulo}: não inclui ../assets/style.css", rotulo)
        if p.erros:
            aviso(f"{rotulo}: {len(p.erros)} tag(s) desbalanceada(s), ex.: {p.erros[0]}", rotulo)

    alvos = [CTX.manual / "index.html", CTX.dados / "consolidado.html", *(CTX.manual / "modulos").glob("*.html"),
             *(CTX.dados / "resumos").glob("*.txt"), *CTX.docs.glob("*.html")]
    for arq in alvos:
        if not arq.exists():
            continue
        rel = str(arq.relative_to(CTX.manual))
        for nome, linha in achar_segredos(arq.read_text(encoding="utf-8", errors="replace")):
            erro(f"possível segredo ({nome}) em {arq.relative_to(CTX.raiz)}:{linha}", rel, linha, segredo=True)

    indice = CTX.manual / "index.html"
    if indice.exists():
        texto = indice.read_text(encoding="utf-8")
        for alvo in sorted(set(re.findall(r'href="((?:modulos|docs)/[^"#]+)', texto))):
            if not (CTX.manual / alvo).exists():
                erro(f"index.html aponta para página inexistente: {alvo}", "index.html")

    return CTX.erros + erros, CTX.avisos + avisos


def cmd_validar(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    conferir_valores(manifesto)
    erros, avisos = coletar_validacao(manifesto, selecionar(manifesto, args.modulos))
    for a in avisos:
        print("aviso:", a["txt"])
    for p in erros:
        print("ERRO:", p["txt"])
    print(f"\n{len(erros)} erro(s), {len(avisos)} aviso(s).")
    sys.exit(1 if erros else 0)


# --------------------------------------------------------------------------- painel

def normalizar_texto(texto: str) -> str:
    return re.sub(r"\s+", " ", texto.strip().lower())


def cmd_painel(args: argparse.Namespace) -> None:
    """Tudo o que o painel mostra, num JSON só. Nunca altera arquivos e nunca sai por um erro de leitura."""
    try:
        manifesto = carregar_manifesto()
    except (OSError, json.JSONDecodeError, UnicodeDecodeError) as erro:
        CTX.errar(f"modulos.json ilegível: {str(erro).splitlines()[0]}", "dados/modulos.json")
        manifesto = {"modulos": []}
    manifesto.setdefault("modulos", [])
    conferir_valores(manifesto)
    limiar = CTX.cfg["limiar"]

    status = {r["num"]: r for r in calcular_status(manifesto, manifesto["modulos"], painel=True)}
    modulos = []
    todos = []
    for m in manifesto["modulos"]:
        s = status[m["num"]]
        problemas = {sev: [] for sev in SEVERIDADES}
        caminho = CTX.dados / "resumos" / f"{m['num']}.txt"
        if caminho.exists():
            try:
                for p in ler_resumo(caminho)["problemas"]:
                    item = {"txt": omitir_segredos(p["txt"]), "evid": omitir_segredos(p["evid"])}
                    problemas[p["sev"]].append(item)
                    todos.append({**item, "sev": p["sev"], "num": m["num"]})
            except (OSError, UnicodeDecodeError) as erro:
                CTX.errar(f"{m['num']}: resumo ilegível: {erro}", f"dados/resumos/{m['num']}.txt")
        elif not pendente(m):
            CTX.errar(f"{m['num']}: resumo ausente dados/resumos/{m['num']}.txt", f"dados/resumos/{m['num']}.txt")
        for aviso in s["_avisos"]:
            CTX.avisar(f"{m['num']}: {aviso}", "dados/modulos.json")
        alteracoes = s["alteracoes"]
        modulos.append({
            "num": m["num"], "titulo": m["titulo"], "arquivo": m["arquivo"], "alteracoes": alteracoes,
            "analisado": bool(m.get("analisado")), "pendente": pendente(m),
            "desatualizado": alteracoes is not None and alteracoes >= limiar, "problemas": problemas,
            "alterados": [{"lado": l, "arquivo": c, "origem": o} for l, c, o in s["_mudancas"]],
            "avisos": s["_avisos"],
        })

    criticos: dict[str, dict] = {}
    for p in todos:
        if p["sev"] != "Crítica":
            continue
        chave = normalizar_texto(p["txt"])
        grupo = criticos.setdefault(chave, {"txt": p["txt"], "evid": p["evid"], "modulos": []})
        if p["num"] not in grupo["modulos"]:
            grupo["modulos"].append(p["num"])

    benchmarks = []
    try:
        for b in carregar_benchmarks():
            benchmarks.append({"titulo": omitir_segredos(b.get("titulo", b["arquivo"])), "data": b.get("data", ""),
                               "resumo": omitir_segredos(b.get("resumo", "")), "arquivo": b["arquivo"],
                               "destaques": [omitir_segredos(d) for d in b["destaques"]]})
    except (OSError, UnicodeDecodeError) as erro:
        CTX.errar(f"benchmarks ilegíveis: {erro}", "docs")

    try:
        sem_dono, _ = calcular_cobertura(manifesto, args.profundidade)
        cobertura = cobertura_json(sem_dono)
    except RuntimeError as erro:
        CTX.errar(f"cobertura falhou: {str(erro).splitlines()[0]}")
        cobertura = {"total": 0, "grupos": []}

    erros, avisos = coletar_validacao(manifesto, manifesto["modulos"])
    vistos = set()
    unicos = []
    for item in erros:
        chave = item["txt"]
        if chave not in vistos:
            vistos.add(chave)
            unicos.append(item)
    unicos.sort(key=lambda x: not x["segredo"])

    heads = {}
    for nome in repositorios(manifesto):
        repo = repo_dir(manifesto, nome)
        heads[nome] = head(repo) if repo else None

    saida = {
        "raiz": str(CTX.raiz),
        "heads": heads,
        "limiar": limiar,
        "modulos": modulos,
        "criticos": list(criticos.values()),
        "contagem": {sev: sum(1 for p in todos if p["sev"] == sev) for sev in SEVERIDADES},
        "benchmarks": benchmarks,
        "validacao": {"erros": unicos, "avisos": avisos},
        "cobertura": cobertura,
    }
    print(json.dumps(saida, ensure_ascii=False, indent=2 if args.json else None))


# --------------------------------------------------------------------------- marcar

def cmd_marcar(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    shas = {lado: head(r) for lado in lados(manifesto) if (r := repo_dir(manifesto, lado))}
    hoje = dt.date.today().isoformat()
    for m in selecionar(manifesto, args.modulos):
        m["analisado"] = {**shas, "data": hoje}
        print(f"{m['num']} marcado como analisado em {hoje} ({', '.join(f'{k} {v}' for k, v in shas.items())})")
    salvar_manifesto(manifesto)


# --------------------------------------------------------------------------- prompt

def bloco_escopo(manifesto: dict, m: dict) -> str:
    excluir = ", ".join(m["escopo"].get("excluir", [])) or "nenhum"
    if not CTX.tem_config:
        escopo_b = "\n".join(f"  - {p}" for p in m["escopo"].get("backend", []))
        escopo_f = "\n".join(f"  - {p}" for p in m["escopo"].get("frontend", [])) or "  - (sem frontend)"
        return (f"- Backend:\n{escopo_b}\n- Excluir (pertencem a outro módulo): {excluir}\n"
                f"- Frontend:\n{escopo_f}")
    linhas = []
    for nome, caminho in repositorios(manifesto).items():
        destino = caminho_repo(caminho)
        globs = "\n".join(f"  - {p}" for p in m["escopo"].get(nome, [])) or "  - (nada neste repositório)"
        linhas.append(f"- {nome} ({destino or caminho}):\n{globs}")
    linhas.append(f"- Excluir (pertencem a outro módulo): {excluir}")
    return "\n".join(linhas)


def texto_stack(manifesto: dict) -> str:
    if not CTX.tem_config:
        frontend = (CTX.raiz / repositorios(manifesto).get("frontend", "../frontend")).resolve()
        return CTX.cfg["stack"].format(raiz=CTX.raiz, frontend=frontend)
    repos = repositorios(manifesto)
    texto = f"do projeto em {CTX.raiz} (stack: {CTX.cfg['stack']}"
    if len(repos) > 1 or next(iter(repos.values())) != ".":
        texto += "; repositórios: " + ", ".join(f"{n} em {caminho_repo(c) or c}" for n, c in repos.items())
    return texto + ")"


def texto_proibidos() -> str:
    if not CTX.tem_config:
        return CTX.cfg["regra_banco"]
    extras = [p for p in CTX.cfg.get("proibidos") or [] if isinstance(p, str) and p.strip()]
    sufixo = ", nem: " + ", ".join(f"`{p.strip()}`" for p in extras) if extras else ""
    return CTX.cfg["regra_banco"].format(extras=sufixo)


def cmd_prompt(args: argparse.Namespace) -> None:
    manifesto = carregar_manifesto()
    (m,) = selecionar(manifesto, [args.modulo])
    base = (SKILL_DIR / "references" / "prompt-modulo.md").read_text(encoding="utf-8")
    bloco = base.split("<!-- PROMPT -->", 1)[1].strip()
    pagina = CTX.manual / "modulos" / m["arquivo"]
    modo = "ATUALIZAÇÃO" if pagina.exists() and not args.do_zero else "CRIAÇÃO"
    alteracoes = "(não aplicável)"
    if modo == "ATUALIZAÇÃO":
        mudancas = []
        for lado in lados(manifesto):
            repo, base_sha = repo_dir(manifesto, lado), analisado_de(m, lado)
            if repo and base_sha:
                mudancas += [f"  - {lado}: {c} ({o})" for c, o in sorted(arquivos_alterados(repo, base_sha).items())
                             if no_escopo(c, m, lado)]
        alteracoes = "\n".join(mudancas[:200]) or "  - nenhuma alteração detectada no escopo (revise mesmo assim)"
    trocas = {
        "{{MODO}}": modo, "{{ACAO}}": "atualizar" if modo == "ATUALIZAÇÃO" else "criar", "{{NUM}}": m["num"],
        "{{TITULO}}": m["titulo"], "{{ARQUIVO}}": m["arquivo"], "{{STACK}}": texto_stack(manifesto),
        "{{RAIZ}}": str(CTX.raiz), "{{ESCOPO}}": bloco_escopo(manifesto, m),
        "{{ANALISADO}}": json.dumps(m.get("analisado", {}), ensure_ascii=False), "{{ALTERACOES}}": alteracoes,
        "{{OUTROS_MODULOS}}": "; ".join(f"{x['num']} {x['titulo']}" for x in manifesto["modulos"] if x["num"] != m["num"]),
        "{{EXEMPLOS}}": CTX.cfg["exemplos"], "{{DOCS}}": CTX.cfg["docs"], "{{EVIDENCIA}}": CTX.cfg["evidencia"],
        "{{PROIBIDOS}}": texto_proibidos(),
    }
    for chave, valor in trocas.items():
        bloco = bloco.replace(chave, valor)
    print(bloco)


# --------------------------------------------------------------------------- CLI

def montar_parser() -> argparse.ArgumentParser:
    raiz = argparse.ArgumentParser(add_help=False)
    raiz.add_argument("--raiz", default=argparse.SUPPRESS,
                      help="pasta que tem manual_tecnico/ (ou cuja subpasta tem); padrão: a raiz do git")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter,
                                parents=[raiz])
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("status", help="módulos desatualizados desde a última análise", parents=[raiz])
    s.add_argument("modulos", nargs="*", help="números dos módulos (padrão: todos)")
    s.add_argument("--detalhe", action="store_true", help="lista os arquivos alterados")
    s.add_argument("--max-arquivos", type=int, default=15)
    s.add_argument("--limiar", type=int, default=None,
                   help="nº mínimo de arquivos para marcar DESATUALIZADO (padrão: o do config.json, ou 3)")
    s.add_argument("--json", action="store_true")
    s.set_defaults(func=cmd_status)

    c = sub.add_parser("cobertura", help="arquivos de domínio sem módulo", parents=[raiz])
    c.add_argument("--profundidade", type=int, default=4)
    c.add_argument("--detalhe", action="store_true")
    c.add_argument("--json", action="store_true")
    c.set_defaults(func=cmd_cobertura)

    pn = sub.add_parser("painel", help="o que o painel do ec-studio mostra, em JSON", parents=[raiz])
    pn.add_argument("--json", action="store_true", help="JSON indentado (a saída é sempre JSON)")
    pn.add_argument("--profundidade", type=int, default=2, help="profundidade dos grupos de código sem módulo")
    pn.set_defaults(func=cmd_painel)

    i = sub.add_parser("indice", help="regenera index.html", parents=[raiz])
    i.set_defaults(func=cmd_indice)

    v = sub.add_parser("validar", help="valida páginas, resumos e segredos", parents=[raiz])
    v.add_argument("modulos", nargs="*")
    v.set_defaults(func=cmd_validar)

    m = sub.add_parser("marcar", help="registra o commit atual como analisado", parents=[raiz])
    m.add_argument("modulos", nargs="+", help="números dos módulos ou 'todos'")
    m.set_defaults(func=cmd_marcar)

    pr = sub.add_parser("prompt", help="prompt do subagente para um módulo", parents=[raiz])
    pr.add_argument("modulo")
    pr.add_argument("--do-zero", action="store_true", help="reescreve a página inteira em vez de atualizar")
    pr.set_defaults(func=cmd_prompt)
    return p


def main(argv: list[str] | None = None) -> None:
    args = montar_parser().parse_args(argv)
    raiz = achar_raiz(getattr(args, "raiz", None))
    try:
        configurar(raiz)
    except ConfigInvalida as erro:
        print(f"config.json inválido: {erro}", file=sys.stderr)
        sys.exit(3)
    args.func(args)


if __name__ == "__main__":
    main()
