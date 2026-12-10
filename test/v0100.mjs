#!/usr/bin/env node
// Regression checks for validated imports, resumable renders and scene review.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const option = name => argv.includes(name) ? argv[argv.indexOf(name) + 1] : null;
const CLI = resolve(option('--cli') || join(ROOT, 'blender-cli'));
const BLENDER = option('--blender');
const selected = option('--case');
const WORK = mkdtempSync(join(tmpdir(), 'bcli-v0100-'));
const SOURCE = join(WORK, 'source.blend');
let passed = 0, failed = 0;
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
function cli(args) {
  const r = spawnSync(process.execPath, [CLI, ...args, ...(BLENDER ? ['--blender', BLENDER] : [])], {
    cwd: WORK, encoding: 'utf8', timeout: 180000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, BLENDER_CLI_JOBS_DIR: join(WORK, 'jobs') },
  });
  let value;
  try { value = JSON.parse(r.stdout); } catch { throw new Error(`non-JSON result: ${r.stderr || r.error || r.stdout}`); }
  assert.equal(r.status, value.ok === false ? 1 : 0, JSON.stringify(value));
  return value;
}
function good(args) { const r = cli(args); assert.equal(r.ok, true, JSON.stringify(r).slice(0, 1800)); return r; }
function bad(args, pattern) { const r = cli(args); assert.equal(r.ok, false, JSON.stringify(r).slice(0, 1800)); if (pattern) assert.match(r.error, pattern); return r; }
function scene() {
  if (!existsSync(SOURCE)) {
    good(['new', 'regression', '--save', SOURCE]);
    good(['add', 'cube', '--name', 'Asset', '--blend', SOURCE, '--save', SOURCE]);
  }
  return SOURCE;
}
function check(number, name, fn) {
  if (selected && String(number) !== selected) return;
  try { fn(); passed++; console.log(`  ok    ${number}. ${name}`); }
  catch (e) { failed++; console.log(`  FAIL  ${number}. ${name} — ${e.message}`); }
}
console.log('blender-cli 0.10 checks');
try {
  check(1, 'safe mode rejects indirect external editor and player access', () => {
    // Validate syntax only: none of these process-launch expressions executes.
    for (const code of [
      'bpy.context.preferences.filepaths.image_editor = "unused-editor"',
      'bpy.ops.image.external_edit(filepath="unused-image.png")',
      'bpy.context.preferences.filepaths.animation_player = "unused-player"',
      'bpy.ops.render.play_rendered_anim()',
    ]) bad(['exec', code, '--safe', '--check'], /sandbox/);
    bad(['exec', 'g = getattr\ng(bpy.ops.image, "external_" + "edit")', '--safe'], /blocked/);
    good(['exec', 'result["objects"] = len(bpy.data.objects)', '--safe']);
  });
} finally { rmSync(WORK, { recursive: true, force: true }); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
