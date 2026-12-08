import { ArrowRight, Moon, Search, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { usePreferences } from '@/context/preferences'

import { NAV_ITEMS } from './nav'

const TX_PATTERN = /^(KG-\d{1,6}|SYN-\d{1,5})$/i

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const navigate = useNavigate()
  const { resolvedTheme, setPref } = usePreferences()
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  const go = (path: string) => {
    onOpenChange(false)
    setQuery('')
    navigate(path)
  }

  const trimmed = query.trim().toUpperCase()
  const txMatch = TX_PATTERN.test(trimmed)
  const normalisedTx = txMatch
    ? trimmed.startsWith('KG-')
      ? `KG-${trimmed.slice(3).padStart(6, '0')}`
      : `SYN-${trimmed.slice(4).padStart(5, '0')}`
    : ''

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl gap-0 overflow-hidden p-0" showClose={false}>
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Search pages, actions and transaction IDs</DialogDescription>
        <Command shouldFilter={!txMatch}>
          <CommandInput
            placeholder="Search pages, actions or a transaction ID (e.g. KG-000541)…"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>
              No results. Transaction IDs look like <span className="font-mono">KG-000541</span> or{' '}
              <span className="font-mono">SYN-00012</span>.
            </CommandEmpty>
            {txMatch && (
              <CommandGroup heading="Transaction">
                <CommandItem
                  value={`open ${normalisedTx}`}
                  onSelect={() => go(`/transactions?tx=${normalisedTx}`)}
                >
                  <Search /> Open transaction <span className="font-mono">{normalisedTx}</span>
                  <ArrowRight className="ml-auto" />
                </CommandItem>
              </CommandGroup>
            )}
            {!txMatch && query.trim().length > 0 && (
              <CommandGroup heading="Transactions">
                <CommandItem
                  value={`search transactions ${query}`}
                  onSelect={() => go(`/transactions?search=${encodeURIComponent(query.trim())}`)}
                >
                  <Search /> Search transaction IDs for “{query.trim()}”
                </CommandItem>
              </CommandGroup>
            )}
            <CommandGroup heading="Pages">
              {NAV_ITEMS.map((item) => (
                <CommandItem
                  key={item.to}
                  value={`${item.label} ${item.description}`}
                  onSelect={() => go(item.to)}
                >
                  <item.icon />
                  <span>{item.label}</span>
                  <span className="text-subtle-foreground ml-auto hidden text-xs sm:inline">
                    {item.description}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Actions">
              <CommandItem
                value="toggle theme dark light"
                onSelect={() => {
                  setPref('theme', resolvedTheme === 'dark' ? 'light' : 'dark')
                  onOpenChange(false)
                }}
              >
                {resolvedTheme === 'dark' ? <Sun /> : <Moon />} Switch to{' '}
                {resolvedTheme === 'dark' ? 'light' : 'dark'} theme
              </CommandItem>
              <CommandItem value="batch upload csv predict" onSelect={() => go('/detect?tab=batch')}>
                <ArrowRight /> Upload a CSV for batch prediction
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
