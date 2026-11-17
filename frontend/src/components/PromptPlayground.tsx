import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Loader2, Maximize2, Minimize2, Plus, Send, SlidersHorizontal, ThumbsDown, ThumbsUp } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ChatLog } from '../types';

interface Props {
  apiBase: string;
  logs: ChatLog[];
  onSuccess: (log: ChatLog) => void;
  onRate: (id: number, rating: number | null) => void;
}

interface SessionSummary {
  sessionId: string;
  title: string;
  modelTag: string;
  turnCount: number;
  lastId: number;
}

export function PromptPlayground({ apiBase, logs, onSuccess, onRate }: Props) {
  const [prompt, setPrompt] = useState('');
  const [systemPrompt, setSystemPrompt] = useState(
    'Jawab singkat, akurat, dan jelas dalam bahasa Indonesia.'
  );
  const [modelRole, setModelRole] = useState<'primary' | 'tool'>('primary');
  const [memoryTurns, setMemoryTurns] = useState(5);
  const [activeSessionId, setActiveSessionId] = useState(() => `session_${Date.now()}`);
  const [temperature, setTemperature] = useState(0.7);
  const [topP, setTopP] = useState(0.8);
  const [maxTokens, setMaxTokens] = useState(512);
  const [showParams, setShowParams] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Kelompokkan riwayat SQLite menjadi daftar sesi percakapan
  const sessions = useMemo<SessionSummary[]>(() => {
    const map = new Map<string, ChatLog[]>();
    for (const log of logs) {
      const sid = log.session_id || 'default';
      if (sid === 'tool_exec') continue;
      if (!map.has(sid)) map.set(sid, []);
      map.get(sid)!.push(log);
    }

    const list: SessionSummary[] = [];
    map.forEach((items, sid) => {
      const chronological = [...items].sort((a, b) => a.id - b.id);
      const first = chronological[0];
      const latest = chronological[chronological.length - 1];
      const is4B = (latest.model_name || '').includes('4B');
      list.push({
        sessionId: sid,
        title: first.prompt,
        modelTag: is4B ? '4B' : '2B',
        turnCount: chronological.length,
        lastId: latest.id,
      });
    });

    return list.sort((a, b) => b.lastId - a.lastId);
  }, [logs]);

  // Seluruh pesan untuk sesi yang sedang dibuka (urut kronologis atas ke bawah)
  const sessionMessages = useMemo(() => {
    return logs
      .filter((l) => (l.session_id || 'default') === activeSessionId)
      .sort((a, b) => a.id - b.id);
  }, [logs, activeSessionId]);

  const activeTurns = memoryTurns === 0 ? 0 : Math.min(sessionMessages.length, memoryTurns);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sessionMessages.length, loading]);

  const handleNewChat = () => {
    setActiveSessionId(`session_${Date.now()}`);
    setPrompt('');
    setError(null);
  };

  const submitPrompt = async () => {
    if (!prompt.trim() || loading) return;

    const currentPrompt = prompt.trim();
    setLoading(true);
    setError(null);
    setPrompt('');
    setIsFullscreen(false);

    try {
      const res = await fetch(`${apiBase}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: currentPrompt,
          system_prompt: systemPrompt,
          model_role: modelRole,
          session_id: activeSessionId,
          memory_turns: memoryTurns,
          temperature,
          top_p: topP,
          max_tokens: maxTokens,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }
      const data: ChatLog = await res.json();
      onSuccess(data);
    } catch (err) {
      setPrompt(currentPrompt);
      setError(err instanceof Error ? err.message : 'Gagal menghubungi backend.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape' && isFullscreen) {
      e.preventDefault();
      setIsFullscreen(false);
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitPrompt();
    }
  };

  const handleCopy = (id: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || isFullscreen) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 98)}px`;
  }, [prompt, isFullscreen]);

  const isCurrentSessionSaved = sessions.some((s) => s.sessionId === activeSessionId);

  return (
    <section className="border-b border-white/8 max-h-screen">
      {/* Section Header */}
      {/* <div className="px-5 py-2.5 border-b border-white/8 flex items-center justify-between">
        <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-400">
          <span className="w-1.5 h-1.5 bg-[#00FF99]" />
          <span className="text-zinc-200 font-semibold">INFERENCE WORKSPACE</span>
        </div>
        <span className="text-[11px] font-mono text-zinc-500">
          SLIDING WINDOW: {memoryTurns === 0 ? 'OFF' : `${activeTurns}/${memoryTurns} TURNS`}
        </span>
      </div> */}

      {/* Split Layout: Left Sessions Sidebar + Right Chat Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-5">
        {/* LEFT SIDEBAR: New Chat & Saved Sessions */}
        <aside className="col-span-1 h-full border-b lg:border-b-0 lg:border-r border-white/8 flex flex-col max-h-screen">
          <div className="p-3 border-b border-white/8">
            <button
              type="button"
              onClick={handleNewChat}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-[#27272C] hover:bg-[#00FF99]/10 border border-[#00FF99]/60 text-[#00FF99] text-xs font-mono uppercase tracking-wider transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>NEW CHAT</span>
            </button>
          </div>

          <div className="px-3 pt-3 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
            CONVERSATIONS ({sessions.length + (isCurrentSessionSaved ? 0 : 1)})
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {!isCurrentSessionSaved && (
              <div className="px-3.5 py-2.5 bg-[#27272C] border-l-2 border-[#00FF99]">
                <div className="text-xs text-zinc-200 truncate">New Conversation</div>
                <div className="text-[10px] font-mono text-zinc-500 mt-0.5">ACTIVE DRAFT</div>
              </div>
            )}

            {sessions.map((s) => {
              const active = s.sessionId === activeSessionId;
              return (
                <button
                  key={s.sessionId}
                  type="button"
                  onClick={() => {
                    setActiveSessionId(s.sessionId);
                    setError(null);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#27272C] border-l-2 border-[#00FF99]'
                      : 'hover:bg-white/2 border-l-2 border-transparent'
                  }`}
                >
                  <div className="text-xs text-zinc-200 truncate">{s.title}</div>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-zinc-500 mt-1">
                    <span className="px-1 bg-white/6 text-zinc-300">{s.modelTag}</span>
                    <span>{s.turnCount} turns</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* RIGHT PANE: Controls Top -> Scrollable Messages Middle -> Input Bottom */}
        <div className="col-span-4 flex flex-col max-h-screen">
          {/* Top Compact Controls */}
          <div className="px-5 py-2.5 border-b border-white/8 flex flex-wrap items-center justify-between gap-3 bg-[#1C1C22]">
            <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="text-zinc-500">MODEL:</span>
                <select
                  value={modelRole}
                  onChange={(e) => setModelRole(e.target.value as 'primary' | 'tool')}
                  className="bg-[#27272C] border border-white/10 px-2 py-1 text-zinc-200 focus:outline-none focus:border-[#00FF99] cursor-pointer"
                >
                  <option value="primary">Qwen 3.5 4B (Primary)</option>
                  <option value="tool">Qwen 3.5 2B (Fast)</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-zinc-500">MEMORY:</span>
                <select
                  value={memoryTurns}
                  onChange={(e) => setMemoryTurns(Number(e.target.value))}
                  className="bg-[#27272C] border border-white/10 px-2 py-1 text-zinc-200 focus:outline-none focus:border-[#00FF99] cursor-pointer"
                >
                  <option value={0}>OFF</option>
                  <option value={3}>3 TURNS</option>
                  <option value={5}>5 TURNS</option>
                  <option value={8}>8 TURNS</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowParams(!showParams)}
              className={`flex items-center gap-1.5 px-2.5 py-1 border text-xs font-mono transition cursor-pointer ${
                showParams
                  ? 'bg-[#27272C] border-[#00FF99]/50 text-[#00FF99]'
                  : 'border-white/10 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>PARAMETERS</span>
            </button>
          </div>

          {/* Collapsible Hyperparameters Drawer */}
          {showParams && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 px-5 py-3 bg-[#27272C] border-b border-white/8 text-xs font-mono">
              <div className="md:col-span-3">
                <label className="block text-[10px] text-zinc-400 uppercase mb-1">System Prompt</label>
                <input
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  className="w-full bg-[#1C1C22] border border-white/10 px-2.5 py-1.5 text-zinc-200 font-sans focus:outline-none focus:border-[#00FF99]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 uppercase mb-1">
                  Temperature: {temperature}
                </label>
                <input
                  type="range"
                  min="0"
                  max="1.5"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-[#00FF99]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 uppercase mb-1">
                  Top-P: {topP}
                </label>
                <input
                  type="range"
                  min="0.1"
                  max="1"
                  step="0.05"
                  value={topP}
                  onChange={(e) => setTopP(parseFloat(e.target.value))}
                  className="w-full accent-[#00FF99]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-zinc-400 uppercase mb-1">Max Tokens</label>
                <select
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(Number(e.target.value))}
                  className="w-full bg-[#1C1C22] border border-white/10 px-2.5 py-1.5 text-zinc-200 focus:outline-none focus:border-[#00FF99] cursor-pointer"
                >
                  <option value={256}>Low (256)</option>
                  <option value={512}>Medium (512)</option>
                  <option value={1024}>High (1024)</option>
                  <option value={4096}>Max (4096)</option>
                </select>
              </div>
            </div>
          )}

          {/* MIDDLE: Scrollable Multi-Turn Conversation History */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
            {sessionMessages.length === 0 && !loading ? (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <p className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                  READY FOR LOCAL INFERENCE
                </p>
                <p className="text-xs text-zinc-600 mt-1">
                  Ketik pesan di bawah untuk memulai sesi percakapan baru.
                </p>
              </div>
            ) : (
              sessionMessages.map((msg) => (
                <div key={msg.id} className="space-y-3">
                  {/* User Message */}
                  <div className="flex justify-end">
                    <div className="max-w-[85%] bg-[#27272C] border border-white/8 px-4 py-3">
                      <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
                        USER
                      </div>
                      <p className="text-sm text-zinc-100 whitespace-pre-wrap leading-relaxed">
                        {msg.prompt}
                      </p>
                    </div>
                  </div>

                  {/* Assistant Message */}
                  <div className="border-l-2 border-white/12 pl-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-500">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="px-1.5 py-0.5 bg-[#00FF99]/10 text-[#00FF99] border border-[#00FF99]/30">
                          {msg.model_name || 'Qwen3.5'}
                        </span>
                        <span>TTFT {msg.ttft_ms}ms</span>
                        <span className="text-[#00FF99]">{msg.tps} tok/s</span>
                        <span>{(msg.total_latency_ms / 1000).toFixed(2)}s</span>
                        <span>
                          {msg.prompt_tokens}→{msg.completion_tokens} tok
                        </span>
                        <span>{(msg.ram_mb / 1024).toFixed(2)} GB</span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.response)}
                          className="p-1 text-zinc-500 hover:text-zinc-200 transition cursor-pointer"
                          title="Salin jawaban"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-[#00FF99]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRate(msg.id, msg.rating === 1 ? null : 1)}
                          className={`p-1 transition cursor-pointer ${
                            msg.rating === 1
                              ? 'text-[#00FF99]'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRate(msg.id, msg.rating === 0 ? null : 0)}
                          className={`p-1 transition cursor-pointer ${
                            msg.rating === 0
                              ? 'text-red-400'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="markdown-body text-sm text-zinc-200 leading-relaxed overflow-x-auto">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.response}</ReactMarkdown>
                    </div>
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-center gap-2 text-xs font-mono text-[#00FF99] pl-4 border-l-2 border-[#00FF99]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Generating response on CPU...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mx-5 mb-2 px-3 py-2 text-xs font-mono text-red-400 bg-red-950/30 border border-red-500/30">
              {error}
            </div>
          )}

          {/* BOTTOM: Docked Prompt Input Composer */}
          <div className="p-4 border-t border-white/8">
            <div className="flex items-center gap-2 bg-[#27272C] border border-white/10 p-2 rounded-full">
              <textarea
                rows={1}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Kirim pesan ke ${
                  modelRole === 'primary' ? 'Qwen 3.5 4B' : 'Qwen 3.5 2B'
                }... (Enter untuk kirim, Shift+Enter baris baru)`}
                disabled={loading}
                className="flex-1 w-full px-3 py-3 bg-transparent text-sm leading-5 text-zinc-100 placeholder-zinc-500 resize-none focus:outline-none overflow-y-auto max-h-32 wrap-break-word"
              />
              <button
                type="button"
                onClick={() => setIsFullscreen(true)}
                disabled={loading}
                className="shrink-0 flex items-center justify-center p-3 rounded-full text-zinc-400 hover:text-zinc-100 hover:bg-white/6 disabled:opacity-40 transition cursor-pointer"
                title="Perbesar area input (Fullscreen)"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={submitPrompt}
                disabled={loading || !prompt.trim()}
                className="flex items-center gap-1.5 bg-[#00FF99] hover:bg-[#00E187] disabled:opacity-40 text-[#1C1C22] font-mono font-bold text-xs uppercase p-3 rounded-full transition cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
          {/* FULLSCREEN TEXTAREA MODAL */}
          {isFullscreen && (
            <div className="fixed inset-0 z-50 bg-[#1C1C22]/95 backdrop-blur-xs flex flex-col p-4 md:p-8">
              <div className="max-w-4xl w-full mx-auto flex-1 flex flex-col bg-[#27272C] border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-zinc-300">
                    PROMPT EDITOR · {modelRole === 'primary' ? 'QWEN 3.5 4B' : 'QWEN 3.5 2B'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsFullscreen(false)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono text-zinc-400 hover:text-white hover:bg-white/6 transition cursor-pointer"
                    title="Keluar fullscreen (Esc)"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>ESC</span>
                  </button>
                </div>

                <textarea
                  autoFocus
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Tulis prompt panjang di sini... (Enter untuk kirim, Shift+Enter untuk baris baru)"
                  disabled={loading}
                  className="flex-1 w-full p-5 bg-transparent text-sm leading-relaxed text-zinc-100 placeholder-zinc-500 resize-none overflow-y-auto focus:outline-none"
                />

                <div className="px-4 py-3 border-t border-white/8 flex items-center justify-between">
                  <span className="text-[11px] font-mono text-zinc-500">
                    {prompt.length} karakter
                  </span>
                  <button
                    type="button"
                    onClick={submitPrompt}
                    disabled={loading || !prompt.trim()}
                    className="flex items-center gap-2 bg-[#00FF99] hover:bg-[#00E187] disabled:opacity-40 text-[#1C1C22] font-mono font-bold text-xs uppercase px-5 py-2.5 rounded-full transition cursor-pointer"
                  >
                    {loading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>KIRIM</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}