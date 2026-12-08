import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import NotFoundPage from '@/pages/not-found'
import { ApiError } from '@/services/api'

import { PredictionBadge, RiskBadge, SyntheticBadge } from './badges'
import { EmptyState, ErrorState } from './states'

describe('badges', () => {
  it('renders risk labels from the shared risk policy', () => {
    render(
      <>
        <RiskBadge risk="high" />
        <RiskBadge risk="medium" />
        <RiskBadge risk="low" />
      </>,
    )
    expect(screen.getByText('High risk')).toBeInTheDocument()
    expect(screen.getByText('Uncertain')).toBeInTheDocument()
    expect(screen.getByText('Low risk')).toBeInTheDocument()
  })

  it('labels predictions and synthetic data explicitly', () => {
    render(
      <>
        <PredictionBadge label="fraud" />
        <SyntheticBadge />
      </>,
    )
    expect(screen.getByText('Fraud')).toBeInTheDocument()
    expect(screen.getByText('Synthetic data')).toBeInTheDocument()
  })
})

describe('states', () => {
  it('shows the API error message and retries on click', async () => {
    const onRetry = vi.fn()
    render(
      <ErrorState error={new ApiError('Model not loaded', 503, 'model_unavailable')} onRetry={onRetry} />,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Model not loaded')
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('renders an empty state title', () => {
    render(<EmptyState title="No predictions yet" />)
    expect(screen.getByText('No predictions yet')).toBeInTheDocument()
  })
})

describe('NotFoundPage', () => {
  it('names the missing path and links home', () => {
    render(
      <MemoryRouter initialEntries={['/nope']}>
        <NotFoundPage />
      </MemoryRouter>,
    )
    expect(screen.getByText('/nope')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /go to overview/i })).toHaveAttribute('href', '/')
  })
})
