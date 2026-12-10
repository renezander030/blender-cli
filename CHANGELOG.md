# Changelog
## 0.10.0 (unreleased)

### Added
- `exec/run --check --blend` report the source scene SHA-256. `--expect-blend-sha256` refuses a changed scene before launching Blender; it is a pre-launch check rather than a lock against concurrent editors.
- Synchronous `exec` and `run` accept `--journal <file.jsonl>` to append command, code hash, source and saved-file proofs and the outcome. Code contents, output values, errors and environment are omitted.
- `keyframe --easing` sets auto, ease-in, ease-out or ease-in-out on live RNA-supported easing curves. Without `--interp`, it selects sine interpolation; incompatible linear, constant and Bezier combinations fail clearly.
- `api operator <module.name>` inspects live parameter types, defaults, ranges and static enum items without invoking the operator.
- `scene` and `verify` report scene unit settings. `verify --min-size-m` and `--max-size-m` enforce explicit physical limits on each mesh's largest world dimension.
- `compare-image` compares equal-size images with decoded RGBA RMSE, MAE, maximum error and changed-pixel counts; `--max-rmse` sets the passing threshold.
- Single PNG animations accept `--manifest` and `--resume`, record every completed frame and skip it only when input, dependency, settings and frame hashes match. Corrupted frames are rendered again.
- Model imports accept `--options` as JSON or `@file`, validate values against the running importer and protect CLI-owned output paths. Single and batch results report the options.

### Fixed
- Safe mode refuses external image-editor and animation-player access, including computed attribute lookups.

## 0.9.0 (unreleased)

The 129-check suite passes on Blender 4.3.2 and 5.2.0.

### Added
- `--factory-startup` on every Blender-running command (or `BLENDER_CLI_FACTORY_STARTUP=1`) ignores the user's preferences, startup file and enabled add-ons for one call; results report `factory_startup`.
- `import` (single and `--batch`) reports each arriving armature with its bone count and names, and every action the file brought with its frame range; a rig-only file reports no actions.
- An HDRI import (`.hdr`, `.exr`, `polyhaven:<id> --type hdri`) takes `--strength N` and `--rotation <degrees about Z>` and reports `world_strength` and `world_rotation_deg`.
- `render --passes z,normal,object_index,...` writes a still `.exr` as multilayer with those passes, reads the file back and reports which layer carries each pass; a pass the engine did not write is an error. Works with the 4.x single-part and 5.x multi-part files.
- `render --seed N` fixes the Cycles noise seed, so the same settings give the same pixels; Cycles renders report `seed` and `animated_seed`.
- Renders report `color_management` (display device, view transform, look, exposure, gamma, curves), so two renders that differ in brightness can be told apart by settings; `render --view-transform <name>` sets it for one render and lists the valid names when it is wrong.
- `export` reports the evaluated `triangles` and the `total_bytes` of everything it wrote (a separate glTF's `.bin` and textures included); `--max-bytes N` fails an export over budget and keeps the file.
- API drift row `bpy-props-id-properties` (5.0+): values of properties registered with `bpy.props` no longer appear in `obj.keys()` and `obj["name"]` raises `KeyError`; `exec --check` and a failed exec point to `is_property_set`.

### Changed
- Scripts stored in an opened `.blend` (registered text blocks, Python drivers) no longer run when Blender's Auto Run preference is on; `--autoexec` or `BLENDER_CLI_AUTOEXEC=1` allows them for a trusted file, and results report `script_autoexec`.

### Compatibility

- A scene that relies on Python drivers or registered text blocks running on load now needs `--autoexec` (or `BLENDER_CLI_AUTOEXEC=1`).

## 0.8.2 (2026-11-23)
No change to the commands.
### Changed
- Releases publish to npm through trusted publishing from GitHub Actions; no npm token is stored anywhere.
- A release is tagged first and published from that tag; a manual run of the Release workflow proves npm trust without publishing.


## 0.8.1 (2026-10-14)

The 120-check suite passes on Blender 4.3.2 and 5.2.0.

### Fixed

- `render --animation --out clip.mp4|.mov|.webm` works on Blender 5.x, which only accepts a video format after the output is switched to video. Stills, sequences and `snapshot` also render from scenes saved with video output.
- `generate --import` honours `--pack` and `--allow-empty`, as `import` does.
- `snapshot --res` refuses a zero width or height.

### Changed

- `schema` lists every value flag the commands accept, including those of `add`, `keyframe`, `material`, `render` (`--res`, `--fps`) and `generate` (`--backend`).
- Error replies for `exec`, `run`, `material`, `addon` and `generate` carry the same usage line as `schema` and `help`.
- Command handlers share one output path, one batch resolver, one artifact hash helper and one atomic file write. A failed receipt, manifest or cache write now removes its temporary file.

## 0.8.0 (2026-10-10)

The 117-check suite passes on Blender 4.3.2 and 5.2.0.

### Added

- `exec/run --check` reports `code_sha256`; `--expect-sha256 <hex>` runs the code only when it matches.
- `--save` keeps the replaced scene as `.blend1` (more versions per Blender's Save Versions preference) and reports `saved_artifact.backup`; `--no-backup` skips it.
- `--diff` on `exec`, `run`, `add`, `keyframe`, `material` and `import` returns `changes` between the scene before and after the command.
- Imports report each object's parent and the hierarchy roots; `scene` reports parents. `--allow-empty` accepts an import that adds no objects.
- API drift rows for `use_auto_smooth`, `calc_normals`, `calc_normals_split`, face maps, node-group `inputs/outputs.new`, `shadow_method`, `bgl` and VSE `sequences`.
- `nodes find` returns UI labels and descriptions and searches them.
- Running jobs report `idle_s`; `job wait --stall-after <sec>` returns `stalled: true` without stopping the job.
- Provider request deadlines and retries: `BLENDER_CLI_HTTP_TIMEOUT`, `BLENDER_CLI_DOWNLOAD_TIMEOUT`, `BLENDER_CLI_HTTP_RETRIES`; `POLYHAVEN_API_BASE` selects the Poly Haven endpoint.

### Changed

- `--safe` resolves imports against an allowlist both statically and at runtime, refuses private and dunder attributes, module objects re-exported by allowed modules, blocked names reached through `getattr`, text-block, preset and script runners, and write-mode `open`, and keeps script auto-execution off for the run.
- `nodes find` leaves out abstract node base classes.
- An import that finishes without adding objects, or whose importer does not finish, is an error.

### Compatibility

- Safe-mode code that imports modules outside the allowlist, or reads private attributes, now needs `--unsafe`.
- Scripts that import an intentionally empty file need `--allow-empty`.

## 0.7.0 (2026-10-03)

The 106-check suite passes on Blender 4.3.2 and 5.2.0.

### Added

- Read-only `diff` for object identity, hierarchy, transforms, evaluated geometry, bounds, material assignments and scene settings; optional `--fail-on-change`.
- Poly Haven `assets search` with name/tag matching, type/category filters, bounded results and a refreshable catalogue cache.
- `receipt verify` to recheck acceptance source, spec and optional visual-proof hashes.
- Export `--options` as JSON or `@file`, checked against the running export operator's types, enums and ranges.
- Content-bound batch render/export manifests and `--resume`, with per-item progress, dependency checks and output verification.
- Complete local glTF dependency hashes and a stable bundle hash.

### Fixed

- Include evaluated non-mesh geometry and collection instances in export fidelity; refuse strict success when readback is unavailable.
- Stage scene saves beside their destination and refuse publication if that destination changed during the run. Clean temporary saves after synchronous and detached failures.
- Reject unknown acceptance fields, malformed nested rules and coercible wrong types. Apply acceptance separately to every batch scene and keep per-scene receipts and snapshots.
- Preserve the JSON error contract for router failures and report export degradation against each failed batch item.

### Compatibility

- Acceptance specs must use correctly typed values and supported field names.
- `--strict --no-verify` is rejected because strict export requires readback evidence.

## 0.6.0 (2026-09-27)

Nine reliability improvements for headless runs and saved assets. The 86-check end-to-end suite passes on Blender 4.3.2 and 5.2.0 LTS.

### Added

- `.blend` version-mismatch diagnostics when an older Blender exits before emitting JSON.
- `verify` and `accept` findings for missing external image files.
- `schema --compact` for a smaller JSON command manifest.
- Poly Haven texture map results now identify connected and unused maps.

### Fixed

- Clean temporary scripts, safe-mode code and snapshot tiles after synchronous runs; detached supervisors clean scripts when Blender exits.
- Enforce detached `--timeout` independently of job polling and cancel the Blender process tree.
- Download only connectable Poly Haven texture maps by default, prefer OpenGL normal maps, and wire displacement maps to the material output.
- Reject empty or size-mismatched asset downloads and replace cache files atomically.
- Inspect compositor nodes through Blender 5's `compositing_node_group` property.
- Roll back objects partially created by a failed batch import before continuing.

## 0.5.0 (2026-09-19)

Nine additions make Blender automation easier to discover, gate, verify and hand to downstream tools. The suite now has 81 end-to-end checks and passes on Blender 4.3.2 and 5.2.0 LTS.

### Added

- **Version and capability conformance.** `doctor` reports import and export support separately for every interchange format, lists actionable build limitations, and the tested matrix now covers Blender 4.3 and 5.2. Unsupported operators such as USD export fail with a capability-specific error.
- **Deep interchange fidelity.** Export readback now compares faces, loops, material slots and non-constant colour-channel data in addition to the existing geometry, material, UV, shape-key and animation census. Colour-channel samples are included in the diagnostic detail.
- **Artifact proofs.** Rendered images, videos, sequences and exported models must exist and be non-empty. Results include SHA-256, byte size and actual format; videos include the container and codec, and sequences use a stable aggregate hash.
- `nodes find [--kind ...] [--search ...] [--limit N]` discovers the node types available in the running Blender. `nodes inspect [--group ...] [--blend f]` returns bounded node/socket/link graphs from node groups, materials, worlds and the compositor.
- `accept <spec.json> --blend scene.blend [--receipt result.json]` applies declarative object, type, frame-range, scene-health and snapshot-coverage requirements. The atomic receipt binds the result to the spec, source `.blend` and optional visual proof hashes. `render --accept spec.json` blocks before rendering when acceptance fails.
- **Safe-mode hardening.** The AST gate blocks Blender's live `script_directories` persistence surface, preference saving, reflection attributes and dynamic reflection builtins, including constant-name `getattr` access.
- **Persistent, attributable assets.** Poly Haven results include provider URL, CC0 license and cache location. `--maps a,b` limits texture downloads and `--pack` embeds downloaded images into the saved `.blend`.
- `install codex|claude|all|doctor [--global]` idempotently installs or verifies the generated agent skill. `schema --command a,b --effects read,files` emits only the requested command surface.
- `camera [name] [--blend f] [--frame N]` reports a pixel-aspect and sensor-shift aware intrinsic matrix, Blender and OpenCV world-to-camera matrices, coordinate conventions, and a principal-point reprojection check.

### Changed

- `render`, animation renders and `export` return a common `artifact` proof block.
- The machine-readable command schema and generated skill cover the four new commands and all new flags.

## 0.4.0 (2026-09-10)

Nine additions. Theme: **build, look and ship without writing bpy, and without outliving your own tool-call limit.** The suite grew from 35 to 71 checks, run green on Blender 5.1.1.

### Added

- `addon list [--all] | enable <module> [--no-persist] | disable <module> [--no-persist] | install <file.py|.zip> [--enable]`: add-ons and extensions headless. `enable` persists to user preferences by default; `install` handles legacy add-ons and extension packages (`blender_manifest.toml`, 4.2+). Every Blender-running command also accepts `--addons a,b` for one call; Blender's own `--addons` only warns on a missing module, so the wrapper re-checks and fails loudly, listing what is installed.
- `--detach` on `render`, `exec` and `run`, plus `job list | status <id> | wait <id> [--timeout sec] [--poll sec] | cancel <id>`. A detached run returns a job id at once; status reports frames done (and percent when the frame range was given) parsed from Blender's own console lines (`Fra:`, `Saved:`, `Append frame`, with the 5.x timestamp prefix), then the final result. Jobs live in `~/.cache/blender-cli/jobs` (`BLENDER_CLI_JOBS_DIR` overrides). `--timeout` on a detached run is enforced by `job status`.
- `snapshot [--blend f] --out sheet.png [--views ...] [--res WxH] [--shading random|material|solid] [--frame N]`: Workbench renders of front/right/top (orthographic, fitted to the scene bounds) and a fitted 3/4 perspective, tiled into one PNG, with per-view coverage (from the alpha channel), occupied bbox, luminance and a `blank` flag. Fails loudly when nothing is visible.
- `add <kind> ...` / `add --json '[...]'`: primitives (`cube sphere icosphere plane cylinder cone torus monkey`), `camera` (with `--look-at`), `light` (`--type --energy --color`), `empty`, `text`, all by name, batch in one launch, returning the objects as built.
- `keyframe <object> --frame N [--prop ...] [--value ...] [--interp ...] [--no-extend]` / `keyframe --json '[...]'`: sets and keys `location|rotation|scale` (rotation in degrees) or any dotted data path (`data.energy` keys the data block); extends the scene frame range to the keyed frame; reads legacy and slotted actions alike.
- `material <object> [--name] [--color r,g,b|#hex] [--roughness] [--metallic] [--alpha] [--emission] [--emission-strength]`: Principled BSDF with the 4.0+ socket names (falls back to older names), assigned to slot 0.
- `schema [--skill] [--out file]`: the whole command surface as JSON, each command annotated with effects (`read scene files code network prefs process`), flags, usage and summary; `--skill` renders a drop-in SKILL.md. The smoke suite fails if the spec set and the command set diverge.
- **API drift guard.** A table of known bpy moves keyed to the Blender version they landed in (`Action.fcurves` removal, `Scene.node_tree` → `compositing_node_group`, `use_nodes` deprecation, `import_scene.obj` / `import_mesh.stl` removals, both EEVEE renames, the 4.0 Principled socket renames, context-dict overrides, `Object.select`, `scene.objects.active`, HEMI lights, `"rotation"` as a data path). `exec --check` reports the rows that apply to the build in use as `api_drift`; a failed `exec`/`run` appends the matching hints. `doctor` reports the live `api` generation (`actions`, `compositor`, `eevee_engine_id`, `obj_io`, `stl_io`, `extensions`) and `addons_enabled`.
- `render --device auto` (OPTIX > CUDA > HIP > METAL > ONEAPI, else CPU) and `--threads N`; the render result now carries `device` (requested, type, names) and `threads`.
- `verify` mesh health, per mesh via bmesh: `loose_geometry`, `non_manifold`, `zero_area_faces`, `inconsistent_normals`, `inverted_normals`, `open_mesh` (info), `concave_collider` (error, for `UCX_`/`UBX_`/`USP_`/`UCP_`-prefixed objects, tested on a triangulated copy), `multires_not_last` (error), `mirror_after_subsurf`, `modifiers_pending` (info); stats under `verified.mesh`; `--no-mesh` skips the pass; meshes over 500k vertices are skipped with a note.
- Export fidelity census compares `animated` (objects with two or more keys) for glb/gltf/fbx, which round-trip animation; USD is written with animation (`export_animation`) but not judged on it, since Blender's USD importer does not read it back as keyframes. `--animations on|off` controls export; `exported.animation` reports objects, keyframes and whether it was written.

### Fixed

- **`scene` crashed on any animated file under Blender 5.x** (`'Action' object has no attribute 'fcurves'`): 4.4 introduced slotted actions and 5.0 removed the legacy accessor. A version-aware reader now serves `scene`, `keyframe` and the export census.

### Changed

- `scene` objects report `fcurves`, `keyframes` (keyframe points) and `frames` (first and last keyed frame) instead of a single `keyframes` field that actually counted F-curves.
- `TESTED_VERSIONS` lists only what this release's suite was actually run on (5.1). 4.3.2 and 5.2.0 were green at 0.3.0 and rejoin the matrix once `node test/smoke.mjs --blender <path>` passes on them again; `doctor` reports them `untested` until then, by design.
- Blender 5.1.1's own FBX importer fails on scenes containing lights; an FBX export of such a scene now reports `fidelity.checked: false` with that reason (documented; the exporter itself is fine).

## 0.3.0 (2026-07-25)

Blender 5.x support, and a release theme of **trust the output**: 0.1.0 and 0.2.0 built the pipeline (import, generate, render, export), and this one makes what comes out of it checkable. Six items, each mined from cited, recent pain in the agent-Blender ecosystem, and the whole surface is now exercised by a smoke suite run against both Blender 4.3.2 and 5.2.0.

### Added

- **Blender 5.x support, actually tested.** The suite runs green on 4.3.2 and 5.2.0, and `TESTED_VERSIONS` lists only versions it was really run against. `doctor` now reports `tested` or `untested` and never `supported` for a version nobody exercised, plus the matrix itself as `tested_versions`.
- `verify [--blend f] [--tolerance 0.001] [--fail-on error|warn|none]`: lint a scene before spending a render on it. Errors for a missing camera, empty meshes, NaN/infinite transforms and degenerate (zero) scale; warnings for negative and unapplied non-uniform scale, off-camera objects, and real overlaps; info for missing materials and lights. Two objects merely touching are **not** an overlap: interpenetration has to exceed `--tolerance` on all three axes, and the depth is reported so you can judge. (This is the redesign of the check deliberately dropped in 0.2.0 for being too noisy to act on.)
- **Export fidelity census.** `export` now reads the written file back into an empty scene and compares it against what went in, reporting `fidelity` with per-field scene-vs-file counts for meshes, verts, materials, UV layers, colour attributes and shape keys. Comparison is scoped to what each container can actually carry, so STL is never accused of losing materials it cannot hold. `--no-verify` skips the readback, `--strict` makes a degraded export a non-zero exit.
- `generate --image <ref.png|jpg|webp>`: image-to-3D from a reference photo, alongside the existing text-to-3D. Shares the polling, download and `--import` path; a text prompt given with `--image` is passed as the texture prompt.
- **Batch mode.** `render --batch "shots/*.blend" --out renders/ [--ext png]` and `export <out-dir> --batch "blends/*.blend" --format glb` run one file at a time and name each output after its source; `import --batch "assets/*.glb"` gathers many files into a single scene. Every item runs even if an earlier one fails, each result is reported per file, and the exit code is non-zero if any failed. `*` and `?` in the last path segment; no `**`.
- `doctor` reports `cycles_denoiser`, so a build with no OpenImageDenoise is visible before a render fails rather than after.
- `test/smoke.mjs`: 35 end-to-end checks against a real Blender (`node test/smoke.mjs [--blender <path>]`). This is what backs the tested-version matrix.

### Fixed

- **`render --engine eevee` was broken on Blender 5.x.** EEVEE shipped as `BLENDER_EEVEE`, gained `BLENDER_EEVEE_NEXT` in 4.2, then took the plain name back in 5.0 — and the hardcoded identifier meant every EEVEE render on 5.x died with `enum "BLENDER_EEVEE_NEXT" not found`. The engine is now resolved from the enum the running build advertises, so the next rename is survivable too. `doctor` had been calling 5.x "supported (tested on 4.3)" the whole time.
- **Cycles renders failed outright on builds without OpenImageDenoise.** Denoising is on by Blender's default and a build compiled without OIDN then aborts the render with "Failed to denoise", never hinting the setting was optional — which is how most distro packages ship, so a plain `render --engine cycles` on a server was dead on arrival. Denoising now stands down automatically when no denoiser exists (reported in the result), while an explicit `--denoise on` fails with an error that says why.
- Blender no longer inherits the agent's stdin. A child holding an inherited stdin pipe can block forever waiting on input nobody sends — the classic headless hang on Windows, where `--timeout` was the only thing ending the call.
- Windows binary discovery now also covers Steam, Microsoft Store, scoop and Chocolatey layouts, not just `Program Files\Blender Foundation`.
- EEVEE sample counts are located by probing the build rather than assuming `taa_render_samples`.

## 0.2.0 (2026-07-18)

Ports the remaining unique features from the experimental TypeScript branch into the canonical zero-dependency implementation, with the known gaps in that branch fixed. The TS branch is archived as tag `archive/ts-rewrite`.

### Added

- `import polyhaven:<id> [--type hdri|texture|model] [--res 1k|2k|4k]`: fetch and import Poly Haven assets. Models import with all glTF texture sidecars, HDRIs become the world environment (Background + Environment Texture nodes), textures become a Principled BSDF material with Base Color/Roughness/Metallic/Normal/Alpha wired and correct color spaces. Downloads cache in `~/.cache/blender-cli/polyhaven` and are skipped on size match (the TS branch re-downloaded every time).
- `generate "<prompt>" [--out f.glb] [--import] [--wait sec] [--backend meshy]`: text-to-3D via the Meshy API (`MESHY_API_KEY` from the environment or the CLI-local `.env`, which the TS branch ignored). Submits a preview task, polls every 5 s until `--wait` (default 300 s), downloads the GLB, and with `--import` chains straight into the scene. `MESHY_API_BASE` can point at a mock for testing.
- `exec`/`run` `--safe`: an in-Blender AST gate that refuses agent code containing banned imports (`os`, `subprocess`, `socket`, `shutil`, `sys`, `ctypes`, `urllib`, `http`), `eval`/`exec`/`__import__`, write-mode `open()` (including pathlib's positional `Path.open("w")`, which slipped through the TS gate), `getattr` escapes, and system/filesystem escape attributes. Violations come back structured in `result.violations`. Clean code runs in a namespace containing only `bpy`, `PARAMS`, `result` (the TS gate executed in the wrapper's globals, where the banned `os`/`sys` modules were already imported). `BLENDER_CLI_SAFE=1` makes safe mode the default; `--unsafe` overrides.
- Failed runs now include any partial `result` the agent set before the exception.

### Not ported (deliberately)

- The TS branch's `add`/`keyframe` verbs: they duplicate what `exec` does and cut against the core architecture decision that the agent writes the bpy.
- The TS branch's `verify` scene lint: its bounding-box overlap check fires on any object resting on another (touching counts as overlap), which makes it noisy on normal scenes. Recorded as an opportunity-graph candidate to redesign properly.

## 0.1.0 (2026-07-18)

The release that takes blender-cli from a headless executor to a full agent pipeline: assets in, animation out, renders you can verify, and guardrails around agent-authored code. Every item was mined from recurring, cited pain in the agent-Blender ecosystem and verified end-to-end against Blender 4.3.

### Added

- `import <file>`: pull assets into the scene: glTF/GLB, OBJ, FBX, STL, PLY, USD/USDA/USDC/USDZ, Alembic, Collada. Returns imported object names, types and vertex counts. Legacy operators are used automatically on Blender versions below 4.x.
- `export <out>`: hand the scene to the next tool: glTF/GLB, OBJ, FBX, STL, PLY, USD. Format from the extension, `--selected` for selection-only export. Returns path, format and byte size.
- `render --animation`: render the frame range to MP4/MOV/WEBM (via Blender's bundled ffmpeg) or to a PNG sequence for any other `--out`. `--frames 1..48` and `--fps N` control the range.
- Render control flags: `--engine cycles|eevee|workbench` (EEVEE maps to the right engine name per Blender version), `--device cpu|cuda|optix|metal|hip|oneapi`, `--denoise on|off` for GPU-less and CI boxes where OpenImageDenoise is missing.
- Verifiable render results: every render now returns `engine`, `resolution`, `samples`, `frame`/`frames`, `duration_ms` and `bytes` so the agent can confirm the output without a second round-trip.
- `exec --check` / `run --check`: compile agent code and flag risky calls (shell, subprocess, network, deletes, dynamic eval) without executing anything. Syntax errors come back structured with line and message.
- `--timeout <sec>` on every command: kills a hung Blender (SIGKILL) and returns `timed_out: true` instead of hanging the agent forever.
- Agent `print()` output is captured and returned as `logs` in the JSON result; every result carries `ms` (body execution time).
- `doctor` v2: cross-platform binary discovery (macOS app bundle, `/usr/bin`, snap, flatpak, Windows `Program Files`), a version-support verdict, and a capability report: available importers/exporters, ffmpeg video support, render engines, GPU compute devices. On failure it lists every path it searched.
- `scene` now also reports the render engine and resolution.
- `version` command.

### Fixed

- `render --samples` was parsed but silently ignored; it is now wired to Cycles and EEVEE sample counts.
- A Blender binary was previously only auto-detected on macOS; Linux and Windows installs now resolve without `BLENDER_BIN`. An explicitly pinned `--blender`/`BLENDER_BIN` path now fails loudly instead of silently falling back to a different install.
- The result contract is now collision-proof: the sentinel JSON line is base64-armored, so agent output containing the delimiter strings can no longer corrupt it, and NaN/Infinity floats serialize as strings instead of breaking the parse.
- Agent code now executes verbatim from its own file; multi-line string literals are no longer re-indented (which corrupted their content in 0.0.1).
- Uniform agent contract: every command (including usage errors and `--check` on non-compiling code) emits one JSON object on stdout with `ok`, and exit code 1 exactly when `ok` is false. `scene` no longer strips the envelope on success.
- `-H`/`--human` was documented but dead; it now pretty-prints on every command.
- Renders to an extension-less or non-PNG `--out` no longer misreport: the output format follows the extension (png, jpg, exr, tif, bmp, webp), and `rendered` always points at the file actually written.
- Stale frames from a previous animation render are cleaned before re-rendering to the same output; glob metacharacters in output paths no longer break result collection.

## 0.0.1 (2026-07-03)

- First slice: `doctor`, `new`, `exec`, `run`, `scene`, `render` (headless bpy executor with sentinel JSON contract).
