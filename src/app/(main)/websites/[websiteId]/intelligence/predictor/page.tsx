import type { Metadata } from 'next';
import { JourneyPredictorPage } from './JourneyPredictorPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <JourneyPredictorPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Journey Predictor',
};
