import { useState } from 'react';
import { PanelLeft, SlidersHorizontal } from 'lucide-react';

interface Props {
  modelRole: 'primary' | 'tool';
  onModelRoleChange: (role: 'primary' | 'tool') => void;
  enableThinking: boolean;
  onToggleThinking: () => void;
  memoryTurns: number;
  onMemoryTurnsChange: (turns: number) => void;
  systemPrompt: string;
  onSystemPromptChange: (val: string) => void;
  temperature: number;
  onTemperatureChange: (val: number) => void;
  topP: number;
  onTopPChange: (val: number) => void;
  maxTokens: number;
  onMaxTokensChange: (val: number) => void;
  onOpenSidebar: () => void;
}

export function PlaygroundControls({
  modelRole,
  onModelRoleChange,
  enableThinking,
  onToggleThinking,
  memoryTurns,
  onMemoryTurnsChange,
  systemPrompt,
  onSystemPromptChange,
  temperature,
  onTemperatureChange,
  topP,
  onTopPChange,
  maxTokens,
  onMaxTokensChange,
  onOpenSidebar
}: Props) {
  const [showParams, setShowParams] = useState(false);

  return (
    <>
      <div className="px-5 py-2.5 border-b border-white/8 flex flex-wrap items-center justify-between gap-3 bg-[#1C1C22]">
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
          <button
            type="button"
            onClick={onOpenSidebar}
            className="lg:hidden flex items-center gap-1.5 px-2 py-1 bg-[#27272C] border border-white/10 hover:border-[#00FF99]/50 text-zinc-300 hover:text-[#00FF99] transition cursor-pointer"
            title="Buka riwayat percakapan"
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span>CHATS</span>
          </button>
          {/* <div className="flex items-center gap-2">
            <span className="text-zinc-500">MODEL:</span>
            <select
              value={modelRole}
              onChange={(e) => onModelRoleChange(e.target.value as 'primary' | 'tool')}
              className="bg-[#27272C] border border-white/10 px-2 py-1 text-zinc-200 focus:outline-none focus:border-[#00FF99] cursor-pointer"
            >
              <option value="primary">Qwen 3.5 4B (Primary)</option>
              <option value="tool">Qwen 3.5 2B (Fast)</option>
            </select>
          </div>

          <button
            type="button"
            disabled={modelRole === 'tool'}
            onClick={onToggleThinking}
            className={`px-2 py-1 border text-xs font-mono transition cursor-pointer disabled:opacity-40 ${
              enableThinking && modelRole === 'primary'
                ? 'bg-[#00FF99]/10 border-[#00FF99]/50 text-[#00FF99]'
                : 'bg-[#27272C] border-white/10 text-zinc-400 hover:text-zinc-200'
            }`}
            title="Aktifkan penalaran <think> (khusus Qwen 3.5 4B)"
          >
            THINKING: {enableThinking && modelRole === 'primary' ? 'ON' : 'OFF'}
          </button> */}
        </div>

        <button
          type="button"
          onClick={() => setShowParams((prev) => !prev)}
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

      {showParams && (
        <div className="flex flex-col gap-3 px-5 py-3 bg-[#27272C] border-b border-white/8 text-xs font-mono">
          <div className="md:col-span-3">
            <label className="block text-[10px] text-zinc-400 uppercase mb-1">System Prompt</label>
            <input
              value={systemPrompt}
              onChange={(e) => onSystemPromptChange(e.target.value)}
              className="w-full bg-[#1C1C22] border border-white/10 px-2.5 py-1.5 text-zinc-200 font-sans focus:outline-none focus:border-[#00FF99]"
            />
          </div>
          <div className='flex flex-col md:flex-row justify-between items-center w-full gap-2'>
            <div className='flex flex-col w-full'>
              <label className="block text-[10px] text-zinc-400 uppercase mb-1">
                Temp.: {temperature}
              </label>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.1"
                value={temperature}
                onChange={(e) => onTemperatureChange(parseFloat(e.target.value))}
                className="w-full accent-[#00FF99]"
              />
            </div>
            <div className='flex flex-col w-full'>
              <label className="block text-[10px] text-zinc-400 uppercase mb-1">
                Top-P: {topP}
              </label>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={topP}
                onChange={(e) => onTopPChange(parseFloat(e.target.value))}
                className="w-full accent-[#00FF99]"
              />
            </div>
            <div className='flex flex-col w-full'>
              <label className="block text-[10px] text-zinc-400 uppercase mb-1">Max Tokens</label>
              <select
                value={maxTokens}
                onChange={(e) => onMaxTokensChange(Number(e.target.value))}
                className="bg-[#1C1C22] border border-white/10 px-2 py-1 text-zinc-200 focus:outline-none focus:border-[#00FF99] cursor-pointer"
              >
                <option value={256}>Low (256)</option>
                <option value={512}>Medium (512)</option>
                <option value={1024}>High (1024)</option>
                <option value={4096}>Max (4096)</option>
              </select>
            </div>
            <div className="flex flex-col w-full">
              <span className="text-zinc-500">MEMORY:</span>
              <select
                value={memoryTurns}
                onChange={(e) => onMemoryTurnsChange(Number(e.target.value))}
                className="bg-[#27272C] border border-white/10 px-2 py-1 text-zinc-200 focus:outline-none focus:border-[#00FF99] cursor-pointer"
              >
                <option value={0}>OFF</option>
                <option value={3}>3 TURNS</option>
                <option value={5}>5 TURNS</option>
                <option value={8}>8 TURNS</option>
                <option value={10}>10 TURNS</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </>
  );
}