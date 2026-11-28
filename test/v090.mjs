#!/usr/bin/env node
// 0.9.0 checks: file auto-run, factory startup, rig and action import reports,
// HDRI strength and rotation, render passes, render seed, colour management,
// export size budget and the bpy.props drift row.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const WORK = mkdtempSync(join(tmpdir(), 'bcli-v090-'));
const argv = process.argv.slice(2), bi = argv.indexOf('--blender'), ci = argv.indexOf('--cli');
const CLI = ci < 0 ? join(ROOT, 'blender-cli') : resolve(argv[ci + 1]);
const BLENDER = bi < 0 ? null : argv[bi + 1];
const binary = BLENDER ? ['--blender', BLENDER] : [];
let passed = 0, failed = 0;
function cli(args, env = {}) {
  const full = args.includes('--blender') ? args : [...args, ...binary];
  const r = spawnSync(process.execPath, [CLI, ...full], {
    encoding: 'utf8', cwd: WORK, timeout: 180000, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, BLENDER_CLI_JOBS_DIR: join(WORK, 'jobs'), BLENDER_CLI_CACHE_DIR: join(WORK, 'cache'), ...env },
  });
  let json; try { json = JSON.parse(r.stdout); } catch { throw new Error(`non-JSON result: ${r.stderr || r.stdout}`); }
  assert.equal(r.status, json.ok === false ? 1 : 0, JSON.stringify(json));
  return json;
}
function good(args, env) { const r = cli(args, env); assert.equal(r.ok, true, JSON.stringify(r).slice(0, 1500)); return r; }
function bad(args, pattern, env) { const r = cli(args, env); assert.equal(r.ok, false, JSON.stringify(r).slice(0, 1500)); if (pattern) assert.match(r.error, pattern); return r; }
function check(name, fn) {
  try { fn(); passed++; console.log(`  ok    ${name}`); }
  catch (e) { failed++; console.log(`  FAIL  ${name} — ${e.message.slice(0, 1500)}`); }
}
// Blender run directly (not through the CLI) for fixtures the CLI must not shape.
function blenderDirect(code, env = {}) {
  const script = join(WORK, `fixture-${Math.random().toString(36).slice(2)}.py`);
  writeFileSync(script, code);
  const r = spawnSync(BLENDER || 'blender', ['--background', '--factory-startup', '--python', script, '--python-exit-code', '1'],
    { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } });
  assert.equal(r.status, 0, r.stderr || r.stdout);
}

// A Blender user configuration that differs from factory settings: scripts in
// opened files run automatically and three save versions are kept.
const USER_CONFIG = join(WORK, 'user-config');
mkdirSync(USER_CONFIG, { recursive: true });
const USER_ENV = { BLENDER_USER_CONFIG: USER_CONFIG };

console.log('blender-cli v0.9 checks');
try {
  blenderDirect(`import bpy
p = bpy.context.preferences
p.filepaths.use_scripts_auto_execute = True
p.filepaths.save_version = 3
bpy.ops.wm.save_userpref()
`, USER_ENV);
  // A scene that runs a registered text block on load and writes a marker file.
  const MARKER = join(WORK, 'autorun-marker.txt');
  const AUTORUN = join(WORK, 'autorun.blend');
  blenderDirect(`import bpy
t = bpy.data.texts.new("autorun.py")
t.write(${JSON.stringify(`open(${JSON.stringify(MARKER)}, "w").write("ran")\n`)})
t.use_module = True
bpy.ops.wm.save_as_mainfile(filepath=${JSON.stringify(AUTORUN)})
`);

  check('opening a .blend does not run its scripts unless --autoexec is given', () => {
    rmSync(MARKER, { force: true });
    const r = good(['scene', '--blend', AUTORUN], USER_ENV);
    assert.equal(existsSync(MARKER), false, 'embedded script ran on load');
    assert.equal(r.result.script_autoexec, false);
    const allowed = good(['scene', '--blend', AUTORUN, '--autoexec'], USER_ENV);
    assert.equal(allowed.result.script_autoexec, true);
    assert.equal(existsSync(MARKER), true, '--autoexec did not run the trusted file');
  });

  check('--factory-startup ignores the user preferences and add-ons for one call', () => {
    const probe = 'result["save_version"] = bpy.context.preferences.filepaths.save_version';
    assert.equal(good(['exec', probe], USER_ENV).result.save_version, 3);
    const r = good(['exec', probe, '--factory-startup'], USER_ENV);
    assert.equal(r.result.save_version, 1);
    assert.equal(r.result.factory_startup, true);
    assert.equal(good(['exec', probe], { ...USER_ENV, BLENDER_CLI_FACTORY_STARTUP: '1' }).result.save_version, 1);
  });

  check('import reports armatures with their bones and the actions that arrived', () => {
    const RIG_FBX = join(WORK, 'rig.fbx'), RIG_GLB = join(WORK, 'rig.glb'), BARE_FBX = join(WORK, 'bare-rig.fbx');
    blenderDirect(`import bpy
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
arm = bpy.data.armatures.new("RigData")
rig = bpy.data.objects.new("Rig", arm)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode="EDIT")
prev = None
for i, n in enumerate(["root", "spine", "head"]):
    b = arm.edit_bones.new(n); b.head = (0, 0, i); b.tail = (0, 0, i + 1)
    if prev: b.parent = prev
    prev = b
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.export_scene.fbx(filepath=${JSON.stringify(BARE_FBX)}, bake_anim=False, add_leaf_bones=False)
pb = rig.pose.bones["spine"]
for f, z in ((1, 0.0), (24, 1.0)):
    pb.location = (0, 0, z); pb.keyframe_insert("location", frame=f)
rig.animation_data.action.name = "Wave"
bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, 24
bpy.ops.export_scene.fbx(filepath=${JSON.stringify(RIG_FBX)}, bake_anim=True, add_leaf_bones=False)
bpy.ops.export_scene.gltf(filepath=${JSON.stringify(RIG_GLB)}, export_format="GLB", export_animations=True)
`);
    for (const file of [RIG_FBX, RIG_GLB]) {
      const r = good(['import', file, '--allow-empty']).result.imported;
      assert.equal(r.armatures.length, 1, JSON.stringify(r));
      assert.equal(r.armatures[0].bones, 3);
      assert.deepEqual([...r.armatures[0].bone_names].sort(), ['head', 'root', 'spine']);
      assert.ok(r.actions.length >= 1, JSON.stringify(r.actions));
      const range = r.actions[0].frame_range;
      assert.ok(range[0] <= 1 && range[1] >= 24, JSON.stringify(r.actions));
    }
    const bare = good(['import', BARE_FBX, '--allow-empty']).result.imported;
    assert.equal(bare.armatures[0].bones, 3);
    assert.deepEqual(bare.actions, []);
  });

  check('an HDRI import sets world strength and rotation', () => {
    const HDR = join(WORK, 'sky.hdr'), WORLD = join(WORK, 'world.blend');
    blenderDirect(`import bpy
img = bpy.data.images.new("sky", 16, 8, float_buffer=True)
img.pixels = [v for i in range(16 * 8) for v in ((i % 16) / 16.0, 0.5, 1.0, 1.0)]
img.filepath_raw = ${JSON.stringify(HDR)}
img.file_format = "HDR"
img.save()
`);
    const r = good(['import', HDR, '--strength', '2.5', '--rotation', '90', '--save', WORLD]).result;
    assert.equal(r.world_strength, 2.5);
    assert.equal(r.world_rotation_deg, 90);
    const probe = good(['exec', `import math
nt = bpy.context.scene.world.node_tree
bg = [n for n in nt.nodes if n.type == "BACKGROUND"][0]
mp = [n for n in nt.nodes if n.type == "MAPPING"][0]
env = [n for n in nt.nodes if n.type == "TEX_ENVIRONMENT"][0]
result["strength"] = bg.inputs["Strength"].default_value
result["rotation_z"] = round(math.degrees(mp.inputs["Rotation"].default_value[2]), 4)
result["env_vector_linked"] = env.inputs["Vector"].is_linked`, '--blend', WORLD]).result;
    assert.equal(probe.strength, 2.5);
    assert.equal(probe.rotation_z, 90);
    assert.equal(probe.env_vector_linked, true);
    bad(['import', HDR, '--strength', '-1'], /--strength/);
    bad(['import', HDR, '--rotation', 'east'], /--rotation/);
  });

  // Every layer name in an OpenEXR header, single- or multi-part, read independently of the CLI.
  function exrLayers(path) {
    const b = readFileSync(path); let o = 8; const multipart = !!(b.readUInt32LE(4) & 0x1000); const layers = new Set();
    const cstr = () => { const e = b.indexOf(0, o); const t = b.toString('latin1', o, e); o = e + 1; return t; };
    for (;;) {
      let any = false;
      for (;;) {
        const name = cstr(); if (!name) break; any = true;
        const type = cstr(); const size = b.readInt32LE(o); o += 4; const end = o + size;
        if (type === 'chlist') for (;;) { const c = cstr(); if (!c) break; layers.add(c.split('.').slice(0, -1).join('.')); o += 16; }
        o = end;
      }
      if (!any || !multipart) break;
    }
    return [...layers];
  }
  check('render --passes writes the named passes into a multilayer EXR', () => {
    const SCENE = join(WORK, 'passes.blend'), OUT = join(WORK, 'passes.exr');
    good(['new', 'passes', '--save', SCENE]);
    good(['add', 'cube', '--name', 'Box', '--blend', SCENE, '--save', SCENE]);
    const r = good(['render', '--blend', SCENE, '--out', OUT, '--engine', 'cycles', '--samples', '1', '--denoise', 'off',
      '--res', '32x18', '--passes', 'z,normal,object_index']).result;
    assert.deepEqual(r.passes.requested, ['z', 'normal', 'object_index']);
    assert.deepEqual(Object.keys(r.passes.written).sort(), ['normal', 'object_index', 'z']);
    const layers = exrLayers(OUT);
    for (const layer of Object.values(r.passes.written)) assert.ok(layers.includes(layer), `${layer} not in ${layers}`);
    assert.ok(layers.some(l => /Depth$/.test(l)), layers.join(','));
    bad(['render', '--blend', SCENE, '--out', join(WORK, 'p.png'), '--passes', 'z'], /\.exr/);
    bad(['render', '--blend', SCENE, '--out', OUT, '--passes', 'z,sparkle'], /sparkle/);
  });

  check('render --seed fixes Cycles noise so the same seed gives the same image', () => {
    const SCENE = join(WORK, 'seed.blend');
    good(['new', 'seed', '--save', SCENE]);
    good(['add', 'monkey', '--name', 'Head', '--blend', SCENE, '--save', SCENE]);
    const shot = (seed, name) => good(['render', '--blend', SCENE, '--out', join(WORK, name), '--engine', 'cycles', '--device', 'cpu',
      '--samples', '2', '--denoise', 'off', '--threads', '2', '--res', '48x27', '--seed', String(seed)]).result;
    const a = shot(7, 'seed-a.png'), b = shot(7, 'seed-b.png'), c = shot(8, 'seed-c.png');
    assert.equal(a.seed, 7);
    assert.equal(c.seed, 8);
    // Pixel data only: Blender stamps each PNG with the date and render time.
    const pixels = path => {
      const buf = readFileSync(path); const idat = []; let o = 8;
      while (o < buf.length) { const n = buf.readUInt32BE(o); if (buf.toString('latin1', o + 4, o + 8) === 'IDAT') idat.push(buf.subarray(o + 8, o + 8 + n)); o += 12 + n; }
      return inflateSync(Buffer.concat(idat));
    };
    assert.ok(pixels(a.rendered).equals(pixels(b.rendered)), 'same seed, different pixels');
    assert.ok(!pixels(a.rendered).equals(pixels(c.rendered)), 'different seed, same pixels');
    bad(['render', '--blend', SCENE, '--out', join(WORK, 'seed-w.png'), '--engine', 'workbench', '--seed', '3'], /Cycles/);
    bad(['render', '--blend', SCENE, '--out', join(WORK, 'seed-x.png'), '--engine', 'cycles', '--seed', '-2'], /--seed/);
  });

  check('render reports colour management and --view-transform sets it', () => {
    const SCENE = join(WORK, 'colour.blend');
    good(['new', 'colour', '--save', SCENE]);
    good(['add', 'cube', '--name', 'Box', '--blend', SCENE, '--save', SCENE]);
    const base = ['render', '--blend', SCENE, '--engine', 'workbench', '--res', '32x18'];
    const plain = good([...base, '--out', join(WORK, 'cm-a.png')]).result.color_management;
    for (const key of ['display_device', 'view_transform', 'look', 'exposure', 'gamma']) assert.ok(key in plain, `${key} missing`);
    const std = good([...base, '--out', join(WORK, 'cm-b.png'), '--view-transform', 'Standard']).result.color_management;
    assert.equal(std.view_transform, 'Standard');
    const stored = good(['exec', 'result["vt"] = bpy.context.scene.view_settings.view_transform', '--blend', SCENE]).result.vt;
    assert.equal(stored, plain.view_transform, 'render changed the saved scene');
    bad([...base, '--out', join(WORK, 'cm-c.png'), '--view-transform', 'Sunset'], /Standard/);
  });

  check('export reports triangles and --max-bytes fails an oversized file', () => {
    const SCENE = join(WORK, 'budget.blend');
    good(['new', 'budget', '--save', SCENE]);
    good(['add', 'monkey', '--name', 'Head', '--blend', SCENE, '--save', SCENE]);
    good(['add', 'cube', '--name', 'Box', '--at', '3,0,0', '--blend', SCENE, '--save', SCENE]);
    const expected = good(['exec', `deps = bpy.context.evaluated_depsgraph_get()
n = 0
for o in bpy.context.scene.objects:
    if o.type != "MESH": continue
    m = o.evaluated_get(deps).to_mesh(); m.calc_loop_triangles(); n += len(m.loop_triangles); o.evaluated_get(deps).to_mesh_clear()
result["n"] = n`, '--blend', SCENE]).result.n;
    const GLB = join(WORK, 'budget.glb');
    const ok = good(['export', GLB, '--blend', SCENE, '--max-bytes', '10000000']).result.exported;
    assert.equal(ok.triangles, expected);
    assert.equal(ok.total_bytes, statSync(GLB).size);
    assert.equal(ok.max_bytes, 10000000);
    const over = bad(['export', join(WORK, 'budget-small.glb'), '--blend', SCENE, '--max-bytes', '2000'], /over --max-bytes 2000/);
    assert.ok(over.result.exported.total_bytes > 2000);
    const GLTF = join(WORK, 'split', 'budget.gltf');
    const split = good(['export', GLTF, '--blend', SCENE]).result.exported;
    assert.equal(split.total_bytes, split.artifacts.reduce((a, m) => a + m.bytes, 0));
    assert.ok(split.total_bytes > split.bytes, 'separate glTF total should include its .bin');
    bad(['export', GLB, '--blend', SCENE, '--max-bytes', 'lots'], /--max-bytes/);
  });

  check('API drift flags bpy.props values read as ID properties on 5.0+', () => {
    const code = `bpy.types.Object.bcli_weight = bpy.props.FloatProperty(default=1.0)
obj = bpy.data.objects.new("E", None)
obj.bcli_weight = 3.5
result["stored"] = list(obj.keys())
result["value"] = obj["bcli_weight"]`;
    const r = good(['exec', code, '--check']);
    const five = r.result.bpy_version[0] >= 5;
    assert.equal(r.result.api_drift.some(d => d.id === 'bpy-props-id-properties'), five, JSON.stringify(r.result.api_drift));
    if (five) {
      const failedRun = bad(['exec', code]);
      const row = failedRun.api_drift?.find(d => d.id === 'bpy-props-id-properties');
      assert.ok(row, JSON.stringify(failedRun.api_drift));
      assert.match(row.hint, /is_property_set/);
    } else {
      assert.deepEqual(good(['exec', code]).result.stored, ['bcli_weight']);
    }
  });
} finally {
  console.log(`\n${passed} passed, ${failed} failed`);
  rmSync(WORK, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}
