import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ApprovalRequest, ChatMessage } from '@shared/types'
import { useApp } from '../store/app'
import Composer from './Composer'
import RunTimeline from './RunTimeline'
import { Button, Icon } from './ui'

function Markdown({ text }: { text: string }): JSX.Element {
  return (
    <div className="prose-chat">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  )
}

function Message({ m, canRunPlan, onRunPlan }: { m: ChatMessage; canRunPlan: boolean; onRunPlan: () => void }): JSX.Element {
  const { t } = useTranslation()
  if (m.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-subtle px-4 py-2.5">{m.content}</div>
      </div>
    )
  }
  return (
    <div>
      {m.run && <RunTimeline log={m.run} />}
      {m.isPlan && (
        <div className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
          <Icon.Plan size={13} />
          {t('chat.plan')}
        </div>
      )}
      {m.error ? (
        <div className="rounded-xl border border-err/30 bg-err/5 px-4 py-3 text-sm text-err">{m.content}</div>
      ) : (
        <Markdown text={m.content} />
      )}
      {m.isPlan && canRunPlan && (
        <Button variant="primary" className="mt-2" onClick={onRunPlan}>
          <Icon.Play size={14} />
          {t('chat.runPlan')}
        </Button>
      )}
    </div>
  )
}

function ApprovalCard({ req }: { req: ApprovalRequest }): JSX.Element {
  const { t } = useTranslation()
  const answer = useApp((s) => s.answerApproval)
  const [comment, setComment] = useState('')
  return (
    <div className="mb-3 rounded-xl border-2 border-accent/50 bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <span className="text-lg">✋</span>
        <div>
          <div className="text-sm font-medium">{t('chat.approvalTitle')}</div>
          <div className="text-xs text-muted">{t('chat.approvalHint', { label: req.label })}</div>
        </div>
      </div>
      <div className="max-h-80 overflow-y-auto px-4 py-3 text-sm">
        <Markdown text={req.content} />
      </div>
      <div className="flex items-center gap-2 border-t border-line px-3 py-2.5">
        <input
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t('chat.commentPlaceholder')}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-1.5 text-sm outline-none focus:border-accent/60"
        />
        <Button variant="danger" onClick={() => answer(req.runId, false, comment)}>
          {t('chat.reject')}
        </Button>
        <Button variant="primary" onClick={() => answer(req.runId, true, comment)}>
          <Icon.Check size={15} />
          {t('chat.approve')}
        </Button>
      </div>
    </div>
  )
}

export default function ChatView(): JSX.Element {
  const { t } = useTranslation()
  const { chats, activeChatId, draftTarget, runs, stop, send } = useApp()
  const chat = chats.find((c) => c.id === activeChatId) ?? null
  const run = chat ? Object.values(runs).find((r) => r.chatId === chat.id) : undefined
  const target = chat ? chat.target : draftTarget
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [chat?.messages.length, run?.text, run?.approval, activeChatId])

  if (!chat) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-24">
        <div className="mb-8 flex items-center gap-3">
          <span className="text-accent">
            <Icon.Sparkle size={30} />
          </span>
          <h1 className="font-serif text-4xl font-normal tracking-tight">{t('chat.greeting')}</h1>
        </div>
        <div className="w-full max-w-2xl">
          <Composer target={target} busy={false} onStop={() => {}} autoFocus />
        </div>
      </div>
    )
  }

  const lastIdx = chat.messages.length - 1
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-6 px-6 pb-8 pt-10">
          {chat.messages.map((m, i) => (
            <Message
              key={m.id}
              m={m}
              canRunPlan={i === lastIdx && !run}
              onRunPlan={() => void send(t('chat.runPlanMessage'), false)}
            />
          ))}
          {run && (
            <div>
              {run.log && <RunTimeline log={run.log} live defaultOpen />}
              {run.approval && <ApprovalCard key={run.approval.nodeId} req={run.approval} />}
              {run.text ? (
                <Markdown text={run.text} />
              ) : (
                <div className="flex items-center gap-2 text-muted">
                  <span className="pulse text-accent">
                    <Icon.Sparkle size={18} />
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-6 pb-5">
        <Composer target={target} busy={!!run} onStop={() => stop(chat.id)} />
      </div>
    </div>
  )
}
