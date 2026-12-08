import { AnimatePresence, motion } from 'framer-motion'
import { Outlet, useLocation } from 'react-router'

import { DemoBanner } from '@/components/shared/demo-banner'
import { usePreferences } from '@/context/preferences'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'

import { Sidebar } from './sidebar'
import { Topbar } from './topbar'

export function AppLayout() {
  const { prefs } = usePreferences()
  const { pathname } = useLocation()
  const reduced = useReducedMotion()
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="bg-primary text-primary-foreground sr-only z-50 rounded-md px-3 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Sidebar />
      <div
        className={cn(
          'flex min-h-dvh flex-col transition-[padding] duration-200',
          prefs.sidebarCollapsed ? 'md:pl-[68px] print:pl-0' : 'md:pl-60 print:pl-0',
        )}
      >
        <Topbar />
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <DemoBanner />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={pathname}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
        <footer className="no-print text-subtle-foreground border-t px-6 py-4 text-center text-[11px]">
          FraudGuard AI is an educational prototype for fraud classification research. It is not suitable for
          autonomous financial decisions.
        </footer>
      </div>
    </div>
  )
}
