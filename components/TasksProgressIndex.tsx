import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

export interface TasksProgressIndexItem {
  id: string;
  emoji: string;
  taskText: string;
  completed: boolean;
  onToggle: () => void;
}

interface TasksProgressIndexProps {
  items: TasksProgressIndexItem[];
  currentIndex: number;
  onSelectId: (id: string) => void;
  className?: string;
}

export const TasksProgressIndex: React.FC<TasksProgressIndexProps> = ({
  items,
  currentIndex,
  onSelectId,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // Abrir/cerrar <dialog> modal nativo con fallback light-dismiss para Safari
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }

    if (!isOpen || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [isOpen]);

  if (items.length <= 1) return null;

  const activeItem = items[currentIndex];
  const completedCount = items.filter(it => it.completed).length;

  const pendingItems = items.filter(it => !it.completed);
  const completedItems = items.filter(it => it.completed);

  const handleSelect = (id: string) => {
    setIsOpen(false);
    onSelectId(id);
  };

  const renderRow = (item: TasksProgressIndexItem) => {
    const isCurrent = activeItem?.id === item.id;
    return (
      <div
        key={item.id}
        className={`flex items-center gap-3 p-2 rounded-2xl border transition-colors ${
          item.completed
            ? isCurrent
              ? 'bg-emerald-500/15 border-emerald-500/70'
              : 'bg-emerald-500/10 border-emerald-500/25'
            : isCurrent
              ? 'bg-stone-800/90 border-stone-500'
              : 'bg-stone-900/70 border-stone-800/80 hover:border-stone-700'
        }`}
      >
        {/* Botón izquierdo: marcar o desmarcar directamente sin cerrar el índice */}
        <button
          type="button"
          onClick={item.onToggle}
          aria-pressed={item.completed}
          aria-label={`${item.completed ? 'Desmarcar' : 'Completar'} ${item.taskText}`}
          title={item.completed ? 'Desmarcar tarea' : 'Marcar como cumplida'}
          className={`w-11 h-11 rounded-full flex items-center justify-center text-2xl shrink-0 select-none transition-all active:scale-90 cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            item.completed
              ? 'bg-emerald-500/25 border border-emerald-500/70 shadow-[0_0_14px_rgba(16,185,129,0.3)]'
              : 'bg-stone-950/80 border border-stone-700/80 hover:border-stone-500'
          }`}
        >
          {item.emoji}
        </button>

        {/* Botón derecho: saltar directamente al círculo grande de esta tarea */}
        <button
          type="button"
          onClick={() => handleSelect(item.id)}
          className="flex-1 min-w-0 py-1.5 pr-2 text-left cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 rounded-xl"
        >
          <span
            className={`block text-base sm:text-[17px] font-bold leading-snug tracking-tight ${
              item.completed ? 'text-emerald-300/90 line-through' : 'text-stone-100'
            }`}
          >
            {item.taskText}
          </span>
        </button>
      </div>
    );
  };

  return (
    <>
      {/* Barra segmentada fina clicable: muestra progreso + posición actual y abre el índice */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`Abrir índice de tareas (${completedCount} de ${items.length} completadas, actual ${currentIndex + 1})`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        title="Abrir índice de tareas"
        className={`w-full py-2.5 px-1 flex items-center cursor-pointer touch-manipulation group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 rounded-xl ${className}`}
      >
        <span
          className={`w-full flex items-center h-2 transition-opacity group-hover:opacity-100 ${
            items.length > 22 ? 'gap-[2px]' : 'gap-1'
          }`}
          aria-hidden="true"
        >
          {items.map((item, idx) => {
            const isCurrent = idx === currentIndex;
            return (
              <span
                key={item.id}
                className={`flex-1 h-full rounded-full transition-all duration-300 ${
                  item.completed
                    ? isCurrent
                      ? 'bg-emerald-300 shadow-[0_0_10px_rgba(52,211,153,0.9)] scale-y-125'
                      : 'bg-emerald-500/80 shadow-[0_0_6px_rgba(16,185,129,0.45)]'
                    : isCurrent
                      ? 'bg-stone-200 shadow-[0_0_8px_rgba(231,229,228,0.65)] scale-y-125'
                      : 'bg-stone-800 group-hover:bg-stone-700'
                }`}
              />
            );
          })}
        </span>
      </button>

      {/* Desplegable / hoja rápida de acceso a todas las tareas */}
      <dialog
        ref={dialogRef}
        {...({ closedby: 'any' } as any)}
        onClose={() => setIsOpen(false)}
        aria-label="Índice rápido de tareas"
        className="w-[calc(100%-2rem)] max-w-md max-h-[80dvh] m-auto bg-stone-950 border border-stone-800 rounded-3xl text-stone-100 shadow-[0_20px_60px_rgba(0,0,0,0.9)] p-0 overflow-hidden"
      >
        {isOpen && (
          <div className="flex flex-col max-h-[80dvh]">
            <header className="flex items-center justify-between px-5 py-3.5 border-b border-stone-800/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <h3 className="text-xs font-black uppercase tracking-widest text-stone-300">
                  Tareas
                </h3>
                <span className="text-xs font-mono text-stone-500">
                  {completedCount}/{items.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Cerrar índice de tareas"
                title="Cerrar"
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-100 hover:bg-stone-900 transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-500"
              >
                <X className="w-5 h-5" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
              {pendingItems.map(renderRow)}

              {pendingItems.length > 0 && completedItems.length > 0 && (
                <div className="border-t border-stone-800/80 my-2.5" aria-hidden="true" />
              )}

              {completedItems.map(renderRow)}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
};
