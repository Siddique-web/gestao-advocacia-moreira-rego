import type { ProvisionMove } from './types';

/** Contas da provisão: o que o cliente entregou, o que já foi gasto e o que a empresa adiantou. */
export function provisionTotals(moves: ProvisionMove[]) {
  const sum = (kind: ProvisionMove['kind']) => moves.filter((m) => m.kind === kind).reduce((s, m) => s + (Number(m.amount) || 0), 0);
  const deposited = sum('disponibilizado');
  const used = sum('uso');
  const advanced = sum('acrescentado');
  const repaid = sum('reembolso');
  const clientLeft = Math.max(0, deposited - used);
  const spentBeyondClient = Math.max(0, used - deposited);
  const firmStillAvailable = Math.max(0, advanced - spentBeyondClient);
  const toRepay = Math.max(0, advanced - repaid);
  const available = clientLeft + firmStillAvailable;
  return { deposited, used, advanced, repaid, clientLeft, toRepay, available };
}
