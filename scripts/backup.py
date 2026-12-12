#!/usr/bin/env python3
"""Back up the live database rows and uploaded files to a private folder outside the repo.

    python3 scripts/backup.py [folder]      # default ~/portfolio-dj-backups

Needs `supabase login` and `supabase link` (see CLAUDE.md). Read-only on the project.
Afterwards it re-reads every saved file, then deletes timestamped backups beyond the newest KEEP
(8). Named folders (for example `...-before-security`) are never deleted.
Not included: auth users, and the schema (that is supabase/*.sql). The output holds
personal data (leads, enquiries): keep it off shared or public folders.
"""
import json, os, pathlib, re, shutil, subprocess, sys, time, urllib.parse, urllib.request

REPO = pathlib.Path(__file__).resolve().parent.parent
REF = "fbeegpzrbocqgyxeqqtc"
KEEP = 8


def query(sql):
    run = subprocess.run(["supabase", "db", "query", "--linked", "--output-format", "json", sql],
                         cwd=REPO, capture_output=True, text=True)
    out = run.stdout
    start = min((i for i in (out.find("["), out.find("{")) if i >= 0), default=-1)
    try:
        data = json.loads(out[start:]) if start >= 0 else None
    except ValueError:
        data = None
    rows = data.get("rows") if isinstance(data, dict) else data  # list, or {"rows": [...]} in agent sessions
    if run.returncode or not isinstance(rows, list):
        sys.exit(f"Query failed: {sql}\n{(out or run.stderr)[-400:]}")
    return rows


def main():
    base = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "~/portfolio-dj-backups").expanduser().resolve()
    if base == REPO or REPO in base.parents:
        sys.exit("Refusing to write inside the repository: it is public.")
    linked = (REPO / "supabase/.temp/project-ref")
    if not linked.exists() or linked.read_text().strip() != REF:
        sys.exit(f"The CLI is not linked to project {REF}.")
    os.umask(0o077)
    out = base / time.strftime("%Y-%m-%d-%H%M%S")
    (out / "files").mkdir(parents=True)

    counts = {}
    for row in query("select tablename from pg_tables where schemaname = 'public' order by 1"):
        table = row["tablename"]
        rows = query(f'select * from public."{table}"')
        count = query(f'select count(*)::int as n from public."{table}"')[0]["n"]
        if len(rows) < count:
            sys.exit(f"{table}: got {len(rows)} of {count} rows. Backup is incomplete.")
        (out / f"{table}.json").write_text(json.dumps(rows, indent=1))
        counts[table] = len(rows)
        print(f"{table}: {len(rows)} rows")

    names = [r["name"] for r in query("select name from storage.objects where bucket_id = 'media' order by 1")]
    for name in names:
        target = (out / "files" / name).resolve()
        if out not in target.parents:
            sys.exit(f"Unsafe file name in storage: {name!r}")
        target.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://{REF}.supabase.co/storage/v1/object/public/media/{urllib.parse.quote(name)}"
        with urllib.request.urlopen(url, timeout=60) as res:
            target.write_bytes(res.read())
    print(f"files: {len(names)}\nSaved to {out}")

    # Restore check: every table file reads back with the row count that was saved.
    for table, n in counts.items():
        if len(json.loads((out / f"{table}.json").read_text())) != n:
            sys.exit(f"{table}: saved file does not match. Keeping all backups.")
    if sum(1 for f in (out / "files").rglob("*") if f.is_file()) != len(names):
        sys.exit("Saved files do not match storage. Keeping all backups.")
    print("Verified: all files read back")

    old = sorted(d for d in base.iterdir() if d.is_dir() and re.fullmatch(r"\d{4}-\d{2}-\d{2}-\d{6}", d.name))
    for d in old[:-KEEP]:
        shutil.rmtree(d)
        print(f"Removed old backup {d.name}")


if __name__ == "__main__":
    main()
