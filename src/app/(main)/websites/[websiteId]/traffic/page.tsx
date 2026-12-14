import type { Metadata } from 'next';
import { TrafficOverview } from './TrafficOverview';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <TrafficOverview websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Traffic Overview',
};
