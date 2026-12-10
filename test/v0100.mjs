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
  const r = spawnSync(process.execPath, [CLI, ...args, ...(BLENDER && !args.includes('--blender') ? ['--blender', BLENDER] : [])], {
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
  check(2, 'import options change real geometry and reject invalid or reserved values', () => {
    const obj = join(WORK, 'asset.obj'), saved = join(WORK, 'imported.blend');
    good(['export', obj, '--blend', scene()]);
    const options = join(WORK, 'import-options.json');
    writeFileSync(options, JSON.stringify({ global_scale: 0.1 }));
    const r = good(['import', obj, '--options', '@' + options, '--save', saved]);
    assert.deepEqual(r.result.import_options, { global_scale: 0.1 });
    const name = r.result.imported.objects.find(o => o.type === 'MESH').name;
    const probe = good(['exec', `result["size"] = max(bpy.data.objects[${JSON.stringify(name)}].dimensions)`, '--blend', saved]);
    assert.ok(Math.abs(probe.result.size - 0.2) < 1e-5, JSON.stringify(probe));
    const batch = good(['import', '--batch', obj, '--options', '{"global_scale":0.1}']);
    assert.equal(batch.result.imported_batch.succeeded, 1);
    assert.deepEqual(batch.result.import_options, { global_scale: 0.1 });
    bad(['import', obj, '--options', '{"global_scale":"small"}'], /invalid type/);
    bad(['import', obj, '--options', '{"filepath":"other.obj"}'], /controlled by the CLI/);
    bad(['import', obj, '--options', '[]'], /JSON object/);
  });
  check(3, 'sequence resume verifies frame hashes and rejects changed settings', () => {
    const out = join(WORK, 'frames'), ledger = join(WORK, 'sequence.json');
    const args = ['render', '--blend', scene(), '--animation', '--frames', '1..3', '--out', out,
      '--manifest', ledger, '--engine', 'cycles', '--samples', '1', '--denoise', 'off', '--threads', '4', '--res', '16x16', '--seed', '17'];
    const initial = good(args).result;
    assert.equal(initial.sequence.rendered, 3);
    const manifest = JSON.parse(readFileSync(ledger, 'utf8'));
    const members = Object.values(manifest.frames);
    assert.equal(members.length, 3);
    const first = members[0], second = members[1];
    const firstTime = statSync(first.path).mtimeMs, firstHash = hash(first.path);
    const unrelated = join(out, 'notes.txt'); writeFileSync(unrelated, 'keep');
    writeFileSync(second.path, 'corrupt');
    const resumed = good([...args, '--resume']).result;
    assert.equal(resumed.sequence.skipped, 2);
    assert.equal(resumed.sequence.rendered, 1);
    assert.equal(statSync(first.path).mtimeMs, firstTime);
    assert.equal(hash(first.path), firstHash);
    assert.notEqual(readFileSync(second.path, 'utf8'), 'corrupt');
    assert.equal(readFileSync(unrelated, 'utf8'), 'keep');
    const changed = [...args]; changed[changed.indexOf('--seed') + 1] = '18';
    bad([...changed, '--resume'], /inputs.*changed|settings.*changed/);
    bad(['render', '--blend', scene(), '--animation', '--out', join(WORK, 'movie.mp4'), '--manifest', ledger, '--resume'], /PNG sequence/);
  });
  check(4, 'image comparison measures known pixels and preserves both inputs', () => {
    const actual = join(WORK, 'actual.png'), reference = join(WORK, 'reference.png');
    good(['exec', `img = bpy.data.images.new("pixels", width=2, height=2, alpha=True)
img.pixels.foreach_set([1.0,1.0,1.0,1.0] * 4)
img.file_format="PNG"; img.filepath_raw=${JSON.stringify(reference)}; img.save()
img.pixels.foreach_set([0.0,0.0,0.0,1.0] + [1.0,1.0,1.0,1.0] * 3)
img.filepath_raw=${JSON.stringify(actual)}; img.save()`]);
    const before = [hash(actual), hash(reference)];
    const same = good(['compare-image', reference, reference]).result.comparison;
    assert.equal(same.rmse, 0); assert.equal(same.differing_pixels, 0);
    const diff = good(['compare-image', actual, reference, '--max-rmse', '1']).result.comparison;
    assert.equal(diff.differing_pixels, 1);
    assert.ok(Math.abs(diff.rmse - Math.sqrt(3 / 16)) < 1e-6, JSON.stringify(diff));
    assert.equal(diff.mae, 3 / 16);
    bad(['compare-image', actual, reference], /exceeds/);
    bad(['compare-image', actual, reference, '--max-rmse', 'NaN'], /max-rmse/);
    assert.deepEqual([hash(actual), hash(reference)], before);
  });
  check(5, 'physical size limits use the saved scene unit scale', () => {
    good(['exec', 'bpy.context.scene.unit_settings.system="METRIC"\nbpy.context.scene.unit_settings.scale_length=0.001', '--blend', scene(), '--save', SOURCE]);
    const units = good(['scene', '--blend', SOURCE]).result.units;
    assert.equal(units.system, 'METRIC'); assert.ok(Math.abs(units.scale_length - 0.001) < 1e-8);
    const small = bad(['verify', '--blend', SOURCE, '--min-size-m', '0.01'], /verify failed/).result.verified;
    const finding = small.findings.find(f => f.check === 'physical_size_below_min');
    assert.equal(finding.object, 'Asset'); assert.ok(Math.abs(finding.size_m - 0.002) < 1e-8);
    good(['verify', '--blend', SOURCE, '--min-size-m', '0.001', '--max-size-m', '0.003']);
    bad(['verify', '--blend', SOURCE, '--max-size-m', '0.001'], /verify failed/);
    bad(['verify', '--blend', SOURCE, '--max-size-m', 'Infinity'], /finite/);
    bad(['verify', '--min-size-m', '2', '--max-size-m', '1'], /minimum/);
  });
  check(6, 'operator discovery returns live parameter types without invoking the operator', () => {
    const r = good(['api', 'operator', 'wm.obj_import', '--limit', '500']).result;
    assert.equal(r.operator, 'wm.obj_import');
    const scale = r.properties.find(p => p.identifier === 'global_scale');
    assert.equal(scale.type, 'FLOAT'); assert.equal(scale.default, 1);
    assert.ok(r.properties.some(p => p.identifier === 'filepath' && p.type === 'STRING'));
    assert.equal(good(['api', 'operator', 'wm.save_as_mainfile', '--limit', '1']).result.returned, 1);
    bad(['api', 'operator', 'wm.obj_import()'], /identifier/);
    bad(['api', 'operator', 'wm.not_an_operator'], /RNA|operator/i);
    bad(['api', 'operator', 'wm.obj_import', '--limit', '0'], /limit/);
  });
  check(7, 'keyframe easing controls the saved curve and evaluated midpoint', () => {
    const r = good(['keyframe', '--json', JSON.stringify([
      { object: 'Asset', frame: 1, value: [0, 0, 0] },
      { object: 'Asset', frame: 11, value: [1, 0, 0], easing: 'ease_out' },
    ]), '--interp', 'sine', '--easing', 'ease_in', '--blend', scene(), '--save', SOURCE]);
    assert.equal(r.result.keyed[0].interpolation, 'SINE');
    assert.equal(r.result.keyed[0].easing, 'EASE_IN');
    assert.equal(r.result.keyed[1].easing, 'EASE_OUT');
    const probe = good(['exec', 'bpy.context.scene.frame_set(6)\nresult["x"] = bpy.data.objects["Asset"].location.x', '--blend', SOURCE]);
    assert.ok(probe.result.x > 0.2 && probe.result.x < 0.4, JSON.stringify(probe));
    const automatic = good(['keyframe', 'Asset', '--frame', '21', '--value', '2,0,0', '--easing', 'ease_in_out', '--blend', SOURCE]);
    assert.equal(automatic.result.keyed[0].interpolation, 'SINE');
    bad(['keyframe', 'Asset', '--frame', '1', '--easing', 'banana', '--blend', SOURCE], /easing/);
    bad(['keyframe', 'Asset', '--frame', '1', '--interp', 'linear', '--easing', 'ease_in', '--blend', SOURCE], /easing interpolation/);
  });
  check(8, 'execution journals bind input and output without retaining code or errors', () => {
    const journal = join(WORK, 'history.jsonl');
    const before = hash(scene());
    const code = 'result["secret_marker"] = "not-for-journal"\nbpy.data.objects["Asset"].location.x += 1';
    good(['exec', code, '--blend', SOURCE, '--save', SOURCE, '--journal', journal]);
    let rows = readFileSync(journal, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(rows.length, 1); assert.equal(rows[0].source.sha256, before);
    assert.equal(rows[0].saved.sha256, hash(SOURCE));
    assert.equal(rows[0].code_sha256, createHash('sha256').update(code).digest('hex'));
    assert.equal(rows[0].ok, true);
    bad(['exec', 'raise RuntimeError("private-error")', '--blend', SOURCE, '--journal', journal], /private-error/);
    rows = readFileSync(journal, 'utf8').trim().split('\n').map(JSON.parse);
    assert.equal(rows.length, 2); assert.equal(rows[1].ok, false);
    assert.ok(!readFileSync(journal, 'utf8').includes('not-for-journal'));
    assert.ok(!readFileSync(journal, 'utf8').includes('private-error'));
    bad(['exec', 'pass', '--journal', journal, '--detach'], /journal.*detach|detached/);
    const script = join(WORK, 'code.jsonl'); writeFileSync(script, 'result["x"] = 1');
    bad(['run', script, '--journal', script], /overwrite|source/);
    assert.equal(readFileSync(script, 'utf8'), 'result["x"] = 1');
  });
  check(9, 'reviewed scene hashes refuse changed inputs before Blender starts', () => {
    const code = 'result["approved"] = True';
    const checked = good(['exec', code, '--check', '--blend', scene()]).result;
    assert.equal(checked.blend_sha256, hash(SOURCE));
    assert.equal(good(['exec', code, '--blend', SOURCE, '--expect-sha256', checked.code_sha256,
      '--expect-blend-sha256', checked.blend_sha256]).result.approved, true);
    good(['add', 'empty', '--name', 'Changed', '--blend', SOURCE, '--save', SOURCE]);
    const out = join(WORK, 'refused.blend');
    bad(['exec', code, '--blend', SOURCE, '--save', out, '--expect-blend-sha256', checked.blend_sha256,
      '--blender', join(WORK, 'missing-blender')], /scene.*approved SHA-256/);
    assert.equal(existsSync(out), false);
    bad(['exec', code, '--expect-blend-sha256', checked.blend_sha256], /requires --blend/);
    bad(['exec', code, '--blend', SOURCE, '--expect-blend-sha256', 'bad'], /64 hex/);
  });
} finally { rmSync(WORK, { recursive: true, force: true }); }
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
