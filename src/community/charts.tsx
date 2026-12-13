// הגרפים של ההשוואה לקהילה (Recharts). הצבעים נקראים מ-tokens.css עם getComputedStyle,
// בלי גרדיאנטים (החלטות 18, 21, 22). לכל גרף יש טבלה חלופית ב-CommunityPanel.
import { useMemo } from 'react';
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ResponsiveContainer, Scatter, ScatterChart,
  Tooltip, XAxis, YAxis, ZAxis,
} from 'recharts';
import type { GroupId } from '../engine/families';
import type { FamilyShare, ScatterPoint } from './stats';
import { COMMUNITY_TEXTS as T } from './texts';

const TOKENS = ['--ink', '--ink-2', '--ink-3', '--paper', '--paper-3', '--rule', '--signal', '--g-math', '--g-bool', '--g-struct', '--g-break', '--font-mono'] as const;
type Token = (typeof TOKENS)[number];

/** ערכי הטוקנים מה-CSS. אם אין (למשל בבדיקות) — currentColor, ולא צבע קשיח. */
export function useTokens(): Record<Token, string> {
  return useMemo(() => {
    const style = typeof window === 'undefined' ? null : getComputedStyle(document.documentElement);
    const out = {} as Record<Token, string>;
    for (const t of TOKENS) out[t] = style?.getPropertyValue(t).trim() || (t === '--font-mono' ? 'monospace' : 'currentColor');
    return out;
  }, []);
}

const GROUP_TOKEN: Readonly<Record<GroupId, Token>> = {
  math: '--g-math',
  bool: '--g-bool',
  struct: '--g-struct',
  break: '--g-break',
};

/** גודל התחלתי, כדי שהגרף לא יתחיל מאפס לפני המדידה. */
const INITIAL = { width: 640, height: 320 };

export function BreadthOriginalityChart({ points, you }: { points: readonly ScatterPoint[]; you: { x: number; y: number } }) {
  const c = useTokens();
  const tick = { fill: c['--ink-2'], fontFamily: c['--font-mono'], fontSize: 12 };
  return (
    <ResponsiveContainer width="100%" height={320} initialDimension={INITIAL}>
      <ScatterChart margin={{ top: 16, right: 16, bottom: 32, left: 8 }}>
        <CartesianGrid stroke={c['--rule']} strokeDasharray="2 4" />
        <XAxis
          type="number"
          dataKey="x"
          name={T.axisBreadth}
          domain={[-0.5, 3.5]}
          ticks={[0, 1, 2, 3]}
          tick={tick}
          stroke={c['--ink-3']}
          label={{ value: T.axisBreadth, position: 'insideBottom', offset: -18, fill: c['--ink-2'], fontSize: 12 }}
        />
        <YAxis
          type="number"
          dataKey="y"
          name={T.axisOriginality}
          domain={[0, 100]}
          tick={tick}
          stroke={c['--ink-3']}
          label={{ value: T.axisOriginality, angle: -90, position: 'insideLeft', fill: c['--ink-2'], fontSize: 12 }}
        />
        <ZAxis type="number" dataKey="n" range={[40, 420]} name={T.colCount} />
        <Tooltip
          cursor={{ stroke: c['--ink-3'], strokeDasharray: '2 4' }}
          contentStyle={{ background: c['--paper'], border: `1px solid ${c['--ink']}`, borderRadius: 2, fontFamily: c['--font-mono'], fontSize: 12 }}
        />
        <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 13, color: c['--ink-2'] }} />
        <Scatter
          name={T.community}
          data={points as ScatterPoint[]}
          fill={c['--ink-3']}
          fillOpacity={0.45}
          stroke={c['--paper']}
          strokeWidth={2}
          isAnimationActive={false}
        />
        <Scatter
          name={T.you}
          data={[{ ...you, n: 1 }]}
          fill={c['--signal']}
          stroke={c['--ink']}
          strokeWidth={2}
          shape="diamond"
          isAnimationActive={false}
        />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

export function FamiliesChart({ rows }: { rows: readonly FamilyShare[] }) {
  const c = useTokens();
  const data = rows.map((r) => ({ ...r, pct: Math.round(r.share * 100) }));
  const tick = { fill: c['--ink'], fontSize: 13 };
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, rows.length * 34)} initialDimension={INITIAL}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, bottom: 4, left: 36 }} barCategoryGap={6}>
        <CartesianGrid stroke={c['--rule']} strokeDasharray="2 4" horizontal={false} />
        <XAxis type="number" domain={[0, 100]} reversed unit="%" tick={{ ...tick, fill: c['--ink-2'], fontFamily: c['--font-mono'], fontSize: 12 }} stroke={c['--ink-3']} />
        <YAxis type="category" dataKey="name" orientation="right" width={130} tick={tick} stroke={c['--ink-3']} />
        <Tooltip
          cursor={{ fill: c['--paper-3'], fillOpacity: 0.4 }}
          formatter={(value) => [`${value}%`, T.colShare]}
          contentStyle={{ background: c['--paper'], border: `1px solid ${c['--ink']}`, borderRadius: 2, fontSize: 12 }}
        />
        <Bar dataKey="pct" isAnimationActive={false} radius={[4, 0, 0, 4]}>
          {data.map((r) => (
            <Cell
              key={r.id}
              fill={r.mine ? c[GROUP_TOKEN[r.group]] : c['--paper-3']}
              stroke={c[GROUP_TOKEN[r.group]]}
              strokeWidth={r.mine ? 0 : 1}
            />
          ))}
          <LabelList dataKey="pct" position="left" formatter={(v: unknown) => `${v}%`} fill={c['--ink-2']} fontSize={12} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
