# Origem dos arquivos copiados

Estes arquivos vêm do `ec-studio-claude` 0.12.0, commit `56b6d0921dcd9be708276cc6973cc5ca2ee4f269`, pasta `mods/ec-studio/skills/`. O histórico em `qualidade/` e o manual em `manual_tecnico/` são os mesmos nos dois, e por isso só mudou aqui o que está em [Diferenças](#diferenças). O `SKILL.md` de cada skill e as `references/` do manual foram adaptados ao OpenCode e ficam fora da tabela.

Para trazer uma versão nova: copie os arquivos, troque o commit e os hashes (`sha256sum`) e rode `npm test`. Uma mudança feita só aqui pede o hash novo e uma nota nesta página dizendo o que mudou e por quê.

| Arquivo | Origem | SHA-256 |
| --- | --- | --- |
| `ec-studio-qualidade/scripts/qualidade.py` | `qualidade/scripts/qualidade.py` | `351473be51e46e9b9753f521eca6556276f238865876429ee2c7ac3d8d1dea89` |
| `ec-studio-qualidade/tests/fixtures/saidas/claude-plugin.txt` | `qualidade/tests/fixtures/saidas/claude-plugin.txt` | `738a604db0836860e0116ab1f1d0344a9f394300f8a1f16c5e1dae3047453a7a` |
| `ec-studio-qualidade/tests/fixtures/saidas/go.cover` | `qualidade/tests/fixtures/saidas/go.cover` | `531193feb5e4124ee38ddb15b7ab61c663f75f6fdf79c4dace7728707b831f53` |
| `ec-studio-qualidade/tests/fixtures/saidas/go-test.json` | `qualidade/tests/fixtures/saidas/go-test.json` | `2b02f933a54bf9b2f5c372d1b096f16b830550fbad0c39bac60eb770e9f6d999` |
| `ec-studio-qualidade/tests/fixtures/saidas/jest-coverage-summary.json` | `qualidade/tests/fixtures/saidas/jest-coverage-summary.json` | `360b3e9ca58e3a8e6a66544272c73bccbcc4de57a3902ac081cdbea55c28ffa0` |
| `ec-studio-qualidade/tests/fixtures/saidas/jest.json` | `qualidade/tests/fixtures/saidas/jest.json` | `57da1acf98c3c3a3b2b83bd86e97752cbc84c4d2fb52865aa61309b18c269e57` |
| `ec-studio-qualidade/tests/fixtures/saidas/pest-clover.xml` | `qualidade/tests/fixtures/saidas/pest-clover.xml` | `b84a9a5af38239eb07eaca653727f47e979637b74eb8b4c75f463ef45b4557ae` |
| `ec-studio-qualidade/tests/fixtures/saidas/pest-junit.xml` | `qualidade/tests/fixtures/saidas/pest-junit.xml` | `3a72db89a9171df3a014c823d39b19fa625df8085c3546bbd1805a7217627fdf` |
| `ec-studio-qualidade/tests/fixtures/saidas/pest-sem-driver.txt` | `qualidade/tests/fixtures/saidas/pest-sem-driver.txt` | `f01176b3e9b3e7e3639227d68a58d5aad6cbce2b9239a8b2f7db506e783c297f` |
| `ec-studio-qualidade/tests/fixtures/saidas/pytest-cov.json` | `qualidade/tests/fixtures/saidas/pytest-cov.json` | `22510bc82fe686345143b0aa1dea60b2d406c285a2687f6e119684c902415ecd` |
| `ec-studio-qualidade/tests/fixtures/saidas/pytest-junit.xml` | `qualidade/tests/fixtures/saidas/pytest-junit.xml` | `a619223e031e43ea76a51a5a38d853e0013673735f15221fc7f4dd37cd693266` |
| `ec-studio-qualidade/tests/fixtures/saidas/pytest-sem-cov.txt` | `qualidade/tests/fixtures/saidas/pytest-sem-cov.txt` | `22bcf8cc27c2488842fdc1bf44515ab4028f97fcbb9ab8b1d9ea7056291a1611` |
| `ec-studio-qualidade/tests/fixtures/saidas/vitest-junit.xml` | `qualidade/tests/fixtures/saidas/vitest-junit.xml` | `0caf0b5a0bad83c6abc9ea9b0286070527c5336458f45f51f32222a0bfcd0e60` |
| `ec-studio-qualidade/tests/fixtures/saidas/vitest-sem-cobertura.txt` | `qualidade/tests/fixtures/saidas/vitest-sem-cobertura.txt` | `763c779c94a113851c261be2618d08037176b7e53e589dbc66366150daa10d46` |
| `ec-studio-qualidade/tests/test_qualidade.py` | `qualidade/tests/test_qualidade.py` | `83b72025629ebf7df1b1fb81d916566119fb0b18849339eb70dfbb46c8c0d721` |
| `ec-studio-manual-tecnico/assets/legado/index_template.html` | `manual-tecnico/assets/legado/index_template.html` | `53ebbddb664b4a0beeb9730de757ec004a02475523cc1df20c2625bbd3a32345` |
| `ec-studio-manual-tecnico/assets/novo/_template_benchmark.html` | `manual-tecnico/assets/novo/_template_benchmark.html` | `30b250a2335aeb99a637612ab09811a1f1160fcdc6214e81beebd93cd9dde62b` |
| `ec-studio-manual-tecnico/assets/novo/_template_indice.html` | `manual-tecnico/assets/novo/_template_indice.html` | `ba4f55deacbba5479e0cfad85b560b78b8b8139f38a3bd6e936e87664e1a6762` |
| `ec-studio-manual-tecnico/assets/novo/_template_modulo.html` | `manual-tecnico/assets/novo/_template_modulo.html` | `03125e8970457bac32c29f3167c95a91661d3e249fd3c2cbc732527cfa23b7f4` |
| `ec-studio-manual-tecnico/assets/novo/diagramas.js` | `manual-tecnico/assets/novo/diagramas.js` | `3ce51ea9048b178a2f47d5080fa926fddf2cc37033b2e50347f3d567b77f6176` |
| `ec-studio-manual-tecnico/assets/novo/style.css` | `manual-tecnico/assets/novo/style.css` | `40466c50d3a0b8b7dbd46da78e632c2e2d3fa345df52ac370ade6cba895b670f` |
| `ec-studio-manual-tecnico/scripts/manual.py` | `manual-tecnico/scripts/manual.py` | `948fec07facfd7e5785e3e7d3ac25f029a715bfbba30b69ea758d26129e970c1` |
| `ec-studio-manual-tecnico/tests/apoio.py` | `manual-tecnico/tests/apoio.py` | `81d9a9e0b7abf812da298f31d8a5ef1faddfd694beca0fe37654cc1f480cb24b` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Http/Controllers/PagamentoController.php` | `manual-tecnico/tests/fixtures/core/backend/app/Http/Controllers/PagamentoController.php` | `d19ee377426240bd88342c1ee6cdd06701bcee5842fcb9d9376e03f4984655de` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Http/Controllers/UsuarioController.php` | `manual-tecnico/tests/fixtures/core/backend/app/Http/Controllers/UsuarioController.php` | `256554cd7ed8f3f8d386052af439de43f5cded2ea364d6e4ebf4ca5940ab303d` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Models/Usuario.php` | `manual-tecnico/tests/fixtures/core/backend/app/Models/Usuario.php` | `f8407f25a6808483a8f26e7bbe4df4c1e9f38e72201e3f928899ccf58ac49ceb` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Services/NotificacaoService.php` | `manual-tecnico/tests/fixtures/core/backend/app/Services/NotificacaoService.php` | `2715d24af3a8d88810a23b0477937f8145ed6e98d0753f3375b8a588f6b20205` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Services/PagamentoLegado.php` | `manual-tecnico/tests/fixtures/core/backend/app/Services/PagamentoLegado.php` | `7c6e469484951ffa19745a77665222db6af8fa44c6f2639514a7e058a2186a8e` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Services/PagamentoService.php` | `manual-tecnico/tests/fixtures/core/backend/app/Services/PagamentoService.php` | `61f32d3878a3b927db95f756b9b82ae914bd31896c4c202b0424db51afd7c5db` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Services/Relatorio/Exportador.php` | `manual-tecnico/tests/fixtures/core/backend/app/Services/Relatorio/Exportador.php` | `252ee531c7e221f8c7c921457b1714519cfb05004a172ac9fc54260283c66f65` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/app/Services/Relatorio/Gerador.php` | `manual-tecnico/tests/fixtures/core/backend/app/Services/Relatorio/Gerador.php` | `9f051a831db9e700ee3e25f5327a5ed5c5ac1829e7bc36a32b1b7861c2f9a0c2` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/_template_benchmark.html` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/_template_benchmark.html` | `eb1f270816b64d9789e15f03ab741117dbdfe0835ce31cf80078bb201f3a0bc0` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/_template_modulo.html` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/_template_modulo.html` | `ebb08fb0d69b0a1bcd855f3e3c7b933e3e52e688bc2f663ef0b67705f182ba81` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/diagramas.js` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/diagramas.js` | `a79fb269b9411f9f961397d1c11891e61c77b2b5a96dfc329c5160ad95e195ad` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/style.css` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/assets/style.css` | `ce6f2805de92964e444f457fb7dc153768f5f0e8191032226b40ceef1e1fe17a` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/consolidado.html` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/consolidado.html` | `dafcb83f9970775d2e808321f5171d810d8da1b07d227c60ba21d31139d6e8af` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/modulos.json` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/modulos.json` | `78d24add1c2bfe137d6e2c57405cadf3eecd53797ae62b93b6a418d7c1b1c862` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/resumos/01.txt` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/resumos/01.txt` | `39e0c7b03a385fa8d22f205a6368d94c176d106e24ed4565aafadcd5f0fbbba7` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/resumos/03.txt` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/resumos/03.txt` | `1c18f581a95a073c05d4cefc0aa05264cecc44ea36ee4cceb6ebbad030e2b1af` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/resumos/05.txt` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/dados/resumos/05.txt` | `37225c409662e1e3eb1120288bd1e626ab36f6f7cb0ef664f60de6731f1a529e` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/docs/cache-de-cobranca.html` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/docs/cache-de-cobranca.html` | `480f5248e822a6b6dc87949b960468dc4ef50ba186324b75fb04f9fbb4d436e7` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/modulos/01-usuarios.html` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/modulos/01-usuarios.html` | `be79e6dd0efbd7ecbd33a09cb028ca2c38e1a1eb98598a0c9ad85da2cd8c5557` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/modulos/03-notificacoes.html` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/modulos/03-notificacoes.html` | `6c06e2dead946cfab7b73f0a4ac3135a3c34129cf99f8b03e34ad9eed34025c1` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/manual_tecnico/modulos/05-pagamentos.html` | `manual-tecnico/tests/fixtures/core/backend/manual_tecnico/modulos/05-pagamentos.html` | `e95fdf292a6c7b29652f24a616eddc4a19ee2eea858d41fec25cf91e1efd84fb` |
| `ec-studio-manual-tecnico/tests/fixtures/core/backend/routes/api.php` | `manual-tecnico/tests/fixtures/core/backend/routes/api.php` | `f61a2213d073db7467f383d2fee68d179cf303a36e05cfce7cf9c599127a49a4` |
| `ec-studio-manual-tecnico/tests/fixtures/core/frontend/src/pages/pagamento.tsx` | `manual-tecnico/tests/fixtures/core/frontend/src/pages/pagamento.tsx` | `c7246180a965608d31a2f6e9193b6ea6607d8bd058b5506d50e7d1a922c18984` |
| `ec-studio-manual-tecnico/tests/fixtures/core/frontend/src/pages/perfil.tsx` | `manual-tecnico/tests/fixtures/core/frontend/src/pages/perfil.tsx` | `dd72bdb2fd7f369dfe10702198778e2e74ff63d80cbf35d2381d98962d20e0c6` |
| `ec-studio-manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Cobranca.php` | `manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Cobranca.php` | `3fad8400e5cb26b90f7dab2af87c52f886411e2b0a0cf4c8d236989bd9522cee` |
| `ec-studio-manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Estorno.php` | `manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Estorno.php` | `cc6c107db53fb525d9f07afbb44178cd88bbcfca621885e1ecabca3319411b6c` |
| `ec-studio-manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Recibo.php` | `manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Recibo.php` | `b1b09a4d84b7384f7c229cd4d4dd8da6f1cb962d4dcb55e49c4b07f617ea17fd` |
| `ec-studio-manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Taxa.php` | `manual-tecnico/tests/fixtures/core/mudancas/backend/app/Services/Pagamento/Taxa.php` | `4331a5f2903a60048c77c253a1c15d6106411af5a93610f6e563f17f782b1a09` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual/atualizar.md` | `manual-tecnico/tests/fixtures/original/manual/atualizar.md` | `be3827c3975312687f77c59dc028392999413e766e87ae34c4553a58cadd7625` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual/benchmark.md` | `manual-tecnico/tests/fixtures/original/manual/benchmark.md` | `59ed55f00f157e09c312f975b2cbd063fee19450f5446a780ef48896577233ba` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual/indice.md` | `manual-tecnico/tests/fixtures/original/manual/indice.md` | `5b0fba7b89bb256e993b68a839602344f3d799d38da302d4a6a1fcaf6fd3538c` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual/novo-modulo.md` | `manual-tecnico/tests/fixtures/original/manual/novo-modulo.md` | `1f7ddafae7ac341b581d1d15f0ae8805308846b0dada3a83dc2dac2ff54353da` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual/status.md` | `manual-tecnico/tests/fixtures/original/manual/status.md` | `7bbe18079cfcf5e02b149da4762511b57abce60498756a576d174519bb0026ff` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual-tecnico/SKILL.md` | `manual-tecnico/tests/fixtures/original/manual-tecnico/SKILL.md` | `528bafa1c31b679a03affd9410684e7eec1b29f1b41b86573ee6b9e5524f7f11` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual-tecnico/assets/index_template.html` | `manual-tecnico/tests/fixtures/original/manual-tecnico/assets/index_template.html` | `53ebbddb664b4a0beeb9730de757ec004a02475523cc1df20c2625bbd3a32345` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual-tecnico/references/consolidado.md` | `manual-tecnico/tests/fixtures/original/manual-tecnico/references/consolidado.md` | `bf64ec3d2eee5291b3f5f80754e7a994904789c64989f3b317a2315258f63ab1` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual-tecnico/references/prompt-modulo.md` | `manual-tecnico/tests/fixtures/original/manual-tecnico/references/prompt-modulo.md` | `eaa53985a34fe6b2ab9ba7b02d206ffdd3a4645d4b88277e9fe9bdd94851774a` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual-tecnico/references/verificacao.md` | `manual-tecnico/tests/fixtures/original/manual-tecnico/references/verificacao.md` | `8720fe183ce6915d2baf3d83741c855fd0ffe7c17a534cedd185a2801709d65a` |
| `ec-studio-manual-tecnico/tests/fixtures/original/manual-tecnico/scripts/manual.py` | `manual-tecnico/tests/fixtures/original/manual-tecnico/scripts/manual.py` | `0f1f831ec086d01fbaa833a91a638e843cec9bf141e2badc796f7b4a50a02926` |
| `ec-studio-manual-tecnico/tests/fixtures/py/manual_tecnico/dados/config.json` | `manual-tecnico/tests/fixtures/py/manual_tecnico/dados/config.json` | `3f526f438d3ada202c8d8246757ebb9a5f99440faa91805b6cdd17218f50e9d5` |
| `ec-studio-manual-tecnico/tests/fixtures/py/manual_tecnico/dados/modulos.json` | `manual-tecnico/tests/fixtures/py/manual_tecnico/dados/modulos.json` | `35cb3575c664d4fb4965eed4d0d5bc7a10f3bc0259b3c3ae144c1d8c15e2c994` |
| `ec-studio-manual-tecnico/tests/fixtures/py/manual_tecnico/dados/resumos/01.txt` | `manual-tecnico/tests/fixtures/py/manual_tecnico/dados/resumos/01.txt` | `440ac2721e6f6ce022413c0a20cbb718d4eb08f6f9b12738f434bc7210d212a5` |
| `ec-studio-manual-tecnico/tests/fixtures/py/pyproject.toml` | `manual-tecnico/tests/fixtures/py/pyproject.toml` | `38037d56d75e10791ce18f0db7196a9c95e75dc84943921f089a2c546d482f30` |
| `ec-studio-manual-tecnico/tests/fixtures/py/src/app/api/auth.py` | `manual-tecnico/tests/fixtures/py/src/app/api/auth.py` | `0912a2ae2f78474b1bce2807282b3daf874a751930742f2d3144ed940f7b8000` |
| `ec-studio-manual-tecnico/tests/fixtures/py/src/app/api/rotas.py` | `manual-tecnico/tests/fixtures/py/src/app/api/rotas.py` | `020bccb5e167e486a50c684f67be83d606b428d58a8963fd31a1074f74164dc8` |
| `ec-studio-manual-tecnico/tests/fixtures/py/src/app/jobs/agenda.py` | `manual-tecnico/tests/fixtures/py/src/app/jobs/agenda.py` | `faf0aa9124d7fff55bc119354d7b769034c9e356bf598b17de38a52abe4880c5` |
| `ec-studio-manual-tecnico/tests/fixtures/py/src/app/jobs/fila.py` | `manual-tecnico/tests/fixtures/py/src/app/jobs/fila.py` | `92216a6a6c8c7e9be9938d81620a5ebe82b36c2e1fed1471c6a889204c6435c2` |
| `ec-studio-manual-tecnico/tests/fixtures/py/src/app/relatorios/csv.py` | `manual-tecnico/tests/fixtures/py/src/app/relatorios/csv.py` | `87a0ff0e46c0255f7b1554c11ce545ec3f2440e8291cd448f4a2aba7f0020c72` |
| `ec-studio-manual-tecnico/tests/fixtures/py/src/app/relatorios/pdf.py` | `manual-tecnico/tests/fixtures/py/src/app/relatorios/pdf.py` | `c7343858dc9f7246b9c161622817ebb275829f493a4c9a2bad78b71474633256` |
| `ec-studio-manual-tecnico/tests/test_manual.py` | `manual-tecnico/tests/test_manual.py` | `94761682eff9d5c0303a339b49f0c8ffb3d262320d0a8b10e19d989fa61f48d5` |

## Diferenças

### `manual.py`

- **Dica do `cobertura`.** Num manual com `config.json`, o texto que sugere criar um módulo cita o pedido daqui (`use a skill ec-studio-manual-tecnico: novo-modulo`), e não o comando de barra do original. Só muda essa linha impressa, nenhum arquivo do manual.

### `qualidade.py` e `test_qualidade.py`

Desde 2026-12-21. Nenhuma muda o formato do histórico, nem a trava.

- **`x` no Vitest 5.** Ele compara o filtro `-t` com `grupo > teste`, e o original manda `grupo teste`: todos os testes eram pulados. O filtro daqui aceita as duas formas, e serve também às versões anteriores.
- **Cobertura do Vitest com um teste falhando.** O Vitest só a grava nesse caso com `--coverage.reportOnFailure`, que agora entra no config detectado. Um `qualidade/config.json` já gravado não muda sozinho: acrescente a opção em `args_cobertura`, ou apague o arquivo para o painel o detectar de novo.
