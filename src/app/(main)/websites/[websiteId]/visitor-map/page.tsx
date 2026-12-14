import type { Metadata } from 'next';
import { VisitorMapClient } from './VisitorMapClient';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <VisitorMapClient websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Live Visitor Map',
};
