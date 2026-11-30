import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MetricPoint } from '../entities/metric-point.entity';
import { buildKeyTrend, type Aggregation, type DayRow, type KeyTrend } from './trends';

/**
 * Reads 28 days of per-day rollups for many projects in one query and turns
 * them into sparklines, week-over-week deltas, and anomaly flags.
 */
@Injectable()
export class InsightsService {
  constructor(@InjectRepository(MetricPoint) private readonly points: Repository<MetricPoint>) {}

  async trendsForProjects(projectIds: string[], now = new Date()): Promise<Map<string, KeyTrend[]>> {
    const out = new Map<string, KeyTrend[]>(projectIds.map((id) => [id, []]));
    if (!projectIds.length) return out;
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 27 * 86_400_000);
    // date_trunc works with and without TimescaleDB; one bucket per UTC day.
    const rows = (await this.points.query(
      `SELECT project_id AS "projectId", metric_type AS "metricType", key,
              to_char(date_trunc('day', "timestamp" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
              SUM(value) AS "sum", COUNT(*)::int AS "count",
              (array_agg(value ORDER BY "timestamp" DESC, id DESC))[1] AS "last",
              bool_or(aggregation = 'last') AS "isLast"
         FROM metric_points
        WHERE project_id = ANY($1::uuid[]) AND "timestamp" >= $2 AND "timestamp" <= $3
        GROUP BY 1, 2, 3, 4`,
      [projectIds, from.toISOString(), now.toISOString()],
    )) as Array<{ projectId: string; metricType: string; key: string; date: string; sum: string; count: number; last: string | null; isLast: boolean }>;

    const groups = new Map<string, { projectId: string; metricType: string; key: string; agg: Aggregation; rows: DayRow[] }>();
    for (const r of rows) {
      const id = `${r.projectId}\u0000${r.metricType}\u0000${r.key}`;
      let g = groups.get(id);
      if (!g) {
        g = { projectId: r.projectId, metricType: r.metricType, key: r.key, agg: 'sum', rows: [] };
        groups.set(id, g);
      }
      if (r.isLast) g.agg = 'last';
      g.rows.push({ date: r.date, sum: Number(r.sum), count: r.count, last: r.last === null ? null : Number(r.last) });
    }
    for (const g of groups.values()) {
      out.get(g.projectId)?.push(buildKeyTrend(g.metricType, g.key, g.agg, g.rows, now));
    }
    return out;
  }

  async trendsForProject(projectId: string, now = new Date()): Promise<KeyTrend[]> {
    return (await this.trendsForProjects([projectId], now)).get(projectId) ?? [];
  }
}
