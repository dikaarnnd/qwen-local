import { useEffect, useMemo, useState } from 'react';
import type { ChatLog } from '../types';
import { MessageList, type StreamingMessage } from './playground/MessageList';
import { PlaygroundControls } from './playground/PlaygroundControls';
import { PromptComposer } from './playground/PromptComposer';
import { SessionSidebar, type SessionSummary } from './playground/SessionSidebar';

interface Props {
  apiBase: string;
  logs: ChatLog[];
  onSuccess: (log: ChatLog) => void | Promise<void>;
  onRate: (id: number, rating: number | null) => void;
  onDelete: (id: number) => void;
  onDeleteLogs: (ids: number[]) => Promise<void>;
}

const PINNED_STORAGE_KEY = 'qwen_pinned_sessions';

function splitStreamingThinking(raw: string): { thinking: string | null; response: string } {
  const trimmed = raw.trimStart();
  if (!trimmed.startsWith('<think>')) {
    return { thinking: null, response: raw };
  }

  const endIdx = trimmed.indexOf('</think>');
  if (endIdx === -1) {
    return {
      thinking: trimmed.slice(7).trimStart(),
      response: '',
    };
  }

  return {
    thinking: trimmed.slice(7, endIdx).trim(),
    response: trimmed.slice(endIdx + 8).trimStart(),
  };
}

export function PromptPlayground({ apiBase, logs, onSuccess, onRate, onDelete, onDeleteLogs, }: Props) {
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
  const [enableThinking, setEnableThinking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [streamingMessage, setStreamingMessage] = useState<StreamingMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(PINNED_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(pinnedIds));
    } catch {

    }
  }, [pinnedIds])

  const sessions = useMemo<SessionSummary[]>(() => {
    const map = new Map<string, ChatLog[]>();
    for (const log of logs) {
      const sid = log.session_id || 'default';
      if (sid === 'tool_exec') continue;
      if (!map.has(sid)) map.set(sid, []);
      map.get(sid)!.push(log);
    }

    const pinnedSet = new Set(pinnedIds);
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
        isPinned: pinnedSet.has(sid),
      });
    });

    return list.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.lastId - a.lastId
    });
  }, [logs, pinnedIds]);

  const sessionMessages = useMemo(() => {
    return logs
      .filter((l) => (l.session_id || 'default') === activeSessionId)
      .sort((a, b) => a.id - b.id);
  }, [logs, activeSessionId]);

  const handleNewChat = () => {
    if (loading) return;
    setActiveSessionId(`session_${Date.now()}`);
    setPrompt('');
    setError(null);
    setIsSidebarOpen(false);
  };

  const handleSelectSession = (sessionId: string) => {
    if (loading) return;
    setActiveSessionId(sessionId);
    setError(null);
    setIsSidebarOpen(false);
  };

  const handleTogglePin = (sessionId: string) => {
    setPinnedIds((prev) =>
      prev.includes(sessionId) ? prev.filter((id) => id !== sessionId) : [sessionId, ...prev]
    );
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (loading) return;
    const targetIds = logs
      .filter((l) => (l.session_id || 'default') === sessionId)
      .map((l) => l.id);

    if (targetIds.length > 0) {
      await onDeleteLogs(targetIds);
    }
    setPinnedIds((prev) => prev.filter((id) => id !== sessionId));

    if (sessionId === activeSessionId) {
      setActiveSessionId(`session_${Date.now()}`);
      setPrompt('');
      setError(null);
    }
  };

  const submitPrompt = async () => {
    if (!prompt.trim() || loading) return;

    const currentPrompt = prompt.trim();
    const currentModelLabel =
      modelRole === 'primary' ? 'Qwen3.5-4B (Q4_K_M)' : 'Qwen3.5-2B (Q4_K_M)';

    setLoading(true);
    setError(null);
    setPrompt('');
    setStreamingMessage({
      prompt: currentPrompt,
      modelName: currentModelLabel,
      thinking: null,
      response: '',
    });

    let rawAccumulated = '';

    try {
      const res = await fetch(`${apiBase}/api/chat/stream`, {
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
          enable_thinking: modelRole === 'primary' ? enableThinking : false,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }

      if (!res.body) {
        throw new Error('Browser tidak mendukung response stream.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data: ')) continue;

          const payload = JSON.parse(line.slice(6));
          if (payload.type === 'token') {
            rawAccumulated += payload.content;
            const parsed = splitStreamingThinking(rawAccumulated);
            setStreamingMessage((prev) =>
              prev ? { ...prev, thinking: parsed.thinking, response: parsed.response } : null
            );
          } else if (payload.type === 'done') {
            await onSuccess(payload.log as ChatLog);
            setStreamingMessage(null);
          } else if (payload.type === 'error') {
            throw new Error(payload.detail || 'Gagal melakukan streaming inferensi.');
          }
        }
      }
    } catch (err) {
      if (!rawAccumulated) {
        setPrompt(currentPrompt);
      }
      setError(err instanceof Error ? err.message : 'Gagal menghubungi backend.');
    } finally {
      setStreamingMessage(null);
      setLoading(false);
    }
  };

  const isCurrentSessionSaved = sessions.some((s) => s.sessionId === activeSessionId);

  return (
    <section className="border-b border-white/8">
      <div className="grid grid-cols-1 lg:grid-cols-5 pb-5 lg:pb-0">
        <SessionSidebar
          sessions={sessions}
          activeSessionId={activeSessionId}
          isCurrentSessionSaved={isCurrentSessionSaved}
          onNewChat={handleNewChat}
          onSelectSession={handleSelectSession}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          onTogglePin={handleTogglePin}
          onDeleteSession={handleDeleteSession}
        />

        <div className="col-span-4 flex flex-col h-screen">
          <PlaygroundControls
            modelRole={modelRole}
            onModelRoleChange={setModelRole}
            enableThinking={enableThinking}
            onToggleThinking={() => setEnableThinking((prev) => !prev)}
            memoryTurns={memoryTurns}
            onMemoryTurnsChange={setMemoryTurns}
            systemPrompt={systemPrompt}
            onSystemPromptChange={setSystemPrompt}
            temperature={temperature}
            onTemperatureChange={setTemperature}
            topP={topP}
            onTopPChange={setTopP}
            maxTokens={maxTokens}
            onMaxTokensChange={setMaxTokens}
            onOpenSidebar={() => setIsSidebarOpen(true)}
          />

          <MessageList
            messages={sessionMessages}
            streamingMessage={streamingMessage}
            loading={loading}
            onRate={onRate}
            onDelete={onDelete}
          />

          {error && (
            <div className="mx-5 mb-2 px-3 py-2 text-xs font-mono text-red-400 bg-red-950/30 border border-red-500/30">
              {error}
            </div>
          )}

          <PromptComposer
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmit={submitPrompt}
            loading={loading}
            modelRole={modelRole}
            onModelRoleChange={setModelRole}
            enableThinking={enableThinking}
            onToggleThinking={() => setEnableThinking((prev) => !prev)}
          />
        </div>
      </div>
    </section>
  );
}