import type { Metadata } from 'next';
import { UserJourneyPage } from './UserJourneyPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <UserJourneyPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'User Journey',
};
