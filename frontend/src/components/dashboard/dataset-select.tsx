import { Database } from 'lucide-react'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useActiveDataset, useHealth } from '@/hooks/useApi'
import type { DatasetName } from '@/types/api'

const LABELS: Record<DatasetName, string> = {
  kaggle: 'Kaggle dataset (real)',
  synthetic: 'Synthetic demo data',
}

export function DatasetSelect() {
  const { data } = useHealth()
  const { dataset, setDataset } = useActiveDataset()
  const available = data?.datasets ?? []
  return (
    <Select
      value={dataset ?? ''}
      onValueChange={(v) => setDataset(v as DatasetName)}
      disabled={!available.length}
    >
      <SelectTrigger className="min-w-52" aria-label="Dataset">
        <Database className="text-muted-foreground" />
        <SelectValue placeholder="Select dataset" />
      </SelectTrigger>
      <SelectContent>
        {(['kaggle', 'synthetic'] as DatasetName[]).map((d) => (
          <SelectItem key={d} value={d} disabled={!available.includes(d)}>
            {LABELS[d]}
            {!available.includes(d) ? ' — not loaded' : ''}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
