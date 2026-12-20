import React, { useState, useEffect, useRef, useCallback } from 'react';
import { AppData, ViewState } from '../types';
import { X, ChevronLeft, ChevronRight, Timer } from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { getCanonicalHunoShortcut } from '../App';
import { TasksProgressIndex } from './TasksProgressIndex';

interface TasksHubViewProps {
  data: AppData;
  onUpdateData: (data: AppData) => void;
  onBack: () => void;
  onNavigate: (view: ViewState) => void;
}

interface DailyFrontData {
  text: string;
  completed: boolean;
}

interface DailyFrontsState {
  date: string;
  fronts: {
    tren?: DailyFrontData;
    seta?: DailyFrontData;
    roble?: DailyFrontData;
    yunque?: DailyFrontData;
    leones?: DailyFrontData;
    brotes?: DailyFrontData;
    gimnasia?: DailyFrontData;
    lectura?: DailyFrontData;
    nubes?: DailyFrontData;
  };
}

interface DailyTaskItem {
  id: string;
  block: number;
  name: string;
  emoji: string;
  text: string;
  completed: boolean;
  hunoId?: string;
  frontKey?: string;
}

interface DailyTasksState {
  date: string;
  items: DailyTaskItem[];
}

interface FrontTaskItem {
  id: string;
  category: 'foco' | 'trains' | 'sets' | 'roble' | 'yunque' | 'leones' | 'love' | 'workout' | 'read' | 'projects';
  name: string;
  emoji: string;
  taskText: string;
  completed: boolean;
  notes?: string;
  navigateView?: ViewState;
  onToggle: () => void;
}

export const TasksHubView: React.FC<TasksHubViewProps> = ({
  data,
  onUpdateData,
  onBack,
}) => {
  const [dailyFocus, setDailyFocus] = useState<{ date: string; text: string; completed: boolean } | null>(null);
  const [injectedFronts, setInjectedFronts] = useState<DailyFrontsState | null>(null);
  const [frontsLoaded, setFrontsLoaded] = useState(false);
  const [dailyTasksState, setDailyTasksState] = useState<DailyTasksState | null>(null);
  const [tasksLoaded, setTasksLoaded] = useState(false);

  // Orden estable durante la sesión para que al marcar una tarea en verde no salte a otra tarjeta
  const [orderedIds, setOrderedIds] = useState<string[] | null>(null);
  const hasInteractedRef = useRef(false);

  // Estado del carrusel
  const trackRef = useRef<HTMLDivElement>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const pendingTargetIndexRef = useRef<number | null>(null);
  const isParkingRef = useRef(false);
  const settledIndexRef = useRef(0);

  // Temporizador de 3 minutos (idéntico al antiguo Modo Enfoque)
  const [timerEndTime, setTimerEndTime] = useState<number | null>(null);
  const [timerProgress, setTimerProgress] = useState<number>(0);

  // Escuchar Foco Ineludible de Hoy
  useEffect(() => {
    try {
      const focusRef = doc(db, 'users', 'rrhzO4FVdwNTQW4DiVsJYBsuLbK2', 'habits', 'daily_focus');
      const unsub = onSnapshot(focusRef, (snap) => {
        if (snap.exists()) {
          setDailyFocus(snap.data() as any);
        } else {
          setDailyFocus(null);
        }
      }, (err) => {
        console.warn('Firestore daily_focus onSnapshot error:', err);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Error listening to daily_focus:', e);
    }
  }, []);

  // Escuchar Frentes Diarios Inyectados por Sebastian
  useEffect(() => {
    try {
      const frontsRef = doc(db, 'users', 'rrhzO4FVdwNTQW4DiVsJYBsuLbK2', 'habits', 'daily_fronts');
      const unsub = onSnapshot(frontsRef, (snap) => {
        if (snap.exists()) {
          setInjectedFronts(snap.data() as any);
        } else {
          setInjectedFronts(null);
        }
        setFrontsLoaded(true);
      }, (err) => {
        console.warn('Firestore daily_fronts onSnapshot error:', err);
        setFrontsLoaded(true);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Error listening to daily_fronts:', e);
      setFrontsLoaded(true);
    }
  }, []);

  // Escuchar Tareas Atómicas del Día (1 círculo = 1 acción desde tareas.md §0)
  useEffect(() => {
    try {
      const tasksRef = doc(db, 'users', 'rrhzO4FVdwNTQW4DiVsJYBsuLbK2', 'habits', 'daily_tasks');
      const unsub = onSnapshot(tasksRef, (snap) => {
        if (snap.exists()) {
          setDailyTasksState(snap.data() as DailyTasksState);
        } else {
          setDailyTasksState(null);
        }
        setTasksLoaded(true);
      }, (err) => {
        console.warn('Firestore daily_tasks onSnapshot error:', err);
        setTasksLoaded(true);
      });
      return () => unsub();
    } catch (e) {
      console.warn('Error listening to daily_tasks:', e);
      setTasksLoaded(true);
    }
  }, []);

  // Temporizador de 3 minutos con aviso sonoro Web Audio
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
            playTone(nowTime + 0.4, 880.00, 0.8);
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

  const todayStr = new Date().toISOString().split('T')[0];

  // Alternar el foco diario en Firestore (con actualización optimista inmediata)
  const toggleDailyFocus = async () => {
    if (!dailyFocus) return;
    hasInteractedRef.current = true;
    const nextCompleted = !dailyFocus.completed;
    setDailyFocus(prev => (prev ? { ...prev, completed: nextCompleted } : prev));
    try {
      const focusRef = doc(db, 'users', 'rrhzO4FVdwNTQW4DiVsJYBsuLbK2', 'habits', 'daily_focus');
      await setDoc(focusRef, {
        ...dailyFocus,
        completed: nextCompleted,
        updatedAt: Date.now()
      }, { merge: true });
    } catch (e) {
      console.error('Error toggling daily focus:', e);
    }
  };

  // Helper de sincronización: commitea el Huno en AppData SIN alterar subtareas internas
  const syncHunoState = (targetCompleted: boolean, matchFn: (huno: typeof data.hunos[0]) => boolean) => {
    const todayKey = new Date().toDateString();
    const targetHuno = (data.hunos || []).find(matchFn);
    if (!targetHuno) return;

    const updatedHunos = (data.hunos || []).map(h => {
      if (h.id === targetHuno.id) {
        return { ...h, completed: targetCompleted };
      }
      return h;
    });

    const completedIds = updatedHunos.filter(t => t.completed).map(t => t.id);
    const updatedHistory = { ...(data.hunosHistory || {}), [todayKey]: completedIds };

    onUpdateData({
      ...data,
      hunos: updatedHunos,
      hunosHistory: updatedHistory
    });
  };

  // Guardar cambio de estado en Firestore para el frente inyectado (con actualización optimista inmediata)
  const updateInjectedFrontStatus = async (
    frontKey: 'tren' | 'seta' | 'roble' | 'yunque' | 'leones' | 'brotes' | 'gimnasia' | 'lectura' | 'nubes',
    newCompleted: boolean
  ) => {
    hasInteractedRef.current = true;
    const baseFronts = injectedFronts?.date === todayStr && injectedFronts?.fronts ? injectedFronts.fronts : {};
    const currentItem = baseFronts[frontKey] || { text: '', completed: false };
    const nextState: DailyFrontsState = {
      date: todayStr,
      fronts: {
        ...baseFronts,
        [frontKey]: {
          ...currentItem,
          completed: newCompleted
        }
      }
    };

    setInjectedFronts(nextState);

    try {
      const frontsRef = doc(db, 'users', 'rrhzO4FVdwNTQW4DiVsJYBsuLbK2', 'habits', 'daily_fronts');
      await setDoc(frontsRef, {
        ...nextState,
        updatedAt: Date.now()
      }, { merge: true });
    } catch (e) {
      console.error(`Error actualizando frente inyectado ${frontKey}:`, e);
    }
  };

  // Alternar una tarea atómica en habits/daily_tasks y reflejar en el Huno asociado (>=1 hecha -> Huno ✅)
  const toggleDailyTask = async (taskId: string) => {
    if (!dailyTasksState || !Array.isArray(dailyTasksState.items)) return;
    const target = dailyTasksState.items.find(it => it.id === taskId);
    if (!target) return;

    hasInteractedRef.current = true;
    const nextCompleted = !target.completed;
    const nextItems = dailyTasksState.items.map(it =>
      it.id === taskId ? { ...it, completed: nextCompleted } : it
    );
    const nextState: DailyTasksState = {
      ...dailyTasksState,
      items: nextItems
    };
    setDailyTasksState(nextState);

    if (target.hunoId) {
      const anyForHuno = nextItems.some(it => it.hunoId === target.hunoId && it.completed);
      syncHunoState(anyForHuno, h => h.id === target.hunoId);
    }

    if (target.block === 1 && dailyFocus && dailyFocus.date === todayStr) {
      setDailyFocus(prev => (prev ? { ...prev, completed: nextCompleted } : prev));
      try {
        const focusRef = doc(db, 'users', 'rrhzO4FVdwNTQW4DiVsJYBsuLbK2', 'habits', 'daily_focus');
        await setDoc(focusRef, { ...dailyFocus, completed: nextCompleted, updatedAt: Date.now() }, { merge: true });
      } catch (e) {
        console.error('Error syncing daily_focus from daily_tasks:', e);
      }
    }

    try {
      const tasksRef = doc(db, 'users', 'rrhzO4FVdwNTQW4DiVsJYBsuLbK2', 'habits', 'daily_tasks');
      await setDoc(tasksRef, {
        ...nextState,
        updatedAt: Date.now()
      }, { merge: true });
    } catch (e) {
      console.error(`Error actualizando daily_tasks (${taskId}):`, e);
    }
  };

  // Validar si los frentes inyectados pertenecen a la fecha de hoy
  const isFrontFromToday = injectedFronts?.date === todayStr;

  // 1. TRENES
  const trenInjected = isFrontFromToday ? injectedFronts?.fronts?.tren : undefined;
  const isTrenDone = trenInjected?.completed === true;
  const toggleTrain = () => {
    const nextVal = !isTrenDone;
    updateInjectedFrontStatus('tren', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'trains' || h.text.toLowerCase().includes('tren');
    });
  };

  // 2. SETAS
  const setaInjected = isFrontFromToday ? injectedFronts?.fronts?.seta : undefined;
  const isSetaDone = setaInjected?.completed === true;
  const toggleSeta = () => {
    const nextVal = !isSetaDone;
    updateInjectedFrontStatus('seta', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'sets' || h.text.toLowerCase().includes('seta');
    });
  };

  // 3. ROBLE
  const robleInjected = isFrontFromToday ? injectedFronts?.fronts?.roble : undefined;
  const isRobleDone = robleInjected?.completed === true;
  const toggleRoble = () => {
    const nextVal = !isRobleDone;
    updateInjectedFrontStatus('roble', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'forjas' || h.text.toLowerCase().includes('roble') || h.text.includes('T2');
    });
  };

  // 4. YUNQUE
  const yunqueInjected = isFrontFromToday ? injectedFronts?.fronts?.yunque : undefined;
  const isYunqueDone = yunqueInjected?.completed === true;
  const toggleYunque = () => {
    const nextVal = !isYunqueDone;
    updateInjectedFrontStatus('yunque', nextVal);
    syncHunoState(nextVal, h =>
      h.text.toLowerCase().includes('yunque') || h.text.includes('T3') || h.id === 'huno-8'
    );
  };

  // 5. LEONES
  const leonesInjected = isFrontFromToday ? injectedFronts?.fronts?.leones : undefined;
  const isLeonDone = leonesInjected?.completed === true;
  const toggleLeon = () => {
    const nextVal = !isLeonDone;
    updateInjectedFrontStatus('leones', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'leones' || h.text.toLowerCase().includes('león') || h.text.toLowerCase().includes('leon') || h.text.includes('T1');
    });
  };

  // 6. BROTES
  const brotesInjected = isFrontFromToday ? injectedFronts?.fronts?.brotes : undefined;
  const isBrotesDone = brotesInjected?.completed === true;
  const toggleBrotes = () => {
    const nextVal = !isBrotesDone;
    updateInjectedFrontStatus('brotes', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'love' || h.id === 'huno-2' || h.text.includes('❤️') || h.text.toLowerCase().includes('brote');
    });
  };

  // 7. GIMNASIA
  const gimnasiaInjected = isFrontFromToday ? injectedFronts?.fronts?.gimnasia : undefined;
  const isGimnasiaDone = gimnasiaInjected?.completed === true;
  const toggleGimnasia = () => {
    const nextVal = !isGimnasiaDone;
    updateInjectedFrontStatus('gimnasia', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'exercise' || h.id === 'huno-1' || h.text.toLowerCase().includes('gim') || h.text.toLowerCase().includes('entreno');
    });
  };

  // 8. LECTURA
  const lecturaInjected = isFrontFromToday ? injectedFronts?.fronts?.lectura : undefined;
  const isLecturaDone = lecturaInjected?.completed === true;
  const toggleLectura = () => {
    const nextVal = !isLecturaDone;
    updateInjectedFrontStatus('lectura', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'read' || h.id === 'huno-3' || h.text.toLowerCase().includes('leer') || h.text.toLowerCase().includes('lectura');
    });
  };

  // 9. NUBES
  const nubesInjected = isFrontFromToday ? injectedFronts?.fronts?.nubes : undefined;
  const isNubesDone = nubesInjected?.completed === true;
  const toggleNubes = () => {
    const nextVal = !isNubesDone;
    updateInjectedFrontStatus('nubes', nextVal);
    syncHunoState(nextVal, h => {
      const sc = h.shortcut || getCanonicalHunoShortcut(h);
      return sc === 'projects' || h.id === 'huno-13' || h.text.toLowerCase().includes('nube') || h.text.toLowerCase().includes('proyecto');
    });
  };

  // Fallbacks elegantes solo si aún no se ha ejecutado el rito matinal de inyección
  const fallbackTrain = (data.trains || []).find(t => !t.completed)?.text || 'Mantenimiento mensual';
  const fallbackSeta = (data.sets || []).find(t => !t.completed)?.text || 'Mantenimiento semanal';
  const fallbackRoble = (data.forjaTasks || []).find(t => !t.completed)?.text || 'Propósito trimestral';
  const fallbackLeon = (data.leones || []).find(t => t.current < t.target)?.name || 'Avance patrimonio';
  const urgentFriendForFallback = [...(data.friends || [])]
    .filter(f => !f.isSporadic && f.orbit !== 'hogar' && f.lastInteraction > 0)
    .sort((a, b) => a.lastInteraction - b.lastInteraction)[0];
  const fallbackBrotes = urgentFriendForFallback ? `Cuidar vínculo: ${urgentFriendForFallback.name}` : 'Cuidar un vínculo hoy';
  const fallbackGimnasia = 'Sesión de fuerza y Foot Core';
  const fallbackLectura = 'Lectura del Cuarteto 30\'';
  const fallbackNubes = 'Avanzar Nube activa 44\'';

  // Lista de frentes (prioriza daily_tasks atómicas de hoy: 1 círculo = 1 acción)
  const isFocusFromToday = dailyFocus?.date === todayStr;
  const hasAtomicTasksToday = dailyTasksState?.date === todayStr && Array.isArray(dailyTasksState.items) && dailyTasksState.items.length > 0;

  const mapFrontKeyToCategory = (fk?: string, block?: number): FrontTaskItem['category'] => {
    if (block === 1 || fk === 'foco') return 'foco';
    if (fk === 'tren') return 'trains';
    if (fk === 'seta') return 'sets';
    if (fk === 'roble') return 'roble';
    if (fk === 'leones') return 'leones';
    if (fk === 'brotes') return 'love';
    if (fk === 'gimnasia') return 'workout';
    if (fk === 'lectura') return 'read';
    if (fk === 'nubes') return 'projects';
    return 'yunque';
  };

  const dailyFronts: FrontTaskItem[] = hasAtomicTasksToday
    ? dailyTasksState!.items.map(item => ({
        id: item.id,
        category: mapFrontKeyToCategory(item.frontKey, item.block),
        name: item.name || 'Tarea',
        emoji: item.emoji || '⚡',
        taskText: item.text,
        completed: item.completed,
        notes: item.block === 1 ? 'Ineludible de hoy' : undefined,
        onToggle: () => toggleDailyTask(item.id)
      }))
    : [
    ...(dailyFocus && isFocusFromToday ? [{
      id: 'foco-diario',
      category: 'foco' as const,
      name: 'Foco Diario',
      emoji: '⚡',
      taskText: dailyFocus.text || 'Sin foco establecido',
      completed: dailyFocus.completed,
      notes: 'Ineludible de hoy',
      onToggle: toggleDailyFocus
    }] : []),
    {
      id: 'trenes-front',
      category: 'trains',
      name: 'Trenes',
      emoji: '🚂',
      taskText: trenInjected?.text || fallbackTrain,
      completed: isTrenDone,
      navigateView: 'trains',
      onToggle: toggleTrain
    },
    {
      id: 'setas-front',
      category: 'sets',
      name: 'Setas',
      emoji: '🍄',
      taskText: setaInjected?.text || fallbackSeta,
      completed: isSetaDone,
      navigateView: 'sets',
      onToggle: toggleSeta
    },
    {
      id: 'roble-front',
      category: 'roble',
      name: 'Roble',
      emoji: '🌳',
      taskText: robleInjected?.text || fallbackRoble,
      completed: isRobleDone,
      navigateView: 'forjas',
      onToggle: toggleRoble
    },
    {
      id: 'yunque-front',
      category: 'yunque',
      name: 'Yunque',
      emoji: '⚔️',
      taskText: yunqueInjected?.text || 'Despacho de grapas y argollas',
      completed: isYunqueDone,
      notes: 'Despacho (20\')',
      onToggle: toggleYunque
    },
    {
      id: 'leones-front',
      category: 'leones',
      name: 'Leones',
      emoji: '🦁',
      taskText: leonesInjected?.text || fallbackLeon,
      completed: isLeonDone,
      onToggle: toggleLeon
    },
    {
      id: 'brotes-front',
      category: 'love',
      name: 'Brotes',
      emoji: '❤️',
      taskText: brotesInjected?.text || fallbackBrotes,
      completed: isBrotesDone,
      navigateView: 'love',
      onToggle: toggleBrotes
    },
    {
      id: 'gimnasia-front',
      category: 'workout',
      name: 'Gimnasia',
      emoji: '🏋️',
      taskText: gimnasiaInjected?.text || fallbackGimnasia,
      completed: isGimnasiaDone,
      onToggle: toggleGimnasia
    },
    {
      id: 'lectura-front',
      category: 'read',
      name: 'Lectura',
      emoji: '📖',
      taskText: lecturaInjected?.text || fallbackLectura,
      completed: isLecturaDone,
      onToggle: toggleLectura
    },
    {
      id: 'nubes-front',
      category: 'projects',
      name: 'Nubes',
      emoji: '☁️',
      taskText: nubesInjected?.text || fallbackNubes,
      completed: isNubesDone,
      onToggle: toggleNubes
    }
  ];

  // Mantiene pendientes primero y completadas al final (con breve pausa de 450ms al marcar para ver el verde)
  const completedSignature = dailyFronts.map(f => `${f.id}:${f.completed ? 1 : 0}`).join('|');
  useEffect(() => {
    if (!frontsLoaded && !tasksLoaded) return;
    const computeOrder = () => {
      const sorted = [...dailyFronts]
        .sort((a, b) => (a.completed === b.completed ? 0 : a.completed ? 1 : -1))
        .map(item => item.id);
      setOrderedIds(sorted);
    };
    if (!hasInteractedRef.current) {
      computeOrder();
      return;
    }
    const timer = setTimeout(computeOrder, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frontsLoaded, tasksLoaded, dailyFocus?.date, injectedFronts?.date, dailyTasksState?.date, completedSignature]);

  const orderedFronts: FrontTaskItem[] = orderedIds
    ? [
        ...orderedIds
          .map(id => dailyFronts.find(f => f.id === id))
          .filter((f): f is FrontTaskItem => Boolean(f)),
        ...dailyFronts.filter(f => !orderedIds.includes(f.id))
      ]
    : [...dailyFronts].sort((a, b) => (a.completed === b.completed ? 0 : a.completed ? 1 : -1));

  const slideCount = orderedFronts.length;
  const shouldLoop = slideCount >= 3;

  // Encuentra el índice DOM del slide más cercano al centro actual del track
  const getNearestDomIndex = useCallback((): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const slides = Array.from(track.children) as HTMLElement[];
    if (slides.length === 0) return 0;
    const trackCenter = track.scrollLeft + track.clientWidth / 2;
    let bestIdx = 0;
    let bestDist = Infinity;
    slides.forEach((slide, idx) => {
      const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
      const dist = Math.abs(slideCenter - trackCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, []);

  // Estaciona el primer o último slide mediante CSS `order` y compensa scrollLeft sin parpadeo
  const parkForIndex = useCallback((idx: number, lockOverflow = true) => {
    const track = trackRef.current;
    if (!track || !shouldLoop) return;
    const slides = Array.from(track.children) as HTMLElement[];
    const activeSlide = slides[idx];
    if (!activeSlide) return;

    const prevCurrent = track.style.getPropertyValue('--current');
    if (prevCurrent === String(idx)) return;

    isParkingRef.current = true;
    const beforeLeft = activeSlide.offsetLeft;
    const prevSnap = track.style.scrollSnapType;
    const prevBehavior = track.style.scrollBehavior;

    track.style.scrollSnapType = 'none';
    track.style.scrollBehavior = 'auto';
    if (lockOverflow) {
      track.style.overflowX = 'hidden';
    }

    track.style.setProperty('--current', String(idx));

    const afterLeft = activeSlide.offsetLeft;
    const delta = afterLeft - beforeLeft;
    if (delta !== 0) {
      track.scrollLeft += delta;
    }

    track.style.scrollSnapType = prevSnap;
    track.style.scrollBehavior = prevBehavior;

    if (lockOverflow) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (trackRef.current) {
            trackRef.current.style.overflowX = '';
          }
          isParkingRef.current = false;
        });
      });
    } else {
      isParkingRef.current = false;
    }
  }, [shouldLoop]);

  // Inicializa --children-count (fallback si sibling-count() no existe) y parking inicial en slide 0
  useEffect(() => {
    const track = trackRef.current;
    if (!track || slideCount === 0) return;

    if (shouldLoop && typeof CSS !== 'undefined' && !CSS.supports('order: sibling-count()')) {
      track.style.setProperty('--children-count', String(slideCount));
    }

    if (shouldLoop) {
      track.style.removeProperty('--current');
      track.scrollTo({ left: 0, behavior: 'auto' });
      parkForIndex(0, false);
    } else {
      track.scrollTo({ left: 0, behavior: 'auto' });
    }
    settledIndexRef.current = 0;
    setCurrentIndex(0);
  }, [slideCount, shouldLoop, parkForIndex]);

  // Escucha fin de desplazamiento (`scrollend` con fallback debounced) para estacionar y anunciar
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let debounceTimer: number | null = null;
    const supportsScrollEnd = 'onscrollend' in window;

    const handleSettled = () => {
      if (isParkingRef.current) return;
      const nearest = getNearestDomIndex();
      pendingTargetIndexRef.current = null;
      setCurrentIndex(nearest);

      if (shouldLoop) {
        parkForIndex(nearest, true);
      }

      if (nearest !== settledIndexRef.current) {
        settledIndexRef.current = nearest;
        const item = orderedFronts[nearest];
        if (item) {
          setAnnouncement(`Tarea ${nearest + 1} de ${slideCount}: ${item.taskText}`);
        }
      }
    };

    const onScroll = () => {
      if (isParkingRef.current) return;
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
  }, [getNearestDomIndex, parkForIndex, shouldLoop, slideCount, orderedFronts]);

  // Navegación por flechas laterales en orden visual
  const navigateCarousel = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track || slideCount <= 1) return;

    const slides = Array.from(track.children) as HTMLElement[];
    const visualSlides = slides
      .map((el, domIndex) => ({ el, domIndex, left: el.offsetLeft }))
      .sort((a, b) => a.left - b.left);

    const baseDomIndex = pendingTargetIndexRef.current ?? getNearestDomIndex();
    const currentVisualPos = visualSlides.findIndex(s => s.domIndex === baseDomIndex);
    if (currentVisualPos === -1) return;

    let targetVisualPos = currentVisualPos + direction;
    if (targetVisualPos < 0) {
      targetVisualPos = shouldLoop ? visualSlides.length - 1 : 0;
    } else if (targetVisualPos >= visualSlides.length) {
      targetVisualPos = shouldLoop ? 0 : visualSlides.length - 1;
    }

    const target = visualSlides[targetVisualPos];
    if (!target) return;

    pendingTargetIndexRef.current = target.domIndex;
    setCurrentIndex(target.domIndex);

    const prefersReduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({
      left: target.left,
      behavior: prefersReduced ? 'auto' : 'smooth'
    });
  };

  // Salto directo desde el índice rápido a cualquier tarjeta sin romper el bucle circular
  const jumpToTaskById = useCallback((taskId: string) => {
    const track = trackRef.current;
    if (!track) return;
    const targetDomIndex = orderedFronts.findIndex(item => item.id === taskId);
    if (targetDomIndex === -1) return;

    const slides = Array.from(track.children) as HTMLElement[];
    const targetSlide = slides[targetDomIndex];
    if (!targetSlide) return;

    isParkingRef.current = true;
    const prevSnap = track.style.scrollSnapType;
    const prevBehavior = track.style.scrollBehavior;

    track.style.scrollSnapType = 'none';
    track.style.scrollBehavior = 'auto';

    if (shouldLoop) {
      track.style.setProperty('--current', String(targetDomIndex));
    }

    track.scrollLeft = targetSlide.offsetLeft;

    track.style.scrollSnapType = prevSnap;
    track.style.scrollBehavior = prevBehavior;

    pendingTargetIndexRef.current = null;
    settledIndexRef.current = targetDomIndex;
    setCurrentIndex(targetDomIndex);

    const item = orderedFronts[targetDomIndex];
    if (item) {
      setAnnouncement(`Tarea ${targetDomIndex + 1} de ${slideCount}: ${item.taskText}`);
    }

    requestAnimationFrame(() => {
      isParkingRef.current = false;
    });
  }, [orderedFronts, shouldLoop, slideCount]);

  // Metas semanales para el recuadro colapsable superior
  const weeklyLeones = data.weeklyGoals?.leones?.text?.trim() || 'Subir voluminoso Wallapop';
  const weeklyRoble = data.weeklyGoals?.forjas?.text?.trim() || 'Estatutos CBT PDF';
  const weeklyYunque = data.weeklyGoals?.puerto?.text?.trim() || 'Plan Códice Dagda';

  const isWeeklyLeonesDone = !!data.weeklyGoals?.leones?.completed;
  const isWeeklyRobleDone = !!data.weeklyGoals?.forjas?.completed;
  const isWeeklyYunqueDone = !!data.weeklyGoals?.puerto?.completed;

  const toggleWeeklyGoal = (type: 'leones' | 'forjas' | 'puerto') => {
    const currentGoals = data.weeklyGoals || {
      leones: { text: '', completed: false },
      forjas: { text: '', completed: false },
      puerto: { text: '', completed: false },
      lastReset: Date.now()
    };
    onUpdateData({
      ...data,
      weeklyGoals: {
        ...currentGoals,
        [type]: {
          ...currentGoals[type],
          completed: !currentGoals[type]?.completed
        }
      }
    });
  };

  const ringCircumference = 2 * Math.PI * 100;

  return (
    <div className="fixed inset-0 max-w-md mx-auto z-[200] bg-stone-950 flex flex-col p-6 animate-in fade-in duration-300 lg:my-8 lg:rounded-3xl lg:border lg:border-stone-800 lg:shadow-[0_0_60px_rgba(0,0,0,0.85)] overflow-hidden text-stone-200">
      {/* Cabecera minimalista: Recuadro colapsable de Tareas Semanales + botón X */}
      <header className="flex items-start justify-between gap-3 pb-2 mb-2 relative z-30 shrink-0">
        <details className="weekly-details relative flex-1 min-w-0">
          <summary className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-stone-900/90 hover:bg-stone-800/90 border border-stone-800 text-stone-200 text-xs font-black uppercase tracking-widest cursor-pointer select-none transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500">
            <ChevronRight className="weekly-chevron w-3.5 h-3.5 text-stone-400 shrink-0" />
            <span>Tareas semanales</span>
          </summary>

          <div className="absolute left-0 right-0 top-full mt-2 z-40 bg-stone-950/95 backdrop-blur-md border border-stone-800 rounded-2xl p-2 shadow-[0_12px_40px_rgba(0,0,0,0.85)] flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => toggleWeeklyGoal('leones')}
              className={`w-full py-2 px-3 rounded-xl border flex items-center gap-2.5 text-left cursor-pointer transition-all active:scale-[0.99] ${
                isWeeklyLeonesDone
                  ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-100'
                  : 'bg-stone-900/90 border-stone-800 hover:border-stone-700 text-stone-200'
              }`}
              title="Alternar meta Leones"
            >
              <span className="text-lg select-none shrink-0">🦁</span>
              <span className={`text-xs sm:text-sm font-black uppercase tracking-tight leading-tight flex-1 ${
                isWeeklyLeonesDone ? 'line-through text-emerald-200/90' : 'text-stone-100'
              }`}>
                {weeklyLeones}
              </span>
            </button>

            <button
              type="button"
              onClick={() => toggleWeeklyGoal('forjas')}
              className={`w-full py-2 px-3 rounded-xl border flex items-center gap-2.5 text-left cursor-pointer transition-all active:scale-[0.99] ${
                isWeeklyRobleDone
                  ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-100'
                  : 'bg-stone-900/90 border-stone-800 hover:border-stone-700 text-stone-200'
              }`}
              title="Alternar meta Roble"
            >
              <span className="text-lg select-none shrink-0">🌳</span>
              <span className={`text-xs sm:text-sm font-black uppercase tracking-tight leading-tight flex-1 ${
                isWeeklyRobleDone ? 'line-through text-emerald-200/90' : 'text-stone-100'
              }`}>
                {weeklyRoble}
              </span>
            </button>

            <button
              type="button"
              onClick={() => toggleWeeklyGoal('puerto')}
              className={`w-full py-2 px-3 rounded-xl border flex items-center gap-2.5 text-left cursor-pointer transition-all active:scale-[0.99] ${
                isWeeklyYunqueDone
                  ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-100'
                  : 'bg-stone-900/90 border-stone-800 hover:border-stone-700 text-stone-200'
              }`}
              title="Alternar meta Yunque"
            >
              <span className="text-lg select-none shrink-0">🚢</span>
              <span className={`text-xs sm:text-sm font-black uppercase tracking-tight leading-tight flex-1 ${
                isWeeklyYunqueDone ? 'line-through text-emerald-200/90' : 'text-stone-100'
              }`}>
                {weeklyYunque}
              </span>
            </button>
          </div>
        </details>

        <button
          type="button"
          onClick={onBack}
          className="p-2 hover:bg-stone-900 rounded-xl transition-colors active:scale-95 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
          aria-label="Salir"
          title="Salir"
        >
          <X className="w-5 h-5 text-stone-400 hover:text-stone-200" />
        </button>
      </header>

      {/* Carrusel central deslizable con flechas laterales */}
      <section
        className="flex-1 flex flex-col justify-center relative min-h-0"
        aria-roledescription="carousel"
        aria-label="Tareas activas de hoy"
      >
        {/* Flechas laterales */}
        {slideCount > 1 && (
          <div className="absolute inset-x-0 top-[42%] -translate-y-1/2 flex justify-between pointer-events-none z-20">
            <button
              type="button"
              onClick={() => navigateCarousel(-1)}
              aria-label="Tarea anterior"
              title="Tarea anterior"
              className="pointer-events-auto w-11 h-11 rounded-full bg-stone-900/75 hover:bg-stone-800/90 border border-stone-800/80 text-stone-300 hover:text-stone-100 flex items-center justify-center transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => navigateCarousel(1)}
              aria-label="Siguiente tarea"
              title="Siguiente tarea"
              className="pointer-events-auto w-11 h-11 rounded-full bg-stone-900/75 hover:bg-stone-800/90 border border-stone-800/80 text-stone-300 hover:text-stone-100 flex items-center justify-center transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>
        )}

        {/* Pista horizontal con CSS scroll-snap */}
        <div
          ref={trackRef}
          data-loop={shouldLoop ? 'true' : 'false'}
          tabIndex={0}
          role="group"
          aria-label="Lista de tareas"
          className="tasks-carousel-track w-full items-center focus-visible:outline-none"
        >
          {orderedFronts.map((item, idx) => (
            <div
              key={item.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} de ${slideCount}`}
              className="tasks-carousel-slide flex flex-col items-center justify-center space-y-7 py-4 px-2"
            >
              {/* Círculo gigante central con anillo de progreso de 3 min */}
              <div className="relative w-56 h-56 flex items-center justify-center shrink-0">
                <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
                  <circle
                    cx="112"
                    cy="112"
                    r="100"
                    stroke={item.completed ? '#10b981' : '#292524'}
                    strokeWidth="8"
                    fill="transparent"
                    className="transition-colors duration-300"
                  />
                  {timerEndTime !== null && (
                    <circle
                      cx="112"
                      cy="112"
                      r="100"
                      stroke="#f59e0b"
                      strokeWidth="8"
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
                  className={`w-44 h-44 rounded-full flex items-center justify-center text-7xl select-none transition-all active:scale-95 duration-300 relative z-10 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    item.completed
                      ? 'bg-emerald-500/25 border-2 border-emerald-500/70 text-emerald-300 shadow-[0_0_45px_rgba(16,185,129,0.35)]'
                      : 'bg-stone-900/50 text-stone-200 hover:bg-stone-900/80 shadow-[0_0_35px_rgba(0,0,0,0.4)]'
                  }`}
                >
                  {item.emoji}
                </button>
              </div>

              {/* Explicación de la tarea en tipografía grande legible */}
              <h2 className={`text-2xl sm:text-[28px] font-black text-center max-w-[18.5rem] sm:max-w-sm px-4 leading-snug tracking-tight transition-colors duration-300 ${
                item.completed ? 'text-emerald-300' : 'text-stone-100'
              }`}>
                {item.taskText}
              </h2>
            </div>
          ))}
        </div>

        {/* Anuncio accesible para lectores de pantalla */}
        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>
      </section>

      {/* Pie minimalista: barra segmentada clicable (índice rápido) + temporizador de 3 minutos */}
      <div className="flex flex-col items-center gap-2 pt-2 mt-auto shrink-0 w-full">
        <TasksProgressIndex
          items={orderedFronts}
          currentIndex={currentIndex}
          onSelectId={jumpToTaskById}
          className="max-w-sm"
        />
        <button
          type="button"
          onClick={toggleTimer}
          className={`p-3 rounded-full transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            timerEndTime !== null
              ? 'bg-amber-500/20 text-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.25)] animate-pulse'
              : 'bg-stone-900 text-stone-400 hover:text-stone-200'
          }`}
          aria-label={timerEndTime !== null ? 'Cancelar temporizador de 3 minutos' : 'Iniciar temporizador de 3 minutos'}
          title={timerEndTime !== null ? 'Cancelar Temporizador de 3 min' : 'Iniciar Temporizador de 3 min'}
        >
          <Timer className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
};
