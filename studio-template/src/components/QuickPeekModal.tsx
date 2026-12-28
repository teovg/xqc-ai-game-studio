import React, { useEffect } from 'react';
import { ArrowUpRight, Eye, MessageSquarePlus, Pin, X } from 'lucide-react';
import type { StudioTab } from './TopBar';
import { pinFloatingReference } from './FloatingRefPin';

export interface QuickPeekPayload {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  description?: string;
  image?: string;
  tab: StudioTab;
}

interface QuickPeekModalProps {
  item: QuickPeekPayload | null;
  onClose: () => void;
  onOpenFull?: (item: QuickPeekPayload) => void;
  onQueueTweak?: (item: QuickPeekPayload) => void;
  darkMode?: boolean;
}

export const QuickPeekModal: React.FC<QuickPeekModalProps> = ({
  item,
  onClose,
  onOpenFull,
  onQueueTweak,
  darkMode = false,
}) => {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-[82] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Quick Peek: ${item.title}`}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden ${
          darkMode
            ? 'bg-[#1b1b1b] border-[#353535] text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
            darkMode ? 'border-[#303030]' : 'border-slate-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Eye className="w-4 h-4 text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold truncate">{item.title}</div>
              {item.subtitle && (
                <div className={`text-[11px] truncate ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
                  {item.subtitle}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {item.badge && (
              <span
                className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                  darkMode ? 'bg-[#282828] text-slate-200' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {item.badge}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quick Peek"
              className="p-1 rounded-md hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {item.image && (
          <div className="aspect-video bg-black/30 overflow-hidden">
            <img src={item.image} alt={item.title} className="w-full h-full object-contain" />
          </div>
        )}

        <div className="p-4 space-y-3">
          {item.description && (
            <p className={`text-[12.5px] leading-relaxed ${darkMode ? 'text-slate-300' : 'text-slate-700'}`}>
              {item.description}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              {onOpenFull && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenFull(item);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[12px] font-semibold cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Open</span>
                </button>
              )}
              {onQueueTweak && (
                <button
                  type="button"
                  onClick={() => {
                    onQueueTweak(item);
                    onClose();
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                    darkMode
                      ? 'bg-[#222222] border-[#3b3b3b] text-slate-200 hover:bg-[#303030]'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <MessageSquarePlus className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Queue Tweak</span>
                </button>
              )}
              {item.image && (
                <button
                  type="button"
                  onClick={() => {
                    pinFloatingReference(item.image!, item.title);
                    onClose();
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[12px] font-medium cursor-pointer ${
                    darkMode
                      ? 'bg-[#222222] border-[#3b3b3b] text-slate-200 hover:bg-[#303030]'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5 text-amber-400" />
                  <span>Pin Ref</span>
                </button>
              )}
            </div>
            <span className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              Space / Esc to close
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
