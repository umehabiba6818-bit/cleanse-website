'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { CalendarClock, ClipboardCheck, Clock, GripVertical, MoreHorizontal, Star } from 'lucide-react'
import { cx } from '@/components/ui'
import { BOARD_COLUMNS, STAGES, STAGE_LABELS, type Stage } from '@/lib/constants'
import { TZ } from '@/lib/format'
import { MoveDialog, type MoveRequest } from '../_components/move-dialog'

export type BoardCard = {
  id: string
  name: string
  stage: Stage
  appliedAt: string
  stageChangedAt: string
  availability: string[]
  quizBest: number | null
  quizPassed: boolean
  modulesDone: number
  ungraded: number
  interviewAt: string | null
  rating: number | null
}

const DOT: Record<Stage, string> = {
  applied: 'bg-brand-500',
  training: 'bg-teal-500',
  tests_submitted: 'bg-amber-500',
  interview: 'bg-cyan-500',
  hired: 'bg-emerald-500',
  rejected: 'bg-red-500',
  on_hold: 'bg-slate-400',
}

const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  return hits.length ? hits : rectIntersection(args)
}

export function PipelineBoard({
  cards: initial,
  canMove,
  enabledTemplates,
  rejectionDelayHours,
}: {
  cards: BoardCard[]
  canMove: boolean
  enabledTemplates: Record<string, boolean>
  rejectionDelayHours: number
}) {
  const [cards, setCards] = useState(initial)
  useEffect(() => setCards(initial), [initial])
  const [dragging, setDragging] = useState<BoardCard | null>(null)
  const [request, setRequest] = useState<MoveRequest | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor))

  const byStage = useMemo(() => {
    const m = Object.fromEntries(STAGES.map((s) => [s, [] as BoardCard[]])) as Record<Stage, BoardCard[]>
    for (const c of cards) m[c.stage].push(c)
    // Longest waiting first within each stage.
    for (const s of STAGES) m[s].sort((a, b) => a.stageChangedAt.localeCompare(b.stageChangedAt))
    return m
  }, [cards])

  function ask(card: BoardCard, to: Stage) {
    if (card.stage === to) return
    setRequest({ candidateId: card.id, name: card.name, from: card.stage, to })
  }

  function onDragStart(e: DragStartEvent) {
    setDragging(cards.find((c) => c.id === e.active.id) ?? null)
  }
  function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    const card = cards.find((c) => c.id === e.active.id)
    const to = e.over?.id as Stage | undefined
    if (card && to && STAGES.includes(to)) ask(card, to)
  }

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
        <div className="-mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
          <div className="grid min-w-[1080px] grid-cols-6 gap-2">
            {BOARD_COLUMNS.map((col) => (
              <section key={col.id} aria-label={col.label} className="flex min-h-[60vh] flex-col rounded-2xl bg-slate-100/80 p-2">
                {col.stages.length === 1 ? (
                  <Zone stage={col.stages[0]} label={col.label} cards={byStage[col.stages[0]]} canMove={canMove} onMove={ask} grow />
                ) : (
                  <div className="flex flex-1 flex-col gap-2">
                    <div className="px-2 pt-1.5 pb-0.5 text-[13px] font-semibold text-slate-700">{col.label}</div>
                    {col.stages.map((s) => (
                      <Zone key={s} stage={s} label={STAGE_LABELS[s]} cards={byStage[s]} canMove={canMove} onMove={ask} sub grow={s === 'rejected'} />
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>
        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }}>
          {dragging ? <CardBody card={dragging} overlay /> : null}
        </DragOverlay>
      </DndContext>
      <MoveDialog
        request={request}
        enabledTemplates={enabledTemplates}
        rejectionDelayHours={rejectionDelayHours}
        onClose={() => setRequest(null)}
        onDone={(ok) => {
          if (ok && request) setCards((cs) => cs.map((c) => (c.id === request.candidateId ? { ...c, stage: request.to, stageChangedAt: new Date().toISOString() } : c)))
        }}
      />
    </>
  )
}

function Zone({
  stage,
  label,
  cards,
  canMove,
  onMove,
  sub,
  grow,
}: {
  stage: Stage
  label: string
  cards: BoardCard[]
  canMove: boolean
  onMove: (c: BoardCard, to: Stage) => void
  sub?: boolean
  grow?: boolean
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage, disabled: !canMove })
  return (
    <div
      ref={setNodeRef}
      className={cx(
        'flex flex-col rounded-xl transition-[background-color,box-shadow]',
        grow && 'flex-1',
        sub && 'bg-white/50 p-1.5',
        isOver && 'bg-brand-50 shadow-[inset_0_0_0_2px_var(--color-brand-400)]',
      )}
    >
      <div className={cx('flex items-center gap-2 px-2', sub ? 'pb-1.5' : 'pt-1.5 pb-2.5')}>
        <span className={cx('size-2 rounded-full', DOT[stage])} aria-hidden />
        <h2 className={cx('font-semibold text-slate-700', sub ? 'text-xs' : 'text-[13px]')}>{label}</h2>
        <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums shadow-sm">{cards.length}</span>
      </div>
      <ul className={cx('flex flex-col gap-2', grow ? 'min-h-24 flex-1' : 'min-h-14')}>
        {cards.map((c) => (
          <Draggable key={c.id} card={c} canMove={canMove} onMove={onMove} />
        ))}
        {!cards.length && <li className="grid flex-1 place-items-center rounded-xl border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-400">{canMove ? 'Drop here' : 'Empty'}</li>}
      </ul>
    </div>
  )
}

function Draggable({ card, canMove, onMove }: { card: BoardCard; canMove: boolean; onMove: (c: BoardCard, to: Stage) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: card.id, disabled: !canMove })
  return (
    <li ref={setNodeRef} className={cx('relative', isDragging && 'opacity-40')}>
      <CardBody card={card} handle={canMove ? { ...attributes, ...listeners } : undefined} menu={canMove ? <MoveMenu card={card} onMove={onMove} /> : null} />
    </li>
  )
}

function CardBody({ card, handle, menu, overlay }: { card: BoardCard; handle?: Record<string, unknown>; menu?: React.ReactNode; overlay?: boolean }) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(card.stageChangedAt).getTime()) / 86400_000))
  const stale = days >= 7 && ['applied', 'training', 'tests_submitted', 'interview'].includes(card.stage)
  return (
    <div
      className={cx(
        'group relative rounded-xl border border-line bg-white p-3 shadow-[var(--shadow-card)] transition-[box-shadow,transform]',
        overlay ? 'rotate-[1.5deg] shadow-[var(--shadow-lift)]' : 'hover:-translate-y-px hover:shadow-[var(--shadow-lift)]',
      )}
    >
      <div className="flex items-start gap-1.5">
        {handle && (
          <button {...handle} className="-ml-1.5 mt-px shrink-0 cursor-grab touch-none rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-500 active:cursor-grabbing" aria-label={`Drag ${card.name}`}>
            <GripVertical className="size-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <Link href={`/admin/candidates/${card.id}`} className="line-clamp-2 text-sm leading-snug font-semibold break-words hover:text-brand-700 hover:underline" draggable={false} title={card.name}>
            {card.name}
          </Link>
          <div className="mt-0.5 truncate text-xs text-muted">
            Applied {new Date(card.appliedAt).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: TZ })}
          </div>
        </div>
      </div>
      {card.availability.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {card.availability.map((a) => (
            <span key={a} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 capitalize">
              {a}
            </span>
          ))}
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2 text-[11px] font-medium text-muted">
        <span className={cx('inline-flex items-center gap-1', stale && 'font-semibold text-amber-700')} title="Days in this stage">
          <Clock className="size-3" /> {days}d
        </span>
        {card.stage === 'training' && <span>{card.modulesDone} modules done</span>}
        {card.quizBest !== null && (
          <span className={cx('font-semibold', card.quizPassed ? 'text-emerald-700' : 'text-red-600')} title="Best quiz score">
            Quiz {card.quizBest}%
          </span>
        )}
        {card.ungraded > 0 && (
          <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
            <ClipboardCheck className="size-3" /> {card.ungraded} to grade
          </span>
        )}
        {card.interviewAt && (
          <span className="inline-flex items-center gap-1 text-cyan-800">
            <CalendarClock className="size-3" />
            {new Date(card.interviewAt).toLocaleString('en-CA', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: TZ })}
          </span>
        )}
        {(card.rating !== null || menu) && (
          <span className="-my-1 -mr-1.5 ml-auto inline-flex items-center gap-1">
            {card.rating !== null && (
              <span className="inline-flex items-center gap-0.5 text-slate-700" title="Average team rating">
                <Star className="size-3 fill-amber-400 text-amber-400" /> {card.rating.toFixed(1)}
              </span>
            )}
            {menu}
          </span>
        )}
      </div>
    </div>
  )
}

/** Keyboard- and touch-friendly alternative to dragging. */
function MoveMenu({ card, onMove }: { card: BoardCard; onMove: (c: BoardCard, to: Stage) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="rounded-md p-1 text-slate-400 opacity-70 transition-opacity group-hover:opacity-100 hover:bg-slate-100 hover:text-ink focus-visible:opacity-100"
        aria-label={`Move ${card.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreHorizontal className="size-4" />
      </button>
      {open && (
        <div role="menu" className="absolute top-7 right-0 z-30 w-48 animate-fade-in overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[var(--shadow-lift)]">
          <div className="px-3 py-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">Move to</div>
          {STAGES.filter((s) => s !== card.stage).map((s) => (
            <button
              key={s}
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onMove(card, s)
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-slate-50"
            >
              <span className={cx('size-2 rounded-full', DOT[s])} /> {STAGE_LABELS[s]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
