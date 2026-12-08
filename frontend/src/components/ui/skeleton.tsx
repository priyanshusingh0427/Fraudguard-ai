import { cn } from '@/lib/utils'

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return <div aria-hidden className={cn('bg-elevated animate-pulse rounded-md', className)} {...props} />
}

export { Skeleton }
