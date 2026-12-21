# omarchy-theme Specification

## Purpose

Faz o painel do ec-studio acompanhar o tema do Omarchy em uso quando o OpenCode usa as cores do sistema, sem mudar o tema do OpenCode.

## Requirements

### Requirement: Acompanhar o tema do Omarchy
Com o tema do OpenCode em `system` e um tema do Omarchy ativo, o painel SHALL usar a paleta do Omarchy e adotar a de um tema novo em até 2 segundos da troca. Com outro tema escolhido no OpenCode, o painel SHALL usar as cores desse tema. O ec-studio MUST NOT alterar o tema do OpenCode.

#### Scenario: Troca de tema no Omarchy
- **WHEN** o OpenCode usa o tema `system` e a pessoa troca o tema do Omarchy
- **THEN** o painel mostra as cores novas em até 2 segundos, sem reabrir

#### Scenario: Tema próprio do OpenCode
- **WHEN** o tema do OpenCode não é `system`
- **THEN** o painel usa as cores do tema do OpenCode, mesmo com o Omarchy instalado

### Requirement: Sem Omarchy
Sem Omarchy, ou com um tema sem cor de fundo ou de texto utilizável, o painel SHALL usar as cores do tema do OpenCode, sem aviso nem erro.

#### Scenario: Máquina sem Omarchy
- **WHEN** a pasta de estado do Omarchy não existe
- **THEN** o painel usa as cores do tema do OpenCode

### Requirement: Desligar o acompanhamento
A opção `omarchyTheme: false` do plugin SHALL desligar o acompanhamento.

#### Scenario: Opção desligada
- **WHEN** `omarchyTheme` é `false` e a pessoa troca o tema do Omarchy
- **THEN** o painel continua com as cores do tema do OpenCode
