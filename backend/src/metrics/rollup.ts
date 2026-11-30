/**
 * Upserts per-day rollups for every point at or after $1. Idempotent: rerunning
 * a day recomputes it from raw points, so late-arriving events are absorbed as
 * long as they land inside the raw retention window.
 */
export const ROLLUP_SQL = `
INSERT INTO metric_daily (project_id, metric_type, key, day, sum, last, min, max, count, aggregation)
SELECT project_id, metric_type, key, ("timestamp" AT TIME ZONE 'UTC')::date,
       SUM(value), (array_agg(value ORDER BY "timestamp" DESC, id DESC))[1], MIN(value), MAX(value), COUNT(*)::int,
       CASE WHEN bool_or(aggregation = 'last') THEN 'last' ELSE 'sum' END
  FROM metric_points
 WHERE "timestamp" >= $1::timestamptz
   AND EXISTS (SELECT 1 FROM projects p WHERE p.id = metric_points.project_id)
 GROUP BY 1, 2, 3, 4
ON CONFLICT (project_id, metric_type, key, day) DO UPDATE
   SET sum = EXCLUDED.sum, last = EXCLUDED.last, min = EXCLUDED.min, max = EXCLUDED.max,
       count = EXCLUDED.count, aggregation = EXCLUDED.aggregation`;
