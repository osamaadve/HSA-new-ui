import { LandingNavbar } from '@/components/landing/landing-navbar'
import { HeroSection } from '@/components/landing/hero-section'
import { FeaturesSection } from '@/components/landing/features-section'
import { AboutSection } from '@/components/landing/about-section'
import { LandingFooter } from '@/components/landing/landing-footer'
import { IntegrationSection } from '@/components/landing/integration-section'

export default function RootPage() {
  return (
    <main className="min-h-screen bg-background page-enter">
      <LandingNavbar />
      <HeroSection />
      <FeaturesSection />
      <IntegrationSection />
      <AboutSection />
      <LandingFooter />
    </main>
  )
}

