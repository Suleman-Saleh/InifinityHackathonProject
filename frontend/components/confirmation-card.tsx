import type { ChatAction, ProposalCard, ProposalStatus } from '@/shared/chat'
import { dateOf, longDate, timeOf } from '@/shared/dates'

const TITLES = { BOOK: 'New appointment', RESCHEDULE: 'Move appointment', CANCEL: 'Cancel appointment' }

// "Cancel" would be unclear on a card about cancelling, so that card has its own words.
const BUTTONS = {
  BOOK: ['Confirm', 'Cancel'],
  RESCHEDULE: ['Confirm', 'Cancel'],
  CANCEL: ['Yes, cancel it', 'Keep appointment'],
}

const RESULTS: Record<Exclude<ProposalStatus, 'PENDING'>, string> = {
  CONFIRMED: 'Confirmed',
  DECLINED: 'Not confirmed. Nothing changed.',
  REPLACED: 'Replaced by a newer request',
  FAILED: 'Could not be completed. Nothing changed.',
}

function When({ label, start, old }: { label: string; start: string; old?: boolean }) {
  return (
    <div className="flex gap-3 py-2">
      <dt className="w-12 shrink-0 text-sm text-muted">{label}</dt>
      <dd className={old ? 'text-muted line-through decoration-1' : 'font-semibold'}>
        {longDate(dateOf(start))} at {timeOf(start)}
      </dd>
    </div>
  )
}

type Props = { card: ProposalCard; disabled: boolean; onAction: (action: ChatAction, label: string) => void }

export function ConfirmationCard({ card, disabled, onAction }: Props) {
  const [yes, no] = BUTTONS[card.action]
  const pending = card.status === 'PENDING'
  const isCancel = card.action === 'CANCEL'

  return (
    <section
      aria-label={TITLES[card.action]}
      className={`mt-2 w-full max-w-md rounded-xl border bg-surface ${pending ? 'border-brand' : 'border-line'}`}
    >
      <div className="px-4 pt-3">
        <h3 className="font-semibold">{TITLES[card.action]}</h3>
        <p className="text-sm text-muted">{card.doctorName}</p>
      </div>
      <dl className="px-4 py-1">
        {card.action === 'RESCHEDULE' && <When label="Old" start={card.oldStart!} old />}
        {card.action === 'RESCHEDULE' && <When label="New" start={card.newStart!} />}
        {card.action === 'BOOK' && <When label="When" start={card.newStart!} />}
        {isCancel && <When label="When" start={card.oldStart!} />}
      </dl>
      {card.status === 'PENDING' ? (
        <div className="flex flex-wrap gap-2 border-t border-line p-3">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAction({ type: 'confirm', proposalId: card.proposalId }, yes)}
            className={`min-h-11 flex-1 rounded-lg px-4 font-semibold whitespace-nowrap text-white disabled:opacity-50 ${
              isCancel ? 'bg-danger' : 'bg-brand hover:bg-brand-dark'
            }`}
          >
            {yes}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onAction({ type: 'decline', proposalId: card.proposalId }, no)}
            className="min-h-11 flex-1 rounded-lg border border-line px-4 font-semibold whitespace-nowrap hover:bg-page disabled:opacity-50"
          >
            {no}
          </button>
        </div>
      ) : (
        <p
          className={`border-t border-line px-4 py-3 text-sm font-medium ${
            card.status === 'CONFIRMED' ? 'text-brand' : 'text-muted'
          }`}
        >
          {RESULTS[card.status]}
        </p>
      )}
    </section>
  )
}
