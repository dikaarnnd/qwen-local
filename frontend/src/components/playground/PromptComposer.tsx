import { useEffect, useRef, useState } from 'react';
import { Loader2, Maximize2, Minimize2, Send } from 'lucide-react';

interface Props {
  prompt: string;
  onPromptChange: (val: string) => void;
  onSubmit: () => void;
  loading: boolean;
  modelRole: 'primary' | 'tool';
  onModelRoleChange: (role: 'primary' | 'tool') => void;
  enableThinking: boolean;
  onToggleThinking: () => void;
}

export function PromptComposer({
  prompt,
  onPromptChange,
  onSubmit,
  loading,
  modelRole,
  onModelRoleChange,
  enableThinking,
  onToggleThinking,
}: Props) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || isFullscreen) return;

    const minHeight = 38;
    const maxHeight = 208;

    el.style.height = '0px';
    const scrollH = el.scrollHeight;
    el.style.height = `${Math.min(Math.max(scrollH, minHeight), maxHeight)}px`;
    setIsOverflowing(scrollH > maxHeight);
  }, [prompt, isFullscreen]);

  const triggerSubmit = () => {
    if (!prompt.trim() || loading) return;
    setIsFullscreen(false);
    onSubmit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape' && isFullscreen) {
      e.preventDefault();
      setIsFullscreen(false);
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      triggerSubmit();
    }
  };

  return (
    <>
      <div className="p-4 border-t border-white/8">
        <div className="flex flex-col gap-2 bg-[#27272C] border border-white/10 p-4 rounded-[26px] transition-colors">

          <div className='flex'>
            <textarea
              ref={textareaRef}
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              onKeyDown={handleKeyDown}
              // placeholder={`Kirim pesan ke ${
              //   modelRole === 'primary' ? 'Qwen 3.5 4B' : 'Qwen 3.5 2B'
              // }... (Enter untuk kirim, Shift+Enter baris baru)`}
              placeholder='Tanyakan sesuatu...'
              disabled={loading}
              className={`flex-1 w-full bg-transparent text-sm leading-5 text-zinc-100 placeholder-zinc-500 resize-none focus:outline-none wrap-break-word ${
                isOverflowing ? 'overflow-y-auto' : 'overflow-y-hidden'
              }`}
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
          </div>

          <div className='flex gap-3 justify-between w-full'>
            <div className='flex gap-3'>
              <select
                value={modelRole}
                onChange={(e) => onModelRoleChange(e.target.value as 'primary' | 'tool')}
                className="bg-[#27272C] text-zinc-200 focus:outline-none focus:border-[#00FF99] cursor-pointer text-sm items-center"
              >
                <option value="primary">Qwen 3.5 4B</option>
                <option value="tool">Qwen 3.5 2B</option>
              </select>
              <button
                type="button"
                disabled={modelRole === 'tool'}
                onClick={onToggleThinking}
                className={`text-xs font-mono transition cursor-pointer disabled:opacity-40 ${
                  enableThinking && modelRole === 'primary'
                    ? 'text-[#00FF99]'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Gunakan Qwen 3.5 4B untuk mengaktifkan"
              >
                {/* THINKING: {enableThinking && modelRole === 'primary' ? 'ON' : 'OFF'} */}
                THINKING
              </button>
            </div>
            
            <button
              type="button"
              onClick={triggerSubmit}
              disabled={loading || !prompt.trim()}
              className="shrink-0 flex items-center gap-1.5 bg-[#00FF99] hover:bg-[#00E187] disabled:opacity-40 text-[#1C1C22] font-mono font-bold text-xs uppercase p-3 rounded-full transition cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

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
              </button>
            </div>

            <textarea
              autoFocus
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Tanyakan sesuatu..."
              disabled={loading}
              className="flex-1 w-full p-5 bg-transparent text-sm leading-relaxed text-zinc-100 placeholder-zinc-500 resize-none overflow-y-auto focus:outline-none"
            />

            <div className="px-4 py-3 border-t border-white/8 flex items-center justify-between">
              <span className="text-[11px] font-mono text-zinc-500">
                {prompt.length} karakter
              </span>
              <button
                type="button"
                onClick={triggerSubmit}
                disabled={loading || !prompt.trim()}
                className="flex items-center gap-2 bg-[#00FF99] hover:bg-[#00E187] disabled:opacity-40 text-[#1C1C22] font-mono font-bold text-xs uppercase px-5 py-2.5 rounded-full transition cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}