import type { Metadata } from 'next';
import { UxFrictionPage } from './UxFrictionPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <UxFrictionPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'UX Friction Analysis',
};
