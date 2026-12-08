import { Compass } from 'lucide-react'
import { Link, useLocation } from 'react-router'

import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  const { pathname } = useLocation()
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="bg-elevated text-primary mb-5 flex size-14 items-center justify-center rounded-2xl border">
        <Compass className="size-7" />
      </div>
      <p className="text-primary text-sm font-medium">404</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-muted-foreground mt-2 max-w-sm text-sm">
        Nothing lives at <span className="font-mono">{pathname}</span>. It may have moved, or the link is
        mistyped.
      </p>
      <div className="mt-6 flex gap-2">
        <Button asChild>
          <Link to="/">Go to overview</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/detect">Score a transaction</Link>
        </Button>
      </div>
    </div>
  )
}
