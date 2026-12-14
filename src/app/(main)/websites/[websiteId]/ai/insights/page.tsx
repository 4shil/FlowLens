import type { Metadata } from 'next';
import { InsightCentrePage } from './InsightCentrePage';

export default async function Page({
  params,
}: {
  params: Promise<{ websiteId: string }>;
}) {
  const { websiteId } = await params;
  return <InsightCentrePage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Insight Centre',
};
