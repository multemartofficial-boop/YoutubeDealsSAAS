import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { PanelCard } from './ui/DesignSystem';

const PIE_COLORS = ['#36A86C', '#A5E52D', '#DC5C5C'];

export function AdminAnalyticsCharts({
  planDistribution,
  aiByFeature,
  metrics,
}: {
  planDistribution: { name: string; subscribers: number; activeCount: number; trialCount: number; mrrBdt: number }[];
  aiByFeature: { feature: string; calls: number; tokens: number; successes: number }[];
  metrics: {
    activeSubscribers: number;
    trialUsers: number;
    cancelledSubscriptions: number;
    completedTransactions: number;
    pendingTransactions: number;
    failedTransactions: number;
  };
}) {
  const subMix = [
    { name: 'Active', value: metrics.activeSubscribers },
    { name: 'Trialing', value: metrics.trialUsers },
    { name: 'Cancelled', value: metrics.cancelledSubscriptions },
  ].filter((d) => d.value > 0);

  const txMix = [
    { name: 'Completed', count: metrics.completedTransactions },
    { name: 'Pending', count: metrics.pendingTransactions },
    { name: 'Failed', count: metrics.failedTransactions },
  ];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <PanelCard className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#12241E]">Subscribers by Plan</h3>
          <span className="text-[11px] text-[#69756F]">Active vs Total Assigned</span>
        </div>
        <div className="h-56">
          {planDistribution.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#69756F]">No subscription plans found.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#69756F' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#69756F' }} />
                <Tooltip />
                <Bar dataKey="subscribers" name="Total Users" fill="#A5E52D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="activeCount" name="Paid Active" fill="#06382D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </PanelCard>

      <PanelCard className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#12241E]">Subscription Status Mix</h3>
          <span className="text-[11px] text-[#69756F]">Active, Trialing & Cancelled</span>
        </div>
        <div className="h-56">
          {subMix.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#69756F]">No workspace subscriptions yet.</div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={subMix} dataKey="value" nameKey="name" innerRadius={48} outerRadius={80} paddingAngle={3}>
                  {subMix.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </PanelCard>

      <PanelCard className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#12241E]">AI Requests by Feature</h3>
          <span className="text-[11px] text-[#69756F]">Calls & Successful Executions</span>
        </div>
        <div className="h-56">
          {aiByFeature.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-[#69756F]">
              No AI usage telemetry logged yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={aiByFeature}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
                <XAxis dataKey="feature" tick={{ fontSize: 11, fill: '#69756F' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#69756F' }} />
                <Tooltip />
                <Bar dataKey="calls" name="Total Calls" fill="#06382D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="successes" name="Succeeded" fill="#36A86C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </PanelCard>

      <PanelCard className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#12241E]">UddoktaPay Payment Outcomes</h3>
          <span className="text-[11px] text-[#69756F]">Transaction verification ledger</span>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={txMix}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4EAE5" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#69756F' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#69756F' }} />
              <Tooltip />
              <Bar dataKey="count" name="Transactions" fill="#06382D" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </PanelCard>
    </div>
  );
}
