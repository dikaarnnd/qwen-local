import { useCallback, useEffect, useState, useRef } from 'react';
import { ArrowLeft, RefreshCw, File } from 'lucide-react';
import { PromptPlayground } from './components/PromptPlayground';
import type { ChatLog, HealthStatus, Stats } from './types';
import gsap from 'gsap';

// pages
import { MetricsOverviewPage } from './pages/MetricsOverviewPage';
import BlankPage from './pages/BlankPage';

const API_BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '');

export default function App() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [logs, setLogs] = useState<ChatLog[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [statusMorphTick, setStatusMorphTick] = useState(0);
  const [activePage, setActivePage] = useState<'monitor' | 'blank'>('monitor');

  const badgeRef = useRef<HTMLSpanElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);

  const fetchAll = useCallback(async (notifyStatus = false) => {
    setIsSyncing(true);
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
    } finally {
      setIsSyncing(false);
      if (notifyStatus) {
        setStatusMorphTick((prev) => prev + 1);
      }
    }
  }, []);

  const handleChatSuccess = async (newLog: ChatLog) => {
    await fetchAll(false);
    if (newLog.thinking) {
      setLogs((prev) =>
        prev.map((item) => (item.id === newLog.id ? { ...item, thinking: newLog.thinking } : item))
      );
    }
  };

  useEffect(() => {
    fetchAll(true);
  }, [fetchAll]);

  const handleRate = async (id: number, rating: number | null) => {
    await fetch(`${API_BASE}/api/logs/${id}/rating`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating }),
    });
    fetchAll(false);
  };

  const handleDelete = async (id: number) => {
    await fetch(`${API_BASE}/api/logs/${id}`, { method: 'DELETE' });
    fetchAll(false);
  };

  const handleDeleteLogs = async (ids: number[]) => {
    await Promise.all(
      ids.map((id) => fetch(`${API_BASE}/api/logs/${id}`, { method: 'DELETE' }))
    );
    fetchAll(false);
  };

  const isReady = health?.status === 'ready';

  useEffect(() => {
    if (statusMorphTick === 0 || !badgeRef.current || !labelRef.current) return;

    const ctx = gsap.context(() => {
      gsap.killTweensOf([badgeRef.current, labelRef.current]);
      const tl = gsap.timeline();

      tl.to(badgeRef.current, {
        width: 'auto',
        height: 22,
        paddingLeft: 8,
        paddingRight: 10,
        backgroundColor: isReady ? 'rgba(0, 255, 153, 0.1)' : 'rgba(248, 113, 113, 0.1)',
        borderColor: isReady ? 'rgba(0, 255, 153, 0.35)' : 'rgba(248, 113, 113, 0.35)',
        duration: 0.35,
        ease: 'power3.out',
      })
        .to(
          labelRef.current,
          {
            width: 'auto',
            opacity: 1,
            marginLeft: 6,
            duration: 0.3,
            ease: 'power2.out',
          },
          '<0.05'
        )
        .to(labelRef.current, {
          width: 0,
          opacity: 0,
          marginLeft: 0,
          duration: 0.25,
          ease: 'power2.in',
          delay: 1.8,
        })
        .to(
          badgeRef.current,
          {
            width: 8,
            height: 8,
            paddingLeft: 0,
            paddingRight: 0,
            backgroundColor: 'rgba(0, 0, 0, 0)',
            borderColor: 'rgba(0, 0, 0, 0)',
            duration: 0.3,
            ease: 'power3.inOut',
          },
          '<0.05'
        );
    });

    return () => ctx.revert();
  }, [statusMorphTick, isReady]);

  return (
    <div className="bg-[#1C1C22] text-[#F3F4F6]">
      <header className="h-12 px-5 border-b border-white/8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span className="text-xs font-mono font-bold tracking-wider uppercase text-white">
            QWEN 3.5 LOCAL MONITOR
          </span>
        </div>

        <div className='flex items-center gap-4'>
          <div className="flex items-center gap-3">
            <span
              ref={badgeRef}
              onClick={() => setStatusMorphTick((prev) => prev + 1)}
              style={{ width: 8, height: 8 }}
              className={`inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider cursor-pointer ${
                isReady ? 'text-[#00FF99]' : 'text-red-400'
              }`}
              title={isReady ? 'Connected' : 'Offline'}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current" />
              <span
                ref={labelRef}
                style={{ width: 0, opacity: 0 }}
                className="overflow-hidden whitespace-nowrap leading-none"
              >
                {isReady ? 'CONNECTED' : 'OFFLINE'}
              </span>
              {/* {isReady ? 'READY' : 'OFFLINE'} */}
            </span>

            <button
              type="button"
              onClick={() => fetchAll(true)}
              disabled={isSyncing}
              className="flex items-center gap-1.5 px-2.5 py-1 border border-white/10 hover:border-white/25 text-[11px] font-mono text-zinc-300 transition cursor-pointer"
              title="Sinkronkan ulang metrik & log"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>SYNC</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => setActivePage((prev) => (prev === 'monitor' ? 'blank' : 'monitor'))}
            className="flex items-center gap-1.5 px-2.5 py-1 border border-white/10 hover:border-[#00FF99]/50 text-[11px] font-mono text-zinc-300 hover:text-[#00FF99] transition cursor-pointer"
            title={activePage === 'monitor' ? 'Buka halaman kosong baru' : 'Kembali ke Monitor'}
          >
            {activePage === 'monitor' ? (
              <>
                <File className="w-3 h-3" />
                <span>MONITOR</span>
              </>
            ) : (
              <>
                <ArrowLeft className="w-3 h-3" />
                <span>PLAYGROUND</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Swiss Hairline Grid */}
      <main>
        {activePage === 'monitor' ? (
          <>
            <PromptPlayground
              apiBase={API_BASE}
              logs={logs}
              onSuccess={handleChatSuccess}
              onRate={handleRate}
              onDelete={handleDelete}
              onDeleteLogs={handleDeleteLogs}
            />
            {/* <HistoryTable logs={logs} onRate={handleRate} onDelete={handleDelete} /> */}
          </>
        ) : (
          <MetricsOverviewPage stats={stats} logs={logs} />
        )}
      </main>
    </div>
  );
}