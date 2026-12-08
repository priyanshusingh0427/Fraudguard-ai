import { Bell, CheckCheck, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { usePreferences } from '@/context/preferences'
import { useEvents } from '@/hooks/useApi'
import { cn } from '@/lib/utils'
import type { AppEvent } from '@/types/api'
import { fmtRelative } from '@/utils/format'

const ICONS: Record<AppEvent['level'], { icon: typeof Info; cls: string }> = {
  info: { icon: Info, cls: 'text-primary bg-primary/10' },
  success: { icon: CircleCheck, cls: 'text-success bg-success/10' },
  warning: { icon: TriangleAlert, cls: 'text-warning bg-warning/10' },
  error: { icon: CircleAlert, cls: 'text-danger bg-danger/10' },
}

/** Notifications are real application events recorded by the API (model loads, batches, reports…). */
export function Notifications() {
  const { data, isError } = useEvents()
  const { prefs, setPref } = usePreferences()
  const events = data ?? []
  const unread = events.filter((e) => e.id > prefs.lastSeenEventId).length
  const markRead = () => events[0] && setPref('lastSeenEventId', events[0].id)

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
          className="relative"
        >
          <Bell />
          {unread > 0 && (
            <span className="bg-danger absolute top-1.5 right-1.5 flex min-w-4 items-center justify-center rounded-full px-1 text-[9px] leading-4 font-semibold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(380px,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Notifications</p>
            <p className="text-subtle-foreground text-[11px]">Events recorded by the FraudGuard API</p>
          </div>
          <Button variant="ghost" size="sm" onClick={markRead} disabled={!unread}>
            <CheckCheck /> Mark all read
          </Button>
        </div>
        <div className="max-h-96 scrollbar-thin overflow-y-auto">
          {isError && (
            <p className="text-muted-foreground p-6 text-center text-xs">The API is unreachable.</p>
          )}
          {!isError && events.length === 0 && (
            <p className="text-muted-foreground p-6 text-center text-xs">No events yet.</p>
          )}
          {events.map((e) => {
            const { icon: Icon, cls } = ICONS[e.level] ?? ICONS.info
            return (
              <div
                key={e.id}
                className={cn(
                  'flex gap-3 border-b px-4 py-3 last:border-0',
                  e.id > prefs.lastSeenEventId && 'bg-primary/[0.04]',
                )}
              >
                <span
                  className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md', cls)}
                >
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-xs font-medium">{e.title}</p>
                    <span className="text-subtle-foreground shrink-0 text-[10px]">
                      {fmtRelative(e.created_at)}
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed break-words">
                    {e.message}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </PopoverContent>
    </Popover>
  )
}
