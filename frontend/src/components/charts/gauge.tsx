import { animate, motion, useMotionValue, useTransform } from 'framer-motion'
import { useEffect, useState } from 'react'

import { useReducedMotion } from '@/hooks/useMediaQuery'
import type { RiskCategory } from '@/types/api'
import { RISK_META } from '@/utils/risk'

/** Animated circular gauge for a fraud probability (0..1). */
export function ProbabilityGauge({
  value,
  risk,
  size = 200,
}: {
  value: number
  risk: RiskCategory
  size?: number
}) {
  const reduced = useReducedMotion()
  const mv = useMotionValue(reduced ? value : 0)
  const [animated, setAnimated] = useState(0)
  const display = reduced ? value : animated
  const stroke = 14
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const arc = 0.75 // 270° gauge
  const dash = useTransform(mv, (v) => `${v * c * arc} ${c}`)

  useEffect(() => {
    if (reduced) {
      mv.set(value)
      return
    }
    const controls = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: setAnimated })
    return () => controls.stop()
  }, [value, reduced, mv])

  const color = RISK_META[risk].color
  const pct = display * 100
  const text =
    value > 0 && value < 0.0001
      ? '<0.01'
      : pct >= 99.995 && value < 1
        ? '>99.99'
        : pct.toFixed(pct < 10 ? 2 : 1)

  return (
    <div
      className="relative"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Fraud probability ${text}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rotate-[135deg]">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--elevated)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * arc} ${c}`}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          style={{ strokeDasharray: dash }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="tabular text-4xl font-semibold tracking-tight">
          {text}
          <span className="text-muted-foreground text-xl">%</span>
        </span>
        <span className="text-muted-foreground mt-1 text-xs">fraud probability</span>
      </div>
    </div>
  )
}
