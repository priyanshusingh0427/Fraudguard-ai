import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Toaster } from 'sonner'

import { AppLayout } from '@/components/layout/app-layout'
import { RouteError } from '@/components/shared/route-error'
import { Skeleton } from '@/components/ui/skeleton'
import { TooltipProvider } from '@/components/ui/tooltip'
import { PreferencesProvider, usePreferences } from '@/context/preferences'
import { ApiError } from '@/services/api'

const OverviewPage = lazy(() => import('@/pages/overview'))
const DetectionPage = lazy(() => import('@/pages/detection'))
const TransactionsPage = lazy(() => import('@/pages/transactions'))
const AnalyticsPage = lazy(() => import('@/pages/analytics'))
const ModelsPage = lazy(() => import('@/pages/models'))
const ExplainabilityPage = lazy(() => import('@/pages/explainability'))
const ReportsPage = lazy(() => import('@/pages/reports'))
const SettingsPage = lazy(() => import('@/pages/settings'))
const NotFoundPage = lazy(() => import('@/pages/not-found'))

function PageFallback() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading page">
      <Skeleton className="h-8 w-64" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  )
}

const page = (C: React.ComponentType) => (
  <Suspense fallback={<PageFallback />}>
    <C />
  </Suspense>
)

export const routes = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: page(OverviewPage) },
      { path: 'detect', element: page(DetectionPage) },
      { path: 'transactions', element: page(TransactionsPage) },
      { path: 'analytics', element: page(AnalyticsPage) },
      { path: 'models', element: page(ModelsPage) },
      { path: 'explainability', element: page(ExplainabilityPage) },
      { path: 'reports', element: page(ReportsPage) },
      { path: 'settings', element: page(SettingsPage) },
      { path: '*', element: page(NotFoundPage) },
    ],
  },
]

const router = createBrowserRouter(routes)

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        retry: (count, err) => !(err instanceof ApiError && err.status && err.status < 500) && count < 2,
      },
    },
  })
}

const queryClient = createQueryClient()

function ThemedToaster() {
  const { resolvedTheme } = usePreferences()
  return <Toaster theme={resolvedTheme} position="bottom-right" richColors closeButton />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <PreferencesProvider>
        <TooltipProvider delayDuration={200}>
          <RouterProvider router={router} />
          <ThemedToaster />
        </TooltipProvider>
      </PreferencesProvider>
    </QueryClientProvider>
  )
}
