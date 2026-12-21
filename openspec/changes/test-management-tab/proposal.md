# Proposal

## Why

O agente muda código e a pessoa precisa saber o que quebrou, o que ficou sem cobertura e qual cenário da change não tem teste.

## What Changes

- Aba 6 com as sub-abas Execução, Cobertura, Lentos e Specs.
- Detecção de runner, config editável e aprovação de configs de terceiros.
- Rodar todos, um arquivo, só os que falharam, ou com cobertura.
- Falha enviada ao prompt.
- Skill `ec-studio-qualidade`.

## Capabilities

### New Capabilities

- `test-management`: execução, cobertura, lentos, instáveis e cenários com teste

### Modified Capabilities

- `studio-modal-keyboard`: acrescenta as teclas da aba Testes

## Impact

- Novos `src/tests-tab/` e `skills/ec-studio-qualidade/` com `qualidade.py`.
- Precisa de `python3` 3.9 ou mais novo. Grava `qualidade/` no projeto aberto.
- `studio-modal-keyboard` ganha as teclas da aba Testes.
