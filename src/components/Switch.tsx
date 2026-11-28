interface Props {
  checked: boolean
  onChange: (next: boolean) => void
  /** read by screen readers, for example "Share Weight" */
  label: string
  disabled?: boolean
}

export function Switch({ checked, onChange, label, disabled }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="grid min-h-[44px] min-w-[60px] shrink-0 place-items-center disabled:opacity-50"
    >
      <span className={`relative block h-8 w-14 rounded-full transition-colors ${checked ? 'bg-heart-deep' : 'bg-ink/50'}`}>
        <span
          className={`absolute left-1 top-1 block h-6 w-6 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-6' : 'translate-x-0'}`}
        />
      </span>
    </button>
  )
}
