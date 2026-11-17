import { useMemo, useState } from 'react';
import { Download, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import type { ChatLog } from '../types';

interface Props {
  logs: ChatLog[];
  onRate: (id: number, rating: number | null) => void;
  onDelete: (id: number) => void;
}

export function HistoryTable({ logs, onRate, onDelete }: Props) {
  const [modelFilter, setModelFilter] = useState<'ALL' | '4B' | '2B'>('ALL');

  const filteredLogs = useMemo(() => {
    if (modelFilter === 'ALL') return logs;
    return logs.filter((l) => (l.model_name || '').includes(modelFilter));
  }, [logs, modelFilter]);

  const handleExportCsv = () => {
    if (filteredLogs.length === 0) return;
    const headers = [
      'id',
      'session_id',
      'model_name',
      'prompt',
      'response',
      'ttft_ms',
      'tps',
      'total_latency_ms',
      'prompt_tokens',
      'completion_tokens',
      'ram_mb',
      'rating',
      'created_at',
    ];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredLogs.map((l) =>
      [
        l.id,
        l.session_id,
        l.model_name,
        l.prompt,
        l.response,
        l.ttft_ms,
        l.tps,
        l.total_latency_ms,
        l.prompt_tokens,
        l.completion_tokens,
        l.ram_mb,
        l.rating,
        l.created_at,
      ]
        .map(escapeCell)
        .join(',')
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qwen_telemetry_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section>
      <div className="px-5 py-3 border-b border-white/8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider">
          <span className="text-zinc-200 font-semibold">
            INFERENCE HISTORY · SQLITE ({filteredLogs.length})
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value as 'ALL' | '4B' | '2B')}
            className="bg-[#27272C] border border-white/10 px-2.5 py-1 text-zinc-300 focus:outline-none focus:border-[#00FF99] cursor-pointer"
          >
            <option value="ALL">FILTER: ALL MODELS</option>
            <option value="4B">MODEL: 4B ONLY</option>
            <option value="2B">MODEL: 2B ONLY</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="flex items-center gap-1.5 bg-[#27272C] hover:bg-white/6 disabled:opacity-40 border border-white/10 px-2.5 py-1 text-zinc-300 transition cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>EXPORT CSV</span>
          </button>
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <div className="py-12 text-center text-xs font-mono text-zinc-500">
          NO TELEMETRY LOGS RECORDED
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/8 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-5 py-3">Prompt & Response</th>
                <th className="px-3 py-3">Model</th>
                <th className="px-3 py-3">TTFT</th>
                <th className="px-3 py-3">TPS</th>
                <th className="px-3 py-3">Latency</th>
                <th className="px-3 py-3">Tokens</th>
                <th className="px-3 py-3">RAM</th>
                <th className="px-3 py-3 text-center">Rating</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-white/2 transition-colors">
                  <td className="px-5 py-3.5 max-w-md">
                    <div className="font-medium text-zinc-100 truncate" title={log.prompt}>
                      {log.prompt}
                    </div>
                    <div className="text-zinc-500 line-clamp-1 mt-0.5">{log.response}</div>
                  </td>
                  <td className="px-3 py-3.5 font-mono">
                    <span className="px-1.5 py-0.5 bg-[#27272C] border border-white/8 text-zinc-300 text-[11px]">
                      {(log.model_name || 'Qwen3.5').replace(' (Q4_K_M)', '')}
                    </span>
                  </td>
                  <td className="px-3 py-3.5 font-mono text-zinc-300">{log.ttft_ms}ms</td>
                  <td className="px-3 py-3.5 font-mono text-[#00FF99] font-semibold">{log.tps}</td>
                  <td className="px-3 py-3.5 font-mono text-zinc-300">
                    {(log.total_latency_ms / 1000).toFixed(2)}s
                  </td>
                  <td className="px-3 py-3.5 font-mono text-zinc-400">
                    {log.prompt_tokens}/{log.completion_tokens}
                  </td>
                  <td className="px-3 py-3.5 font-mono text-zinc-300">
                    {(log.ram_mb / 1024).toFixed(2)} GB
                  </td>
                  <td className="px-3 py-3.5">
                    <div className="flex justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => onRate(log.id, log.rating === 1 ? null : 1)}
                        className={`p-1 transition cursor-pointer ${
                          log.rating === 1 ? 'text-[#00FF99]' : 'text-zinc-600 hover:text-zinc-200'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRate(log.id, log.rating === 0 ? null : 0)}
                        className={`p-1 transition cursor-pointer ${
                          log.rating === 0 ? 'text-red-400' : 'text-zinc-600 hover:text-zinc-200'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onDelete(log.id)}
                      className="p-1 text-zinc-600 hover:text-red-400 transition cursor-pointer"
                      title="Hapus log"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}