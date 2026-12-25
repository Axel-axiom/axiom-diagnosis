"""
AXIOM Lab — 「物有本末 · 3D 知识之树」Blender 5.3.1 Cinema-Grade 360° Sculpture Generator (v5.3 Master)
Final visual parity polish against reference art:
  1. Zero floating vein chords: every bough gold-vein fork starts tangentially ON the trunk-bough
     junction and hugs tightly along the bark groove (bleed radius tightened to 0.36 so trunk stays
     crisp brushed silver-obsidian with razor-sharp glowing molten-gold crevices!).
  2. Organic bridging bonsai cloud pads + hairline-tapered bough tips so zero bare or blunt stubs
     appear anywhere across 360° orbit.
  3. Graceful wide-sweeping buttress roots curving laterally and submerging smoothly deep beneath
     the rolling cloud sea (no blunt forward spikes poking the bottom frame!).
  4. High-detail fluted dark-obsidian bottom-left foreground hill with crisp carved golden river
     vein + sculpted craggy basalt framing cliffs at far-left & bottom-right corners.
  5. Rich multi-scale serrated alpine distant mountain range emerging softly across the 360° horizon.
"""

import os
import json
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix

OUT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GLB_PATH = os.path.join(OUT_DIR, "assets", "axiom_tree.glb")
ANCHORS_PATH = os.path.join(OUT_DIR, "src", "tree-anchors.json")
os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
os.makedirs(os.path.dirname(ANCHORS_PATH), exist_ok=True)

rng = random.Random(20261226)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def b_to_three(v):
    """Blender Z-up (x, y, z) -> Three.js Y-up (x, z, -y)."""
    return [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]


def catmull_rom(pts, t):
    n = len(pts) - 1
    if n < 1:
        return pts[0].copy()
    u = max(0.0, min(1.0, t)) * n
    i = min(int(u), n - 1)
    f = u - i
    p0 = pts[max(0, i - 1)]
    p1 = pts[i]
    p2 = pts[min(n, i + 1)]
    p3 = pts[min(n, i + 2)]
    f2 = f * f
    f3 = f2 * f
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * f
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * f3
    )


def sample_spline(pts, steps):
    return [catmull_rom(pts, i / steps) for i in range(steps + 1)]


def compute_frames(samples):
    n = len(samples)
    tangents = []
    for i in range(n):
        if i == 0:
            t = (samples[1] - samples[0]).normalized()
        elif i == n - 1:
            t = (samples[-1] - samples[-2]).normalized()
        else:
            t = (samples[i + 1] - samples[i - 1]).normalized()
        if t.length < 1e-6:
            t = Vector((0, 0, 1))
        tangents.append(t)

    ref = Vector((0, -1, 0)) if abs(tangents[0].dot(Vector((0, -1, 0)))) < 0.9 else Vector((1, 0, 0))
    N0 = (ref - tangents[0] * ref.dot(tangents[0])).normalized()
    B0 = tangents[0].cross(N0).normalized()
    frames = [(tangents[0], N0, B0)]

    for i in range(1, n):
        t_prev, n_prev, _ = frames[-1]
        t_cur = tangents[i]
        axis = t_prev.cross(t_cur)
        if axis.length > 1e-6:
            angle = math.acos(max(-1.0, min(1.0, t_prev.dot(t_cur))))
            rot = Matrix.Rotation(angle, 3, axis.normalized())
            n_cur = (rot @ n_prev).normalized()
        else:
            n_cur = n_prev.copy()
        n_cur = (n_cur - t_cur * n_cur.dot(t_cur)).normalized()
        b_cur = t_cur.cross(n_cur).normalized()
        frames.append((t_cur, n_cur, b_cur))
    return frames


def tube_radius_at(t, r_start, r_end, flare_base=0.0):
    base_r = r_start * ((1.0 - t) ** 0.95) + r_end * (t ** 0.95)
    if flare_base > 0.0 and t < 0.48:
        f = (1.0 - t / 0.48) ** 2.1
        base_r *= 1.0 + flare_base * f
    return base_r


def finalize_mesh_with_vertex_colors(name, bm, col_layer, mat):
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.faces.ensure_lookup_table()
    flat_colors = []
    if col_layer is not None:
        for f in bm.faces:
            for loop in f.loops:
                c = loop[col_layer]
                flat_colors.extend((float(c[0]), float(c[1]), float(c[2]), float(c[3])))
    bm.to_mesh(mesh)
    bm.free()

    if flat_colors:
        while len(mesh.color_attributes) > 0:
            mesh.color_attributes.remove(mesh.color_attributes[0])
        ca = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
        ca.data.foreach_set("color", flat_colors)
        mesh.color_attributes.active_color_index = 0
        mesh.color_attributes.render_color_index = 0

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def add_sculpted_tube(
    bm, uv_layer, col_layer, pts, r_start, r_end,
    steps=34, radial=16, flute_amp=0.16, flute_freq=7,
    twist_turns=0.45, flare_base=0.0, cap_end=True, u_scale=1.0, phase_seed=0.0,
    tier_code=0.0,
):
    samples = sample_spline(pts, steps)
    frames = compute_frames(samples)

    arc = [0.0]
    for i in range(1, len(samples)):
        arc.append(arc[-1] + (samples[i] - samples[i - 1]).length)
    total_len = max(arc[-1], 1e-5)

    rings = []
    radii = []
    ridge_vals = []
    for i, (pos, (T, N, B)) in enumerate(zip(samples, frames)):
        t = i / steps
        base_r = tube_radius_at(t, r_start, r_end, flare_base)
        radii.append(base_r)

        ring = []
        r_info = []
        twist = t * twist_turns * math.tau + phase_seed
        f_amp = flute_amp * (1.0 - 0.42 * t)
        for j in range(radial):
            ang = (j / radial) * math.tau
            r1 = math.sin(flute_freq * (ang + twist))
            r2 = 0.48 * math.sin((flute_freq * 2 - 1) * (ang - twist * 0.55) + 1.2)
            r3 = 0.24 * math.cos(3 * ang + t * 8.5 + phase_seed)
            raw = 0.58 * r1 + 0.28 * r2 + 0.14 * r3
            h_norm = math.copysign(abs(raw) ** 0.85, raw)
            r = base_r * (1.0 + f_amp * h_norm)
            offset = (N * math.cos(ang) + B * math.sin(ang)) * r
            ring.append(bm.verts.new(pos + offset))
            ao = max(0.05, min(1.0, 0.50 + 0.54 * h_norm))
            r_info.append(ao)
        rings.append((ring, arc[i] / total_len, t))
        ridge_vals.append(r_info)

    for i in range(len(rings) - 1):
        r0, v0, t0 = rings[i]
        r1, v1, t1 = rings[i + 1]
        rv0 = ridge_vals[i]
        rv1 = ridge_vals[i + 1]
        for j in range(radial):
            jn = (j + 1) % radial
            try:
                f = bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
                f.smooth = True
                u0 = (j / radial) * u_scale
                u1 = ((j + 1) / radial) * u_scale
                uvs = [
                    (u0, v0 * total_len * 0.48),
                    (u1, v0 * total_len * 0.48),
                    (u1, v1 * total_len * 0.48),
                    (u0, v1 * total_len * 0.48),
                ]
                aos = [rv0[j], rv0[jn], rv1[jn], rv1[j]]
                ts = [t0, t0, t1, t1]
                for loop, uv, ao, tf in zip(f.loops, uvs, aos, ts):
                    loop[uv_layer].uv = uv
                    loop[col_layer] = (ao, 0.0, min(1.0, tier_code * 0.55 + tf * 0.15), 1.0)
            except ValueError:
                pass

    if cap_end and len(rings) > 0:
        last_ring, _, _ = rings[-1]
        tip_v = bm.verts.new(samples[-1] + frames[-1][0] * (r_end * 0.35))
        for j in range(radial):
            jn = (j + 1) % radial
            try:
                f = bm.faces.new((last_ring[j], last_ring[jn], tip_v))
                f.smooth = True
                for loop in f.loops:
                    loop[col_layer] = (0.45, 0.0, min(1.0, tier_code * 0.55 + 0.15), 1.0)
            except ValueError:
                pass

    return samples, frames, radii


def make_material(name, base_color, metallic=0.25, roughness=0.45, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def value_noise_2d(x, y):
    ix = math.floor(x)
    iy = math.floor(y)
    fx = x - ix
    fy = y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)

    def h(px, py):
        n = math.sin(px * 127.1 + py * 311.7) * 43758.5453123
        return n - math.floor(n)

    a = h(ix, iy)
    b = h(ix + 1, iy)
    c = h(ix, iy + 1)
    d = h(ix + 1, iy + 1)
    return (a * (1.0 - ux) + b * ux) * (1.0 - uy) + (c * (1.0 - ux) + d * ux) * uy


def ridged_fbm(x, y, octaves=4):
    val = 0.0
    amp = 0.55
    freq = 1.0
    weight = 1.0
    for _ in range(octaves):
        n = 1.0 - abs(value_noise_2d(x * freq, y * freq) * 2.0 - 1.0)
        n = n * n * weight
        weight = max(0.25, min(1.0, n * 1.6))
        val += n * amp
        nx = x * 0.80 - y * 0.60 + 17.3
        ny = x * 0.60 + y * 0.80 - 9.1
        x, y = nx, ny
        freq *= 2.08
        amp *= 0.48
    return val


def build_hq_tree_and_veins():
    bm_wood = bmesh.new()
    uv_wood = bm_wood.loops.layers.uv.new("UVMap")
    col_wood = bm_wood.loops.layers.float_color.new("Col")

    bm_vein = bmesh.new()
    uv_vein = bm_vein.loops.layers.uv.new("UVMap")

    canopy_pads = []

    def add_pad(pos_b, rx, ry, rz, group="process", tier="top", sun_bias=None, density=1.0):
        if sun_bias is None:
            sun_bias = max(0.0, min(1.0, (-pos_b.x + 1.0) / 6.5))
        canopy_pads.append({
            "pos": b_to_three(pos_b),
            "rx": round(rx, 3),
            "ry": round(ry, 3),
            "rz": round(rz, 3),
            "group": group,
            "tier": tier,
            "sun": round(sun_bias, 3),
            "density": round(density, 2),
        })

    # ------------------------------------------------------------------
    # 1. MASSIVE BRAIDED SILVER-OBSIDIAN TRUNK (Core + 12 flowing muscle strands)
    # ------------------------------------------------------------------
    trunk_pts = [
        Vector((1.05, 0.08, -1.95)),
        Vector((1.28, 0.02, -0.82)),
        Vector((1.72, -0.06, 0.05)),
        Vector((2.04, -0.10, 0.92)),
        Vector((1.88, -0.04, 1.78)),
        Vector((1.48, 0.04, 2.38)),
        Vector((1.02, 0.12, 2.86)),
    ]
    tr_s, tr_f, tr_r = add_sculpted_tube(
        bm_wood, uv_wood, col_wood, trunk_pts,
        r_start=1.04, r_end=0.14,
        steps=58, radial=32,
        flute_amp=0.19, flute_freq=10, twist_turns=0.52, flare_base=0.72,
        phase_seed=0.40, tier_code=0.0,
    )

    for m_i in range(12):
        ang0 = (m_i / 12.0) * math.tau + 0.18
        m_pts = []
        for k in range(11):
            tf = k / 10.0
            idx = min(len(tr_s) - 1, int(tf * (len(tr_s) - 1)))
            pos = tr_s[idx]
            _, N, B = tr_f[idx]
            ang = ang0 + tf * 2.35 + math.sin(tf * 4.8 + m_i) * 0.24
            rad_mul = 0.87 if tf > 0.16 else (1.15 - tf * 1.6)
            offset = (N * math.cos(ang) + B * math.sin(ang)) * (tr_r[idx] * rad_mul)
            m_pts.append(pos + offset)
        add_sculpted_tube(
            bm_wood, uv_wood, col_wood, m_pts,
            r_start=0.27 + (m_i % 3) * 0.045, r_end=0.045,
            steps=28, radial=10,
            flute_amp=0.12, flute_freq=4, twist_turns=0.28, flare_base=0.28,
            phase_seed=m_i * 1.15, tier_code=0.08,
        )

    # ------------------------------------------------------------------
    # 2. WIDE-SWEEPING BUTTRESS ROOTS (Curving laterally & plunging smoothly UNDER the cloud sea!)
    #    ZERO short pointed spikes poking toward the bottom screen edge!
    # ------------------------------------------------------------------
    hero_root_pts = [
        Vector((1.35, -0.10, -0.25)),
        Vector((0.66, -0.44, -0.78)),
        Vector((-0.24, -0.76, -1.08)),
        Vector((-1.32, -1.04, -1.24)),
        Vector((-2.55, -1.26, -1.46)),
        Vector((-3.85, -1.42, -2.18)),
    ]
    hr_s, hr_f, hr_r = add_sculpted_tube(
        bm_wood, uv_wood, col_wood, hero_root_pts,
        r_start=0.52, r_end=0.10,
        steps=40, radial=16,
        flute_amp=0.16, flute_freq=6, twist_turns=0.36, flare_base=0.26,
        phase_seed=0.25, tier_code=0.08,
    )

    root_specs = [
        # Sweeping majestic left arches submerging deeply into mist (exact reference gesture!)
        ([Vector((1.12, -0.02, -0.22)), Vector((0.18, 0.02, -0.74)), Vector((-1.05, 0.22, -1.00)), Vector((-2.52, 0.14, -1.14)), Vector((-4.08, 0.32, -1.44)), Vector((-5.55, 0.52, -2.25))], 0.46, 0.08),
        ([Vector((1.18, -0.12, -0.34)), Vector((0.24, -0.36, -0.88)), Vector((-0.94, -0.58, -1.14)), Vector((-2.30, -0.44, -1.36)), Vector((-3.85, -0.58, -2.22))], 0.38, 0.07),
        ([Vector((1.05, 0.16, -0.34)), Vector((-0.18, 0.58, -0.88)), Vector((-1.62, 0.92, -1.18)), Vector((-3.18, 1.24, -1.52)), Vector((-4.65, 1.56, -2.25))], 0.38, 0.07),
        # Graceful front-oblique arching roots that sweep WIDE left/right & plunge gently below -2.2!
        ([Vector((1.22, -0.18, -0.38)), Vector((0.72, -0.78, -0.88)), Vector((-0.05, -1.38, -1.24)), Vector((-1.02, -1.85, -1.56)), Vector((-2.15, -2.18, -2.28))], 0.38, 0.07),
        ([Vector((1.48, -0.22, -0.40)), Vector((1.66, -0.88, -0.92)), Vector((2.08, -1.52, -1.32)), Vector((2.75, -1.96, -1.68)), Vector((3.58, -2.22, -2.28))], 0.35, 0.07),
        # Grand wide right-flank sweeping roots curling across the right cloud sea!
        ([Vector((1.65, -0.16, -0.32)), Vector((2.28, -0.56, -0.82)), Vector((3.12, -0.88, -1.10)), Vector((4.05, -1.24, -1.42)), Vector((5.12, -1.52, -2.25))], 0.43, 0.08),
        ([Vector((1.72, -0.04, -0.28)), Vector((2.62, -0.12, -0.76)), Vector((3.68, -0.34, -1.04)), Vector((4.82, -0.18, -1.36)), Vector((6.08, -0.46, -2.26))], 0.45, 0.08),
        ([Vector((1.76, 0.12, -0.32)), Vector((2.78, 0.32, -0.78)), Vector((3.98, 0.62, -1.08)), Vector((5.22, 0.46, -1.44)), Vector((6.45, 0.74, -2.28))], 0.42, 0.08),
        ([Vector((1.66, 0.34, -0.40)), Vector((2.68, 1.02, -0.88)), Vector((3.88, 1.68, -1.26)), Vector((5.25, 2.22, -2.25))], 0.36, 0.07),
        ([Vector((1.12, 0.38, -0.42)), Vector((0.02, 1.15, -0.92)), Vector((-1.36, 1.78, -1.28)), Vector((-2.95, 2.25, -2.25))], 0.34, 0.07),
        ([Vector((1.48, 0.42, -0.42)), Vector((1.55, 1.32, -0.92)), Vector((1.78, 2.38, -1.36)), Vector((2.15, 3.45, -2.26))], 0.34, 0.07),
        # Secondary curling root forks slipping smoothly beneath clouds
        ([Vector((-1.05, 0.22, -1.00)), Vector((-1.92, -0.22, -1.24)), Vector((-3.05, -0.06, -1.52)), Vector((-4.25, -0.32, -2.26))], 0.23, 0.05),
        ([Vector((-1.32, -1.04, -1.24)), Vector((-2.15, -1.54, -1.48)), Vector((-3.15, -1.96, -2.26))], 0.21, 0.05),
        ([Vector((3.12, -0.88, -1.10)), Vector((3.72, -1.46, -1.44)), Vector((4.45, -2.02, -2.26))], 0.21, 0.05),
        ([Vector((3.68, -0.34, -1.04)), Vector((4.42, -0.88, -1.38)), Vector((5.38, -1.22, -2.25))], 0.20, 0.05),
        ([Vector((3.98, 0.62, -1.08)), Vector((4.82, 1.12, -1.42)), Vector((5.85, 1.44, -2.26))], 0.20, 0.05),
        ([Vector((-2.52, 0.14, -1.14)), Vector((-3.35, 0.72, -1.42)), Vector((-4.35, 1.05, -2.24))], 0.19, 0.05),
    ]
    for idx, (rpts, rs, re) in enumerate(root_specs):
        add_sculpted_tube(
            bm_wood, uv_wood, col_wood, rpts,
            r_start=rs, r_end=re,
            steps=26, radial=12,
            flute_amp=0.14, flute_freq=5, twist_turns=0.30, flare_base=0.18,
            phase_seed=idx * 1.15, tier_code=0.14,
        )

    # ------------------------------------------------------------------
    # 3. ZERO-STUB CALLIGRAPHY BRANCHING & LUSH LAYERED CLOUD CANOPY
    # ------------------------------------------------------------------
    def spawn_twig_cradle(origin, dir_v, radius, group, pad_rx=1.05, pad_ry=0.46, pad_rz=0.88, pad_tier="top", num_twigs=5, sun_bias=None):
        d_flat = Vector((dir_v.x, dir_v.y, dir_v.z * 0.22))
        if d_flat.length < 0.05:
            d_flat = Vector((1.0, 0.0, 0.0))
        d_flat.normalize()
        up = Vector((0, 0, 1))
        side = d_flat.cross(up)
        if side.length < 0.05:
            side = Vector((0, 1, 0))
        side.normalize()

        pad_center = origin + d_flat * (pad_rx * 0.30) + Vector((0, 0, pad_ry * 0.34))
        add_pad(pad_center, rx=pad_rx, ry=pad_ry, rz=pad_rz, group=group, tier=pad_tier, sun_bias=sun_bias, density=1.0)

        for k in range(num_twigs):
            frac = ((k / max(1, num_twigs - 1)) - 0.5) * 2.0
            spread = frac * 0.82 + rng.uniform(-0.12, 0.12)
            t_dir = (d_flat * 0.82 + side * spread).normalized()
            reach = min(pad_rx, pad_rz) * rng.uniform(0.42, 0.68)

            p0 = origin + Vector((0, 0, -0.03))
            p1 = origin + t_dir * (reach * 0.42) + Vector((0, 0, -0.04))
            p2 = origin + t_dir * (reach * 0.78) + side * rng.uniform(-0.08, 0.08) + Vector((0, 0, 0.06))
            p3 = origin + t_dir * reach + Vector((0, 0, 0.12))

            add_sculpted_tube(
                bm_wood, uv_wood, col_wood, [p0, p1, p2, p3],
                r_start=min(radius, 0.045), r_end=0.006,
                steps=9, radial=6,
                flute_amp=0.05, flute_freq=3, twist_turns=0.14,
                phase_seed=rng.uniform(0, 6.28), tier_code=0.84,
            )

            if rng.random() < 0.70:
                sub_s = (1 if k % 2 == 0 else -1) * rng.uniform(0.32, 0.56)
                f_dir = (t_dir + side * sub_s).normalized()
                fp1 = p1 + f_dir * (reach * 0.28) + Vector((0, 0, 0.02))
                fp2 = p1 + f_dir * (reach * 0.48) + Vector((0, 0, 0.09))
                add_sculpted_tube(
                    bm_wood, uv_wood, col_wood, [p1, fp1, fp2],
                    r_start=min(radius * 0.48, 0.022), r_end=0.005,
                    steps=6, radial=5,
                    flute_amp=0.03, flute_freq=2, twist_turns=0.0,
                    phase_seed=rng.uniform(0, 6.28), tier_code=1.0,
                )

    def add_primary_bough(pts, r0, r1, limbs, group="process", steps=36, radial=16, tip_pad=(1.05, 0.44, 0.88, "mid")):
        samples, frames, radii = add_sculpted_tube(
            bm_wood, uv_wood, col_wood, pts,
            r_start=r0, r_end=r1,
            steps=steps, radial=radial,
            flute_amp=0.14, flute_freq=7, twist_turns=0.38,
            phase_seed=rng.uniform(0, 6.28), tier_code=0.22,
        )
        tip_dir = (samples[-1] - samples[-4]).normalized()
        spawn_twig_cradle(
            samples[-1], tip_dir, r1 * 0.85, group=group,
            pad_rx=tip_pad[0], pad_ry=tip_pad[1], pad_rz=tip_pad[2], pad_tier=tip_pad[3], num_twigs=5,
        )

        for t_frac, mid_off, tip_off, lr0, prx, pry, prz, pad_t in limbs:
            idx = min(len(samples) - 1, max(1, int(t_frac * (len(samples) - 1))))
            p0 = samples[idx]
            p1 = p0 + mid_off
            p2 = p0 + tip_off
            l_samples, _, _ = add_sculpted_tube(
                bm_wood, uv_wood, col_wood, [p0, p1, p2],
                r_start=lr0, r_end=max(0.012, lr0 * 0.18),
                steps=16, radial=8,
                flute_amp=0.09, flute_freq=4, twist_turns=0.24,
                phase_seed=rng.uniform(0, 6.28), tier_code=0.55,
            )
            ldir = (l_samples[-1] - l_samples[-4]).normalized()
            spawn_twig_cradle(
                l_samples[-1], ldir, max(0.015, lr0 * 0.22), group=group,
                pad_rx=prx, pad_ry=pry, pad_rz=prz, pad_tier=pad_t, num_twigs=5,
            )

        return samples, frames, radii

    # BOUGH 1: ICONIC LOW-SWEEPING S-CURVE LEFT HERO BOUGH
    bl_s, bl_f, bl_r = add_primary_bough(
        [
            Vector((1.84, -0.05, 1.54)),
            Vector((0.68, -0.22, 1.88)),
            Vector((-0.88, -0.26, 1.48)),
            Vector((-2.58, -0.18, 1.38)),
            Vector((-4.22, -0.04, 1.98)),
            Vector((-5.72, 0.10, 2.74)),
        ],
        r0=0.45, r1=0.022, group="vsepr", steps=44, radial=18,
        tip_pad=(1.38, 0.58, 1.08, "mid"),
        limbs=[
            (0.28, Vector((-0.62, 0.36, -0.20)), Vector((-1.42, 0.52, -0.04)), 0.12, 1.08, 0.42, 0.88, "under"),
            (0.44, Vector((-0.65, -0.44, 0.38)), Vector((-1.36, -0.68, 0.72)), 0.13, 1.20, 0.50, 0.96, "mid"),
            (0.58, Vector((-0.78, 0.44, 0.52)), Vector((-1.62, 0.74, 1.02)), 0.12, 1.30, 0.56, 1.04, "top"),
            (0.75, Vector((-0.74, -0.34, 0.40)), Vector((-1.45, -0.56, 0.80)), 0.10, 1.26, 0.54, 1.00, "mid"),
            (0.88, Vector((-0.65, 0.30, 0.44)), Vector((-1.25, 0.48, 0.86)), 0.08, 1.22, 0.50, 0.95, "top"),
        ],
    )

    # BOUGH 2: UPPER-LEFT ARCHING GRAND BOUGH (gracefully gnarled wave, never rigid!)
    add_primary_bough(
        [
            Vector((1.52, 0.04, 2.26)),
            Vector((0.46, 0.10, 2.86)),
            Vector((-0.86, 0.16, 3.16)),
            Vector((-2.35, 0.22, 3.44)),
            Vector((-3.88, 0.26, 3.74)),
        ],
        r0=0.28, r1=0.018, group="vsepr",
        tip_pad=(1.30, 0.56, 1.00, "top"),
        limbs=[
            (0.32, Vector((-0.44, -0.46, 0.34)), Vector((-0.98, -0.82, 0.66)), 0.10, 1.20, 0.52, 0.98, "top"),
            (0.52, Vector((-0.64, 0.48, 0.42)), Vector((-1.36, 0.86, 0.80)), 0.10, 1.28, 0.56, 1.04, "top"),
            (0.74, Vector((-0.56, -0.34, 0.34)), Vector((-1.18, -0.62, 0.66)), 0.08, 1.18, 0.50, 0.96, "top"),
        ],
    )

    # BOUGH 3: CENTRAL APEX CROWN BOUGH (tapers cleanly inside the upper ivory canopy — zero blunt end!)
    bt_s, bt_f, bt_r = add_primary_bough(
        [
            Vector((1.40, 0.06, 2.40)),
            Vector((0.98, 0.02, 3.06)),
            Vector((0.44, -0.06, 3.60)),
            Vector((-0.24, -0.10, 3.92)),
            Vector((-0.98, -0.04, 4.08)),
        ],
        r0=0.25, r1=0.016, group="process",
        tip_pad=(1.36, 0.58, 1.05, "top"),
        limbs=[
            (0.34, Vector((0.68, -0.40, 0.34)), Vector((1.44, -0.72, 0.68)), 0.10, 1.30, 0.56, 1.04, "top"),
            (0.55, Vector((0.64, 0.48, 0.40)), Vector((1.36, 0.92, 0.76)), 0.10, 1.34, 0.58, 1.06, "top"),
            (0.78, Vector((-0.46, 0.44, 0.30)), Vector((-0.98, 0.82, 0.58)), 0.08, 1.20, 0.52, 0.98, "top"),
            (0.90, Vector((0.36, -0.46, 0.24)), Vector((0.78, -0.78, 0.46)), 0.07, 1.14, 0.48, 0.92, "top"),
        ],
    )

    # BOUGH 4: UPPER-RIGHT ARCHITECTURAL BOUGH (carries subtle gold highlight fork!)
    br_s, br_f, br_r = add_primary_bough(
        [
            Vector((1.90, -0.02, 1.84)),
            Vector((2.68, -0.08, 2.48)),
            Vector((3.64, -0.10, 2.98)),
            Vector((4.68, -0.02, 3.30)),
            Vector((5.70, 0.12, 3.48)),
        ],
        r0=0.32, r1=0.018, group="crystal",
        tip_pad=(1.32, 0.54, 1.00, "mid"),
        limbs=[
            (0.28, Vector((0.40, -0.46, 0.44)), Vector((0.88, -0.80, 0.88)), 0.11, 1.24, 0.54, 0.98, "top"),
            (0.50, Vector((0.52, 0.52, 0.46)), Vector((1.12, 0.94, 0.88)), 0.11, 1.26, 0.56, 1.02, "top"),
            (0.72, Vector((0.62, -0.36, 0.32)), Vector((1.26, -0.66, 0.62)), 0.09, 1.16, 0.48, 0.94, "top"),
            (0.88, Vector((0.48, 0.32, 0.24)), Vector((0.98, 0.58, 0.48)), 0.07, 1.06, 0.46, 0.88, "mid"),
        ],
    )

    # BOUGH 5: LOWER-RIGHT SWEEPING FLANK BOUGH
    blr_s, blr_f, blr_r = add_primary_bough(
        [
            Vector((1.98, -0.04, 1.22)),
            Vector((2.94, -0.14, 1.44)),
            Vector((4.04, -0.08, 1.52)),
            Vector((5.14, 0.04, 1.80)),
            Vector((5.98, 0.18, 2.15)),
        ],
        r0=0.25, r1=0.018, group="crystal",
        tip_pad=(1.18, 0.48, 0.90, "mid"),
        limbs=[
            (0.46, Vector((0.55, -0.36, 0.28)), Vector((1.15, -0.64, 0.54)), 0.09, 1.08, 0.44, 0.86, "mid"),
            (0.70, Vector((0.58, 0.42, 0.30)), Vector((1.18, 0.76, 0.62)), 0.08, 1.10, 0.46, 0.88, "mid"),
        ],
    )

    # BOUGH 6 & 7: FULL 360° BACK-DEPTH SCULPTURAL BOUGHS
    add_primary_bough(
        [
            Vector((1.55, 0.24, 2.02)),
            Vector((1.15, 1.12, 2.66)),
            Vector((0.55, 1.98, 3.16)),
            Vector((-0.18, 2.65, 3.48)),
        ],
        r0=0.25, r1=0.018, group="process",
        tip_pad=(1.30, 0.56, 1.06, "top"),
        limbs=[
            (0.44, Vector((-0.68, 0.42, 0.36)), Vector((-1.42, 0.74, 0.70)), 0.09, 1.24, 0.52, 1.04, "top"),
            (0.72, Vector((0.76, 0.42, 0.36)), Vector((1.58, 0.76, 0.70)), 0.09, 1.24, 0.52, 1.04, "top"),
        ],
    )

    add_primary_bough(
        [
            Vector((1.78, 0.28, 1.56)),
            Vector((2.42, 1.15, 2.02)),
            Vector((3.22, 1.92, 2.48)),
            Vector((4.05, 2.45, 2.78)),
        ],
        r0=0.20, r1=0.016, group="crystal",
        tip_pad=(1.18, 0.50, 0.98, "mid"),
        limbs=[
            (0.55, Vector((-0.55, 0.48, 0.30)), Vector((-1.15, 0.88, 0.62)), 0.08, 1.14, 0.48, 0.94, "mid"),
        ],
    )

    # BOUGH 8: LOWER-MID-LEFT SHADOWED TIER BOUGH
    add_primary_bough(
        [
            Vector((1.52, 0.20, 1.18)),
            Vector((0.62, 0.32, 1.24)),
            Vector((-0.48, 0.40, 1.18)),
            Vector((-1.42, 0.48, 1.26)),
        ],
        r0=0.18, r1=0.016, group="vsepr",
        tip_pad=(1.06, 0.40, 0.84, "under"),
        limbs=[
            (0.56, Vector((-0.44, 0.26, 0.16)), Vector((-0.92, 0.44, 0.30)), 0.07, 0.94, 0.38, 0.78, "under"),
        ],
    )

    # Bridging & silhouette cloud pads (softly nestling upper trunk forks & crowning the lush canopy!)
    for p, rx, ry, rz, grp, tr, den in [
        # Outer lacy silhouette clouds
        (Vector((-5.95, 0.08, 3.05)), 1.08, 0.48, 0.88, "vsepr", "mid", 0.95),
        (Vector((-4.75, -0.10, 3.52)), 1.22, 0.54, 0.94, "vsepr", "top", 1.00),
        (Vector((-2.65, -0.12, 4.10)), 1.28, 0.56, 0.98, "vsepr", "top", 1.00),
        (Vector((0.35, -0.06, 4.46)), 1.40, 0.60, 1.06, "process", "top", 1.05),
        (Vector((2.75, -0.05, 4.20)), 1.34, 0.58, 1.02, "process", "top", 1.00),
        (Vector((4.85, 0.06, 3.75)), 1.18, 0.50, 0.92, "crystal", "top", 0.95),
        (Vector((6.15, 0.14, 2.48)), 1.00, 0.44, 0.84, "crystal", "mid", 0.90),
        (Vector((-1.45, 1.55, 3.65)), 1.26, 0.54, 1.04, "vsepr", "top", 0.95),
        (Vector((2.35, 1.65, 3.62)), 1.26, 0.54, 1.04, "crystal", "top", 0.95),
        # Lower bridging blossom clusters seamlessly embracing the upper trunk crown & mid-bough shoulders!
        (Vector((0.45, 0.12, 3.38)), 1.22, 0.48, 0.96, "process", "mid", 0.92),
        (Vector((1.88, 0.18, 3.12)), 1.18, 0.48, 0.92, "process", "mid", 0.90),
        (Vector((-1.65, 0.15, 2.75)), 1.12, 0.44, 0.88, "vsepr", "mid", 0.88),
        (Vector((3.25, 0.18, 2.72)), 1.08, 0.42, 0.86, "crystal", "mid", 0.88),
    ]:
        add_pad(p, rx, ry, rz, group=grp, tier=tr, density=den)

    # ------------------------------------------------------------------
    # 4. ZERO-FLOATING-CHORD MOLTEN-GOLD FILIGREE VEIN
    #    Matches reference photo: dramatic golden river along foreground ridge -> hero root ->
    #    trunk S-groove -> delicate hairline gold rim along upper-right & crown boughs!
    # ------------------------------------------------------------------
    vein_sample_pts_all = []

    def add_vein_strand(pts, r0, r1, u_start=0.0, u_end=1.0, steps=80, radial=8):
        samples = sample_spline(pts, steps)
        vein_sample_pts_all.extend(samples[::2])
        frames = compute_frames(samples)
        rings = []
        for i, (pos, (T, N, B)) in enumerate(zip(samples, frames)):
            t = i / steps
            rad = r0 * (1.0 - t) + r1 * t
            u_val = u_start + (u_end - u_start) * t
            ring = []
            for j in range(radial):
                ang = (j / radial) * math.tau
                ring.append(bm_vein.verts.new(pos + (N * math.cos(ang) + B * math.sin(ang)) * rad))
            rings.append((ring, u_val))
        for i in range(len(rings) - 1):
            rA, uA = rings[i]
            rB, uB = rings[i + 1]
            for j in range(radial):
                jn = (j + 1) % radial
                try:
                    f = bm_vein.faces.new((rA[j], rA[jn], rB[jn], rB[j]))
                    f.smooth = True
                    f.loops[0][uv_vein].uv = (uA, j / radial)
                    f.loops[1][uv_vein].uv = (uA, (j + 1) / radial)
                    f.loops[2][uv_vein].uv = (uB, (j + 1) / radial)
                    f.loops[3][uv_vein].uv = (uB, j / radial)
                except ValueError:
                    pass

    def front_surface_pts(samples, radii, t_min, t_max, sx0=0.0, sx1=0.0, lift_z=0.0, pad=0.008):
        n = len(samples) - 1
        i0 = max(0, int(round(t_min * n)))
        i1 = min(n, int(round(t_max * n)))
        span = max(1, i1 - i0)
        pts = []
        for i in range(i0, i1 + 1):
            f = (i - i0) / span
            sx = sx0 + (sx1 - sx0) * f
            d = Vector((sx, -1.0, lift_z)).normalized()
            # Hug tightly onto the sculpted bark groove (1.035x radius -> carved IN, zero floating wires!)
            pts.append(samples[i] + d * (radii[i] * 1.035 + pad))
        return pts

    # 1. Foreground crisp molten-gold river mathematically seated right ON the bottom-left fluted hill surface!
    #    Hill params: cx=-4.35, cy=-2.52, cz=-2.42, sx=4.35, sy=1.88, sz=1.42, rot_z=0.18
    fg_ridge_vein = []
    cos_h, sin_h = math.cos(0.18), math.sin(0.18)
    for k in range(11):
        u = k / 10.0
        fx = -0.68 + u * 1.18   # sweep cleanly from far-left into lower-center mist
        fy = -0.14 + 0.24 * math.sin(u * 2.5)
        fall = (max(0.0, 1.0 - fx * fx) * max(0.0, 1.0 - fy * fy)) ** 0.82
        wave = math.sin(fy * 15.0 + math.sin(fx * 2.6 + 1.2) * 1.8)
        fine = 0.42 * math.sin(fy * 34.0 - fx * 5.0 + 2.4)
        flute = 0.68 * wave + 0.32 * fine
        wz = -2.42 + fall * 1.42 * (0.90 + 0.13 * flute) + 0.018
        lx, ly = fx * 4.35, fy * 1.88
        wx = -4.35 + lx * cos_h - ly * sin_h
        wy = -2.52 + lx * sin_h + ly * cos_h
        fg_ridge_vein.append(Vector((wx, wy, wz)))
    add_vein_strand(fg_ridge_vein, r0=0.024, r1=0.010, u_start=0.0, u_end=0.28, steps=64, radial=8)

    # 2. Hero root -> sweeping S-groove climbing up the main trunk!
    root_surf = front_surface_pts(hr_s, hr_r, 0.10, 0.80, sx0=-0.06, sx1=-0.02, lift_z=0.68, pad=0.008)
    root_surf.reverse()
    trunk_surf = front_surface_pts(tr_s, tr_r, 0.22, 0.82, sx0=-0.26, sx1=0.32, lift_z=0.05, pad=0.010)

    main_vein_pts = root_surf[::3] + trunk_surf[::3]
    add_vein_strand(main_vein_pts, r0=0.024, r1=0.015, u_start=0.18, u_end=0.68, steps=110, radial=8)

    # 3. Delicate hairline gold forks starting TANGENTIALLY on the bough base (ZERO air-bridging chords!)
    #    Right-upper bough carries the elegant thin golden line seen in the reference photo!
    right_pts = front_surface_pts(br_s, br_r, 0.02, 0.88, sx0=0.0, sx1=0.0, lift_z=0.42, pad=0.006)[::3]
    add_vein_strand(right_pts, r0=0.013, r1=0.004, u_start=0.62, u_end=1.0, steps=54, radial=6)

    #    Subtle fine golden hairline along upper crown bough
    top_pts = front_surface_pts(bt_s, bt_r, 0.04, 0.78, sx0=0.02, sx1=-0.06, lift_z=0.15, pad=0.006)[::3]
    add_vein_strand(top_pts, r0=0.010, r1=0.003, u_start=0.64, u_end=1.0, steps=42, radial=6)

    #    Ultra-delicate hairline along left hero bough top crease (no thick yellow cable!)
    left_pts = front_surface_pts(bl_s, bl_r, 0.04, 0.76, sx0=0.0, sx1=0.0, lift_z=0.55, pad=0.006)[::3]
    add_vein_strand(left_pts, r0=0.008, r1=0.003, u_start=0.60, u_end=0.96, steps=52, radial=6)

    # Tightly localized warm golden bounce bleed (radius 0.38 -> keeps bark crisp silver-charcoal!)
    for f in bm_wood.faces:
        for loop in f.loops:
            co = loop.vert.co
            min_d2 = 9.0
            for vp in vein_sample_pts_all:
                dx = co.x - vp.x
                if abs(dx) > 0.40:
                    continue
                dy = co.y - vp.y
                if abs(dy) > 0.40:
                    continue
                dz = co.z - vp.z
                if abs(dz) > 0.40:
                    continue
                d2 = dx * dx + dy * dy + dz * dz
                if d2 < min_d2:
                    min_d2 = d2
            bleed = max(0.0, 1.0 - math.sqrt(min_d2) / 0.38) ** 2.6
            c = loop[col_wood]
            loop[col_wood] = (c[0], bleed, c[2], 1.0)

    finalize_mesh_with_vertex_colors(
        "AxiomTreeWood", bm_wood, col_wood,
        make_material("MatObsidianBark", (0.45, 0.44, 0.46), metallic=0.30, roughness=0.44),
    )

    finalize_mesh_with_vertex_colors(
        "AxiomGoldVein", bm_vein, None,
        make_material("MatGoldVein", (1.0, 0.84, 0.42), metallic=0.15, roughness=0.15, emission=(1.0, 0.74, 0.26), emission_strength=2.8),
    )

    return canopy_pads, fg_ridge_vein


def build_foreground_and_horizon_mountains(fg_vein_pts):
    """
    Cinema 3-layer terrain:
      1. AxiomForegroundCliffs:
         - Boldly fluted bottom-left dark wood/obsidian foreground hill carrying the crisp golden vein!
         - Sculpted dark craggy basalt corner cliffs framing far-left & bottom-right corners
      2. AxiomHorizonRange:
         - Continuous 360° serrated multi-peak alpine distant mountain range rising delicately
           out of the expansive white sea of clouds!
    """
    bm_fg = bmesh.new()
    uv_fg = bm_fg.loops.layers.uv.new("UVMap")
    col_fg = bm_fg.loops.layers.float_color.new("Col")

    def add_sculpted_fg_hill(cx, cy, cz, sx, sy, sz, rot_z=0.0, seg_x=56, seg_y=34, seed=1.0, fluted=False):
        verts = []
        ridge_ao = []
        cos_r, sin_r = math.cos(rot_z), math.sin(rot_z)
        for iy in range(seg_y + 1):
            row = []
            ao_row = []
            fy = (iy / seg_y) * 2.0 - 1.0
            for ix in range(seg_x + 1):
                fx = (ix / seg_x) * 2.0 - 1.0
                fall = (max(0.0, 1.0 - fx * fx) * max(0.0, 1.0 - fy * fy)) ** 0.82
                if fluted:
                    # Deep dramatic swirling root-bark striations matching photo's bottom-left foreground!
                    wave = math.sin(fy * 15.0 + math.sin(fx * 2.6 + seed) * 1.8)
                    fine = 0.42 * math.sin(fy * 34.0 - fx * 5.0 + seed * 2.0)
                    flute = 0.68 * wave + 0.32 * fine
                    h = fall * sz * (0.90 + 0.13 * flute)
                    ao = max(0.05, min(1.0, 0.46 + 0.50 * flute))
                else:
                    # Detailed craggy dark volcanic basalt cliff with faceted strata!
                    rn = ridged_fbm(fx * 2.2 + seed * 2.7, fy * 2.2 - seed * 1.5, octaves=4)
                    fine_r = ridged_fbm(fx * 5.5 - seed, fy * 5.5 + seed * 1.3, octaves=2)
                    h = fall * sz * (0.34 + 0.68 * rn + 0.14 * fine_r)
                    ao = max(0.05, min(1.0, 0.16 + 0.82 * (rn * 0.72 + fine_r * 0.28)))
                lx, ly = fx * sx, fy * sy
                wx = cx + lx * cos_r - ly * sin_r
                wy = cy + lx * sin_r + ly * cos_r
                wz = cz + h
                row.append(bm_fg.verts.new(Vector((wx, wy, wz))))
                ao_row.append(ao)
            verts.append(row)
            ridge_ao.append(ao_row)

        for iy in range(seg_y):
            for ix in range(seg_x):
                f = bm_fg.faces.new((verts[iy][ix], verts[iy][ix + 1], verts[iy + 1][ix + 1], verts[iy + 1][ix]))
                f.smooth = True if fluted else False
                uvs = [
                    (ix / seg_x, iy / seg_y),
                    ((ix + 1) / seg_x, iy / seg_y),
                    ((ix + 1) / seg_x, (iy + 1) / seg_y),
                    (ix / seg_x, (iy + 1) / seg_y),
                ]
                aos = [ridge_ao[iy][ix], ridge_ao[iy][ix + 1], ridge_ao[iy + 1][ix + 1], ridge_ao[iy + 1][ix]]
                for loop, uv, ao in zip(f.loops, uvs, aos):
                    loop[uv_fg].uv = uv
                    loop[col_fg] = (ao, 0.0, 1.0 if fluted else 0.0, 1.0)

    # 1. Prominent sweeping fluted dark obsidian/root mound framing bottom-left (with crisp gold river!)
    add_sculpted_fg_hill(-4.35, -2.52, -2.42, sx=4.35, sy=1.88, sz=1.42, rot_z=0.18, seg_x=64, seg_y=38, seed=1.2, fluted=True)
    # 2. Far-left dark craggy basalt framing cliff (frames left edge like reference photo!)
    add_sculpted_fg_hill(-7.25, -1.78, -2.48, sx=2.65, sy=2.15, sz=2.15, rot_z=-0.16, seg_x=48, seg_y=32, seed=3.4, fluted=False)
    # 3. Bottom-right dark layered volcanic cliff framing right corner!
    add_sculpted_fg_hill(5.95, -2.28, -2.48, sx=3.50, sy=2.15, sz=1.95, rot_z=-0.30, seg_x=52, seg_y=34, seed=5.8, fluted=False)

    # Bake tightly localized warm golden bounce along foreground vein ONLY (radius 0.45)
    fg_vein_samples = sample_spline(fg_vein_pts, 48)
    for f in bm_fg.faces:
        for loop in f.loops:
            co = loop.vert.co
            min_d2 = 9.0
            for vp in fg_vein_samples:
                dx = co.x - vp.x
                if abs(dx) > 0.48:
                    continue
                dy = co.y - vp.y
                if abs(dy) > 0.48:
                    continue
                dz = co.z - vp.z
                if abs(dz) > 0.48:
                    continue
                d2 = dx * dx + dy * dy + dz * dz
                if d2 < min_d2:
                    min_d2 = d2
            bleed = max(0.0, 1.0 - math.sqrt(min_d2) / 0.45) ** 2.6
            c = loop[col_fg]
            loop[col_fg] = (c[0], bleed, c[2], 1.0)

    finalize_mesh_with_vertex_colors(
        "AxiomForegroundCliffs", bm_fg, col_fg,
        make_material("MatForegroundBasalt", (0.06, 0.062, 0.072), metallic=0.18, roughness=0.72),
    )

    # PART B: CONTINUOUS 360° SERRATED ALPINE DISTANT MOUNTAIN RANGE RING
    # Rich delicate clustered peaks floating above the sunlit white cloud sea!
    bm_hr = bmesh.new()
    uv_hr = bm_hr.loops.layers.uv.new("UVMap")
    col_hr = bm_hr.loops.layers.float_color.new("Col")

    ang_segs = 320
    rad_segs = 34
    r_inner = 8.6
    r_outer = 32.0
    base_z = -2.18

    ring_verts = []
    ring_meta = []
    for ir in range(rad_segs + 1):
        fr = ir / rad_segs
        rad = r_inner + (r_outer - r_inner) * (fr ** 1.14)
        rad_env = math.sin(fr * math.pi) ** 0.56
        row = []
        mrow = []
        for ia in range(ang_segs):
            ang = (ia / ang_segs) * math.tau
            wx = math.cos(ang) * rad
            wy = math.sin(ang) * rad

            # Richer multi-octave alpine ridge peaks (dense serrated peaks like reference horizon!)
            n_macro = ridged_fbm(wx * 0.24 + 4.2, wy * 0.24 - 2.7, octaves=4)
            n_mid   = ridged_fbm(wx * 0.56 - 7.1, wy * 0.56 + 5.5, octaves=3)
            cluster = 0.45 + 0.55 * math.sin(ang * 8.0 + 0.7) * math.cos(fr * 5.2 - 0.5)
            max_h = 1.28 + 0.85 * fr
            h = rad_env * max_h * (0.12 + 0.88 * (n_macro ** 1.30) * (0.60 + 0.40 * cluster)) + rad_env * 0.28 * (n_mid ** 1.25)
            wz = base_z + h

            row.append(bm_hr.verts.new(Vector((wx, wy, wz))))
            h_norm = max(0.0, min(1.0, (wz - (-1.68)) / 1.25))
            mrow.append((h_norm, fr))
        ring_verts.append(row)
        ring_meta.append(mrow)

    for ir in range(rad_segs):
        for ia in range(ang_segs):
            ian = (ia + 1) % ang_segs
            v00 = ring_verts[ir][ia]
            v01 = ring_verts[ir][ian]
            v11 = ring_verts[ir + 1][ian]
            v10 = ring_verts[ir + 1][ia]
            f = bm_hr.faces.new((v00, v01, v11, v10))
            f.smooth = False
            metas = [
                ring_meta[ir][ia],
                ring_meta[ir][ian],
                ring_meta[ir + 1][ian],
                ring_meta[ir + 1][ia],
            ]
            for loop, (hn, fr) in zip(f.loops, metas):
                loop[uv_hr].uv = (ia / ang_segs, ir / rad_segs)
                loop[col_hr] = (hn, fr, 0.0, 1.0)

    finalize_mesh_with_vertex_colors(
        "AxiomHorizonRange", bm_hr, col_hr,
        make_material("MatHorizonMountain", (0.12, 0.13, 0.16), metallic=0.05, roughness=0.92),
    )


def build_nodes_data():
    return [
        {
            "id": "root",
            "step": "01",
            "locus": "本 · 根脉",
            "title": "118 元素周期表 & 原子结构",
            "subtitle": "构造原理 · 3d⁵4s¹ 洪特特例 · I₁ 反常峰 · 对角线规则",
            "desc": "一切化学性质的根本源头：从核外电子排布与周期律总纲出发，一键索引全站 118 种元素的三维模型与工艺流向。",
            "targetTab": "periodic",
            "pos": b_to_three(Vector((-0.35, -0.95, -0.88))),
            "camPos": [-1.75, 0.48, 5.8],
            "camTarget": [-0.25, -0.68, 0.55],
            "veinRange": [0.0, 0.44],
        },
        {
            "id": "trunk",
            "step": "02",
            "locus": "干 · 成键",
            "title": "量子轨道 3D（σ/π · 杂化 · 大π键）",
            "subtitle": "13,500 粒子波函数演进 · 双键不可旋转 · 苯 Π₆⁶ 离域云",
            "desc": "由原子上升至成键主干：实时解算 σ 键头碰头、π 键肩并肩重叠、sp/sp²/sp³ 杂化形变与多中心离域大 π 键。",
            "targetTab": "bonding",
            "pos": b_to_three(Vector((1.98, -0.82, 0.92))),
            "camPos": [2.35, 1.28, 5.6],
            "camTarget": [1.58, 0.98, 0.15],
            "veinRange": [0.36, 0.72],
        },
        {
            "id": "bough_left",
            "step": "03",
            "locus": "枝 · 构型",
            "title": "分子空间结构（53 种 VSEPR）",
            "subtitle": "孤电子对斥力 · 键角规律 · 分子极性 · 手性镜面",
            "desc": "从成键轨道伸展至三维分子几何：交互观察价层电子对互斥、孤对压迫键角效应与多原子分子空间对称性。",
            "targetTab": "vsepr",
            "pos": b_to_three(Vector((-2.62, -0.48, 1.52))),
            "camPos": [-3.45, 1.98, 5.7],
            "camTarget": [-2.32, 1.62, 0.15],
            "veinRange": [0.54, 1.0],
        },
        {
            "id": "bough_right",
            "step": "04",
            "locus": "簇 · 晶胞",
            "title": "三维晶胞结构与空间计算",
            "subtitle": "14 种高考压轴晶胞 · 均摊法 · 轴向投影 · 四/八面体空隙",
            "desc": "从孤立分子延伸至周期性固态晶格：透视 NaCl、金刚石、CaF₂、V₃Si、LaBeH₈ 的配位数、分数坐标与空隙填充。",
            "targetTab": "crystal",
            "pos": b_to_three(Vector((3.72, -0.38, 2.96))),
            "camPos": [4.65, 3.02, 5.9],
            "camTarget": [3.42, 2.72, 0.10],
            "veinRange": [0.58, 1.0],
        },
        {
            "id": "crown",
            "step": "05",
            "locus": "末 · 工艺",
            "title": "全液态玻璃工业工艺 3D 工厂",
            "subtitle": "7 大高考分离母型 · 21 道真题现场复现 · 元素流向追踪",
            "desc": "微观原理在宏观工程中的终极呈现：以 Blender 全 360° 液态玻璃釜体与釜内多相动态化学，贯通百道高考工业流程真题。",
            "targetTab": "process",
            "pos": b_to_three(Vector((0.45, -0.42, 3.68))),
            "camPos": [0.55, 3.72, 7.2],
            "camTarget": [0.35, 3.02, 0.0],
            "veinRange": [0.60, 1.0],
        },
    ]


def main():
    print("[AXIOM Tree CAD v5.3 Master] Building 360° tree + tangent gold veins + sculpted cliffs + alpine horizon...")
    clear_scene()
    canopy_pads, fg_vein_pts = build_hq_tree_and_veins()
    build_foreground_and_horizon_mountains(fg_vein_pts)

    bpy.ops.export_scene.gltf(
        filepath=GLB_PATH,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_vertex_color="ACTIVE",
        export_materials="EXPORT",
    )

    data = {
        "canopyPads": canopy_pads,
        "nodes": build_nodes_data(),
        "sunPos": b_to_three(Vector((-4.35, 1.20, 2.52))),
    }
    with open(ANCHORS_PATH, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    glb_kb = os.path.getsize(GLB_PATH) / 1024
    print(f"[AXIOM Tree CAD v5.3 Master] Exported {GLB_PATH} ({glb_kb:.1f} KB), {len(canopy_pads)} sculpted cloud pads")


if __name__ == "__main__":
    main()
