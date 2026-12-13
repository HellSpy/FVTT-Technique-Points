import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compilePack } from "@foundryvtt/foundryvtt-cli";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

export function packsToBuild(root = ROOT) {
  const { packs = [] } = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
  return packs.map(pack => ({ ...pack, source: path.join(root, "packs/_source", pack.name) }));
}

export async function buildPacks({ root = ROOT, out = root, log = false } = {}) {
  const built = [];
  for ( const pack of packsToBuild(root) ) {
    const dest = path.join(out, pack.path);
    try {
      await compilePack(pack.source, dest, { recursive: true });
    } catch ( err ) {
      if ( err.cause?.code !== "LEVEL_LOCKED" ) throw err;
      throw new Error(`${pack.path} is open in Foundry. Return to Foundry's setup screen, then build again.`,
        { cause: err });
    }
    if ( log ) console.log(`Built ${pack.label} into ${pack.path}`);
    built.push(dest);
  }
  return built;
}

if ( process.argv[1] && (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) ) {
  try {
    await buildPacks({ log: true });
  } catch ( err ) {
    console.error(err.message);
    process.exitCode = 1;
  }
}
