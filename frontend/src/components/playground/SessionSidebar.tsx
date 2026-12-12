import { MoreVertical, Pin, PinOff, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface SessionSummary {
  sessionId: string;
  title: string;
  modelTag: string;
  turnCount: number;
  lastId: number;
  isPinned: boolean;
}

interface Props {
  sessions: SessionSummary[];
  activeSessionId: string;
  isCurrentSessionSaved: boolean;
  onNewChat: () => void;
  onSelectSession: (sessionId: string) => void;
  isOpen: boolean;
  onClose: () => void;
  onTogglePin: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

export function SessionSidebar({
  sessions,
  activeSessionId,
  isCurrentSessionSaved,
  onNewChat,
  onSelectSession,
  isOpen,
  onClose,
  onTogglePin,
  onDeleteSession,
}: Props) {
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenuId) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openMenuId]);
  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#1C1C22] border-r border-white/10 transform transition-transform duration-200 ease-out lg:static lg:inset-auto lg:z-auto lg:w-auto lg:col-span-1 lg:translate-x-0 lg:border-r lg:border-white/8 h-full flex flex-col max-h-screen ${
        isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="p-3 border-b border-white/8">
          <button
            type="button"
            onClick={onNewChat}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-[#00FF99]/80 hover:bg-[#00FF99] text-[#27272C] text-xs font-mono uppercase tracking-wider transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>NEW CHAT</span>
          </button>
        </div>

        <div className="px-3.5 pt-3 pb-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
          CONVERSATIONS ({sessions.length + (isCurrentSessionSaved ? 0 : 1)})
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {!isCurrentSessionSaved && (
            <div className="px-3.5 py-2.5 bg-[#27272C]">
              <div className="text-xs text-zinc-200 truncate">New Conversation</div>
              <div className="text-[10px] font-mono text-zinc-500 mt-0.5">ACTIVE DRAFT</div>
            </div>
          )}

          {sessions.map((s) => {
            const active = s.sessionId === activeSessionId;
            const menuOpen = openMenuId === s.sessionId;
            return (
              <div
                key={s.sessionId}
                role="button"
                onClick={() => onSelectSession(s.sessionId)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSession(s.sessionId);
                  }
                }}
                className={`relative group flex items-center justify-between px-3.5 py-2.5 transition cursor-pointer ${
                  active ? 'bg-[#27272C]' : 'hover:bg-white/2'
                }`}
              >

                {menuOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-3 top-9 z-30 w-36 bg-[#1C1C22] border border-white/15 shadow-lg py-1 text-xs font-mono"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onTogglePin(s.sessionId);
                        setOpenMenuId(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-zinc-300 hover:bg-[#27272C] hover:text-[#00FF99] transition cursor-pointer"
                    >
                      {s.isPinned ? (
                        <>
                          <PinOff className="w-3.5 h-3.5" />
                          <span>UNPIN</span>
                        </>
                      ) : (
                        <>
                          <Pin className="w-3.5 h-3.5" />
                          <span>PIN</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSession(s.sessionId);
                        setOpenMenuId(null);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-1.5 text-zinc-300 hover:bg-[#27272C] hover:text-red-400 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>DELETE</span>
                    </button>
                  </div>
                )}
                
                <div className="text-xs text-zinc-200 truncate w-full">{s.title}</div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuId((prev) => (prev === s.sessionId ? null : s.sessionId));
                  }}
                  className={`p-1 cursor-pointer ${
                    menuOpen ? 'opacity-100 text-zinc-200' 
                    : s.isPinned ? 'opacity-100' : 'opacity-100 lg:opacity-0 lg:group-hover:opacity-100'
                  }`}
                  title="Opsi percakapan"
                >
                  {s.isPinned ? (
                    <>
                      <Pin
                        className={`w-3.5 h-3.5 text-[#00FF99] ${
                          menuOpen ? 'hidden' : 'block group-hover:hidden'
                        }`}
                      />
                      <MoreVertical
                        className={`w-3.5 h-3.5 ${
                          menuOpen ? 'block' : 'hidden group-hover:block'
                        }`}
                      />
                    </>
                  ) : (
                    <MoreVertical className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}