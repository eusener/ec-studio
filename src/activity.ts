// activity.ts: onde a parte servidor grava a change em que o agente mexe, para o painel mostrar.
import type { System } from './host.ts'

/** A pasta do ec-studio para estado passageiro. */
export const runtimeDir = (system: Pick<System, 'env'>): string => `${system.env('XDG_RUNTIME_DIR') || '/tmp'}/opencode-ec-studio`
export const activityFilePath = (system: Pick<System, 'env'>): string => `${runtimeDir(system)}/activity.json`
