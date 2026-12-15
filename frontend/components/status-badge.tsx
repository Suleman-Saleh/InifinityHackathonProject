export function StatusBadge({ status }: { status: 'BOOKED' | 'CANCELLED' }) {
  const booked = status === 'BOOKED'
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        booked ? 'bg-brand-soft text-brand-dark' : 'bg-page text-ink'
      }`}
    >
      {booked ? 'Booked' : 'Cancelled'}
    </span>
  )
}
