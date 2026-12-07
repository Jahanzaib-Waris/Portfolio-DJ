#!/usr/bin/env python3
"""Back up the live database rows and uploaded files to a private folder outside the repo.

    python3 scripts/backup.py [folder]      # default ~/portfolio-dj-backups

Needs `supabase login` and `supabase link` (see CLAUDE.md). Read-only on the project.
Not included: auth users, and the schema (that is supabase/*.sql). The output holds
personal data (leads, enquiries): keep it off shared or public folders.
"""
import json, os, pathlib, subprocess, sys, time, urllib.parse, urllib.request

REPO = pathlib.Path(__file__).resolve().parent.parent
REF = "fbeegpzrbocqgyxeqqtc"


def query(sql):
    run = subprocess.run(["supabase", "db", "query", "--linked", sql], cwd=REPO, capture_output=True, text=True)
    out = run.stdout
    data = json.loads(out[out.index("{"):]) if "{" in out else {}
    if run.returncode or "rows" not in data:
        sys.exit(f"Query failed: {sql}\n{(run.stderr or out)[-400:]}")
    return data["rows"]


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

    for row in query("select tablename from pg_tables where schemaname = 'public' order by 1"):
        table = row["tablename"]
        rows = query(f'select * from public."{table}"')
        count = query(f'select count(*)::int as n from public."{table}"')[0]["n"]
        if len(rows) < count:
            sys.exit(f"{table}: got {len(rows)} of {count} rows. Backup is incomplete.")
        (out / f"{table}.json").write_text(json.dumps(rows, indent=1))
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


if __name__ == "__main__":
    main()
