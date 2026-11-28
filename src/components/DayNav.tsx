interface Props {
  /** what the arrows move by; used in their screen reader names */
  unit?: 'day' | 'month'
  label: string
  canBack: boolean
  canForward: boolean
  onBack: () => void
  onForward: () => void
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  )
}

/** Previous and next day arrows around a label such as "Today" or "Fri, 13 Nov". */
export function DayNav({ unit = 'day', label, canBack, canForward, onBack, onForward }: Props) {
  return (
    <div className="flex items-center justify-between">
      <button type="button" className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30" aria-label={`Previous ${unit}`} disabled={!canBack} onClick={onBack}>
        <Chevron dir="left" />
      </button>
      <p className="font-display text-lg font-bold" aria-live="polite">
        {label}
      </p>
      <button type="button" className="grid h-11 w-11 place-items-center rounded-full hover:bg-ink/5 disabled:opacity-30" aria-label={`Next ${unit}`} disabled={!canForward} onClick={onForward}>
        <Chevron dir="right" />
      </button>
    </div>
  )
}
