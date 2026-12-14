import type { Metadata } from 'next';
import Link from '@/components/common/Link';
import styles from '@/components/intelligence/Intelligence.module.css';

const REPORT_LINKS = [
  { slug: 'events', title: 'Events & Custom Actions', desc: 'Inspect recorded custom events and event properties.' },
  { slug: 'journeys', title: 'Path Journeys (Steps)', desc: 'Multi-step tabular path aggregation across visits.' },
  { slug: 'goals', title: 'Goals', desc: 'Track configured URL and custom event goals.' },
  { slug: 'attribution', title: 'Attribution', desc: 'First-touch and last-touch channel attribution.' },
  { slug: 'breakdown', title: 'Breakdown', desc: 'Multi-dimensional metrics pivot table.' },
  { slug: 'retention', title: 'Retention', desc: 'Cohort retention over days and weeks.' },
  { slug: 'utm', title: 'UTM Campaigns', desc: 'Campaign source, medium, and term performance.' },
  { slug: 'revenue', title: 'Revenue', desc: 'Attributed conversion revenue analytics.' },
  { slug: 'performance', title: 'Web Vitals Performance', desc: 'LCP, INP, CLS, FCP, and TTFB metrics.' },
  { slug: 'errors', title: 'Error Tracking', desc: 'Frontend error issues and event occurrences.' },
  { slug: 'compare', title: 'Compare Periods', desc: 'Compare current traffic against prior ranges.' },
  { slug: 'segments', title: 'Segments & Cohorts', desc: 'Saved audience segments and cohorts.' },
];

export default async function ({ params }: { params: Promise<{ websiteId: string }> }) {
  const { websiteId } = await params;

  return (
    <div className={styles.pageContainer}>
      <div className={styles.card}>
        <div style={{ fontWeight: 700, fontSize: 16 }}>Analytics Reports Hub</div>
        <div className={styles.kpiSub}>
          Access all preserved Umami analytics reports and behavioural breakdowns for this website.
        </div>
      </div>

      <div className={styles.threeColGrid} data-test="reports-hub-grid">
        {REPORT_LINKS.map(item => (
          <Link
            key={item.slug}
            href={`/websites/${websiteId}/${item.slug}`}
            className={styles.card}
            style={{ textDecoration: 'none', color: 'inherit' }}
          >
            <strong style={{ fontSize: 14 }}>{item.title}</strong>
            <span className={styles.kpiSub}>{item.desc}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

export const metadata: Metadata = {
  title: 'Reports',
};
