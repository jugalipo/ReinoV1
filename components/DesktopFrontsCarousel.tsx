import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Timer } from 'lucide-react';

export interface DesktopFrontItem {
  id: string;
  name: string;
  emoji: string;
  taskText: string;
  completed: boolean;
  onToggle: () => void;
}

interface DesktopFrontsCarouselProps {
  items: DesktopFrontItem[];
}

const VISIBLE_COUNT = 3;

export const DesktopFrontsCarousel: React.FC<DesktopFrontsCarouselProps> = ({ items }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const settledIndexRef = useRef(0);
  const pendingTargetRef = useRef<number | null>(null);

  // Temporizador de 3 minutos con aviso sonoro Web Audio (idéntico a TasksHubView)
  const [timerEndTime, setTimerEndTime] = useState<number | null>(null);
  const [timerProgress, setTimerProgress] = useState<number>(0);

  useEffect(() => {
    if (!timerEndTime) {
      setTimerProgress(0);
      return;
    }

    const interval = setInterval(() => {
      const now = Date.now();
      const totalDuration = 3 * 60 * 1000;
      const remaining = timerEndTime - now;

      if (remaining <= 0) {
        setTimerEndTime(null);
        setTimerProgress(0);
        clearInterval(interval);

        try {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioContextClass) {
            const ctx = new AudioContextClass();
            const nowTime = ctx.currentTime;

            const playTone = (time: number, freq: number, duration: number) => {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.connect(gain);
              gain.connect(ctx.destination);

              osc.type = 'sine';
              osc.frequency.setValueAtTime(freq, time);

              gain.gain.setValueAtTime(0, time);
              gain.gain.linearRampToValueAtTime(0.5, time + 0.05);
              gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

              osc.start(time);
              osc.stop(time + duration);
            };

            playTone(nowTime, 587.33, 0.3);
            playTone(nowTime + 0.2, 587.33, 0.3);
            playTone(nowTime + 0.4, 880.0, 0.8);
          }
        } catch (err) {
          console.error('Failed to play timer audio:', err);
        }
      } else {
        const elapsed = totalDuration - remaining;
        setTimerProgress(Math.max(0, Math.min(1.0, elapsed / totalDuration)));
      }
    }, 250);

    return () => clearInterval(interval);
  }, [timerEndTime]);

  const toggleTimer = () => {
    if (timerEndTime) {
      setTimerEndTime(null);
      setTimerProgress(0);
    } else {
      try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          const dummyCtx = new AudioContextClass();
          if (dummyCtx.state === 'suspended') {
            dummyCtx.resume();
          }
          const osc = dummyCtx.createOscillator();
          const gain = dummyCtx.createGain();
          osc.connect(gain);
          gain.connect(dummyCtx.destination);
          gain.gain.setValueAtTime(0.0001, dummyCtx.currentTime);
          osc.start(0);
          osc.stop(0.01);
        }
      } catch (e) {
        console.warn('Failed to warm up AudioContext:', e);
      }

      setTimerEndTime(Date.now() + 3 * 60 * 1000);
      setTimerProgress(0);
    }
  };

  const slideCount = items.length;
  const maxStartIndex = Math.max(0, slideCount - VISIBLE_COUNT);

  const getCurrentStartIndex = useCallback((): number => {
    const track = trackRef.current;
    if (!track || slideCount === 0) return 0;
    const firstSlide = track.children[0] as HTMLElement | undefined;
    const slideWidth = firstSlide ? firstSlide.offsetWidth : track.clientWidth / VISIBLE_COUNT;
    if (slideWidth <= 0) return 0;
    return Math.max(0, Math.min(maxStartIndex, Math.round(track.scrollLeft / slideWidth)));
  }, [slideCount, maxStartIndex]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let debounceTimer: number | null = null;
    const supportsScrollEnd = 'onscrollend' in window;

    const handleSettled = () => {
      const idx = getCurrentStartIndex();
      pendingTargetRef.current = null;
      if (idx !== settledIndexRef.current) {
        settledIndexRef.current = idx;
        const end = Math.min(slideCount, idx + VISIBLE_COUNT);
        setAnnouncement(`Mostrando tareas ${idx + 1} a ${end} de ${slideCount}`);
      }
    };

    const onScroll = () => {
      if (!supportsScrollEnd) {
        if (debounceTimer !== null) window.clearTimeout(debounceTimer);
        debounceTimer = window.setTimeout(handleSettled, 120);
      }
    };

    if (supportsScrollEnd) {
      track.addEventListener('scrollend', handleSettled);
    }
    track.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      if (supportsScrollEnd) {
        track.removeEventListener('scrollend', handleSettled);
      }
      track.removeEventListener('scroll', onScroll);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    };
  }, [getCurrentStartIndex, slideCount]);

  const navigateCarousel = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track || slideCount <= VISIBLE_COUNT) return;

    const baseIndex = pendingTargetRef.current ?? getCurrentStartIndex();
    let targetIndex: number;

    if (direction === 1) {
      targetIndex = baseIndex >= maxStartIndex ? 0 : Math.min(maxStartIndex, baseIndex + VISIBLE_COUNT);
    } else {
      targetIndex = baseIndex <= 0 ? maxStartIndex : Math.max(0, baseIndex - VISIBLE_COUNT);
    }

    const targetSlide = track.children[targetIndex] as HTMLElement | undefined;
    if (!targetSlide) return;

    pendingTargetRef.current = targetIndex;

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({
      left: targetSlide.offsetLeft,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  };

  // Geometría del círculo SVG (124x124 px, r=55)
  const ringRadius = 55;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <section
      className="bg-stone-900/90 border border-stone-800 rounded-2xl px-3 py-2.5 shadow-sm shrink-0 relative flex flex-col justify-between"
      aria-roledescription="carousel"
      aria-label="Tareas activas de hoy"
    >
      <div className="relative flex items-center">
        {/* Flechas laterales (antes del track en el orden DOM) */}
        {slideCount > VISIBLE_COUNT && (
          <div className="absolute inset-x-0 top-[62px] -translate-y-1/2 flex justify-between pointer-events-none z-20 px-0.5">
            <button
              type="button"
              onClick={() => navigateCarousel(-1)}
              aria-label="Tareas anteriores"
              title="Tareas anteriores"
              className="pointer-events-auto w-10 h-10 rounded-full bg-stone-950/85 hover:bg-stone-800 border border-stone-800/90 text-stone-300 hover:text-stone-100 flex items-center justify-center transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 shadow-md"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigateCarousel(1)}
              aria-label="Siguientes tareas"
              title="Siguientes tareas"
              className="pointer-events-auto w-10 h-10 rounded-full bg-stone-950/85 hover:bg-stone-800 border border-stone-800/90 text-stone-300 hover:text-stone-100 flex items-center justify-center transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 shadow-md"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Pista horizontal con 3 tareas visibles de golpe (margen lateral para flechas fuera del track) */}
        <div className="w-full px-11 min-w-0">
          <div
            ref={trackRef}
            tabIndex={0}
            role="group"
            aria-label="Lista de tareas"
            className="desktop-tasks-carousel-track relative w-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-stone-700 rounded-xl"
          >
          {items.map((item, idx) => (
            <div
              key={item.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} de ${slideCount}`}
              className="desktop-tasks-carousel-slide flex flex-col items-center justify-start gap-2 px-2 py-0.5"
            >
              {/* Círculo grande minimalista con anillo SVG de progreso de 3 min */}
              <div className="relative w-[124px] h-[124px] flex items-center justify-center shrink-0">
                <svg
                  className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                  viewBox="0 0 124 124"
                  aria-hidden="true"
                >
                  <circle
                    cx="62"
                    cy="62"
                    r={ringRadius}
                    stroke={item.completed ? '#10b981' : '#292524'}
                    strokeWidth="6"
                    fill="transparent"
                    className="transition-colors duration-300"
                  />
                  {timerEndTime !== null && (
                    <circle
                      cx="62"
                      cy="62"
                      r={ringRadius}
                      stroke="#f59e0b"
                      strokeWidth="6"
                      fill="transparent"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringCircumference * (1 - timerProgress)}
                      strokeLinecap="round"
                      className="transition-all duration-300 ease-linear"
                    />
                  )}
                </svg>

                <button
                  type="button"
                  onClick={item.onToggle}
                  aria-pressed={item.completed}
                  aria-label={`${item.completed ? 'Desmarcar' : 'Completar'} ${item.taskText}`}
                  className={`w-[98px] h-[98px] rounded-full flex items-center justify-center text-5xl select-none transition-all active:scale-95 duration-300 relative z-10 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    item.completed
                      ? 'bg-emerald-500/25 border-2 border-emerald-500/70 text-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.3)]'
                      : 'bg-stone-950/60 text-stone-200 hover:bg-stone-950/90 shadow-[0_0_24px_rgba(0,0,0,0.4)]'
                  }`}
                >
                  {item.emoji}
                </button>
              </div>

              {/* Nombre de la tarea debajo */}
              <h3
                className={`text-sm font-black text-center leading-snug tracking-tight line-clamp-2 min-h-[2.4rem] px-1 transition-colors duration-300 ${
                  item.completed ? 'text-emerald-300' : 'text-stone-100'
                }`}
                title={item.taskText}
              >
                {item.taskText}
              </h3>
            </div>
          ))}
          </div>
        </div>
      </div>

      {/* Botón circular del temporizador de 3 minutos centrado abajo */}
      <div className="flex items-center justify-center pt-1 shrink-0">
        <button
          type="button"
          onClick={toggleTimer}
          className={`p-2 rounded-full transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            timerEndTime !== null
              ? 'bg-amber-500/20 text-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.25)] animate-pulse'
              : 'bg-stone-950 text-stone-400 hover:text-stone-200 border border-stone-800/80'
          }`}
          aria-label={
            timerEndTime !== null ? 'Cancelar temporizador de 3 minutos' : 'Iniciar temporizador de 3 minutos'
          }
          title={timerEndTime !== null ? 'Cancelar Temporizador de 3 min' : 'Iniciar Temporizador de 3 min'}
        >
          <Timer className="w-4 h-4" />
        </button>
      </div>

      {/* Anuncio accesible para lectores de pantalla */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
};
