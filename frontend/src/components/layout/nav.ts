import {
  BarChart3,
  BrainCircuit,
  FileText,
  Gauge,
  LayoutDashboard,
  ListChecks,
  ScanSearch,
  Settings,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  description: string
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, description: 'Fraud intelligence overview' },
  {
    to: '/detect',
    label: 'Fraud Detection',
    icon: ScanSearch,
    description: 'Score single or batch transactions',
  },
  {
    to: '/transactions',
    label: 'Transactions',
    icon: ListChecks,
    description: 'Search and inspect transactions',
  },
  {
    to: '/analytics',
    label: 'Risk Analytics',
    icon: BarChart3,
    description: 'Distributions, trends and correlations',
  },
  { to: '/models', label: 'Model Performance', icon: Gauge, description: 'Evaluation and model comparison' },
  {
    to: '/explainability',
    label: 'Explainable AI',
    icon: BrainCircuit,
    description: 'SHAP feature contributions',
  },
  { to: '/reports', label: 'Reports', icon: FileText, description: 'Generate and export reports' },
  { to: '/settings', label: 'Settings', icon: Settings, description: 'Preferences and system info' },
]
