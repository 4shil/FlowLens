import type { Metadata } from 'next';
import { MasterGraphPage } from './MasterGraphPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <MasterGraphPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Master Graph',
};
