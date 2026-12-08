import { Area, AreaChart, ResponsiveContainer } from 'recharts'

import { useChartSettings } from './common'

export function Sparkline({ data, color, id }: { data: number[]; color: string; id: string }) {
  const { animate } = useChartSettings()
  if (data.length < 2) return null
  const points = data.map((v, i) => ({ i, v }))
  return (
    <div className="h-10 w-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.5}
            fill={`url(#spark-${id})`}
            isAnimationActive={animate}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
