import { motion } from 'framer-motion'
import { CodeXml, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { NavLink } from 'react-router'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { usePreferences } from '@/context/preferences'
import { useHealth } from '@/hooks/useApi'
import { cn } from '@/lib/utils'

import { LogoMark } from './logo'
import { NAV_ITEMS } from './nav'

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={cn('flex h-16 items-center gap-3 px-4', collapsed && 'justify-center px-0')}>
      <LogoMark className="size-8 shrink-0" />
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold tracking-tight">FraudGuard AI</div>
          <div className="text-subtle-foreground truncate text-[11px]">Risk Intelligence Workspace</div>
        </div>
      )}
    </div>
  )
}

export function NavList({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  return (
    <nav aria-label="Main navigation" className="flex flex-col gap-0.5 px-3">
      {NAV_ITEMS.map((item) => {
        const link = (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group focus-visible:ring-ring/50 relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors outline-none focus-visible:ring-2',
                isActive
                  ? 'bg-elevated text-foreground font-medium'
                  : 'text-muted-foreground hover:bg-elevated/60 hover:text-foreground',
                collapsed && 'justify-center px-0',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId="nav-indicator"
                    className="bg-primary absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <item.icon className={cn('size-4 shrink-0', isActive && 'text-primary')} />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {collapsed && <span className="sr-only">{item.label}</span>}
              </>
            )}
          </NavLink>
        )
        return collapsed ? (
          <Tooltip key={item.to}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        ) : (
          link
        )
      })}
    </nav>
  )
}

export function ConnectionStatus({ collapsed = false }: { collapsed?: boolean }) {
  const { data, isError, isLoading } = useHealth()
  const state = isLoading ? 'checking' : isError ? 'offline' : data?.status === 'ok' ? 'online' : 'degraded'
  const color = {
    checking: 'bg-subtle-foreground',
    online: 'bg-success',
    degraded: 'bg-warning',
    offline: 'bg-danger',
  }[state]
  const label = {
    checking: 'Checking API…',
    online: 'API connected',
    degraded: data?.model_loaded === false ? 'API up · no model' : 'API degraded',
    offline: 'API unreachable',
  }[state]
  const version = data?.model_version
  const body = (
    <div className={cn('flex items-center gap-2.5', collapsed && 'justify-center')}>
      <span className="relative flex size-2.5">
        {state === 'online' && (
          <span
            className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-50', color)}
          />
        )}
        <span className={cn('relative inline-flex size-2.5 rounded-full', color)} />
      </span>
      {!collapsed && (
        <div className="min-w-0 text-xs leading-tight">
          <div className="font-medium">{label}</div>
          <div className="text-subtle-foreground truncate font-mono text-[10px]" title={version ?? undefined}>
            {version ? `model ${version}` : 'no model loaded'}
          </div>
        </div>
      )}
    </div>
  )
  return collapsed ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <div tabIndex={0} className="focus-visible:ring-ring/50 rounded-md outline-none focus-visible:ring-2">
          {body}
        </div>
      </TooltipTrigger>
      <TooltipContent side="right">
        {label}
        {version && <div className="text-muted-foreground font-mono text-[10px]">{version}</div>}
      </TooltipContent>
    </Tooltip>
  ) : (
    body
  )
}

export function Sidebar() {
  const { prefs, setPref } = usePreferences()
  const collapsed = prefs.sidebarCollapsed
  const { data } = useHealth()
  const repo = data?.github_repo_url
  return (
    <aside
      className={cn(
        'no-print bg-sidebar fixed inset-y-0 left-0 z-30 hidden flex-col border-r transition-[width] duration-200 md:flex',
        collapsed ? 'w-[68px]' : 'w-60',
      )}
    >
      <Brand collapsed={collapsed} />
      {!collapsed && (
        <div className="text-subtle-foreground px-7 pt-2 pb-2 text-[10px] font-medium tracking-wider uppercase">
          Workspace
        </div>
      )}
      <div className="flex-1 scrollbar-thin overflow-y-auto py-1">
        <NavList collapsed={collapsed} />
      </div>
      <div className="space-y-3 border-t p-3">
        <div
          className={cn('bg-card rounded-lg border p-2.5', collapsed && 'border-0 bg-transparent p-0 py-1')}
        >
          <ConnectionStatus collapsed={collapsed} />
        </div>
        <div className={cn('flex items-center gap-1', collapsed ? 'flex-col' : 'justify-between')}>
          {repo ? (
            <a
              href={repo}
              target="_blank"
              rel="noreferrer noopener"
              className="text-muted-foreground hover:text-foreground hover:bg-elevated inline-flex h-8 items-center gap-2 rounded-md px-2 text-xs transition-colors"
              aria-label="GitHub repository"
            >
              <CodeXml className="size-4" />
              {!collapsed && 'Repository'}
            </a>
          ) : (
            <span />
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setPref('sidebarCollapsed', !collapsed)}
                className="text-muted-foreground hover:text-foreground hover:bg-elevated inline-flex size-8 items-center justify-center rounded-md transition-colors"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </aside>
  )
}

export { Brand }
