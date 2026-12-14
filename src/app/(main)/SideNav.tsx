import {
  Button,
  type ButtonProps,
  Column,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipTrigger,
} from '@umami/react-zen';
import { AdminNav } from '@/app/(main)/admin/AdminNav';
import { SettingsNav } from '@/app/(main)/settings/SettingsNav';
import { WebsiteNav } from '@/app/(main)/websites/[websiteId]/WebsiteNav';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import styles from '@/components/common/OverlayScrollArea.module.css';
import {
  useGlobalState,
  useMessages,
  useNavigation,
  useUserWebsitesQuery,
} from '@/components/hooks';
import {
  Activity,
  AlertTriangle,
  Clock,
  Cpu,
  Eye,
  FileText,
  GitBranch,
  Globe,
  Layers,
  MapPin,
  MessageSquare,
  PanelLeft,
  PanelsLeftBottom,
  Settings,
  Share2,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  User,
} from '@/components/icons';
import { UserButton } from '@/components/input/UserButton';
import { Funnel, Logo } from '@/components/svg';

export function SideNav(props: any) {
  const { t, labels } = useMessages();
  const { pathname, renderUrl, websiteId, teamId } = useNavigation();
  const [isCollapsed] = useGlobalState('sidenav-collapsed', false);
  const { data: userWebsites } = useUserWebsitesQuery(
    { teamId },
    { pageSize: 10 },
    { enabled: !websiteId },
  );
  const websiteList: Array<{ id: string; name: string }> = userWebsites?.data || [];
  const savedSiteId =
    typeof window !== 'undefined' ? localStorage.getItem('flowlens_studio_website_id') : null;
  const activeSite =
    websiteList.find(w => w.id === savedSiteId) ||
    websiteList.find(w => w.name.includes('FlowLens Demo Store')) ||
    websiteList[0];
  const quickSiteId = websiteId || activeSite?.id;

  const sitePath = (sub: string) =>
    quickSiteId ? renderUrl(`/websites/${quickSiteId}${sub}`, false) : renderUrl('/websites', false);

  const sections = [
    ...(quickSiteId
      ? [
          {
            label: 'AI Workspace',
            items: [
              { id: 'intel-overview', label: 'AI Intelligence Overview', path: sitePath('/intelligence'), icon: <Sparkles /> },
              { id: 'ai-ask', label: 'Ask FlowLens', path: sitePath('/ai/ask'), icon: <MessageSquare /> },
              { id: 'ai-insights', label: 'Insight Centre', path: sitePath('/ai/insights'), icon: <Activity /> },
            ],
          },
          {
            label: 'Machine Learning',
            items: [
              { id: 'intel-anomalies', label: 'Anomaly Explorer', path: sitePath('/anomalies'), icon: <ShieldAlert /> },
              { id: 'intel-clusters', label: 'Behavioural Clusters', path: sitePath('/intelligence/clusters'), icon: <Layers /> },
              { id: 'intel-predictor', label: 'Journey Predictor', path: sitePath('/intelligence/predictor'), icon: <GitBranch /> },
              { id: 'intel-friction', label: 'UX Friction', path: sitePath('/intelligence/friction'), icon: <AlertTriangle /> },
              { id: 'intel-conversion', label: 'Conversion Intelligence', path: sitePath('/intelligence/conversion'), icon: <Target /> },
              { id: 'intel-forecast', label: 'Traffic Forecasting', path: sitePath('/intelligence/forecasting'), icon: <TrendingUp /> },
            ],
          },
          {
            label: 'Analytics',
            items: [
              { id: 'ana-traffic', label: 'Traffic Overview', path: sitePath('/traffic'), icon: <Eye /> },
              { id: 'ana-realtime', label: 'Real-Time Analytics', path: sitePath('/realtime'), icon: <Clock /> },
              { id: 'ana-map', label: 'Visitor Map', path: sitePath('/visitor-map'), icon: <MapPin /> },
              { id: 'ana-sessions', label: 'Session Explorer', path: sitePath('/sessions'), icon: <User /> },
              { id: 'ana-master', label: 'Master Navigation Graph', path: sitePath('/master-graph'), icon: <Share2 /> },
              { id: 'ana-funnels', label: t(labels.funnels), path: sitePath('/funnels'), icon: <Funnel /> },
              { id: 'ana-reports', label: t(labels.reports || 'Reports'), path: sitePath('/reports'), icon: <FileText /> },
            ],
          },
        ]
      : []),
    {
      label: 'System',
      items: [
        ...(!teamId
          ? [
              {
                id: 'dashboard',
                label: 'Dashboard Studio',
                path: renderUrl('/dashboard', false),
                icon: <PanelsLeftBottom />,
              },
            ]
          : []),
        ...(quickSiteId
          ? [
              {
                id: 'model-management',
                label: 'Model Management',
                path: sitePath('/intelligence/models'),
                icon: <Cpu />,
              },
            ]
          : []),
        {
          id: 'ai-configuration',
          label: 'AI Configuration',
          path: renderUrl('/settings/ai', false),
          icon: <Sparkles />,
        },
        {
          id: 'websites',
          label: 'Website Management',
          path: renderUrl('/websites', false),
          icon: <Globe />,
        },
        {
          id: 'settings',
          label: t(labels.settings),
          path: renderUrl('/settings', false),
          icon: <Settings />,
        },
      ],
    },
  ];

  return (
    <Column
      as="nav"
      aria-label="Primary navigation"
      {...props}
      className={['fl-shell-sidebar', props.className].filter(Boolean).join(' ')}
      backgroundColor="surface"
      padding="2"
      flexGrow="1"
      minHeight="0"
      margin="2"
      style={{
        width: isCollapsed ? '64px' : '244px',
        transition: 'width 0.2s ease-in-out',
        overflow: 'hidden',
      }}
    >
      <Row
        alignItems="center"
        justifyContent="space-between"
        minHeight="9"
        style={{ flexShrink: 0 }}
      >
        <Row
          padding="3"
          alignItems="center"
          justifyContent={isCollapsed ? 'center' : 'space-between'}
          flexGrow="1"
        >
          {!isCollapsed && (
            <IconLabel icon={<Logo />}>
              <Text weight="bold">FlowLens</Text>
            </IconLabel>
          )}
          <PanelButton />
        </Row>
      </Row>
      <OverlayScrollArea
        showScrollIndicators
        className={isCollapsed ? styles.collapsed : undefined}
        style={{ flexGrow: 1, minHeight: 0 }}
      >
        {websiteId ? (
          <WebsiteNav websiteId={websiteId} isCollapsed={isCollapsed} />
        ) : pathname.includes('/settings') ? (
          <SettingsNav isCollapsed={isCollapsed} />
        ) : pathname.includes('/admin') ? (
          <AdminNav />
        ) : (
          <Column gap="2">
            {sections.map(section => (
              <Column key={section.label} gap="1" marginBottom="1">
                {!isCollapsed && (
                  <Row paddingX="3" marginTop="2">
                    <Text size="xs" weight="bold" color="muted">
                      {section.label.toUpperCase()}
                    </Text>
                  </Row>
                )}
                {section.items.map(({ id, path, label, icon }) => {
                  const isSelected = pathname.startsWith(path.split('?')[0]);
                  const content = (
                    <Row
                      tabIndex={0}
                      alignItems="center"
                      justifyContent={isCollapsed ? 'center' : undefined}
                      className={`fl-nav-item ${isSelected ? 'fl-nav-item-active' : ''}`}
                      hover={{ backgroundColor: 'surface-sunken' }}
                      minHeight="9"
                    >
                      <IconLabel
                        icon={icon}
                        label={isCollapsed ? '' : label}
                        weight={isSelected ? 'bold' : undefined}
                        padding
                      />
                    </Row>
                  );
                  return (
                    <Link
                      key={id}
                      href={path}
                      role="button"
                      aria-current={isSelected ? 'page' : undefined}
                    >
                      {isCollapsed ? (
                        <TooltipTrigger delay={0}>
                          {content}
                          <Tooltip placement="right">{label}</Tooltip>
                        </TooltipTrigger>
                      ) : (
                        content
                      )}
                    </Link>
                  );
                })}
              </Column>
            ))}
            {quickSiteId && (
              <Column gap="1" marginTop="2" paddingTop="2" border="top">
                <a
                  href={`/demo-store/index.html?websiteId=${quickSiteId}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ textDecoration: 'none' }}
                >
                  <Row
                    tabIndex={0}
                    alignItems="center"
                    justifyContent={isCollapsed ? 'center' : undefined}
                    className="fl-nav-item"
                    hover={{ backgroundColor: 'surface-sunken' }}
                    minHeight="9"
                  >
                    <IconLabel
                      icon={<Eye />}
                      label={isCollapsed ? '' : 'Open Demo Store →'}
                      padding
                    />
                  </Row>
                </a>
              </Column>
            )}
          </Column>
        )}
      </OverlayScrollArea>
      <Row padding="2" style={{ flexShrink: 0 }}>
        <UserButton showText={!isCollapsed} />
      </Row>
    </Column>
  );
}

function PanelButton(props: ButtonProps) {
  const [isCollapsed, setIsCollapsed] = useGlobalState('sidenav-collapsed', false);

  return (
    <Button
      variant="quiet"
      size="sm"
      {...props}
      aria-label="Toggle navigation sidebar"
      onPress={() => setIsCollapsed(!isCollapsed)}
    >
      <Icon>
        <PanelLeft />
      </Icon>
    </Button>
  );
}
