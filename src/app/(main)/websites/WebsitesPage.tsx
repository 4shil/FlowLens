'use client';
import { Column } from '@umami/react-zen';
import Link from '@/components/common/Link';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import {
  useLoginQuery,
  useMessages,
  useNavigation,
  useTeamMembersQuery,
  useUserWebsitesQuery,
} from '@/components/hooks';
import { ExternalLink, MessageSquare, Sparkles } from '@/components/icons';
import styles from '@/components/intelligence/Intelligence.module.css';
import { ROLES } from '@/lib/constants';
import { WebsiteAddButton } from './WebsiteAddButton';
import { WebsitesDataTable } from './WebsitesDataTable';

export function WebsitesPage() {
  const { user } = useLoginQuery();
  const { teamId } = useNavigation();
  const { t, labels } = useMessages();
  const { data } = useTeamMembersQuery(teamId);
  const { data: websitesData } = useUserWebsitesQuery({ teamId }, { pageSize: 20 });

  const websiteList: Array<{ id: string; name?: string; domain?: string }> =
    websitesData?.data || [];
  const primaryDemo =
    websiteList.find(w => (w.name || '').toLowerCase().includes('demo')) || websiteList[0];

  const showActions =
    (teamId &&
      data?.data.filter(team => team.userId === user.id && team.role !== ROLES.teamViewOnly)
        .length > 0) ||
    (!teamId && user.role !== ROLES.viewOnly);

  return (
    <PageBody>
      <Column gap="6" margin="2">
        <PageHeader title={t(labels.websites)}>
          {showActions && user.role !== ROLES.viewOnly && <WebsiteAddButton teamId={teamId} />}
        </PageHeader>

        {primaryDemo && (
          <div className={styles.card} data-test="main-demo-website-card">
            <div className={styles.toolbar}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>
                  <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Primary Study Website: {primaryDemo.name || 'FlowLens Demo Store'}
                </div>
                <div className={styles.kpiSub}>
                  Main academic research environment instrumented with <code>/script.js</code> for
                  all six ML models, AI briefings, and Ask FlowLens analysis.
                </div>
              </div>
              <div className={styles.buttonRow}>
                <Link
                  href={`/websites/${primaryDemo.id}`}
                  className={`${styles.actionBtn} ${styles.primaryBtn}`}
                >
                  <Sparkles size={13} />
                  <span>Open AI Intelligence Overview</span>
                </Link>
                <Link href={`/websites/${primaryDemo.id}/ai/ask`} className={styles.actionBtn}>
                  <MessageSquare size={13} />
                  <span>Ask FlowLens</span>
                </Link>
                <a
                  href={`/demo-store/index.html?websiteId=${primaryDemo.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className={styles.actionBtn}
                >
                  <span>Open Live Demo Storefront</span>
                  <ExternalLink size={12} />
                </a>
              </div>
            </div>
          </div>
        )}

        <Panel>
          <WebsitesDataTable teamId={teamId} showActions={showActions} />
        </Panel>
      </Column>
    </PageBody>
  );
}
