import { useEffect } from 'react';
import { ArrowRight, MapPin, Shield, Sparkles, Sun, Moon } from 'lucide-react';
import { StarLogoMark, TactileButton } from './TactilePrimitives';

const HERO_IMG = '/src/assets/images/hero_chess_plaza_1798700192465.jpg';

export function TitleScreen({
  onStart,
  theme,
  onToggleTheme,
}: {
  onStart: () => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart]);

  return (
    <div className="min-h-[100dvh] w-full flex items-center justify-center bg-slate-200 dark:bg-slate-950 p-0 sm:p-4">
      <div className="relative w-full max-w-[390px] sm:w-[390px] h-[100dvh] sm:h-[844px] sm:max-h-[calc(100dvh-2rem)] overflow-hidden bg-[#0b1220] text-white flex flex-col justify-between sm:rounded-[32px] sm:border-[3px] sm:border-slate-700/80 sm:shadow-2xl">
        {/* Full-bleed key art backdrop */}
        <img
          src={HERO_IMG}
          alt="Sunlit urban chess plaza with emerald and amber hexagonal territory grid"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07101c]/75 via-[#07101c]/65 to-[#07101c]/95" />

        {/* Minimal top bar inside 390px frame */}
        <div className="relative z-10 flex items-center justify-between px-5 pt-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <StarLogoMark size={30} />
            <span className="font-display font-extrabold text-base tracking-tight text-white truncate">
              Local Chess Star
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center border border-white/20 cursor-pointer shrink-0 transition-colors"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>

        {/* Main focal lockup */}
        <div className="relative z-10 px-5 py-8 space-y-5">
          <p className="text-xs font-medium text-emerald-300 tracking-wide">
            Hyper-Local Territory Chess · Alpha AI
          </p>

          <h1 className="font-display text-[34px] font-extrabold leading-[1.06] tracking-tight text-balance">
            Play local boards.
            <span className="block text-emerald-400">Flip your city hexes.</span>
          </h1>

          <p className="text-sm text-slate-200 leading-relaxed">
            Scan nearby park tables within 2km–5km, claim neighborhood hexes, spar with your evolving Alpha companion, and track your daily chess streak.
          </p>

          <div className="pt-1">
            <TactileButton size="lg" variant="emerald" className="w-full" onClick={onStart}>
              <span>Start Playing</span>
              <ArrowRight size={18} />
            </TactileButton>
          </div>

          <p className="text-[11px] font-mono-num text-slate-300/90 text-center">
            Locked 390px Frame · 5-Tab Nav · Light & Dark
          </p>
        </div>

        {/* Quiet bottom feature row */}
        <div className="relative z-10 px-5 pb-7 grid grid-cols-3 gap-2 text-[11px] text-slate-200 border-t border-white/10 pt-4">
          <div className="flex flex-col items-center text-center gap-1">
            <MapPin size={15} className="text-emerald-400" />
            <span>2km/5km Radar</span>
          </div>
          <div className="flex flex-col items-center text-center gap-1">
            <Shield size={15} className="text-amber-400" />
            <span>Hex Turf Wars</span>
          </div>
          <div className="flex flex-col items-center text-center gap-1">
            <Sparkles size={15} className="text-emerald-400" />
            <span>Alpha Studio</span>
          </div>
        </div>
      </div>
    </div>
  );
}
