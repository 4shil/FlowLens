import { expect, test } from 'vitest';
import { Route } from '@/components/icons';
import { render, screen } from '@/test/render';
import { FeaturePlaceholder } from './FeaturePlaceholder';

test('renders scheduled phase label and integration note without fabricated metrics', () => {
  render(
    <FeaturePlaceholder
      title="User Journey Graph"
      phase="Phase 2"
      icon={<Route />}
      description="Interactive per-session journey graph."
      integrationNote="Reuses getSessionActivity."
      primaryAction={{ label: 'View Sessions', href: '/websites/1/sessions' }}
    />,
  );

  expect(screen.getByRole('region', { name: 'User Journey Graph' })).toBeInTheDocument();
  expect(screen.getByText(/Scheduled for Phase 2/)).toBeInTheDocument();
  expect(screen.getByText('Reuses getSessionActivity.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'View Sessions' })).toHaveAttribute(
    'href',
    '/websites/1/sessions',
  );
});
