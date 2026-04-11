/**
 * Lazy-loaded component exports
 * 
 * Import heavy libraries from here to automatically get lazy-loading.
 * This significantly reduces initial bundle size.
 */

// Motion components (framer-motion ~30-40KB gzipped)
export {
  MotionDiv,
  MotionSpan,
  MotionButton,
  MotionUl,
  MotionLi,
  MotionNav,
  MotionSection,
  MotionHeader,
  AnimatePresence,
  fadeInVariants,
  slideUpVariants,
  staggerContainerVariants,
  scaleVariants,
} from './lazy-motion'

export type { Variants, TargetAndTransition, Transition } from './lazy-motion'

// Chart components (recharts ~45KB gzipped)
export {
  LazyAreaChart,
  LazyBarChart,
  LazyLineChart,
  LazyPieChart,
  LazyResponseTimeChart,
  LazyTenantDistributionChart,
  LazyTicketTrendsChart,
  LazyUserGrowthChart,
  LazySLATrendsChart,
} from './lazy-charts'

// Markdown components (react-markdown + syntax highlighter)
export {
  LazyMarkdown,
  LazySyntaxHighlighter,
} from './lazy-markdown'
