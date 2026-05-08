import os
from pyspark.sql import SparkSession
from pyspark.sql.functions import col, count, avg, max as spark_max, when
from typing import List
import pandas
from app.schemas.pipeline import NodeStats

class SparkLogAnalyzer:
    def __init__(self):
        self.spark = None

    def _get_spark(self):
        if self.spark is None:
            self.spark = SparkSession.builder \
                .appName("DataPipelineLogAnalyzer") \
                .master("local[*]") \
                .getOrCreate()
        return self.spark

    def analyze_logs(self, csv_file_path: str) -> List[NodeStats]:
        spark = self._get_spark()
        df = spark.read.csv(csv_file_path, header=True, inferSchema=True)

        stats_df = df.groupBy("node_id").agg(
            count("*").alias("total_runs"),
            count(when(col("status") == "FAILED", True)).alias("failure_count"),
            avg("duration_ms").alias("avg_duration_ms")
        )

        pandas_df = stats_df.toPandas()
        results = []
        for _, row in pandas_df.iterrows():
            total = int(row["total_runs"]) if not pandas.isna(row["total_runs"]) else 0
            failures = int(row["failure_count"]) if not pandas.isna(row["failure_count"]) else 0
            success_rate = round((total - failures) / total, 4) if total > 0 else 0.0

            stats = NodeStats(
                node_id=str(row["node_id"]),
                failure_count=failures,
                total_runs=total,
                success_rate=success_rate,
                avg_duration_ms=float(row["avg_duration_ms"]) if not pandas.isna(row["avg_duration_ms"]) else 0.0,
            )
            results.append(stats)
        return results

analyzer = SparkLogAnalyzer()
