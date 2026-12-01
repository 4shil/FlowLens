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
  Globe,
  Grid2x2,
  LayoutDashboard,
  LinkIcon,
  PanelLeft,
  PanelsLeftBottom,
  Route,
  Settings,
  ShieldAlert,
  User,
} from '@/components/icons';
import { UserButton } from '@/components/input/UserButton';
import { Logo, Network } from '@/components/svg';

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

  const links = [
    ...(!teamId
      ? [
          {
            id: 'dashboard',
            label: t(labels.dashboard),
            path: '/dashboard',
            icon: <PanelsLeftBottom />,
          },
        ]
      : []),
    {
      id: 'boards',
      label: t(labels.boards),
      path: '/boards',
      icon: <LayoutDashboard />,
    },
    {
      id: 'websites',
      label: t(labels.websites),
      path: '/websites',
      icon: <Globe />,
    },
    {
      id: 'links',
      label: t(labels.links),
      path: '/links',
      icon: <LinkIcon />,
    },
    {
      id: 'pixels',
      label: t(labels.pixels),
      path: '/pixels',
      icon: <Grid2x2 />,
    },
    {
      id: 'settings',
      label: t(labels.settings),
      path: '/settings',
      icon: <Settings />,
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
            {links.map(({ id, path, label, icon }) => {
              const isSelected = pathname.startsWith(renderUrl(path, false));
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
                  href={renderUrl(path, false)}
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
            {quickSiteId && (
              <Column gap="1" marginTop="3" paddingTop="2" border="top">
                {!isCollapsed && (
                  <Row paddingX="3" marginBottom="1">
                    <Text size="xs" weight="bold" color="muted">
                      FLOWLENS STUDIO
                    </Text>
                  </Row>
                )}
                {[
                  {
                    id: 'quick-sessions',
                    label: 'Sessions',
                    href: renderUrl(`/websites/${quickSiteId}/sessions`, false),
                    icon: <User />,
                  },
                  {
                    id: 'quick-journey',
                    label: 'User Journey',
                    href: renderUrl(`/websites/${quickSiteId}/user-journey`, false),
                    icon: <Route />,
                  },
                  {
                    id: 'quick-master',
                    label: 'Master Graph',
                    href: renderUrl(`/websites/${quickSiteId}/master-graph`, false),
                    icon: <Network />,
                  },
                  {
                    id: 'quick-anomalies',
                    label: 'Anomaly Detection',
                    href: renderUrl(`/websites/${quickSiteId}/anomalies`, false),
                    icon: <ShieldAlert />,
                  },
                ].map(item => {
                  const rowEl = (
                    <Row
                      tabIndex={0}
                      alignItems="center"
                      justifyContent={isCollapsed ? 'center' : undefined}
                      className="fl-nav-item"
                      hover={{ backgroundColor: 'surface-sunken' }}
                      minHeight="9"
                    >
                      <IconLabel icon={item.icon} label={isCollapsed ? '' : item.label} padding />
                    </Row>
                  );
                  return (
                    <Link key={item.id} href={item.href} role="button">
                      {isCollapsed ? (
                        <TooltipTrigger delay={0}>
                          {rowEl}
                          <Tooltip placement="right">{item.label}</Tooltip>
                        </TooltipTrigger>
                      ) : (
                        rowEl
                      )}
                    </Link>
                  );
                })}
                <a
                  href={`/demo-store/index.html?websiteId=${quickSiteId}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ textDecoration: 'none', color: 'inherit' }}
                >
                  <Row
                    tabIndex={0}
                    alignItems="center"
                    justifyContent={isCollapsed ? 'center' : undefined}
                    className="fl-nav-item"
                    hover={{ backgroundColor: 'surface-sunken' }}
                    minHeight="9"
                  >
                    <IconLabel icon={<Globe />} label={isCollapsed ? '' : 'Demo Store'} padding />
                  </Row>
                </a>
              </Column>
            )}
          </Column>
        )}
      </OverlayScrollArea>
      <Row
        paddingTop="2"
        width="100%"
        justifyContent={isCollapsed ? 'center' : undefined}
        style={{ flexShrink: 0 }}
      >
        <UserButton showText={!isCollapsed} />
      </Row>
    </Column>
  );
}

const PanelButton = (props: ButtonProps) => {
  const [isCollapsed, setIsCollapsed] = useGlobalState('sidenav-collapsed', false);
  return (
    <Button
      aria-label="Toggle navigation"
      onPress={() => setIsCollapsed(!isCollapsed)}
      variant="zero"
      {...props}
      style={{ padding: 0 }}
    >
      <Icon strokeColor="muted">
        <PanelLeft />
      </Icon>
    </Button>
  );
};
