'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getClientAuthToken } from '@/lib/client';
import { LAST_TEAM_CONFIG } from '@/lib/constants';
import { getItem } from '@/lib/storage';

export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    const lastTeam = getItem(LAST_TEAM_CONFIG);

    if (lastTeam) {
      router.replace(`/teams/${lastTeam}/websites`);
      return;
    }

    const resolveMainDemoSite = async () => {
      try {
        const res = await fetch('/api/websites?pageSize=20', {
          headers: { authorization: `Bearer ${getClientAuthToken()}` },
        });
        if (!active) return;
        if (res.ok) {
          const json = await res.json();
          const list: Array<{ id: string; name?: string }> = json?.data || [];
          const demo =
            list.find(w => (w.name || '').toLowerCase().includes('demo')) || list[0];
          if (demo?.id) {
            router.replace(`/websites/${demo.id}`);
            return;
          }
        }
      } catch {
        // Fallback cleanly to /websites
      }
      if (active) {
        router.replace('/websites');
      }
    };

    resolveMainDemoSite();
    return () => {
      active = false;
    };
  }, [router]);

  return null;
}
