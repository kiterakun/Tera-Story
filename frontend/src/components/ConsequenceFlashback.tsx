import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { ConsequenceSeed } from '../services/playthroughApi';
import { useTranslation } from '../i18n';

interface ConsequenceFlashbackProps {
  consequences: ConsequenceSeed[];
}

export function ConsequenceFlashback({ consequences }: ConsequenceFlashbackProps) {
  const t = useTranslation();
  const [activeNotification, setActiveNotification] = useState<ConsequenceSeed | null>(null);
  const [queue, setQueue] = useState<ConsequenceSeed[]>([]);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (consequences.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQueue((prev) => [...prev, ...consequences]);
    }
  }, [consequences]);

  function handleDismiss() {
    setIsVisible(false);
    setTimeout(() => {
      setActiveNotification(null);
    }, 500); // Wait for exit animation
  }

  useEffect(() => {
    if (queue.length > 0 && !activeNotification) {
      const next = queue[0];
      if (!next) return;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQueue((prev) => prev.slice(1));
      setActiveNotification(next);
      setIsVisible(true);

      // Auto dismiss after 8 seconds
      const timer = setTimeout(() => {
        handleDismiss();
      }, 8000);

      return () => clearTimeout(timer);
    }
  }, [queue, activeNotification]);

  if (!activeNotification) return null;

  return (
    <div 
      className={`fixed top-24 left-1/2 -translate-x-1/2 z-50 w-[90vw] max-w-md transition-all duration-500 ease-out ${
        isVisible 
          ? 'opacity-100 translate-y-0 scale-100' 
          : 'opacity-0 -translate-y-4 scale-95 pointer-events-none'
      }`}
    >
      <div className="bg-gradient-to-r from-accent-soft via-surface-2 to-accent-soft border border-accent p-4 rounded-2xl shadow-glow relative overflow-hidden group">
        {/* Animated background glow */}
        <div className="absolute inset-0 bg-accent/10 blur-2xl rounded-full opacity-50 group-hover:opacity-70 transition-opacity"></div>
        
        <button 
          onClick={handleDismiss}
          aria-label={t.consequence.butterflyEffect}
          className="absolute top-3 right-3 z-20 text-ink-2 hover:text-ink bg-bg/50 rounded-full p-1 transition-colors"
        >
          <X size={14} />
        </button>

        <div className="relative z-10 flex items-start gap-4">
          <div className="bg-accent-soft p-2.5 rounded-xl text-accent border border-accent/30 shadow-glow animate-pulse">
            <Sparkles size={20} />
          </div>
          
          <div className="flex-1 pr-6">
            <h4 className="text-xs font-display font-semibold text-accent uppercase tracking-widest mb-1">
              {t.consequence.butterflyEffect}
            </h4>
            <p className="text-sm text-ink leading-relaxed font-serif">
              {activeNotification.description}
            </p>
            <div className="mt-2 text-[10px] text-ink-2">
              <span className="inline-block px-1.5 py-0.5 rounded bg-bg/50 border border-line">
                {t.consequence.impact.replace('{type}', t.consequence[activeNotification.impact as keyof typeof t.consequence] || activeNotification.impact)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
