import { cn } from '@/lib/utils'

/** Custom FraudGuard shield mark: a shield containing a transaction "pulse". */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={cn('size-8', className)} aria-hidden="true">
      <defs>
        <linearGradient id="fg-shield" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="1" stopColor="#818CF8" />
        </linearGradient>
      </defs>
      <path
        d="M16 2.5 5 6.6v8.1c0 7 4.6 12.6 11 14.8 6.4-2.2 11-7.8 11-14.8V6.6L16 2.5Z"
        fill="url(#fg-shield)"
      />
      <path
        d="M10.5 16.5h3l1.7-4 2.6 7.5 1.7-3.5h2"
        stroke="#0B1120"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
