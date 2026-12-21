"""Testes do qualidade.py do plugin. Rode com:

    python3 -m unittest discover mods/ec-studio/skills/qualidade/tests

A primeira linha da docstring de cada teste que cobre um cenário da spec
test-management (change testing-tab) é o nome dele: a conferência da change
procura esses nomes aqui.
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent / "scripts"))

import qualidade as q  # noqa: E402

SAIDAS = AQUI / "fixtures" / "saidas"
RAIZ_FIXTURE = Path("/projeto")


def saida(nome: str) -> str:
    return (SAIDAS / nome).read_text(encoding="utf-8")


def execucao(tipo: str, testes: list[tuple[str, str, str]] | list[dict], carimbo: str, **mais) -> dict:
    lista = [
        t if isinstance(t, dict) else {"arquivo": t[0], "nome": t[1], "id": t[1], "estado": t[2], "ms": 1.0, "mensagem": ""}
        for t in testes
    ]
    return {"carimbo": carimbo, "runner": "pest", "tipo": tipo, "comando": ["vendor/bin/pest"], "duracao_ms": 10, "saida": 0,
            "tempo_esgotado": False, "saida_inicio": "", "sem_resultado": False, "aviso": None, "testes": lista, "cobertura": None, **mais}


class Raiz(unittest.TestCase):
    """Uma raiz de projeto temporária por teste."""

    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.raiz = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def arquivo(self, relativo: str, texto: str = "") -> Path:
        caminho = self.raiz / relativo
        caminho.parent.mkdir(parents=True, exist_ok=True)
        caminho.write_text(texto, encoding="utf-8")
        return caminho

    def config(self, **campos) -> bytes:
        base = {"runner": "pest", **q.RUNNERS["pest"]}
        base.update(campos)
        texto = json.dumps(base, ensure_ascii=False, indent=2) + "\n"
        self.arquivo("qualidade/config.json", texto)
        return texto.encode("utf-8")

    def gravar(self, *execucoes: dict) -> None:
        for e in execucoes:
            q.gravar_execucao(self.raiz, dict(e))

    def runner_falso(self, junit: str, codigo: int = 0) -> None:
        """Um runner que grava `junit` no caminho que vem depois de --log-junit e sai com `codigo`."""
        self.arquivo(
            "falso.py",
            "import sys, pathlib\n"
            "args = sys.argv[1:]\n"
            "if '--log-junit' in args:\n"
            "    alvo = pathlib.Path(args[args.index('--log-junit') + 1])\n"
            "    alvo.parent.mkdir(parents=True, exist_ok=True)\n"
            f"    alvo.write_text({junit!r})\n"
            "print('rodou', ' '.join(args))\n"
            f"sys.exit({codigo})\n",
        )
        self.config(comando=[sys.executable, "falso.py"], comando_cobertura=[sys.executable, "falso.py"])


JUNIT_42 = (
    '<testsuites><testsuite name="Feature" file="tests/Feature/LoginTest.php">'
    + "".join(f'<testcase name="passa {i}" file="tests/Feature/LoginTest.php::passa {i}" time="0.01"/>' for i in range(40))
    + '<testcase name="login com senha errada" file="tests/Feature/LoginTest.php::login com senha errada" time="0.02">'
    + "<failure>Failed asserting that 4 is identical to 5.</failure></testcase>"
    + '<testcase name="outra falha" file="tests/Feature/LoginTest.php::outra falha" time="0.02"><failure>x</failure></testcase>'
    + "</testsuite></testsuites>"
)


# ── Detecção e config ────────────────────────────────────────────────────────


class Deteccao(Raiz):
    def test_projeto_laravel_com_pest(self) -> None:
        """Projeto Laravel com Pest: grava o config e o .gitignore, e devolve o hash do que gravou."""
        self.arquivo("vendor/bin/pest")
        feito = q.cmd_detectar(self.raiz, gravar=True)
        self.assertEqual(feito["runner"], "pest")
        self.assertTrue(feito["gravado"])
        self.assertEqual(json.loads((self.raiz / "qualidade/config.json").read_text())["runner"], "pest")
        self.assertEqual((self.raiz / "qualidade/.gitignore").read_text(), "tmp/\n")
        self.assertEqual(feito["hash"], q.hash_de((self.raiz / "qualidade/config.json").read_bytes()))

    def test_mod_do_claude_code(self) -> None:
        """Mod do Claude Code: com plugin.json e vendor/bin/pest, o runner é claude-plugin."""
        self.arquivo(".claude-plugin/plugin.json", "{}")
        self.arquivo("vendor/bin/pest")
        self.assertEqual(q.cmd_detectar(self.raiz, gravar=False)["runner"], "claude-plugin")

    def test_nada_detectado(self) -> None:
        """Nada detectado: nenhum arquivo é gravado."""
        feito = q.cmd_detectar(self.raiz, gravar=True)
        self.assertIsNone(feito["runner"])
        self.assertFalse((self.raiz / "qualidade").exists())

    def test_ordem_dos_marcadores(self) -> None:
        casos = [
            ({"vendor/bin/phpunit": ""}, "phpunit"),
            ({"package.json": '{"devDependencies": {"vitest": "1"}}'}, "vitest"),
            ({"package.json": '{"devDependencies": {"jest": "29"}}'}, "jest"),
            ({"pyproject.toml": "[tool.pytest.ini_options]\n"}, "pytest"),
            ({"requirements-dev.txt": "pytest==8\n"}, "pytest"),
            ({"go.mod": "module x\n"}, "go"),
            ({"vendor/bin/pest": "", "vendor/bin/phpunit": ""}, "pest"),
        ]
        for arquivos, esperado in casos:
            with self.subTest(esperado=esperado), tempfile.TemporaryDirectory() as outra:
                for nome, texto in arquivos.items():
                    caminho = Path(outra) / nome
                    caminho.parent.mkdir(parents=True, exist_ok=True)
                    caminho.write_text(texto)
                self.assertEqual(q.detectar_runner(Path(outra)), esperado)

    def test_config_existente_nao_e_regravado(self) -> None:
        self.arquivo("vendor/bin/pest")
        self.arquivo("qualidade/config.json", '{"comando": ["x"], "formato": "junit"}')
        feito = q.cmd_detectar(self.raiz, gravar=True)
        self.assertFalse(feito["gravado"])
        self.assertEqual((self.raiz / "qualidade/config.json").read_text(), '{"comando": ["x"], "formato": "junit"}')


class Config(Raiz):
    def test_comando_ajustado_a_mao(self) -> None:
        """Comando ajustado à mão: o argv é a concatenação, com {res} trocado."""
        self.config(comando=["vendor/bin/pest", "--parallel"])
        config, _ = q.ler_config(self.raiz)
        self.assertEqual(
            q.montar_argv(config, "todos", None, []),
            ["vendor/bin/pest", "--parallel", "--log-junit", "qualidade/tmp/resultado.xml"],
        )

    def test_config_invalido(self) -> None:
        """Config inválido: a aba mostra o erro, e nada roda."""
        self.arquivo("qualidade/config.json", "{ não é json")
        feito = q.cmd_rodar(self.raiz, "todos", None, None)
        self.assertTrue(feito["erro"].startswith("qualidade/config.json inválido: "))
        self.assertFalse((self.raiz / "qualidade/execucoes").exists())
        self.assertIsNotNone(q.cmd_painel(self.raiz)["config_erro"])

    def test_config_sem_comando_ou_formato(self) -> None:
        for campos in ({"formato": "junit"}, {"comando": ["x"]}, {"comando": ["x"], "formato": "tap"}):
            with self.subTest(campos=campos):
                self.arquivo("qualidade/config.json", json.dumps(campos))
                self.assertIn("inválido", q.cmd_rodar(self.raiz, "todos", None, None)["erro"])

    def test_so_argv_nao_roda(self) -> None:
        conteudo = self.config(comando=["vendor/bin/pest", "--parallel"])
        feito = q.cmd_rodar(self.raiz, "todos", None, None, so_argv=True)
        self.assertEqual(feito, {"argv": ["vendor/bin/pest", "--parallel", "--log-junit", "qualidade/tmp/resultado.xml"], "hash": q.hash_de(conteudo), "aviso": None})
        self.assertFalse((self.raiz / "qualidade/execucoes").exists())
        self.assertFalse((self.raiz / "qualidade/tmp").exists())

    def test_config_mudou_depois_da_confirmacao(self) -> None:
        """Config mudou depois da confirmação: o hash não bate e nada roda."""
        aprovado = q.hash_de(self.config())
        self.config(comando=["outro"])
        feito = q.cmd_rodar(self.raiz, "todos", None, aprovado)
        self.assertEqual(feito["erro"], "o config mudou desde a confirmação")
        self.assertFalse((self.raiz / "qualidade/execucoes").exists())

    def test_cobertura_em_pasta_para_json_summary(self) -> None:
        config = {"runner": "vitest", **q.RUNNERS["vitest"]}
        self.assertIn("--coverage.reportsDirectory=qualidade/tmp/cov", q.montar_argv(config, "cobertura", None, []))


# ── Argv dos filtros ─────────────────────────────────────────────────────────


class Filtros(unittest.TestCase):
    def config(self, runner: str) -> dict:
        return {"runner": runner, **q.RUNNERS[runner]}

    def test_rodar_o_arquivo_do_cursor(self) -> None:
        """Rodar o arquivo do cursor: o caminho entra no fim do argv."""
        argv = q.montar_argv(self.config("pest"), "arquivo", "tests/Feature/LoginTest.php", [])
        self.assertEqual(argv[-1], "tests/Feature/LoginTest.php")
        go = q.montar_argv(self.config("go"), "arquivo", "calc", [])
        self.assertEqual(go, ["go", "test", "-json", "./calc"])

    def test_so_os_que_falharam(self) -> None:
        """Só os que falharam: cada nome escapado, sem virar expressão regular."""
        falhas = [{"nome": "it login (regex [x]+)", "id": "it login (regex [x]+)"}, {"nome": "outro", "id": "outro"}]
        pest = q.montar_argv(self.config("pest"), "falhados", None, falhas)
        self.assertEqual(pest[-1], r"--filter=it\ login\ \(regex\ \[x\]\+\)|outro")
        vitest = q.montar_argv(self.config("vitest"), "falhados", None, falhas)
        self.assertEqual(vitest[-2:], ["-t", r"it\ login\ \(regex\ \[x\]\+\)|outro"])
        aninhado = q.montar_argv(self.config("vitest"), "falhados", None, [{"nome": "conta > divide (ação)", "id": "conta divide (ação)"}])
        for alvo in ("conta > divide (ação)", "conta divide (ação)"):
            self.assertRegex(alvo, f"^{aninhado[-1]}$")
        self.assertNotRegex("conta >> divide (ação)", aninhado[-1])
        pytest = q.montar_argv(self.config("pytest"), "falhados", None, [{"nome": "t", "id": "tests/a.py::T::t"}])
        self.assertEqual(pytest[-1], "tests/a.py::T::t")
        go = q.montar_argv(self.config("go"), "falhados", None, [{"nome": "TestA/sub", "id": "TestA/sub"}, {"nome": "TestB", "id": "TestB"}])
        self.assertEqual(go[-2:], ["-run", "^(TestA|TestB)$"])

    def test_cobertura_do_vitest_com_falha(self) -> None:
        """Sem esta opção, o Vitest não grava a cobertura quando um teste falha."""
        self.assertIn("--coverage.reportOnFailure", q.montar_argv(self.config("vitest"), "cobertura", None, []))

    def test_runner_que_so_roda_tudo_argv(self) -> None:
        config = self.config("claude-plugin")
        self.assertEqual(q.montar_argv(config, "falhados", None, [{"nome": "x", "id": "x"}]), ["claude", "plugin", "test"])


# ── Leitura dos formatos reais ───────────────────────────────────────────────


class Formatos(unittest.TestCase):
    def test_junit_do_pest(self) -> None:
        testes = q.ler_junit(saida("pest-junit.xml"), RAIZ_FIXTURE, "pest")
        por_nome = {t["nome"]: t for t in testes}
        falha = por_nome["it login com senha errada (regex [x]+)"]
        self.assertEqual(falha["arquivo"], "tests/Feature/LoginTest.php")
        self.assertEqual(falha["estado"], "falhou")
        self.assertTrue(falha["mensagem"].startswith("Failed asserting that 4 is identical to 5."))
        self.assertEqual(por_nome["it pulado por enquanto"]["estado"], "pulado")
        self.assertEqual(por_nome["soma simples"]["arquivo"], "tests/Unit/CalcTest.php")
        self.assertEqual(len(testes), 4)

    def test_junit_do_vitest(self) -> None:
        testes = q.ler_junit(saida("vitest-junit.xml"), RAIZ_FIXTURE, "vitest")
        self.assertEqual(len(testes), 45)
        falhas = [t for t in testes if t["estado"] == "falhou"]
        self.assertEqual(len(falhas), 1)
        self.assertEqual(falhas[0]["arquivo"], "e2e/extension.spec.ts")
        self.assertIn("Playwright Test did not expect", falhas[0]["mensagem"])
        self.assertTrue(all(" > " not in t["id"] for t in testes))

    def test_junit_do_pytest(self) -> None:
        with tempfile.TemporaryDirectory() as raiz:
            (Path(raiz) / "tests").mkdir()
            (Path(raiz) / "tests/test_calc.py").write_text("")
            testes = q.ler_junit(saida("pytest-junit.xml"), Path(raiz), "pytest")
        por_nome = {t["nome"]: t for t in testes}
        self.assertEqual(por_nome["test_soma_falha"]["estado"], "falhou")
        self.assertIn("assert 4 == 5", por_nome["test_soma_falha"]["mensagem"])
        self.assertEqual(por_nome["test_pulado"]["estado"], "pulado")
        self.assertEqual(por_nome["test_dentro_da_classe"]["arquivo"], "tests/test_calc.py")
        self.assertEqual(por_nome["test_dentro_da_classe"]["id"], "tests/test_calc.py::TestGrupo::test_dentro_da_classe")

    def test_json_do_jest(self) -> None:
        testes = q.ler_jest(saida("jest.json"), RAIZ_FIXTURE)
        self.assertEqual(len(testes), 20)
        falha = next(t for t in testes if t["estado"] == "falhou")
        self.assertEqual(falha["arquivo"], "src/__tests__/modulo1.test.ts")
        self.assertEqual(falha["nome"], "grupo 1 caso 1")
        self.assertIn("Expected: 3", falha["mensagem"])

    def test_json_do_go(self) -> None:
        with tempfile.TemporaryDirectory() as raiz:
            (Path(raiz) / "go.mod").write_text("module exemplo.local/calc\n")
            testes = q.ler_go(saida("go-test.json"), Path(raiz))
        por_nome = {t["nome"]: t for t in testes}
        self.assertEqual(set(por_nome), {"TestSoma", "TestDivideFalha", "TestPulado"})
        self.assertEqual(por_nome["TestDivideFalha"]["estado"], "falhou")
        self.assertIn("esperava 3, veio 2", por_nome["TestDivideFalha"]["mensagem"])
        self.assertEqual(por_nome["TestPulado"]["estado"], "pulado")
        self.assertEqual(por_nome["TestSoma"]["arquivo"], "calc")

    def test_texto_do_claude_plugin_test(self) -> None:
        testes = q.ler_bun(saida("claude-plugin.txt"))
        self.assertEqual([(t["arquivo"], t["estado"]) for t in testes], [("tests/a.test.ts", "passou"), ("tests/a.test.ts", "falhou"), ("tests/b.test.ts", "passou")])
        falha = testes[1]
        self.assertEqual(falha["nome"], "divisão falha: dois por dois")
        self.assertEqual(falha["ms"], 0.78)
        self.assertIn("Expected: 3", falha["mensagem"])
        self.assertIn("Received: 2", falha["mensagem"])

    def test_texto_do_claude_plugin_arquivo_que_nao_carregou(self) -> None:
        texto = "tests/a.test.ts:\n(fail) the file did not load\n  Export named 'x' not found.\n\n 0 pass\n 1 fail\n"
        testes = q.ler_bun(texto)
        self.assertEqual(len(testes), 1)
        self.assertIsNone(testes[0]["ms"])
        self.assertEqual(testes[0]["mensagem"], "Export named 'x' not found.")

    def test_clover(self) -> None:
        lida = q.ler_clover(saida("pest-clover.xml"), RAIZ_FIXTURE)
        self.assertEqual(lida["total"], 50.0)
        self.assertEqual(lida["arquivos"], [{"arquivo": "app/Calc.php", "pct": 50.0, "sem_cobertura": [[13, 13]]}])

    def test_json_summary(self) -> None:
        lida = q.ler_json_summary(saida("jest-coverage-summary.json"), RAIZ_FIXTURE)
        self.assertEqual(lida["total"], 0.0)
        self.assertEqual([a["arquivo"] for a in lida["arquivos"]], ["src/arquivo1.ts", "src/arquivo2.ts", "src/arquivo3.ts"])

    def test_pytest_cov(self) -> None:
        lida = q.ler_pytest_cov(saida("pytest-cov.json"), RAIZ_FIXTURE)
        self.assertEqual(lida["total"], 87.5)
        calc = next(a for a in lida["arquivos"] if a["arquivo"] == "app/calc.py")
        self.assertEqual(calc, {"arquivo": "app/calc.py", "pct": 75.0, "sem_cobertura": [[5, 5]]})

    def test_go_cover(self) -> None:
        with tempfile.TemporaryDirectory() as raiz:
            (Path(raiz) / "go.mod").write_text("module exemplo.local/calc\n")
            lida = q.ler_go_cover(saida("go.cover"), Path(raiz))
        self.assertEqual(lida["total"], 60.0)
        self.assertEqual(lida["arquivos"], [{"arquivo": "calc/calc.go", "pct": 60.0, "sem_cobertura": [[7, 8], [12, 12]]}])

    def test_arredondamento_meio_para_cima(self) -> None:
        self.assertEqual(q.arredondar(72.55), 72.6)
        self.assertEqual(q.arredondar(72.549), 72.5)


# ── Execução ─────────────────────────────────────────────────────────────────


class Execucao(Raiz):
    def test_suite_com_falha(self) -> None:
        """Suíte com falha: 40 passaram e 2 falharam, com os arquivos e as mensagens."""
        self.runner_falso(JUNIT_42, codigo=1)
        feito = q.cmd_rodar(self.raiz, "todos", None, None)
        self.assertNotIn("erro", feito)
        resumo = q.cmd_painel(self.raiz)["ultima"]
        self.assertEqual(resumo["contagem"], {"passou": 40, "falhou": 2, "pulado": 0})
        self.assertEqual(feito["saida"], 1)
        self.assertFalse(feito["sem_resultado"])

    def test_comando_quebrado(self) -> None:
        """Comando quebrado: sai com 255 sem resultado, e as primeiras linhas da saída ficam."""
        self.arquivo("quebra.py", "import sys\nfor i in range(60):\n    print('linha', i)\nsys.exit(255)\n")
        self.config(comando=[sys.executable, "quebra.py"])
        feito = q.cmd_rodar(self.raiz, "todos", None, None)
        self.assertEqual(feito["saida"], 255)
        self.assertTrue(feito["sem_resultado"])
        self.assertEqual(len(feito["saida_inicio"].splitlines()), q.MAX_LINHAS_SAIDA)

    def test_comando_que_nao_existe(self) -> None:
        self.config(comando=["nao-existe-este-runner"])
        feito = q.cmd_rodar(self.raiz, "todos", None, None)
        self.assertEqual(feito["saida"], 127)
        self.assertIn("comando não encontrado", feito["saida_inicio"])

    def test_x_sem_falhas(self) -> None:
        """x sem falhas: nada roda."""
        self.config()
        self.gravar(execucao("todos", [("a", "t", "passou")], "2026-01-01T00-00-00-000"))
        feito = q.cmd_rodar(self.raiz, "falhados", None, None)
        self.assertEqual(feito["erro"], "nenhum teste falhou na última execução")

    def test_so_os_que_falharam_le_a_execucao_mais_recente(self) -> None:
        self.runner_falso(JUNIT_42)
        self.gravar(
            execucao("todos", [("a", "velha", "falhou")], "2026-01-01T00-00-00-000"),
            execucao("arquivo", [("a", "nova", "falhou"), ("a", "boa", "passou")], "2026-01-02T00-00-00-000"),
        )
        feito = q.cmd_rodar(self.raiz, "falhados", None, None)
        self.assertEqual(feito["comando"][-1], "--filter=nova")

    def test_runner_que_so_roda_tudo(self) -> None:
        """Runner que só roda tudo: a e x no claude-plugin rodam a suíte, com o aviso."""
        self.arquivo("bun.py", "print('tests/a.test.ts:')\nprint('(pass) um [1.00ms]')\n")
        self.config(runner="claude-plugin", formato="bun-texto", comando=[sys.executable, "bun.py"], args_resultado=[], comando_cobertura=None)
        feito = q.cmd_rodar(self.raiz, "arquivo", "tests/a.test.ts", None)
        self.assertEqual(feito["aviso"], "o claude plugin test roda a suíte inteira")
        self.assertEqual(feito["comando"], [sys.executable, "bun.py"])
        self.assertEqual(feito["testes"][0]["nome"], "um")

    def test_execucao_de_outra_sessao(self) -> None:
        """Execução de outra sessão: a trava viva impede outra execução."""
        self.config()
        self.arquivo("qualidade/tmp/rodando.lock", json.dumps({"pid": os.getpid(), "argv": ["x"], "desde": 1}))
        self.assertEqual(q.cmd_rodar(self.raiz, "todos", None, None)["erro"], "outra execução em andamento neste projeto")
        self.assertEqual(q.cmd_painel(self.raiz)["rodando"]["argv"], ["x"])

    def test_trava_velha_e_descartada(self) -> None:
        self.runner_falso(JUNIT_42)
        self.arquivo("qualidade/tmp/rodando.lock", json.dumps({"pid": 2**22 + 12345, "argv": ["x"], "desde": 1}))
        self.assertIsNone(q.cmd_painel(self.raiz)["rodando"])
        self.assertNotIn("erro", q.cmd_rodar(self.raiz, "todos", None, None))
        self.assertFalse((self.raiz / "qualidade/tmp/rodando.lock").exists())

    def test_tempo_esgotado(self) -> None:
        """Tempo esgotado: o grupo de processos é encerrado e a execução fica gravada."""
        self.arquivo(
            "lento.py",
            "import subprocess, sys, time\n"
            "subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)'])\n"
            "print('começou', flush=True)\n"
            "time.sleep(60)\n",
        )
        self.config(comando=[sys.executable, "lento.py"])
        limite, espera = q.LIMITE_S, q.ESPERA_TERM_S
        q.LIMITE_S, q.ESPERA_TERM_S = 1.0, 1.0
        try:
            comeco = time.monotonic()
            feito = q.cmd_rodar(self.raiz, "todos", None, None)
        finally:
            q.LIMITE_S, q.ESPERA_TERM_S = limite, espera
        self.assertLess(time.monotonic() - comeco, 10)
        self.assertTrue(feito["tempo_esgotado"])
        self.assertIn("começou", feito["saida_inicio"])
        self.assertEqual(len(list((self.raiz / "qualidade/execucoes").glob("*.json"))), 1)
        self.assertFalse((self.raiz / "qualidade/tmp/rodando.lock").exists())

    def test_mensagem_e_saida_cortadas(self) -> None:
        grande = "x" * (q.MAX_MENSAGEM + 500)
        self.runner_falso(f'<testsuites><testcase name="t" file="a.php"><failure>{grande}</failure></testcase></testsuites>')
        feito = q.cmd_rodar(self.raiz, "todos", None, None)
        self.assertEqual(len(feito["testes"][0]["mensagem"]), q.MAX_MENSAGEM)

    def test_gitignore_recriado(self) -> None:
        self.runner_falso(JUNIT_42)
        q.cmd_rodar(self.raiz, "todos", None, None)
        self.assertEqual((self.raiz / "qualidade/.gitignore").read_text(), "tmp/\n")

    def test_resultado_antigo_nao_e_relido(self) -> None:
        self.arquivo("qualidade/tmp/resultado.xml", JUNIT_42)
        self.arquivo("nada.py", "pass\n")
        self.config(comando=[sys.executable, "nada.py"])
        self.assertTrue(q.cmd_rodar(self.raiz, "todos", None, None)["sem_resultado"])


# ── Cobertura ────────────────────────────────────────────────────────────────


def com_cobertura(total: float | None, carimbo: str, comando: list[str] | None = None, runner: str = "pest", dica: str | None = None) -> dict:
    cob = {"total": total, "dica": dica, "arquivos": [{"arquivo": "app/b.php", "pct": 10.0}, {"arquivo": "app/a.php", "pct": 90.0}]}
    return execucao("cobertura", [], carimbo, cobertura=cob, comando=comando or ["vendor/bin/pest", "--coverage-clover", "x"], runner=runner)


class Cobertura(Raiz):
    def test_cobertura_com_historico(self) -> None:
        """Cobertura com histórico: 71,4% antes e 72,6% agora dá +1,2 pp."""
        self.gravar(com_cobertura(71.4, "2026-01-01T00-00-00-000"), com_cobertura(72.6, "2026-01-02T00-00-00-000"))
        cob = q.cmd_painel(self.raiz)["cobertura"]
        self.assertEqual((cob["total"], cob["diferenca_pp"], cob["comparavel"]), (72.6, 1.2, True))

    def test_comando_de_cobertura_mudou(self) -> None:
        """Comando de cobertura mudou: sem comparação."""
        self.gravar(com_cobertura(71.4, "2026-01-01T00-00-00-000"), com_cobertura(72.6, "2026-01-02T00-00-00-000", comando=["outro"]))
        cob = q.cmd_painel(self.raiz)["cobertura"]
        self.assertEqual((cob["diferenca_pp"], cob["comparavel"]), (None, False))

    def test_sem_ferramenta_de_cobertura(self) -> None:
        """Sem ferramenta de cobertura: a dica de cada runner, a partir da saída real."""
        self.assertEqual(q.dica_cobertura("pest", saida("pest-sem-driver.txt")), "cobertura indisponível: instale xdebug ou pcov")
        self.assertEqual(q.dica_cobertura("vitest", saida("vitest-sem-cobertura.txt")), "cobertura indisponível: instale @vitest/coverage-v8")
        self.assertEqual(q.dica_cobertura("pytest", saida("pytest-sem-cov.txt")), "cobertura indisponível: instale pytest-cov")

    def test_runner_sem_cobertura(self) -> None:
        """Runner sem cobertura: c não roda no claude-plugin, nem num config sem comando_cobertura."""
        self.config(runner="claude-plugin", formato="bun-texto", comando=["claude"], comando_cobertura=None)
        self.assertEqual(q.cmd_rodar(self.raiz, "cobertura", None, None)["erro"], "cobertura indisponível: o claude plugin test não mede cobertura")
        self.config(comando_cobertura=None)
        self.assertEqual(q.cmd_rodar(self.raiz, "cobertura", None, None)["erro"], "o config não tem comando_cobertura")

    def test_causa_desconhecida(self) -> None:
        """Causa desconhecida: o comando não gravou a cobertura, e o começo da saída fica."""
        self.runner_falso(JUNIT_42)
        feito = q.cmd_rodar(self.raiz, "cobertura", None, None)
        self.assertEqual(feito["cobertura"]["dica"], "o comando não gravou a cobertura")
        cob = q.cmd_painel(self.raiz)["cobertura"]
        self.assertIsNone(cob["total"])
        self.assertIn("rodou", cob["saida_inicio"])
        self.assertEqual(q.cmd_painel(self.raiz)["ultima"]["contagem"]["passou"], 40)

    def test_arquivos_do_menos_coberto(self) -> None:
        config = {"runner": "pest", **q.RUNNERS["pest"]}
        (self.raiz / "qualidade/tmp").mkdir(parents=True)
        (self.raiz / "qualidade/tmp/cobertura.xml").write_text(
            '<coverage><project><file name="b.php"><metrics statements="10" coveredstatements="9"/></file>'
            '<file name="a.php"><metrics statements="10" coveredstatements="1"/></file><metrics statements="20" coveredstatements="10"/></project></coverage>'
        )
        lida = q.ler_cobertura(config, self.raiz)
        self.assertEqual([a["arquivo"] for a in lida["arquivos"]], ["a.php", "b.php"])


# ── Lentos e instáveis ───────────────────────────────────────────────────────


class Lentos(Raiz):
    def test_os_mais_lentos(self) -> None:
        """Os mais lentos: o de 4,2 s vem primeiro, e só da última execução todos."""
        testes = [{"arquivo": "a", "nome": f"t{i}", "id": f"t{i}", "estado": "passou", "ms": 100.0 + i, "mensagem": ""} for i in range(12)]
        testes.append({"arquivo": "a", "nome": "lento", "id": "lento", "estado": "passou", "ms": 4200.0, "mensagem": ""})
        self.gravar(execucao("todos", testes, "2026-01-01T00-00-00-000"), execucao("cobertura", [("a", "x", "passou")], "2026-01-02T00-00-00-000"))
        lentos = q.cmd_painel(self.raiz)["lentos"]
        self.assertEqual(len(lentos), 10)
        self.assertEqual(lentos[0], {"arquivo": "a", "nome": "lento", "ms": 4200.0})

    def test_sem_execucao_completa(self) -> None:
        """Sem execução completa: só a e x no histórico."""
        self.gravar(execucao("arquivo", [("a", "t", "passou")], "2026-01-01T00-00-00-000"), execucao("falhados", [("a", "t", "falhou")], "2026-01-02T00-00-00-000"))
        painel = q.cmd_painel(self.raiz)
        self.assertIsNone(painel["lentos"])
        self.assertIsNotNone(painel["ultima"])

    def historico(self, estados: str, tipo: str = "todos") -> None:
        for i, e in enumerate(estados):
            estado = {"p": "passou", "f": "falhou", "s": "pulado"}[e]
            self.gravar(execucao(tipo, [("tests/a", "envia o e-mail", estado)], f"2026-01-{i + 1:02d}T00-00-00-000"))

    def test_teste_que_alterna(self) -> None:
        """Teste que alterna: 7 passaram e 3 falharam, espalhadas."""
        self.historico("ppfppfppfp")
        self.assertEqual(q.cmd_painel(self.raiz)["instaveis"], [{"arquivo": "tests/a", "nome": "envia o e-mail", "passou": 7, "falhou": 3}])

    def test_teste_sempre_quebrado_nao_e_instavel(self) -> None:
        """Teste sempre quebrado não é instável."""
        self.historico("ffffffffff")
        self.assertEqual(q.cmd_painel(self.raiz)["instaveis"], [])

    def test_falha_consertada_nao_e_instavel(self) -> None:
        """Falha consertada não é instável: falhou nas 3 mais antigas, passou depois, com um x no meio."""
        self.historico("fff")
        self.gravar(execucao("falhados", [("tests/a", "envia o e-mail", "passou")], "2026-01-04T00-00-00-000"))
        for i in range(5, 11):
            self.gravar(execucao("todos", [("tests/a", "envia o e-mail", "passou")], f"2026-01-{i:02d}T00-00-00-000"))
        self.assertEqual(q.cmd_painel(self.raiz)["instaveis"], [])

    def test_pulado_nao_conta_como_troca(self) -> None:
        self.historico("pspsp")
        self.assertEqual(q.cmd_painel(self.raiz)["instaveis"], [])

    def test_so_execucoes_completas_contam(self) -> None:
        self.historico("pfpfp", tipo="arquivo")
        self.assertEqual(q.cmd_painel(self.raiz)["instaveis"], [])


# ── Cenários do OpenSpec ─────────────────────────────────────────────────────


SPEC = """# github-issues Specification

## Requirements

### Requirement: Lote
O lote SHALL criar.

#### Scenario: Lote com filtro
- **WHEN** x
- **THEN** y

#### Scenario: Ação de Ênfase
- **WHEN** x
- **THEN** y
"""

DELTA = """## ADDED Requirements

### Requirement: Exportar
#### Scenario: Exporta CSV
#### Scenario: Exporta JSON
#### Scenario: Exporta vazio

## MODIFIED Requirements

### Requirement: Lista
#### Scenario: Lista ordenada
#### Scenario: Exporta CSV

## REMOVED Requirements

### Requirement: Velho
#### Scenario: Não conta

## ADDED Requirements

#### Scenario: Filtra datas
"""


class Specs(Raiz):
    def preparar(self, testes: list[str]) -> None:
        self.arquivo("openspec/specs/github-issues/spec.md", SPEC)
        self.arquivo("openspec/changes/add-export/specs/export/spec.md", DELTA)
        self.arquivo("openspec/changes/archive/2026-01-01-velha/specs/x/spec.md", DELTA)
        self.gravar(execucao("todos", [("t", nome, "passou") for nome in testes], "2026-01-01T00-00-00-000"))

    def test_cenario_pelo_nome_do_teste(self) -> None:
        """Cenário pelo nome do teste: começo do título, sem maiúsculas nem forma dos acentos."""
        decomposto = "ação de e\u0302nfase: ok"
        self.preparar(["lote com filtro: one issue per visible problem", decomposto])
        linha = next(l for l in q.cmd_painel(self.raiz)["specs"]["linhas"] if l["nome"] == "github-issues")
        self.assertEqual((linha["com_teste"], linha["total"], linha["sem_teste"]), (2, 2, []))
        self.assertEqual(linha["arquivo"], "openspec/specs/github-issues/spec.md")

    def test_change_com_cenarios_sem_teste(self) -> None:
        """Change com cenários sem teste: ADDED e MODIFIED sem repetir, REMOVED fora, archive fora."""
        self.preparar(["Exporta CSV: ok", "exporta json funciona", "lista ordenada"])
        linhas = q.cmd_painel(self.raiz)["specs"]["linhas"]
        self.assertEqual([l["nome"] for l in linhas if l["tipo"] == "change"], ["add-export"])
        change = next(l for l in linhas if l["nome"] == "add-export")
        self.assertEqual((change["com_teste"], change["total"]), (3, 5))
        self.assertEqual(change["sem_teste"], ["Exporta vazio", "Filtra datas"])

    def test_projeto_sem_openspec(self) -> None:
        """Projeto sem OpenSpec: a sub-aba diz isso."""
        self.assertEqual(q.cmd_painel(self.raiz)["specs"], {"existe": False, "completa": False, "linhas": []})

    def test_sem_execucao_completa_lista_sem_contagem(self) -> None:
        self.arquivo("openspec/specs/github-issues/spec.md", SPEC)
        self.gravar(execucao("arquivo", [("t", "lote com filtro", "passou")], "2026-01-01T00-00-00-000"))
        specs = q.cmd_painel(self.raiz)["specs"]
        self.assertFalse(specs["completa"])
        self.assertIsNone(specs["linhas"][0]["com_teste"])
        self.assertEqual(specs["linhas"][0]["sem_teste"], ["Lote com filtro", "Ação de Ênfase"])


# ── Histórico ────────────────────────────────────────────────────────────────


class Historico(Raiz):
    def carimbos(self) -> list[str]:
        return sorted(p.stem for p in (self.raiz / "qualidade/execucoes").glob("*.json"))

    def test_aba_aberta_depois_de_reiniciar(self) -> None:
        """Aba aberta depois de reiniciar: o painel lê a execução mais recente, sem rodar nada."""
        self.gravar(execucao("todos", [("a", "velha", "passou")], "2026-01-01T00-00-00-000"), execucao("arquivo", [("a", "nova", "falhou")], "2026-01-02T00-00-00-000"))
        self.assertEqual(q.cmd_painel(self.raiz)["ultima"]["testes"][0]["nome"], "nova")

    def test_mais_de_30_execucoes(self) -> None:
        """Mais de 30 execuções: a mais antiga sai, e ficam 30."""
        for i in range(31):
            q.gravar_execucao(self.raiz, execucao("todos", [], f"2026-01-01T00-00-{i:02d}-000"))
        q.podar(self.raiz)
        carimbos = self.carimbos()
        self.assertEqual(len(carimbos), 30)
        self.assertNotIn("2026-01-01T00-00-00-000", carimbos)

    def test_ultima_completa_preservada(self) -> None:
        """Última completa preservada: 30 execuções de a e x não apagam a última todos nem a última cobertura."""
        q.gravar_execucao(self.raiz, execucao("todos", [], "2026-01-01T00-00-00-000"))
        q.gravar_execucao(self.raiz, execucao("cobertura", [], "2026-01-01T00-00-01-000"))
        for i in range(30):
            q.gravar_execucao(self.raiz, execucao("arquivo" if i % 2 else "falhados", [], f"2026-01-02T00-00-{i:02d}-000"))
        q.podar(self.raiz)
        carimbos = self.carimbos()
        self.assertEqual(len(carimbos), 32)
        self.assertIn("2026-01-01T00-00-00-000", carimbos)
        self.assertIn("2026-01-01T00-00-01-000", carimbos)

    def test_carimbo_repetido_ganha_sufixo(self) -> None:
        q.gravar_execucao(self.raiz, execucao("todos", [], "2026-01-01T00-00-00-000"))
        q.gravar_execucao(self.raiz, execucao("todos", [], "2026-01-01T00-00-00-000"))
        self.assertEqual(self.carimbos(), ["2026-01-01T00-00-00-000", "2026-01-01T00-00-00-000-2"])
        self.assertEqual(list((self.raiz / "qualidade/tmp").glob("*.part")), [])

    def test_carimbo_com_milissegundos(self) -> None:
        self.assertRegex(q.carimbo_agora(), r"^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}$")


class Linha(Raiz):
    def test_main_imprime_json(self) -> None:
        self.arquivo("go.mod", "module x\n")
        import contextlib
        import io

        buffer = io.StringIO()
        with contextlib.redirect_stdout(buffer):
            self.assertEqual(q.main(["detectar", "--raiz", str(self.raiz)]), 0)
        self.assertEqual(json.loads(buffer.getvalue())["runner"], "go")


if __name__ == "__main__":
    unittest.main()
