# ATHAR on Railway — isolated synthetic deployment candidate

This optional Node 24 port runs the same built Worker and existing SQLite-compatible SQL schema through a dedicated on-disk SQLite binding. It requires a new ATHAR-only Railway service with one replica and a dedicated persistent volume. It does not read, copy, share, replace or migrate the existing Sites D1 data or any other project's data. The two demos would have independent visitors, sellers, cookies and databases. No deployment, pricing guarantee, payments or migration of existing users is implied.

## Local test

From this repository root (Node 24; no dependencies):

```sh
node build.mjs
node --test railway/restart.test.mjs
```

This runs the real Node HTTP/SQLite process twice using a synthetic disposable OS temp directory; HTTPS origin behavior is simulated through headers against a loopback listener. No external request or live credentials are used. For manual loopback-only testing, create a new folder with `mktemp -d "${TMPDIR:-/tmp}/athar-railway-test-XXXXXX"` and pass `ATHAR_RUNTIME=local-test ATHAR_LOCAL_DATA_DIR=<absolute folder> PORT=4100 node railway/server.mjs`; use `http://127.0.0.1:4100`. Real browser seller/shopper cookies are deliberately Secure, including on the synthetic fixture.

## Railway setup (only after approved cost and repository change)

1. Select a **new dedicated ATHAR service and volume**, in the authorized workspace; do not add a resource to the existing Sites or ERP infrastructure. Use this repo/commit; set root to the app repository root, not the `railway` subdirectory. Set Dockerfile path `railway/Dockerfile`, readiness URL `/api/health`, readiness timeout 60 seconds and one replica in Railway settings. The optional TOML is a reference for existing Config-as-Code setups, which Railway marks deprecated.
2. Mount a new volume at `/data` and set `ATHAR_VOLUME=/data`. Railway supplies its true `RAILWAY_VOLUME_MOUNT_PATH`, service/environment IDs and `PORT`; do not manually simulate them. An ordinary same-named container directory is not accepted as storage; the runtime also checks the OS mount table. If Railway does not present the expected mount to the service, stop and verify before changing this fence.
3. Enable Railway public networking and copy its generated `<service>.up.railway.app` hostname. Set `ATHAR_PUBLIC_ORIGIN=https://<service>.up.railway.app` exactly, without a trailing slash, and keep `ATHAR_RUNTIME=railway` (container default). The app accepts that host and allows Railway's healthcheck host on GET `/api/health` only. HTTPS terminates at Railway. External deployment was not tested by this local suite.
4. Confirm `/api/health` returns `{"ok":true,"database":"sqlite-volume","demo":true}`, verify the actual deployment SHA and anonymous access, then test seller registration/login and synthetic shopper favorite/requests before and after a controlled restart. Do not report working hosted persistence until verified. Volume-backed deployments can have restart downtime; avoid multiple replicas with this single SQLite volume.
5. To roll back across later schema additions, preserve a verified independent volume backup first. Applied migration checksums are pinned. Older source lacking an already-applied migration will fail closed instead of downgrading data. No automatic copying from Sites or KBT is present.

Official references: [Railway volumes](https://docs.railway.com/volumes) and [healthchecks](https://docs.railway.com/deployments/healthchecks).
