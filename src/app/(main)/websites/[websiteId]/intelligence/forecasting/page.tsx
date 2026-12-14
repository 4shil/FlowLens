import type { Metadata } from 'next';
import { ForecastingPage } from './ForecastingPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <ForecastingPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Traffic Forecasting',
};
