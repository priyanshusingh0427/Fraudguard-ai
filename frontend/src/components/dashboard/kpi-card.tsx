import { motion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Sparkline } from '@/components/charts/sparkline'
import { Card } from '@/components/ui/card'
import { useReducedMotion } from '@/hooks/useMediaQuery'

export function KpiCard({
  icon: Icon,
  label,
  value,
  context,
  spark,
  color,
  index = 0,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
  context?: ReactNode
  spark?: number[]
  color: string
  index?: number
}) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      initial={reduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.05 }}
    >
      <Card className="hover:border-subtle-foreground/40 group h-full p-5 transition-colors">
        <div className="flex items-start justify-between">
          <div className="text-muted-foreground text-xs font-medium">{label}</div>
          <div
            className="flex size-8 items-center justify-center rounded-lg"
            style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}
          >
            <Icon className="size-4" />
          </div>
        </div>
        <div className="tabular mt-2 text-2xl font-semibold tracking-tight sm:text-[28px]">{value}</div>
        {context && <div className="text-subtle-foreground mt-1 text-xs">{context}</div>}
        {spark && spark.length > 1 && (
          <div className="mt-3">
            <Sparkline data={spark} color={color} id={label.replace(/\s/g, '')} />
          </div>
        )}
      </Card>
    </motion.div>
  )
}
