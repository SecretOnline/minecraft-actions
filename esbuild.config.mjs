import { existsSync, readdirSync } from "node:fs";
import * as esbuild from "esbuild";

const entryPoints = readdirSync("src", { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(`src/${entry.name}/index.ts`))
  .map(({ name }) => ({ in: `src/${name}/index.ts`, out: `${name}/dist/index.js` }));

for (const { in: inFile, out: outFile } of entryPoints) {
  await esbuild.build({
    entryPoints: [inFile],
    outfile: outFile,
    bundle: true,
    platform: "node",
    target: "node24",
    format: "cjs",
    sourcemap: false,
    // @actions/cache's dependency chain uses import.meta.url (e.g. for createRequire),
    // which esbuild's CJS output doesn't provide natively - shim it via __filename.
    define: { "import.meta.url": "import_meta_url" },
    banner: {
      js: "const import_meta_url = require('url').pathToFileURL(__filename).href;",
    },
  });
  console.log(`built ${inFile} -> ${outFile}`);
}
