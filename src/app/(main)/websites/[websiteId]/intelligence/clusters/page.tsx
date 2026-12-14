import type { Metadata } from 'next';
import { ClustersPage } from './ClustersPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <ClustersPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Behavioural Clusters',
};
