import type { ChatAction, ChatMessage as Message } from '@/shared/chat'
import { ConfirmationCard } from './confirmation-card'

type Props = {
  message: Message
  /** Only the newest message has working slot buttons. */
  isLatest: boolean
  disabled: boolean
  onAction: (action: ChatAction, label: string) => void
}

export function ChatMessage({ message, isLatest, disabled, onAction }: Props) {
  if (message.sender === 'patient') {
    return (
      <li className="flex justify-end">
        <p dir="auto" className="max-w-[85%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5 whitespace-pre-line text-white [overflow-wrap:anywhere]">
          <span className="sr-only">You: </span>
          {message.content}
        </p>
      </li>
    )
  }
  return (
    <li className="flex flex-col items-start">
      <p className="max-w-[85%] rounded-2xl rounded-bl-md bg-page px-4 py-2.5 whitespace-pre-line [overflow-wrap:anywhere]">
        <span className="sr-only">Assistant: </span>
        {message.content}
      </p>
      {message.card && <ConfirmationCard card={message.card} disabled={disabled} onAction={onAction} />}
      {isLatest && message.options && (
        <div className="mt-2 flex flex-wrap gap-2">
          {message.options.map((option) => (
            <button
              key={option.label}
              type="button"
              disabled={disabled}
              onClick={() => onAction(option.action, option.label)}
              className="min-h-11 rounded-lg border border-brand bg-surface px-3.5 text-left font-medium text-brand hover:bg-brand-soft disabled:opacity-50"
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </li>
  )
}
