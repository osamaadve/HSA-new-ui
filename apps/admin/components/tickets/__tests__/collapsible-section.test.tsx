import { render, screen, fireEvent } from '@testing-library/react'
import { CollapsibleSection } from '../collapsible-section'

describe('CollapsibleSection', () => {
  it('renders title and content when expanded', () => {
    render(
      <CollapsibleSection title="Test Section" defaultExpanded={true}>
        <div>Test content</div>
      </CollapsibleSection>
    )

    expect(screen.getByText('Test Section')).toBeInTheDocument()
    expect(screen.getByText('Test content')).toBeInTheDocument()
  })

  it('hides content when collapsed', () => {
    render(
      <CollapsibleSection title="Test Section" defaultExpanded={false}>
        <div>Test content</div>
      </CollapsibleSection>
    )

    expect(screen.getByText('Test Section')).toBeInTheDocument()
    expect(screen.queryByText('Test content')).not.toBeInTheDocument()
  })

  it('toggles content visibility when clicked', () => {
    render(
      <CollapsibleSection title="Test Section" defaultExpanded={false}>
        <div>Test content</div>
      </CollapsibleSection>
    )

    // Initially collapsed
    expect(screen.queryByText('Test content')).not.toBeInTheDocument()

    // Click to expand
    fireEvent.click(screen.getByText('Test Section'))
    expect(screen.getByText('Test content')).toBeInTheDocument()

    // Click to collapse
    fireEvent.click(screen.getByText('Test Section'))
    expect(screen.queryByText('Test content')).not.toBeInTheDocument()
  })

  it('does not render when isEmpty is true', () => {
    render(
      <CollapsibleSection title="Test Section" isEmpty={true}>
        <div>Test content</div>
      </CollapsibleSection>
    )

    expect(screen.queryByText('Test Section')).not.toBeInTheDocument()
    expect(screen.queryByText('Test content')).not.toBeInTheDocument()
  })

  it('renders with icon when provided', () => {
    const TestIcon = () => <span data-testid="test-icon">Icon</span>
    
    render(
      <CollapsibleSection 
        title="Test Section" 
        defaultExpanded={true}
        icon={<TestIcon />}
      >
        <div>Test content</div>
      </CollapsibleSection>
    )

    expect(screen.getByTestId('test-icon')).toBeInTheDocument()
  })
})