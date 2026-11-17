import type { ChatLog, Stats } from '../types';

interface Props {
  stats: Stats | null;
  logs: ChatLog[];
}

export function MetricsOverview({ stats, logs }: Props) {
  const recent = [...logs].slice(0, 20).reverse();
  const maxTps = Math.max(...recent.map((l) => l.tps), 10);
  const maxTtft = Math.max(...recent.map((l) => l.ttft_ms), 1000);
  const peakTps = recent.length > 0 ? Math.max(...recent.map((l) => l.tps)).toFixed(2) : null;

  const buildPoints = (values: number[], maxVal: number) => {
    const denom = Math.max(values.length - 1, 1);
    return values
      .map((v, i) => {
        const x = values.length === 1 ? 100 : (i / denom) * 200;
        const y = 22 - (v / maxVal) * 18;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const ramPercent = stats ? Math.min((stats.current_ram_mb / 16384) * 100, 100).toFixed(1) : null;

  return (
    <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border-b border-white/8 divide-y lg:divide-y-0 divide-x divide-white/8">
      {/* 1. AVG TTFT */}
      <div className="relative px-5 py-4 flex flex-col justify-between min-h-27">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          AVG TTFT
        </span>
        <div className="my-1.5 font-mono text-2xl font-semibold text-white">
          {stats ? `${stats.avg_ttft_ms}` : '-'}
          {stats && <span className="text-xs font-normal text-zinc-400 ml-1">ms</span>}
        </div>
        <div className="text-[11px] font-mono text-zinc-500">Prompt prefill</div>
        {recent.length > 1 && (
          <svg viewBox="0 0 200 24" preserveAspectRatio="none" className="absolute bottom-0 left-0 w-full h-5 opacity-45 pointer-events-none">
            <polyline fill="none" stroke="#FBBF24" strokeWidth="1.5" points={buildPoints(recent.map((l) => l.ttft_ms), maxTtft)} />
          </svg>
        )}
      </div>

      {/* 2. AVG SPEED (TPS) */}
      <div className="relative px-5 py-4 flex flex-col justify-between min-h-27">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#00FF99]">
          • AVG SPEED (TPS)
        </span>
        <div className="my-1.5 font-mono text-2xl font-semibold text-[#00FF99]">
          {stats ? `${stats.avg_tps}` : '-'}
          {stats && <span className="text-xs font-normal text-[#00FF99]/80 ml-1">tok/s</span>}
        </div>
        <div className="text-[11px] font-mono text-zinc-500">
          {peakTps ? `Peak: ${peakTps} tok/s` : 'Target: > 4.0 tok/s'}
        </div>
        {recent.length > 1 && (
          <svg viewBox="0 0 200 24" preserveAspectRatio="none" className="absolute bottom-0 left-0 w-full h-5 opacity-60 pointer-events-none">
            <polyline fill="none" stroke="#00FF99" strokeWidth="1.5" points={buildPoints(recent.map((l) => l.tps), maxTps)} />
          </svg>
        )}
      </div>

      {/* 3. TOTAL LATENCY */}
      <div className="px-5 py-4 flex flex-col justify-between min-h-27">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          AVG LATENCY
        </span>
        <div className="my-1.5 font-mono text-2xl font-semibold text-white">
          {stats ? `${(stats.avg_latency_ms / 1000).toFixed(2)}` : '-'}
          {stats && <span className="text-xs font-normal text-zinc-400 ml-1">s</span>}
        </div>
        <div className="text-[11px] font-mono text-zinc-500">
          {stats?.total_requests ?? 0} total queries
        </div>
      </div>

      {/* 4. TOKEN RATIO */}
      <div className="px-5 py-4 flex flex-col justify-between min-h-27">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          TOKEN RATIO (OUT/IN)
        </span>
        <div className="my-1.5 font-mono text-2xl font-semibold text-white">
          {stats ? `${stats.token_ratio}` : '-'}
          {stats && <span className="text-xs font-normal text-zinc-400 ml-0.5">x</span>}
        </div>
        <div className="text-[11px] font-mono text-zinc-500 truncate">
          {stats ? `In: ${stats.total_prompt_tokens} / Out: ${stats.total_completion_tokens}` : '-'}
        </div>
      </div>

      {/* 5. RAM FOOTPRINT */}
      <div className="px-5 py-4 flex flex-col justify-between min-h-27">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          RAM FOOTPRINT
        </span>
        <div className="my-1.5 font-mono text-2xl font-semibold text-white">
          {stats ? `${(stats.current_ram_mb / 1024).toFixed(2)}` : '-'}
          {stats && <span className="text-xs font-normal text-zinc-400 ml-1">GB</span>}
        </div>
        <div className="text-[11px] font-mono text-zinc-500">
          {ramPercent ? `${ramPercent}% of 16 GB` : '-'}
        </div>
      </div>

      {/* 6. QUALITY RATING */}
      <div className="px-5 py-4 flex flex-col justify-between min-h-27">
        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          QUALITY RATING
        </span>
        <div className="my-1.5 font-mono text-2xl font-semibold text-white">
          {stats?.accuracy_rate !== null && stats?.accuracy_rate !== undefined
            ? `${stats.accuracy_rate}%`
            : 'N/A'}
        </div>
        <div className="text-[11px] font-mono text-zinc-500">Manual evaluation</div>
      </div>
    </section>
  );
}