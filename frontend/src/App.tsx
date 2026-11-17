import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { HistoryTable } from './components/HistoryTable';
import { MetricsOverview } from './components/MetricsOverview';
import { PromptPlayground } from './components/PromptPlayground';
import type { ChatLog, HealthStatus, Stats } from './types';

const API_BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');

export default function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [logs, setLogs] = useState<ChatLog[]>([]);

  const fetchAll = useCallback(async () => {
    try {
      const [hRes, sRes, lRes] = await Promise.all([
        fetch(`${API_BASE}/api/health`),
        fetch(`${API_BASE}/api/stats`),
        fetch(`${API_BASE}/api/logs?limit=200`),
      ]);
      if (hRes.ok) setHealth(await hRes.json());
      if (sRes.ok) setStats(await sRes.json());
      if (lRes.ok) setLogs(await lRes.json());
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleRate = async (id: number, rating: number | null) => {
    await fetch(`${API_BASE}/api/logs/${id}/rating`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating }),
    });
    fetchAll();
  };

  const handleDelete = async (id: number) => {
    await fetch(`${API_BASE}/api/logs/${id}`, { method: 'DELETE' });
    fetchAll();
  };

  const isReady = health?.status === 'ready';

  return (
    <div className="bg-[#1C1C22] text-[#F3F4F6] min-h-screen">
      {/* Top 48px Navigation Bar */}
      <header className="h-12 px-5 border-b border-white/8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-xs font-mono font-bold tracking-wider uppercase text-white">
            QWEN 3.5 LOCAL MONITOR
          </span>
          <span className="hidden sm:inline text-[11px] font-mono text-zinc-500">
            i7-5500U · Q4_K_M · CTX 8192
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider ${
              isReady ? 'text-[#00FF99]' : 'text-red-400'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            {isReady ? 'READY' : 'OFFLINE'}
          </span>

          <button
            type="button"
            onClick={fetchAll}
            className="flex items-center gap-1.5 px-2.5 py-1 border border-white/10 hover:border-white/25 text-[11px] font-mono text-zinc-300 transition cursor-pointer"
            title="Sinkronkan ulang metrik & log"
          >
            <RefreshCw className="w-3 h-3" />
            <span>SYNC</span>
          </button>
        </div>
      </header>

      {/* Main Swiss Hairline Grid */}
      <main>
        <MetricsOverview stats={stats} logs={logs} />
        <PromptPlayground
          apiBase={API_BASE}
          logs={logs}
          onSuccess={() => fetchAll()}
          onRate={handleRate}
        />
        {/* <HistoryTable logs={logs} onRate={handleRate} onDelete={handleDelete} /> */}
      </main>
    </div>
  );
}