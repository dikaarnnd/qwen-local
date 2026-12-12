import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ChatLog } from '../../types';

export interface StreamingMessage {
  prompt: string;
  modelName: string;
  thinking: string | null;
  response: string;
}

interface Props {
  messages: ChatLog[];
  streamingMessage: StreamingMessage | null;
  loading: boolean;
  onRate: (id: number, rating: number | null) => void;
  onDelete: (id: number) => void;
}

export function MessageList({ messages, streamingMessage, loading, onRate, onDelete }: Props) {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const shouldAutoScrollRef = useRef(true);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    shouldAutoScrollRef.current = distanceFromBottom <= 80;
  };

  useEffect(() => {
    if (streamingMessage) {
      shouldAutoScrollRef.current = true;
    }
  }, [Boolean(streamingMessage)]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !shouldAutoScrollRef.current) return;

    if (streamingMessage) {
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages.length, loading, streamingMessage?.response, streamingMessage?.thinking]);

  const handleCopy = (id: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const isEmpty = messages.length === 0 && !streamingMessage && !loading;

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto px-5 py-5 space-y-6"
    >
      {isEmpty ? (
        <div className="h-full flex flex-col items-center justify-center text-center">
          <p className="text-xs font-mono uppercase tracking-wider text-zinc-500">
            QWEN 3.5
          </p>
          <p className="text-xs text-zinc-600 mt-1">
            A local AI inference platform that runs Qwen 3.5 4B and 2B models directly on-device, enabling fast, private, and cost-efficient AI interactions.
          </p>
        </div>
      ) : (
        <>
          {messages.map((msg) => (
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
                    <span className="px-1.5 py-0.5 bg-[#00FF99] text-[#1C1C22]">
                      {msg.model_name || 'Qwen3.5'}
                    </span>
                    <span className='text-[#FBBF24]'>TTFT {msg.ttft_ms}ms</span>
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
                        msg.rating === 1 ? 'text-[#00FF99]' : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRate(msg.id, msg.rating === 0 ? null : 0)}
                      className={`p-1 transition cursor-pointer ${
                        msg.rating === 0 ? 'text-red-400' : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(msg.id)}
                      className="p-1 text-zinc-500 hover:text-red-400 transition cursor-pointer"
                      title="Hapus prompt & jawaban ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {msg.thinking && (
                  <details className="bg-[#141418] border border-white/8 px-3 py-2 text-xs font-mono text-zinc-400">
                    <summary className="cursor-pointer text-zinc-300 select-none">
                      Thinking Process
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-500">
                      {msg.thinking}
                    </p>
                  </details>
                )}

                <div className="markdown-body text-sm text-zinc-200 leading-relaxed overflow-x-auto">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.response}</ReactMarkdown>
                </div>
              </div>
            </div>
          ))}

          {/* Active Streaming Turn */}
          {streamingMessage && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <div className="max-w-[85%] bg-[#27272C] border border-white/8 px-4 py-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-1">
                    USER
                  </div>
                  <p className="text-sm text-zinc-100 whitespace-pre-wrap leading-relaxed">
                    {streamingMessage.prompt}
                  </p>
                </div>
              </div>

              <div className="border-l-2 border-[#00FF99] pl-4 space-y-2.5">
                <div className="flex items-center gap-2.5 text-[11px] font-mono text-zinc-400">
                  <span className="px-1.5 py-0.5 bg-[#00FF99]/10 text-[#00FF99] border border-[#00FF99]/30">
                    {streamingMessage.modelName}
                  </span>
                </div>

                {streamingMessage.thinking !== null && (
                  <details open className="bg-[#141418] border border-white/8 px-3 py-2 text-xs font-mono text-zinc-400">
                    <summary className="cursor-pointer text-zinc-300 select-none">
                      Thinking Process
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-zinc-500">
                      {streamingMessage.thinking}
                    </p>
                  </details>
                )}

                {streamingMessage.response && (
                  <div className="markdown-body text-sm text-zinc-200 leading-relaxed overflow-x-auto">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {streamingMessage.response}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* <div ref={messagesEndRef} /> */}
    </div>
  );
}