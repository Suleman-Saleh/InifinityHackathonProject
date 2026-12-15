/** The ShifaCare symbol. Always shown next to the name, so screen readers skip it. */
export function LogoMark({ className = 'size-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="4" y="22" width="56" height="20" rx="10" fill="#3fb59d" />
      <rect x="22" y="4" width="20" height="56" rx="10" fill="#0b6b5d" />
      <path fill="#08524a" d="M22 22h20v20H22z" />
    </svg>
  )
}
