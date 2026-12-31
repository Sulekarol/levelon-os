import { useEffect, useRef, useState } from 'react';
import { SERIES, formatMoney, niceScale } from '../lib/finance';

const SHORT_MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const compact = new Intl.NumberFormat('pl-PL', { notation: 'compact', maximumFractionDigits: 1 });

export function FinanceChart({ months }) {
  const [active, setActive] = useState(null);
  const ref = useRef(null);

  // na telefonie dymek zostaje po dotknięciu, więc zamyka go dotknięcie poza wykresem
  useEffect(() => {
    if (active === null) return undefined;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setActive(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [active]);
  const scale = niceScale(Math.max(0, ...months.flatMap((m) => [m.revenue, m.costs])));
  const percent = (value) => `${(value / scale.max) * 100}%`;
  const monthName = (date) => date.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });

  const shown = active === null ? null : months[active];
  const center = active === null ? 0 : ((active + 0.5) / months.length) * 100;
  const tooltipPosition =
    center < 35 ? { left: 0 } : center > 65 ? { right: 0 } : { left: `${center}%`, transform: 'translateX(-50%)' };

  return (
    <div ref={ref}>
      <div className="flex gap-4 text-xs text-zinc-300 mb-4">
        {Object.entries(SERIES).map(([key, s]) => (
          <span key={key} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>

      <div className="flex">
        <div className="relative h-40 w-12 shrink-0 text-[10px] text-zinc-400 tabular-nums">
          {scale.ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-2 translate-y-1/2 leading-none whitespace-nowrap"
              style={{ bottom: percent(tick) }}
            >
              {compact.format(tick)}
            </span>
          ))}
        </div>

        <div className="flex-1 min-w-0">
          <div className="relative h-40">
            {scale.ticks.map((tick) => (
              <div
                key={tick}
                className={`absolute inset-x-0 border-t ${tick === 0 ? 'border-zinc-600' : 'border-zinc-800'}`}
                style={{ bottom: percent(tick) }}
              />
            ))}
            <div className="absolute inset-0 flex">
              {months.map((m, i) => (
                <button
                  key={m.date.getTime()}
                  type="button"
                  aria-label={`${monthName(m.date)}: przychód ${formatMoney(m.revenue)}, koszty ${formatMoney(m.costs)}`}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                  onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(i)}
                  className={`flex-1 min-w-0 h-full flex items-end justify-center gap-[2px] px-px ${
                    active === i ? 'bg-zinc-800/50' : ''
                  }`}
                >
                  {Object.entries(SERIES).map(([key, s]) => (
                    <span
                      key={key}
                      className="w-full max-w-6 rounded-t"
                      style={{ height: m[key] > 0 ? `max(2px, ${percent(m[key])})` : 0, background: s.color }}
                    />
                  ))}
                </button>
              ))}
            </div>

            {shown && (
              <div
                className="pointer-events-none absolute bottom-full mb-1 z-10 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs shadow-lg"
                style={tooltipPosition}
              >
                <div className="font-semibold text-zinc-100 first-letter:uppercase">{monthName(shown.date)}</div>
                {Object.entries(SERIES).map(([key, s]) => (
                  <div key={key} className="flex items-center gap-1.5 text-zinc-300">
                    <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                    {s.label}: <span className="text-zinc-100">{formatMoney(shown[key])}</span>
                  </div>
                ))}
                <div className="text-zinc-300">
                  Zysk: <span className="text-zinc-100">{formatMoney(shown.profit)}</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex mt-1.5 text-[10px] text-zinc-400">
            {months.map((m) => (
              <span key={m.date.getTime()} className="flex-1 min-w-0 text-center">
                {SHORT_MONTHS[m.date.getMonth()]}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
