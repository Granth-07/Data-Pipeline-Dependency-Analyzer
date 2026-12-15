"""Render build: python render_build.py
Start: uvicorn app.main:app --app-dir hosted --host 0.0.0.0 --port $PORT
"""
from pathlib import Path
import shutil
import os
import subprocess
import sys

def patch(file, old, new):
    text = file.read_text(encoding="utf-8")
    if old not in text:
        raise ValueError(f"Unexpected source in {file}")
    file.write_text(text.replace(old, new), encoding="utf-8")

def build():
    out = Path("hosted")
    app = out / "app"
    shutil.copytree("backend/app", app, dirs_exist_ok=True, ignore=shutil.ignore_patterns("__pycache__"))
    # Keep the original ranking and SLA calculations. Aggregate CSVs without a JVM on 512 MB instances.
    logs = app / "spark/log_analyzer.py"
    source = logs.read_text(encoding="utf-8")
    source = source[:source.index("from pyspark")] + source[source.index("from app.schemas"):]
    source = source[:source.index("    def _get_spark")] + source[source.index("    def analyze_logs"):]
    source = source[:source.index("        spark = self.")] + """
        from fastapi import HTTPException
        try:
            df = pandas.read_csv(csv_file_path, usecols=["node_id","duration_ms","status"],
                                 dtype={"node_id": str}, keep_default_na=False)
            df["duration_ms"] = pandas.to_numeric(df["duration_ms"])
        except (ValueError, UnicodeError) as exc:
            raise HTTPException(400, "Expected CSV with node_id, status and numeric duration_ms") from exc
        total_events = len(df)
        df["failed"] = df.status.str.upper().eq("FAILED")
        pandas_df = df.groupby("node_id", as_index=False).agg(
            total_runs=("status","size"), failure_count=("failed","sum"),
            avg_duration_ms=("duration_ms","mean"), max_duration_ms=("duration_ms","max"))
""" + source[source.index("        stats: List"):]
    logs.write_text(source, encoding="utf-8")
    with (app / "main.py").open("a", encoding="utf-8") as server:
        server.write("""
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pathlib import Path
site = Path(__file__).resolve().parents[1] / "site"

@app.middleware("http")
async def upload_limit(request, call_next):
    if request.method == "POST":
        size = request.headers.get("content-length", "")
        if not size.isdigit() or int(size) > 5 * 1024 * 1024:
            return JSONResponse({"detail":"Upload a file smaller than 5 MB."}, status_code=413)
    return await call_next(request)

@app.get("/visualizer", include_in_schema=False)
@app.get("/stats", include_in_schema=False)
def frontend():
    return FileResponse(site / "index.html")

app.mount("/", StaticFiles(directory=site, html=True), name="site")
""")
    ui = out / "frontend"
    shutil.copytree("frontend", ui, dirs_exist_ok=True, ignore=shutil.ignore_patterns("node_modules","dist",".env*"))
    client = ui / "src/api/client.ts"
    before, after = client.read_text(encoding="utf-8").split("analyzeLogs:", 1)
    client.write_text(before+"analyzeLogs:"+after.replace("return data;", "return data.stats;"), encoding="utf-8")
    patch(ui / "src/pages/UploadPage.tsx", "</form>", """</form>
          <div className="text-center text-xs my-4 text-slate-400">
            Public demo · Use non-sensitive files under 5 MB · Temporary storage
            <div className="mt-2 text-violet-300 underline">
              <a download href="/sample_pipeline.json">Sample pipeline</a> · <a download href="/sample_logs.csv">Sample logs</a>
            </div>
          </div>""")
    npm = shutil.which("npm")
    subprocess.run([npm, "ci", "--no-audit", "--no-fund"], cwd=ui, check=True)
    subprocess.run([npm, "run", "build"], cwd=ui, env=dict(os.environ,VITE_API_BASE_URL="/api"), check=True)
    shutil.copytree(ui / "dist", out / "site", dirs_exist_ok=True)
    for sample in ["sample_pipeline.json", "sample_logs.csv"]:
        shutil.copy(sample, out / "site")

if __name__ == "__main__":
    subprocess.run([sys.executable, "-m", "pip", "install", "fastapi", "uvicorn", "networkx==3.2.1",
                    "pydantic>=2,<3", "sqlalchemy>=2,<3", "pyyaml", "python-multipart", "pandas==2.2.3"], check=True)
    build()
