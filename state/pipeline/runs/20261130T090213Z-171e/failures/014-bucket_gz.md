# Repair packet — bucket › bucket:gz
Session `20261130T090213Z-171e`. Read top to bottom; everything needed to reproduce and fix this failure is here.

## 1. What failed
- Unit: `bucket`
- Step: `bucket:gz` (phase publish)
- Command: `pnpm run bucket:gz`
- Result: error, exit 1, after 3m 09s
- Class: `unknown` (retryable: no)

## 2. Reproduce
```bash
pnpm run bucket:gz
```

## 3. Evidence
First error line: `uploaded 840/850 gzipped, 10 failed.`
Log `logs/pipeline/20261130T090213Z-171e/014-bucket_gz.log` — showing lines 4179–4258 of 4258; the first error line is line 4255.
```
 4179  09:06:10.920 ! / [0 files][    0.0 B/  9.7 KiB]                                                
 4180  09:06:10.920 ! Copying file://data/2026_10_25_pvr/tur2/sections/S25.json [Content-Type=application/json]...
 4181  09:06:11.010 ! / [0 files][    0.0 B/ 16.0 KiB]                                                
 4182  09:06:11.010 ! / [1 files][ 12.2 KiB/ 12.2 KiB]                                                
 4183  09:06:11.011 ! -
 4184  09:06:11.011 ! Operation completed over 1 objects/12.2 KiB.                                     
 4185  09:06:11.017 ! / [1 files][ 10.3 KiB/ 10.3 KiB]                                                
 4186  09:06:11.018 ! -
 4187  09:06:11.018 ! Operation completed over 1 objects/10.3 KiB.                                     
 4188  09:06:11.135 ! / [1 files][ 14.4 KiB/ 14.4 KiB]                                                
 4189  09:06:11.136 ! -
 4190  09:06:11.136 ! Operation completed over 1 objects/14.4 KiB.                                     
 4191  09:06:11.218 ! Copying file://data/2026_10_25_pvr/tur2/sections/SFO.json [Content-Type=application/json]...
 4192  09:06:11.242 ! / [0 files][    0.0 B/ 17.0 KiB]                                                
 4193  09:06:11.244 ! / [1 files][ 16.0 KiB/ 16.0 KiB]                                                
 4194  09:06:11.244 ! Operation completed over 1 objects/16.0 KiB.                                     
 4195  09:06:11.247     ...825/850
 4196  09:06:11.280 ! Copying file://data/2026_10_25_pvr/tur2/sections/SHU.json [Content-Type=application/json]...
 4197  09:06:11.403 ! / [0 files][    0.0 B/ 13.0 KiB]                                                
 4198  09:06:11.403 ! / [1 files][  9.2 KiB/  9.2 KiB]                                                
 4199  09:06:11.405 ! -
 4200  09:06:11.405 ! Operation completed over 1 objects/9.2 KiB.                                      
 4201  09:06:11.620 ! / [1 files][ 15.8 KiB/ 15.8 KiB]                                                
 4202  09:06:11.621 ! -
 4203  09:06:11.621 ! Operation completed over 1 objects/15.8 KiB.                                     
 4204  09:06:11.622 ! / [1 files][ 20.6 KiB/ 20.6 KiB]                                                
 4205  09:06:11.624 ! -
 4206  09:06:11.624 ! Operation completed over 1 objects/20.6 KiB.                                     
 4207  09:06:11.721 ! Copying file://data/2026_10_25_pvr/tur2/sections/SML.json [Content-Type=application/json]...
 4208  09:06:11.738 ! / [0 files][    0.0 B/ 11.3 KiB]                                                
 4209  09:06:11.739 ! / [1 files][  9.7 KiB/  9.7 KiB]                                                
 4210  09:06:11.741 ! -
 4211  09:06:11.741 ! Operation completed over 1 objects/9.7 KiB.                                      
 4212  09:06:11.882 ! Copying file://data/2026_10_25_pvr/tur2/sections/SLV.json [Content-Type=application/json]...
 4213  09:06:12.091 ! / [0 files][    0.0 B/ 11.3 KiB]                                                
 4214  09:06:12.091 ! / [1 files][ 17.0 KiB/ 17.0 KiB]                                                
 4215  09:06:12.092 ! -
 4216  09:06:12.092 ! Operation completed over 1 objects/17.0 KiB.                                     
 4217  09:06:12.123 ! / [1 files][ 13.0 KiB/ 13.0 KiB]                                                
 4218  09:06:12.125 ! -
 4219  09:06:12.125 ! Operation completed over 1 objects/13.0 KiB.                                     
 4220  09:06:12.373 ! Copying file://data/2026_10_25_pvr/tur2/sections/VRC.json [Content-Type=application/json]...
 4221  09:06:12.542 ! / [0 files][    0.0 B/ 12.6 KiB]                                                
 4222  09:06:12.542 ! Copying file://data/2026_10_25_pvr/tur2/sections/SZR.json [Content-Type=application/json]...
 4223  09:06:12.549 ! Copying file://data/2026_10_25_pvr/tur2/sections/TGV.json [Content-Type=application/json]...
 4224  09:06:12.551 ! / [1 files][ 11.3 KiB/ 11.3 KiB]                                                
 4225  09:06:12.551 ! -
 4226  09:06:12.551 ! Operation completed over 1 objects/11.3 KiB.                                     
 4227  09:06:12.555 ! / [0 files][    0.0 B/ 19.5 KiB]                                                
 4228  09:06:12.655 ! / [0 files][    0.0 B/ 11.4 KiB]                                                
 4229  09:06:12.655 ! Copying file://data/2026_10_25_pvr/tur2/sections/VAR.json [Content-Type=application/json]...
 4230  09:06:12.731 ! / [0 files][    0.0 B/ 24.0 KiB]                                                
 4231  09:06:12.731 ! / [1 files][ 11.3 KiB/ 11.3 KiB]                                                
 4232  09:06:12.732 ! -
 4233  09:06:12.732 ! Operation completed over 1 objects/11.3 KiB.                                     
 4234  09:06:12.760 ! Copying file://data/2026_10_25_pvr/tur2/sections/VID.json [Content-Type=application/json]...
 4235  09:06:13.016 ! / [0 files][    0.0 B/ 10.2 KiB]                                                
 4236  09:06:13.018 ! / [1 files][ 24.0 KiB/ 24.0 KiB]                                                
 4237  09:06:13.018 ! Operation completed over 1 objects/24.0 KiB.                                     
 4238  09:06:13.137 ! Copying file://data/2026_10_25_pvr/tur2/sections/VTR.json [Content-Type=application/json]...
 4239  09:06:13.196 ! / [0 files][    0.0 B/ 16.3 KiB]                                                
 4240  09:06:13.196 ! / [1 files][ 12.6 KiB/ 12.6 KiB]                                                
 4241  09:06:13.197 ! -
 4242  09:06:13.197 ! Operation completed over 1 objects/12.6 KiB.                                     
 4243  09:06:13.378 ! / [1 files][ 11.4 KiB/ 11.4 KiB]                                                
 4244  09:06:13.379 ! -
 4245  09:06:13.379 ! Operation completed over 1 objects/11.4 KiB.                                     
 4246  09:06:13.447 ! / [1 files][ 19.5 KiB/ 19.5 KiB]                                                
 4247  09:06:13.448 ! -
 4248  09:06:13.448 ! Operation completed over 1 objects/19.5 KiB.                                     
 4249  09:06:13.574 ! / [1 files][ 10.2 KiB/ 10.2 KiB]                                                
 4250  09:06:13.575 ! -
 4251  09:06:13.575 ! Operation completed over 1 objects/10.2 KiB.                                     
 4252  09:06:13.995 ! / [1 files][ 16.3 KiB/ 16.3 KiB]                                                
 4253  09:06:13.996 ! -
 4254  09:06:13.996 ! Operation completed over 1 objects/16.3 KiB.                                     
 4255  09:06:14.084   uploaded 840/850 gzipped, 10 failed.
 4256  09:06:14.094 ! [ELIFECYCLE] Command failed with exit code 1.
 4257  
 4258  # ended    2026-11-30T09:06:14.098Z · error · exit 1 · 189458 ms
```

## 4. Expected vs observed
_(no gate on this unit; the step's expectation is exit 0)_

## 5. Where the code is
- Entry: `scripts/bucket_gzip.ts`
- Local imports: `scripts/bucket_sync_paths.ts`, `scripts/db/lib/bucket.ts`, `scripts/lib/electionFolders.ts`
- Tests: `scripts/bucket_gzip.test.ts`, `scripts/bucket_sync_paths.test.ts`, `scripts/lib/electionFolders.test.ts`

## 6. What changed
Recent commits touching that code:
```
d9207beb9f 2026-11-28 docs: remove completed and stale plans and research notes; strip links to them
85166dca7f 2026-11-23 vaccines T1: watchers for НЗИС/СЕСПА/НЦЗПБ/Eurostat + append-only snapshot writer + update-vaccines handler
f35dcad587 2026-11-22 comdos step 2: decision parser + committed data/comdos corpus (no recruiter names), excluded from bucket sync
a21d9caaee 2026-11-05 news: remove the frozen news project, now in its own repo
1592a49200 2026-10-31 chore: move from npm to pnpm 12.16.1
```
This step's last outcomes in earlier sessions:
- 2026-11-28T12:04 ok 3m 57s (20261128T120031Z-b5af)
- 2026-11-29T07:35 ok 2m 42s (20261129T073150Z-4602)
- 2026-11-29T08:48 ok 2m 47s (20261129T084508Z-9e87)
- 2026-11-29T11:05 ok 5m 03s (20261129T110023Z-a3e9)
- 2026-11-30T07:40 ok 2m 32s (20261130T073804Z-1513)

## 7. Guidance
- Classifier hint (unknown): Exit 1 with no recognisable error — read the full log.

## 8. State left behind
- state/upload/pending.json is left on disk — the publish is NOT complete.
- Steps after bucket:gz in this publish were not run.

## 9. Done means
- `pnpm run bucket:gz` exits 0.
- Then: `pnpm run pipeline:publish --yes --start-at "bucket:gz"` finishes with exit 0 and clears the manifest.
