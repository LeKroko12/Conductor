import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useApp } from '../store/app'
import TargetPicker from './TargetPicker'
import { Icon } from './ui'

export default function Composer({
  target,
  busy,
  onStop,
  autoFocus
}: {
  target: string | null
  busy: boolean
  onStop: () => void
  autoFocus?: boolean
}): JSX.Element {
  const { t } = useTranslation()
  const { send, setTarget, teams } = useApp()
  const [text, setText] = useState('')
  const [planMode, setPlanMode] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 260) + 'px'
  }, [text])

  const team = target?.startsWith('team:') ? teams.find((x) => `team:${x.id}` === target) : null
  const canSend = !!text.trim() && !!target && !busy

  const submit = (): void => {
    if (!canSend) return
    void send(text, planMode)
    setText('')
  }

  return (
    <div className="rounded-2xl border border-line bg-surface shadow-[0_2px_12px_rgba(0,0,0,0.04)] focus-within:border-muted/50">
      <textarea
        ref={ref}
        autoFocus={autoFocus}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            submit()
          }
        }}
        placeholder={team ? t('chat.placeholderTeam', { name: team.name }) : t('chat.placeholder')}
        className="block max-h-[260px] w-full resize-none bg-transparent px-4 pb-2 pt-4 text-[15px] outline-none placeholder:text-muted"
      />
      <div className="flex items-center gap-1 px-2.5 pb-2.5">
        <TargetPicker value={target} onChange={setTarget} />
        <button
          onClick={() => setPlanMode(!planMode)}
          title={t('chat.planModeHint')}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-sm transition-colors ${
            planMode ? 'border-accent/40 bg-accent-soft text-accent' : 'border-transparent text-ink/70 hover:bg-subtle'
          }`}
        >
          <Icon.Plan size={15} />
          {t('chat.planMode')}
        </button>
        <div className="ml-auto">
          {busy ? (
            <button
              onClick={onStop}
              title={t('chat.stop')}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-bg hover:opacity-85"
            >
              <Icon.Stop size={14} />
            </button>
          ) : (
            <button
              onClick={submit}
              disabled={!canSend}
              title={target ? t('chat.send') : t('chat.noTarget')}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white transition-colors hover:bg-accent-hover disabled:opacity-35"
            >
              <Icon.ArrowUp size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
