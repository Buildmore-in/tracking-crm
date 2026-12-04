import { build } from "esbuild";
import { mkdirSync } from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
mkdirSync(path.join(rootDir, "public"), { recursive: true });
mkdirSync(path.join(rootDir, "sdk", "dist"), { recursive: true });

await build({
  entryPoints: [path.join(rootDir, "sdk", "src", "index.ts")],
  outfile: path.join(rootDir, "public", "tracker.js"),
  bundle: true,
  minify: true,
  sourcemap: false,
  format: "iife",
  platform: "browser",
  target: ["es2019"],
});

await build({
  entryPoints: [path.join(rootDir, "sdk", "src", "index.ts")],
  outfile: path.join(rootDir, "sdk", "dist", "index.js"),
  bundle: true,
  minify: false,
  format: "esm",
  platform: "browser",
  target: ["es2019"],
});

console.log("Built public/tracker.js and sdk/dist/index.js");
