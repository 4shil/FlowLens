import type { Metadata } from 'next';
import { AiSettingsPage } from './AiSettingsPage';

export default function Page() {
  return <AiSettingsPage />;
}

export const metadata: Metadata = {
  title: 'AI Configuration',
};
