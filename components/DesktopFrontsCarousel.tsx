import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight, Timer } from 'lucide-react';
import { TasksProgressIndex } from './TasksProgressIndex';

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

export const DesktopFrontsCarousel: React.FC<DesktopFrontsCarouselProps> = ({ items }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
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

  useEffect(() => {
    if (slideCount === 0) {
      setCurrentIndex(0);
      settledIndexRef.current = 0;
    } else if (currentIndex >= slideCount) {
      const clamped = slideCount - 1;
      setCurrentIndex(clamped);
      settledIndexRef.current = clamped;
    }
  }, [slideCount, currentIndex]);

  const getCurrentIndex = useCallback((): number => {
    const track = trackRef.current;
    if (!track || slideCount === 0) return 0;
    const width = track.clientWidth;
    if (width <= 0) return 0;
    return Math.max(0, Math.min(slideCount - 1, Math.round(track.scrollLeft / width)));
  }, [slideCount]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let debounceTimer: number | null = null;
    const supportsScrollEnd = 'onscrollend' in window;

    const handleSettled = () => {
      const idx = getCurrentIndex();
      pendingTargetRef.current = null;
      setCurrentIndex(idx);
      if (idx !== settledIndexRef.current) {
        settledIndexRef.current = idx;
        const item = items[idx];
        if (item) {
          setAnnouncement(`Tarea ${idx + 1} de ${slideCount}: ${item.taskText}`);
        }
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
  }, [getCurrentIndex, slideCount, items]);

  const navigateCarousel = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track || slideCount <= 1) return;

    const baseIndex = pendingTargetRef.current ?? getCurrentIndex();
    const targetIndex = (baseIndex + direction + slideCount) % slideCount;

    const targetSlide = track.children[targetIndex] as HTMLElement | undefined;
    if (!targetSlide) return;

    pendingTargetRef.current = targetIndex;
    setCurrentIndex(targetIndex);

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({
      left: targetSlide.offsetLeft,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  };

  const jumpToTaskById = useCallback((taskId: string) => {
    const track = trackRef.current;
    if (!track) return;
    const targetIndex = items.findIndex(item => item.id === taskId);
    if (targetIndex === -1) return;

    const targetSlide = track.children[targetIndex] as HTMLElement | undefined;
    if (!targetSlide) return;

    const prevSnap = track.style.scrollSnapType;
    const prevBehavior = track.style.scrollBehavior;

    track.style.scrollSnapType = 'none';
    track.style.scrollBehavior = 'auto';
    track.scrollLeft = targetSlide.offsetLeft;
    track.style.scrollSnapType = prevSnap;
    track.style.scrollBehavior = prevBehavior;

    pendingTargetRef.current = null;
    settledIndexRef.current = targetIndex;
    setCurrentIndex(targetIndex);

    const item = items[targetIndex];
    if (item) {
      setAnnouncement(`Tarea ${targetIndex + 1} de ${slideCount}: ${item.taskText}`);
    }
  }, [items, slideCount]);

  // Geometría del círculo SVG grande (176x176 px, r=78)
  const ringRadius = 78;
  const ringCircumference = 2 * Math.PI * ringRadius;

  return (
    <section
      className="bg-stone-900/90 border border-stone-800 rounded-2xl px-5 py-4 shadow-sm shrink-0 relative flex flex-col justify-between"
      aria-roledescription="carousel"
      aria-label="Tareas activas de hoy"
    >
      <div className="relative flex items-center">
        {/* Flechas laterales (antes del track en el orden DOM) */}
        {slideCount > 1 && (
          <div className="absolute inset-x-0 top-[88px] -translate-y-1/2 flex justify-between pointer-events-none z-20">
            <button
              type="button"
              onClick={() => navigateCarousel(-1)}
              aria-label="Tarea anterior"
              title="Tarea anterior"
              className="pointer-events-auto w-12 h-12 rounded-full bg-stone-950/85 hover:bg-stone-800 border border-stone-800/90 text-stone-300 hover:text-stone-100 flex items-center justify-center transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 shadow-md"
            >
              <ChevronLeft className="w-7 h-7" />
            </button>

            <button
              type="button"
              onClick={() => navigateCarousel(1)}
              aria-label="Siguiente tarea"
              title="Siguiente tarea"
              className="pointer-events-auto w-12 h-12 rounded-full bg-stone-950/85 hover:bg-stone-800 border border-stone-800/90 text-stone-300 hover:text-stone-100 flex items-center justify-center transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 shadow-md"
            >
              <ChevronRight className="w-7 h-7" />
            </button>
          </div>
        )}

        {/* Pista horizontal con 1 sola tarea grande centrada */}
        <div className="w-full px-14 min-w-0">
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
                className="desktop-tasks-carousel-slide flex flex-col items-center justify-center gap-3.5 py-1 px-2"
              >
                {/* Círculo grande minimalista con anillo SVG de progreso de 3 min */}
                <div className="relative w-44 h-44 flex items-center justify-center shrink-0">
                  <svg
                    className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                    viewBox="0 0 176 176"
                    aria-hidden="true"
                  >
                    <circle
                      cx="88"
                      cy="88"
                      r={ringRadius}
                      stroke={item.completed ? '#10b981' : '#292524'}
                      strokeWidth="7"
                      fill="transparent"
                      className="transition-colors duration-300"
                    />
                    {timerEndTime !== null && (
                      <circle
                        cx="88"
                        cy="88"
                        r={ringRadius}
                        stroke="#f59e0b"
                        strokeWidth="7"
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
                    className={`w-36 h-36 rounded-full flex items-center justify-center text-7xl select-none transition-all active:scale-95 duration-300 relative z-10 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      item.completed
                        ? 'bg-emerald-500/25 border-2 border-emerald-500/70 text-emerald-300 shadow-[0_0_40px_rgba(16,185,129,0.35)]'
                        : 'bg-stone-950/60 text-stone-200 hover:bg-stone-950/90 shadow-[0_0_30px_rgba(0,0,0,0.45)]'
                    }`}
                  >
                    {item.emoji}
                  </button>
                </div>

                {/* Nombre de la tarea en tipografía grande muy legible */}
                <h3
                  className={`text-2xl xl:text-[28px] font-black text-center leading-snug tracking-tight max-w-2xl px-2 line-clamp-2 transition-colors duration-300 ${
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

      {/* Pie: barra segmentada clicable (índice rápido) + temporizador de 3 minutos */}
      <div className="flex flex-col items-center gap-1.5 pt-2 shrink-0 w-full">
        <TasksProgressIndex
          items={items}
          currentIndex={currentIndex}
          onSelectId={jumpToTaskById}
          className="max-w-md"
        />
        <button
          type="button"
          onClick={toggleTimer}
          className={`p-2.5 rounded-full transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            timerEndTime !== null
              ? 'bg-amber-500/20 text-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.25)] animate-pulse'
              : 'bg-stone-950 text-stone-400 hover:text-stone-200 border border-stone-800/80'
          }`}
          aria-label={
            timerEndTime !== null ? 'Cancelar temporizador de 3 minutos' : 'Iniciar temporizador de 3 minutos'
          }
          title={timerEndTime !== null ? 'Cancelar Temporizador de 3 min' : 'Iniciar Temporizador de 3 min'}
        >
          <Timer className="w-5 h-5" />
        </button>
      </div>

      {/* Anuncio accesible para lectores de pantalla */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
};
