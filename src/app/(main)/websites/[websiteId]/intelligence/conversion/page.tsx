import type { Metadata } from 'next';
import { ConversionPage } from './ConversionPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <ConversionPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Conversion Intelligence',
};
