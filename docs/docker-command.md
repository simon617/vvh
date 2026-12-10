# Docker Commands — VVH

> Stack: Next.js 16 (`output: "standalone"`) · Prisma + SQLite · Docker Compose.
> The default `docker-compose.yml` builds the image from `Dockerfile`, maps port
> `3000:3000`, and bind-mounts host `prisma/data/` and `uploads/` directories.
> `docker-compose.prod.yml` runs the GHCR image, binds `127.0.0.1:3000`, uses
> the named database volume `vvh_sqlite-data`, and bind-mounts `uploads/`.
> On first boot only, `docker-entrypoint.sh` creates the database schema and
> seeds baseline content if `/app/prisma/data/vvh.db` does not exist. Startup
> enables SQLite WAL mode for both new and existing databases without reseeding
> existing files. The runtime image has no npm/npx/corepack; startup uses the
> local Prisma and tsx binaries.

---

## 0. Before you start (Docker Desktop must be running)

```powershell
# Engine reachable? (prints e.g. 28.4.0) — if this errors, start Docker Desktop first.
docker version --format "{{.Server.version}}"
docker compose version
```

- Docker Desktop is a **GUI app**: launch it from the Start menu/tray and wait
  until the tray shows "Engine started". The CLI alone is not enough.
- Make sure port **3000** is free (a local `npm run dev` uses it):
  ```powershell
  netstat -ano | findstr :3000
  ```

---

## 1. First-time start

```powershell
cd c:\myProject\vvh

# 1) Create .env and set a unique JWT_SECRET
Copy-Item .env.example .env
#    edit .env and set JWT_SECRET before starting the app

# 2) Validate the compose file (should exit 0, list service "app")
docker compose config --quiet
docker compose config --services

# 3) Build the image (first build downloads base images and installs dependencies)
# NEXT_PUBLIC_SITE_URL is compiled into the Next.js build; change this arg if needed.
docker compose build --build-arg NEXT_PUBLIC_SITE_URL=https://www.visionvalues.com.hk

# 4) Start detached (restart policy: unless-stopped)
docker compose up -d

# 5) Check it is healthy
docker compose ps
docker compose logs --tail=50 app

# 6) Verify from the host
curl.exe -i http://localhost:3000/api/health
curl.exe -I http://localhost:3000/en/
curl.exe -I http://localhost:3000/en/admin/login
```

`docker-compose.yml` passes `JWT_SECRET` from `.env`. The database and uploads
are stored on the host under `prisma/data/` and `uploads/`; they are not named
Docker volumes and are not removed by `docker compose down -v`.

---

## 2. Most common daily commands

```powershell
docker compose ps                  # container state
docker compose logs --tail=200 app # last 200 log lines
docker compose logs -f app         # follow logs live (Ctrl+C to stop)
docker compose restart app         # restart just the app
docker compose stop                # stop all services (state preserved)
docker compose start               # start again (same containers)
docker compose top                 # live CPU/mem per container
```

---

## 3. Deploy a code change / rebuild

```powershell
docker compose build --build-arg NEXT_PUBLIC_SITE_URL=https://www.visionvalues.com.hk
docker compose up -d          # recreate the container with the new image
docker compose logs --tail=50 app
```

> The database is initialized at container startup, not during the build. A
> rebuild does not replace existing host data. Existing database files are not
> migrated or reseeded by the entrypoint.

---

## 4. Inspect inside the container

```powershell
docker compose exec app sh -c "ls -la /app"
docker compose exec app sh -c "ls -l /app/prisma/data"   # vvh.db present?
docker compose exec app sh -c "ls /app/uploads"          # runtime uploads (bind mount)
# interactive shell:
docker compose exec app sh
```

---

## 5. Database (SQLite) — backup / restore / reset

For the default Compose setup, the database is the host file
`.\prisma\data\vvh.db` mounted at `/app/prisma/data/vvh.db`. Stop the app before
copying the live SQLite file.

```powershell
# Backup the database
docker compose stop app
New-Item -ItemType Directory -Force .\backups
Copy-Item .\prisma\data\vvh.db .\backups\vvh.db
docker compose start app

# Restore a backup (overwrites the current DB)
docker compose stop app
Copy-Item .\backups\vvh.db .\prisma\data\vvh.db -Force
docker compose start app

# Reset the DB (DELETES CMS data; the next start re-creates and seeds it)
docker compose stop app
Remove-Item .\prisma\data\vvh.db
docker compose start app
```

---

## 6. Uploads — backup / reset

The default Compose setup stores uploaded files in the host `.\uploads\` folder.

```powershell
# Copy the uploads folder to a backup directory
New-Item -ItemType Directory -Force .\backups
Copy-Item .\uploads .\backups\uploads -Recurse

# Reset uploads (DELETES uploaded images and documents)
docker compose stop app
Get-ChildItem .\uploads -Force | Remove-Item -Recurse -Force
docker compose start app
```

---

## 7. Clean rebuild without deleting persisted data

```powershell
docker compose down
docker compose build
docker compose up -d
```

`docker compose down` removes the container and network but leaves the bind-mounted
database and uploads on the host. Do not use `down -v` as a database reset for
this Compose file; it does not delete these host directories.

---

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `error during connect ... dockerDesktopLinuxEngine` | Docker Desktop **not running** (engine stopped) | Start Docker Desktop, wait for "Engine started", re-run. |
| `Cannot connect to the Docker daemon` | Engine still booting / crashed | Restart Docker Desktop; `docker version` should print a server version. |
| `port is already allocated` / 3000 in use | Local `npm run dev` or another app on 3000 | Stop the local server, or map another port: change `"3000:3000"` → `"3001:3000"` in compose and browse :3001. |
| App returns **500 / “no such table”** | An existing database file has an outdated schema; the entrypoint initializes only when the file is absent | For local Compose, back up the DB, stop the app, then run `npm run db:push` from the repository root; reset only if data loss is acceptable. See the [developer guide](developerGuide/developer-guide.md) for DB setup. |
| Uploads not persisting across `up` | Host `uploads/` directory was removed or mounted from another working directory | Run Compose from the repository root and retain `uploads/`. On a Linux production host, ensure the directory is writable by the runtime user (UID/GID defaults to 1001). |
| `Cannot find module for page` / server exits at start | Old/incomplete build | `docker compose build` (ensure `.next/standalone/server.js` exists in the image). |
| Site reachable from host only intermittently | Container still starting | `docker compose logs -f app`; watch for the `Ready in …ms` line. |
| Need a shell inside the container | — | `docker compose exec app sh` |
| Verify the health endpoint | — | `docker compose exec app wget -qO- http://localhost:3000/api/health` |

---

## 9. Production Compose and image reference

The production file does not build an image; it runs the image published as
`ghcr.io/simon617/vvh:latest` unless `VVH_IMAGE` overrides it. On the production
server (`/opt/vvh`), deployments are normally run by `deploy.sh`, which pulls
the requested tag, starts the `app` service, checks `/api/health`, and rolls back
to the previous image if the health check fails:

```bash
./deploy.sh ghcr.io/simon617/vvh:<tag>
```

Useful production inspection commands (run from the directory containing
`docker-compose.prod.yml` and `.env`):

```bash
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail=100 app
docker volume inspect vvh_sqlite-data
```

The production database uses the named volume `vvh_sqlite-data`; its uploads
are in the host `./uploads/` directory. Production Compose publishes the app
only on loopback (`127.0.0.1:3000`), for the host Nginx proxy.

The Dockerfile builds on `node:24-alpine` with npm 11, installs dependencies,
generates the Prisma client, and runs `next build`. The runtime stage runs the
standalone server as non-root user `nextjs`. It installs the Prisma and tsx
runtime CLIs, then removes npm, npx, corepack, and package-manager shims. The
entrypoint therefore invokes `/app/node_modules/.bin/prisma` and
`/app/node_modules/.bin/tsx` directly when it initializes a new database.