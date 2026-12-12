#!/usr/bin/env bun
// Run once by the platform's own command (`template.toml`'s `command`), right after `bun create`
// lands these files. Writes `.adi/hive.yaml` for `$ADI_DASHBOARD_HOST` and runs `bun install`
// in `frontend/` and `backend/`.

const dir = process.env.ADI_DASHBOARD_DIR;
const host = process.env.ADI_DASHBOARD_HOST;
if (!dir || !host) {
  console.error("adi-init: ADI_DASHBOARD_DIR and ADI_DASHBOARD_HOST must both be set");
  process.exit(1);
}

const hive = `version: "1"

services:
  frontend:
    restart: always
    proxy:
      host: ${host}
    runner:
      type: script
      script:
        run: bun x vite
        working_dir: frontend

  backend:
    restart: always
    proxy:
      host: ${host}
      path: /api
    runner:
      type: script
      script:
        run: bun --watch src/index.ts
        working_dir: backend
`;

await Bun.write(`${dir}/.adi/hive.yaml`, hive);
console.log(`adi-init: wrote ${dir}/.adi/hive.yaml for ${host}`);

for (const sub of ["frontend", "backend"]) {
  console.log(`adi-init: bun install in ${sub}/`);
  const proc = Bun.spawn(["bun", "install"], {
    cwd: `${dir}/${sub}`,
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await proc.exited;
  if (code !== 0) {
    console.error(`adi-init: bun install failed in ${sub}/ (exit ${code})`);
    process.exit(code);
  }
}
