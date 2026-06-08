import os
from typing import List, Dict, Any

import pandas
from pyspark.sql import SparkSession
from pyspark.sql.functions import col, count, avg, max as spark_max, min as spark_min, stddev, when

from app.schemas.pipeline import EnrichedNodeStats, SparkAnalyticsResponse


class SparkLogAnalyzer:

    def __init__(self):
        self.spark = None

    def _get_spark(self) -> SparkSession:
        if self.spark is None:
            self.spark = (
                SparkSession.builder
                .appName("DataPipelineLogAnalyzer")
                .master("local[*]")
                .config("spark.ui.enabled", "false")
                .getOrCreate()
            )
            self.spark.sparkContext.setLogLevel("ERROR")
        return self.spark

    def analyze_logs(
        self,
        csv_file_path: str,
        node_meta: Dict[str, Dict] = None,
    ) -> SparkAnalyticsResponse:
        """
        Analyze pipeline execution logs from a CSV file.
        CSV columns: timestamp, pipeline_id, node_id, status, duration_ms
        status values: SUCCESS | FAILED (uppercase)
        """
        spark = self._get_spark()
        df = spark.read.csv(csv_file_path, header=True, inferSchema=True)

        total_events = df.count()

        # ── Per-node aggregations ──────────────────────────────────────────
        stats_df = df.groupBy("node_id").agg(
            count("*").alias("total_runs"),
            count(when(col("status") == "FAILED", True)).alias("failure_count"),
            avg("duration_ms").alias("avg_duration_ms"),
            spark_max("duration_ms").alias("max_duration_ms"),
            avg(when(col("status") == "FAILED", col("duration_ms"))).alias("avg_failed_duration"),
        )

        pandas_df = stats_df.toPandas()
        stats: List[EnrichedNodeStats] = []

        # Compute runtime spike threshold per node (avg + 1.5 * stddev approximated via max)
        for _, row in pandas_df.iterrows():
            total = int(row["total_runs"]) if not pandas.isna(row["total_runs"]) else 0
            failures = int(row["failure_count"]) if not pandas.isna(row["failure_count"]) else 0
            success_rate = round((total - failures) / total, 4) if total > 0 else 0.0
            avg_ms = float(row["avg_duration_ms"]) if not pandas.isna(row["avg_duration_ms"]) else 0.0
            max_ms = float(row["max_duration_ms"]) if not pandas.isna(row["max_duration_ms"]) else 0.0

            # SLA breach: consider runs > 2× average as breaching
            spike_threshold = avg_ms * 2.0
            sla_breach_pct = round(max_ms / spike_threshold, 4) if spike_threshold > 0 else 0.0
            sla_breach_pct = min(sla_breach_pct, 1.0)  # cap at 100%

            # Spike count: approximate using max vs threshold
            runtime_spike_count = 1 if max_ms > spike_threshold else 0

            node_id = str(row["node_id"])
            meta = (node_meta or {}).get(node_id, {})

            stats.append(EnrichedNodeStats(
                node_id=node_id,
                failure_count=failures,
                total_runs=total,
                success_rate=success_rate,
                avg_duration_ms=round(avg_ms, 2),
                sla_breach_pct=sla_breach_pct,
                runtime_spike_count=runtime_spike_count,
                layer=meta.get("layer"),
                owner=meta.get("owner"),
                team=meta.get("team"),
            ))

        # ── Rankings ───────────────────────────────────────────────────────
        top_unstable = [
            s.node_id for s in sorted(stats, key=lambda x: x.failure_count, reverse=True)[:5]
            if s.failure_count > 0
        ]

        # ── Per-layer aggregation ──────────────────────────────────────────
        per_layer: Dict[str, Any] = {}
        for s in stats:
            layer_key = s.layer or "unknown"
            if layer_key not in per_layer:
                per_layer[layer_key] = {"node_count": 0, "total_failures": 0, "total_runs": 0}
            per_layer[layer_key]["node_count"] += 1
            per_layer[layer_key]["total_failures"] += s.failure_count
            per_layer[layer_key]["total_runs"] += s.total_runs
        for layer_key in per_layer:
            runs = per_layer[layer_key]["total_runs"]
            fails = per_layer[layer_key]["total_failures"]
            per_layer[layer_key]["failure_rate"] = round(fails / runs, 4) if runs > 0 else 0.0

        # ── Overall failure rate ───────────────────────────────────────────
        total_failures = sum(s.failure_count for s in stats)
        overall_failure_rate = round(total_failures / total_events, 4) if total_events > 0 else 0.0

        return SparkAnalyticsResponse(
            stats=stats,
            top_unstable_nodes=top_unstable,
            per_layer_stats=per_layer,
            total_events=total_events,
            overall_failure_rate=overall_failure_rate,
        )


analyzer = SparkLogAnalyzer()
