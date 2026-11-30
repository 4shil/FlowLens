import type { Metadata } from 'next';
import { AnomaliesPage } from './AnomaliesPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <AnomaliesPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Anomaly Detection',
};
