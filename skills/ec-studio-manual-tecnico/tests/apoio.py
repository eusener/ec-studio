"""Apoio dos testes do manual.py: monta as fixtures num diretório temporário e roda um script nelas.

As fixtures moram em fixtures/ como arquivos soltos; aqui elas viram repositórios git com autor e datas
fixos, para os hashes dos commits saírem iguais em toda execução.
"""
from __future__ import annotations

import datetime as dt
import importlib.util
import os
import shutil
import subprocess
import sys
from pathlib import Path

TESTES = Path(__file__).resolve().parent
SKILL = TESTES.parent
FIXTURES = TESTES / "fixtures"
SCRIPT = SKILL / "scripts" / "manual.py"
ORIGINAL = FIXTURES / "original" / "manual-tecnico" / "scripts" / "manual.py"

_GIT_ENV = {
    "GIT_AUTHOR_NAME": "Teste",
    "GIT_AUTHOR_EMAIL": "teste@exemplo.invalid",
    "GIT_COMMITTER_NAME": "Teste",
    "GIT_COMMITTER_EMAIL": "teste@exemplo.invalid",
    "GIT_CONFIG_GLOBAL": os.devnull,
    "GIT_CONFIG_NOSYSTEM": "1",
}


def git(repo: Path, *args: str, data: str = "2026-12-01T10:00:00+00:00") -> str:
    env = {**os.environ, **_GIT_ENV, "GIT_AUTHOR_DATE": data, "GIT_COMMITTER_DATE": data}
    r = subprocess.run(["git", "-C", str(repo), *args], env=env, capture_output=True, text=True, check=True)
    return r.stdout.strip()


def commit(repo: Path, mensagem: str, data: str) -> str:
    git(repo, "add", "-A", data=data)
    git(repo, "commit", "-q", "--no-gpg-sign", "-m", mensagem, data=data)
    return git(repo, "rev-parse", "--short", "HEAD")


def iniciar(repo: Path) -> None:
    git(repo, "init", "-q", "-b", "main")


def trocar(arquivo: Path, trocas: dict[str, str]) -> None:
    texto = arquivo.read_text(encoding="utf-8")
    for chave, valor in trocas.items():
        texto = texto.replace(chave, valor)
    arquivo.write_text(texto, encoding="utf-8")


def construir_core(destino: Path) -> Path:
    """Fixture no formato do corePlatform: `backend` (com o manual) e `frontend`. Devolve a raiz do manual.

    O commit base é o `analisado` de todos os módulos; um segundo commit no backend traz o manifesto com os
    hashes e 4 arquivos novos no escopo do módulo 05, que fica desatualizado.
    """
    origem = FIXTURES / "core"
    backend, frontend = destino / "backend", destino / "frontend"
    shutil.copytree(origem / "backend", backend)
    shutil.copytree(origem / "frontend", frontend)
    for repo in (backend, frontend):
        iniciar(repo)
    base_b = commit(backend, "base", "2026-12-01T10:00:00+00:00")
    base_f = commit(frontend, "base", "2026-12-01T10:00:00+00:00")
    trocar(backend / "manual_tecnico" / "dados" / "modulos.json",
           {"{{BASE_BACKEND}}": base_b, "{{BASE_FRONTEND}}": base_f})
    shutil.copytree(origem / "mudancas" / "backend", backend, dirs_exist_ok=True)
    commit(backend, "pagamentos", "2026-12-03T10:00:00+00:00")
    return backend


def construir_py(destino: Path) -> Path:
    """Fixture de um projeto Python, um repositório só, com `config.json`. Devolve a raiz do manual."""
    raiz = destino / "py"
    shutil.copytree(FIXTURES / "py", raiz)
    iniciar(raiz)
    base = commit(raiz, "base", "2026-12-01T10:00:00+00:00")
    trocar(raiz / "manual_tecnico" / "dados" / "modulos.json", {"{{BASE_APP}}": base})
    commit(raiz, "manifesto", "2026-12-02T10:00:00+00:00")
    return raiz


def rodar(script: Path, cwd: Path, *args: str) -> tuple[int, str, str]:
    r = subprocess.run([sys.executable, str(script), *args], cwd=cwd, capture_output=True, text=True)
    return r.returncode, r.stdout, r.stderr


def normalizar(texto: str, raiz: Path) -> str:
    """Troca o diretório temporário por <RAIZ> e a data de hoje por <HOJE>."""
    texto = texto.replace(str(raiz.parent), "<RAIZ>")
    hoje = dt.date.today()
    return texto.replace(hoje.strftime("%d/%m/%Y"), "<HOJE>").replace(hoje.isoformat(), "<HOJE>")


def importar_manual():
    """O manual.py do plugin como módulo, sem rodar main()."""
    spec = importlib.util.spec_from_file_location("manual_plugin", SCRIPT)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo
