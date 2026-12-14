import type { Metadata } from 'next';
import { AskFlowLensPage } from './AskFlowLensPage';

export default async function Page({
  params,
}: {
  params: Promise<{ websiteId: string }>;
}) {
  const { websiteId } = await params;
  return <AskFlowLensPage websiteId={websiteId} />;
}

export const metadata: Metadata = {
  title: 'Ask FlowLens',
};
