import { ChevronRight, Menu, Moon, Search, SlidersHorizontal, Sun } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { usePreferences, type ThemePreference } from '@/context/preferences'

import { CommandPalette } from './command-palette'
import { NAV_ITEMS } from './nav'
import { Notifications } from './notifications'
import { Brand, ConnectionStatus, NavList } from './sidebar'

function Breadcrumbs() {
  const { pathname } = useLocation()
  const current = NAV_ITEMS.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
      <Link to="/" className="text-subtle-foreground hover:text-foreground transition-colors">
        FraudGuard
      </Link>
      <ChevronRight className="text-subtle-foreground size-3.5" />
      <span className="truncate font-medium" aria-current="page">
        {current?.label ?? 'Not found'}
      </span>
    </nav>
  )
}

export function Topbar() {
  const { prefs, setPref, resolvedTheme } = usePreferences()
  const [searchOpen, setSearchOpen] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const navigate = useNavigate()
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform)

  return (
    <header className="no-print bg-background/80 sticky top-0 z-20 flex h-16 items-center gap-3 border-b px-4 backdrop-blur-md sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Open navigation"
        onClick={() => setMobileOpen(true)}
      >
        <Menu />
      </Button>
      <Breadcrumbs />
      <div className="ml-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="border-input text-subtle-foreground hover:text-foreground hover:border-border bg-card/50 flex h-9 items-center gap-2 rounded-lg border px-3 text-sm transition-colors sm:w-64"
          aria-label="Search"
        >
          <Search className="size-4" />
          <span className="hidden sm:inline">Search…</span>
          <kbd className="bg-elevated ml-auto hidden rounded border px-1.5 font-mono text-[10px] sm:inline">
            {isMac ? '⌘' : 'Ctrl'} K
          </kbd>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={() => setPref('theme', resolvedTheme === 'dark' ? 'light' : 'dark')}
            >
              {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Toggle theme</TooltipContent>
        </Tooltip>
        <Notifications />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Preferences">
              <SlidersHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Theme</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={prefs.theme}
              onValueChange={(v) => setPref('theme', v as ThemePreference)}
            >
              <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Charts</DropdownMenuLabel>
            <DropdownMenuCheckboxItem
              checked={prefs.chartAnimations}
              onCheckedChange={(v) => setPref('chartAnimations', !!v)}
            >
              Animate charts
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={prefs.chartGrid}
              onCheckedChange={(v) => setPref('chartGrid', !!v)}
            >
              Show grid lines
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate('/settings')}>All settings…</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="bg-sidebar flex flex-col p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">FraudGuard AI pages</SheetDescription>
          <Brand collapsed={false} />
          <div className="flex-1 overflow-y-auto py-2">
            <NavList onNavigate={() => setMobileOpen(false)} />
          </div>
          <div className="border-t p-4">
            <ConnectionStatus />
          </div>
        </SheetContent>
      </Sheet>
    </header>
  )
}
