import { Trash2 } from 'lucide-react';
import { formatMoney, grossOf } from '../lib/finance';

// kwota netto i brutto jednego kosztu z przyciskiem usuwania
export function CostAmounts({ cost, onDelete }) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <div className="text-right tabular-nums">
        <div className="text-zinc-100">{formatMoney(Number(cost.amount_net))}</div>
        <div className="text-[11px] text-zinc-500">brutto {formatMoney(grossOf(cost))}</div>
      </div>
      {onDelete && (
        <button type="button" aria-label="Usuń koszt" onClick={onDelete} className="p-2 text-zinc-500 hover:text-red-300">
          <Trash2 size={14} />
        </button>
      )}
    </div>
  );
}
