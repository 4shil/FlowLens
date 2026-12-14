import type { Metadata } from 'next';
import { ModelManagementPage } from './ModelManagementPage';

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return <ModelManagementPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Model Management',
};
