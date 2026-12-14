import type { Metadata } from 'next';
import { IntelligenceOverviewPage } from './IntelligenceOverviewPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <IntelligenceOverviewPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Intelligence Overview',
};
