#!/usr/bin/env node
/**
 * True-scale pictures of the running model, for laying over the plan sheets.
 *   PLAYWRIGHT=/path/to/dir/with/playwright-core CHROME=/path/to/chrome \
 *   node scripts/tours/overlay.mjs http://localhost:4321/listings/{slug}/3d outdir
 * Then: python3 scripts/tours/overlay.py plans.pdf outdir   (see SHEETS there)
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire((process.env.PLAYWRIGHT ?? process.cwd()) + '/')('playwright-core');
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.goto(url); await p.waitForFunction(() => window.tour);
const FLOOR = [-6, -6, 66, 78], UPPER = [-6, -6, 66, 66], FRONT = [-6, -4, 66, 32]; // keep the designer's and engineer's blocks out of frame
for (const [what, box] of [['1', FLOOR], ['2', UPPER], ['front', FRONT]]) {
  const data = await p.evaluate(async ([w, bx]) => { const m = await import('/scripts/tours/ortho.ts'); return m.ortho(window.tour, w, bx, 20); }, [what, box]);
  writeFileSync(`${out}/model-${what}.png`, Buffer.from(data.split(',')[1], 'base64'));
}
await b.close();
