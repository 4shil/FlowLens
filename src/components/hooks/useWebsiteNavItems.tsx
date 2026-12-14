import {
  Activity,
  AlertTriangle,
  BarChart,
  Clock,
  Cpu,
  Eye,
  FileText,
  GitBranch,
  Globe,
  Layers,
  MapPin,
  MessageSquare,
  PanelsLeftBottom,
  Settings,
  Share2,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  User,
} from '@/components/icons';
import { Funnel } from '@/components/svg';
import { useMessages } from './useMessages';
import { useNavigation } from './useNavigation';

export function useWebsiteNavItems(websiteId: string) {
  const { t, labels } = useMessages();
  const { pathname, renderUrl } = useNavigation();
  const resetParams = {
    search: undefined,
    page: undefined,
  };

  const renderPath = (path: string) =>
    renderUrl(`/websites/${websiteId}${path}`, {
      ...resetParams,
      event: undefined,
      compare: undefined,
      view: undefined,
      unit: undefined,
      excludeBounce: undefined,
    });

  const items = [
    {
      label: 'AI Workspace',
      items: [
        {
          id: 'intelligence-overview',
          label: 'AI Intelligence Overview',
          icon: <Sparkles />,
          path: renderPath('/intelligence'),
        },
        {
          id: 'ask-flowlens',
          label: 'Ask FlowLens',
          icon: <MessageSquare />,
          path: renderPath('/ai/ask'),
        },
        {
          id: 'insight-centre',
          label: 'Insight Centre',
          icon: <Activity />,
          path: renderPath('/ai/insights'),
        },
      ],
    },
    {
      label: 'Machine Learning',
      items: [
        {
          id: 'anomalies',
          label: 'Anomaly Explorer',
          icon: <ShieldAlert />,
          path: renderPath('/anomalies'),
        },
        {
          id: 'clusters',
          label: 'Behavioural Clusters',
          icon: <Layers />,
          path: renderPath('/intelligence/clusters'),
        },
        {
          id: 'predictor',
          label: 'Journey Predictor',
          icon: <GitBranch />,
          path: renderPath('/intelligence/predictor'),
        },
        {
          id: 'friction',
          label: 'UX Friction',
          icon: <AlertTriangle />,
          path: renderPath('/intelligence/friction'),
        },
        {
          id: 'conversion',
          label: 'Conversion Intelligence',
          icon: <Target />,
          path: renderPath('/intelligence/conversion'),
        },
        {
          id: 'forecasting',
          label: 'Traffic Forecasting',
          icon: <TrendingUp />,
          path: renderPath('/intelligence/forecasting'),
        },
      ],
    },
    {
      label: 'Analytics',
      items: [
        {
          id: 'traffic-overview',
          label: 'Traffic Overview',
          icon: <Eye />,
          path: renderPath('/traffic'),
        },
        {
          id: 'realtime',
          label: 'Real-Time Analytics',
          icon: <Clock />,
          path: renderPath('/realtime'),
        },
        {
          id: 'visitor-map',
          label: 'Visitor Map',
          icon: <MapPin />,
          path: renderPath('/visitor-map'),
        },
        {
          id: 'sessions',
          label: 'Session Explorer',
          icon: <User />,
          path: renderPath('/sessions'),
        },
        {
          id: 'master-graph',
          label: 'Master Navigation Graph',
          icon: <Share2 />,
          path: renderPath('/master-graph'),
        },
        {
          id: 'funnels',
          label: t(labels.funnels),
          icon: <Funnel />,
          path: renderPath('/funnels'),
        },
        {
          id: 'reports',
          label: t(labels.reports || 'Reports'),
          icon: <FileText />,
          path: renderPath('/reports'),
        },
      ],
    },
    {
      label: 'System',
      items: [
        {
          id: 'studio',
          label: 'Dashboard Studio',
          icon: <PanelsLeftBottom />,
          path: renderUrl('/dashboard', false),
        },
        {
          id: 'model-management',
          label: 'Model Management',
          icon: <Cpu />,
          path: renderPath('/intelligence/models'),
        },
        {
          id: 'ai-configuration',
          label: 'AI Configuration',
          icon: <BarChart />,
          path: renderUrl('/settings/ai', false),
        },
        {
          id: 'websites',
          label: 'Website Management',
          icon: <Globe />,
          path: renderUrl('/websites', false),
        },
        {
          id: 'settings',
          label: t(labels.settings),
          icon: <Settings />,
          path: renderPath('/settings'),
        },
      ],
    },
  ];

  const selectedKey = items
    .flatMap(e => e.items)
    .find(({ id, path }) => {
      if (!path) return false;
      const base = path.split('?')[0];
      if (id === 'intelligence-overview' && pathname.endsWith(`/websites/${websiteId}`)) {
        return true;
      }
      return (
        pathname.endsWith(base) ||
        (base.endsWith('/reports') &&
          ['/attribution', '/breakdown', '/retention', '/goals', '/cohorts', '/utm', '/revenue', '/performance', '/errors', '/events', '/compare', '/journeys', '/segments'].some(
            sub => pathname.includes(sub),
          ))
      );
    })?.id;

  return { items, selectedKey, renderPath };
}
