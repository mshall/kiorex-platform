// One-shot: runs the catalogue sync against the fake Clinic (what the 5-minute job does), without needing an ops sign-in. Usage: node sync-providers.cjs <api-dist-dir>  (env as the API's)
const path = require("node:path");
const dist = path.resolve(process.argv[2]);
const { NestFactory } = require("@nestjs/core");
(async () => {
  const { AppModule } = require(path.join(dist, "app.module.js"));
  const { CatalogService } = require(path.join(dist, "catalog/catalog.service.js"));
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  console.log("[dx] provider sync", JSON.stringify(await app.get(CatalogService).syncOnce({ full: true })));
  await app.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
