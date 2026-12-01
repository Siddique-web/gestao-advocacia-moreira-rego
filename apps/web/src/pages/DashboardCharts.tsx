import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCompactMZN } from '@adv/shared';
import { CHART_COLORS } from '../components/ui';

export function RevenueChart({ data }: { data: { label: string; receitas: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart data={data} margin={{ top: 18, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="violetFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7b5cff" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#7b5cff" stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="label" axisLine={false} tickLine={false} />
        <YAxis hide />
        <Tooltip content={({ active, payload, label }) => {
          if (!active || !payload?.length) return null;
          return <div className="tip">{formatCompactMZN(Number(payload[0].value))}<small>{label}</small></div>;
        }} />
        <Area type="monotone" dataKey="receitas" name="Receita" stroke="#7b5cff" strokeWidth={3} fill="url(#violetFill)" dot={false} activeDot={{ r: 5, fill: '#2c2742' }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function RingChart({ data, center, caption }: { data: { name: string; value: number }[]; center: string; caption: string }) {
  const slices = data.filter((d) => d.value > 0);
  return (
    <div className="ring">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={slices} dataKey="value" nameKey="name" innerRadius={52} outerRadius={72} paddingAngle={3} stroke="none">
            {slices.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip formatter={(v: number) => v} />
        </PieChart>
      </ResponsiveContainer>
      <div className="ring-center"><strong>{center}</strong><span>{caption}</span></div>
    </div>
  );
}
