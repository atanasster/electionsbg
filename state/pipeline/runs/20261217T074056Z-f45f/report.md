# Pipeline ingest run — 20261217T074056Z-f45f
Started 2026-12-17T07:41:01.764Z · ended 2026-12-17T09:53:05.216Z · git a453f28f11 → cb34ed88d5

## Verdict
**CLEAN** (exit 0) — 8 unit(s): 8 ok · 0 partial · 0 failed · 0 blocked · 0 needs operator · 0 skipped

**Performance regression:** 3 step(s) ran 4× or more over their median:
- eop_dossier › ingest_eop_dossier: 1h 30m 53s vs median 5m 20s (17×)
- eop_dossier › db:load:tender-dossier:pg: 31m 47s vs median 2m 11s (15×)
- post:myarea-alerts › myarea:alerts: 3m 08s vs median 31s (6×)
Several unrelated steps regressed together — suspect the machine, not the loaders: check the Docker VM disk/memory (`docker stats`, `docker system df`), local Postgres crash-resets (`docker logs electionsbg-pg | grep 'exit code'`) and whether pgdata is on the external drive.

## Failures
_(none)_

## Needs operator
_(none)_

## Needs agent
_(none)_

## What ran
### eop_dossier — ok · marker stamped
Sources: `eop_procurement`
Summary: 4 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 1 | ingest_eop_dossier | ok | 1h 30m 53s |  |
| 2 | db:load:tender-dossier:pg | ok | 31m 47s |  |
| 3 | db:load:subcontractors:pg | ok | 50s |  |
| 4 | dossier:gates | ok | 2m 01s |  |

### update-administration — ok · marker stamped
Sources: `iisda_services`
Summary: 9 step(s) ok

| # | step | status | time | note |
|---|---|---|---|---|
| 5 | admin:fetch_egov | ok | 3s |  |
| 6 | admin:fetch_digital_skills | ok | 2s |  |
| 7 | admin:fetch_services | ok | 1m 09s |  |
| 8 | admin:parse_service_quality | ok | 4s |  |
| 9 | admin:build-context | ok | 3s |  |
| 10 | db:load:admin-services:pg | ok | 3s |  |
| 11 | admin:eforms | ok | 2s |  |
| 12 | admin:eforms › via BG proxy | ok | 23s |  |
| 13 | db:load:admin-service-requests:pg | ok | 3s |  |
Warning (admin:eforms): failed direct (unknown: Error: POST listDatasets → 403 Forbidden); succeeded via BG proxy mac:8118
Files changed: `data/administration/context.json`, `data/administration/digital_skills.json`, `data/administration/egov.json`, `data/administration/service_quality.json`, `data/administration/services_catalog.json`, `data/administration/services_overview.json`

### post:myarea-alerts — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 14 | myarea:alerts | ok | 3m 08s |  |

### post:data-map — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 15 | data:map | ok | 28s |  |
Files changed: `data/data_map.json`

### post:governance-hub-stats — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 16 | db:gen-governance-hub-stats | ok | 2s |  |
Files changed: `data/governance/hub_stats.json`

### post:home — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 17 | db:gen-home-hub-stats | ok | 1s |  |
| 18 | db:gen-home-flyover | ok | 25s |  |
| 19 | db:gen-home-price-events | ok | 25s |  |
| 20 | db:gen-home-feed | ok | 1s |  |
| 21 | home:health | ok | 541ms |  |

### post:check-generated — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 22 | db:check-generated | ok | 2s |  |

### post:check-cloud — ok

| # | step | status | time | note |
|---|---|---|---|---|
| 23 | db:check-cloud | ok | 3s |  |

## Findings
- unrouted watcher sources: tender_document_route
- db:check-generated exited 1: it found something — read logs/pipeline/20261217T074056Z-f45f/022-db_check-generated.log

## Timings vs median
Sum of step durations: 2h 12m 00s over 23 step(s).
- slower than usual: eop_dossier › ingest_eop_dossier 1h 30m 53s vs median 5m 20s
- slower than usual: eop_dossier › db:load:tender-dossier:pg 31m 47s vs median 2m 11s
- slower than usual: eop_dossier › db:load:subcontractors:pg 50s vs median 8s
- slower than usual: update-administration › admin:eforms › via BG proxy 23s vs median 14s
- slower than usual: post:myarea-alerts › myarea:alerts 3m 08s vs median 31s
- slower than usual: post:data-map › data:map 28s vs median 7s
- slower than usual: post:home › db:gen-home-flyover 25s vs median 12s
- slower than usual: post:home › db:gen-home-price-events 25s vs median 17s

## Publish decision
**GO**

## Next commands
```bash
pnpm run pipeline:publish
pnpm run pipeline:report --session 20261217T074056Z-f45f
```
