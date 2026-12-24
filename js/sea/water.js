/** The visible sea: a fine grid in front of the camera, moved by the waves and lit by the sky. */
import * as THREE from "../../vendor/three/three.module.min.js";
import { PATCHES } from "./spectrum.js";
import { SKY_UV } from "./sky.js";

const ACROSS = 440, AWAY = 420, NEAR = 0.6, FAR = 26000;

function fan() {
  const position = new Float32Array((ACROSS + 1) * (AWAY + 1) * 3), index = new Uint32Array(ACROSS * AWAY * 6);
  let p = 0, n = 0;
  for (let j = 0; j <= AWAY; j++) for (let i = 0; i <= ACROSS; i++) { position[p++] = (i / ACROSS) * 2 - 1; position[p++] = NEAR * (FAR / NEAR) ** ((j / AWAY) ** 0.92); position[p++] = 0; }
  for (let j = 0; j < AWAY; j++) for (let i = 0; i < ACROSS; i++) { const a = j * (ACROSS + 1) + i, b = a + ACROSS + 1; index.set([a, a + 1, b, b, a + 1, b + 1], n); n += 6; }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

export class Water {
  constructor(waves, sky) {
    this.waves = waves; this.sky = sky;
    const sizes = `const float PATCH[3] = float[3](${PATCHES.map((p) => p.toFixed(1)).join(",")});`;
    this.uniforms = {
      uMove: { value: [null, null, null] }, uSlope: { value: [null, null, null] }, uMirror: { value: sky.mirror.texture }, uNoise: { value: sky.noise.texture }, uBoatMirror: { value: null },
      uKey: sky.uniforms.uKey, uDirect: { value: new THREE.Color() }, uAmbient: { value: new THREE.Color() }, uLost: { value: new THREE.Vector3() }, uHazeRate: { value: 0.0002 },
      uYaw: { value: 0 }, uWide: { value: 1 }, uReach: { value: 1 }, uPixel: { value: 0.001 }, uBody: { value: new THREE.Color(0.007, 0.047, 0.076) }, uGlow: { value: new THREE.Color(0.022, 0.170, 0.190) }, uHeight: { value: 1 },
      uBoat: { value: new THREE.Matrix4() }, uHull: { value: new THREE.Vector4(3.7, 0.95, 0, 0) }, uFit: { value: new THREE.Vector3(1, 1, 1) }, uLamp: { value: new THREE.Vector3(0, 3, 0) }, uLampColor: { value: new THREE.Color(0, 0, 0) }, uScreen: { value: new THREE.Vector2(1, 1) }, uRain: { value: 0 }, uClock: { value: 0 },
    };
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
      ${sizes}
      uniform sampler2D uMove[3]; uniform float uYaw, uWide, uReach;
      out vec2 vRest; out vec3 vWorld; out float vFar;
      void main() {
        float r = position.y, wide = min(uWide + uReach / (r + 0.5), 3.1416), a = uYaw + position.x * wide;
        vec2 rest = cameraPosition.xz + vec2(cos(a), sin(a)) * r;
        float cell = max(r * wide * 2.0 / ${ACROSS.toFixed(1)}, r * 0.0245);
        vec3 m = textureLod(uMove[0], rest / PATCH[0], log2(max(cell / (PATCH[0] / 256.0), 1.0))).xyz;
        float w1 = 1.0 - smoothstep(1.2, 4.0, cell), w2 = 1.0 - smoothstep(0.15, 0.6, cell);
        if (w1 > 0.0) m += w1 * textureLod(uMove[1], rest / PATCH[1], log2(max(cell / (PATCH[1] / 256.0), 1.0))).xyz;
        if (w2 > 0.0) m += w2 * textureLod(uMove[2], rest / PATCH[2], log2(max(cell / (PATCH[2] / 256.0), 1.0))).xyz;
        vRest = rest; vFar = r;
        vWorld = vec3(rest.x + m.x, m.y - r * r / 12742000.0, rest.y + m.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
      fragmentShader: /* glsl */ `
      precision highp float; precision highp int;
      ${sizes} ${SKY_UV}
      uniform sampler2D uMove[3]; uniform sampler2D uSlope[3]; uniform sampler2D uMirror, uNoise, uBoatMirror;
      uniform vec3 uKey, uDirect, uAmbient, uLost, uBody, uGlow, uLamp, uLampColor; uniform float uHazeRate, uPixel, uHeight, uRain, uClock; uniform mat4 uBoat; uniform vec4 uHull; uniform vec3 uFit; uniform vec2 uScreen;
      float ease3(float a, float b, float x) { x = clamp((x - a) / (b - a), 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
      // The hull's shape, the same as in the Blender model. Returns half its width at a point, and the rim's height.
      vec2 hullAt(vec3 p) {
        float z = p.y + 0.10, t = clamp((p.x + 3.8) / 7.05, 0.0, 1.0), f = 0.4, rim = 0.6, low = -0.2;
        for (int i = 0; i < 3; i++) {
          rim = 0.60 + 0.05 * (1.0 - t) * (1.0 - t) + 0.80 * pow(max((t - 0.38) / 0.62, 0.0), 2.3);
          low = -0.22 + 0.04 * (1.0 - t) * (1.0 - t) + 0.62 * pow(max((t - 0.70) / 0.30, 0.0), 2.6);
          f = clamp((z - low) / (rim - low), 0.0, 1.0);
          t = (p.x + 3.8 - 0.55 * ease3(0.70, 1.0, t) * (0.10 + 0.90 * f)) / 7.05;
        }
        if (t < 0.0 || t > 1.0) return vec2(-1.0, rim);
        float half_ = 0.99 * (0.80 + 0.20 * ease3(0.0, 0.42, t)) * (1.0 - pow(max((t - 0.46) / 0.54, 0.0), 2.35));
        float sharp = ease3(0.45, 1.0, t), a = acos(pow(1.0 - f, 1.0 / (0.95 + 0.25 * sharp)));
        return vec2(half_ * pow(sin(a), 0.62 + 0.55 * sharp) * (1.0 - 0.10 * (1.0 - a / 1.5708) * (1.0 - sharp)), rim - 0.10);
      }
      in vec2 vRest; in vec3 vWorld; in float vFar;
      layout(location=0) out vec4 color;
      void main() {
        // Leave the inside of the hull dry.
        vec3 b = (uBoat * vec4(vWorld, 1.0)).xyz; vec2 hull = vec2(-1.0, 0.0);
        // The model is stretched to the person's boat, so look the point up in the model's own size.
        vec3 inModel = b / uFit;
        if (abs(b.x) < uHull.x + 0.6 && abs(b.z) < uHull.y + 0.6) hull = hullAt(inModel);
        if (abs(inModel.z) < hull.x - 0.012 && inModel.y < hull.y) discard;

        vec3 toEye = cameraPosition - vWorld; float d = length(toEye); vec3 V = toEye / d;
        float foot = d * uPixel / max(abs(V.y), 0.03);
        vec4 s0 = texture(uSlope[0], vRest / PATCH[0]), s1 = texture(uSlope[1], vRest / PATCH[1]), s2 = texture(uSlope[2], vRest / PATCH[2]);
        vec4 s = s0 + s1 + s2;
        vec3 keep = vec3(1.0 - smoothstep(6.0, 90.0, foot), 1.0 - smoothstep(0.7, 9.0, foot), 1.0 - smoothstep(0.09, 1.4, foot));
        float mss = 0.0009 + dot(uLost, 1.0 - keep);
        vec2 slope = s.xy / max(1.0 + s.zw, 0.35);
        if (uRain > 0.0 && d < 60.0) { vec2 q = texture(uNoise, vRest * 0.9 + fract(uClock * 7.0) * vec2(0.37, 0.61)).rg - 0.6; slope += q * uRain * 0.22 * exp(-d * 0.05); mss += uRain * 0.004; }
        vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
        float nv = dot(N, V); if (nv < 0.02) { N = normalize(N + V * (0.02 - nv)); nv = 0.02; }

        float alpha = sqrt(2.0 * mss);
        float F = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * alpha)) / (1.0 + 22.7 * pow(alpha, 1.5));
        vec3 R = reflect(-V, N); R.y = abs(R.y) + alpha * 0.10; R = normalize(R);
        vec3 mirror = textureLod(uMirror, skyUv(R), clamp(log2(1.0 + alpha * 34.0), 0.0, 5.0)).rgb;

        // The boat's own reflection, bent by the waves.
        float near = smoothstep(16.0, 5.0, length(b.xz));
        if (near > 0.0) { vec2 uv = gl_FragCoord.xy / uScreen + N.xz * vec2(0.055, 0.11); vec4 m = texture(uBoatMirror, uv); mirror = mix(mirror, m.rgb, m.a * near); }

        vec3 H = normalize(uKey + V); float nh = max(dot(N, H), 1e-3), t2 = (1.0 - nh * nh) / (nh * nh), m2 = mss + 0.00045;
        float glint = exp(-t2 / m2) / (3.14159265 * m2 * nh * nh * nh * nh) / (4.0 * max(nv, 0.12)) * (0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0));
        glint *= smoothstep(-0.02, 0.06, uKey.y);
        vec3 sun = uDirect * min(glint, 40.0) * max(dot(N, uKey), 0.0);

        // Light that enters the water and comes back out, strongest through thin crests facing the sun.
        float crest = clamp(vWorld.y / max(uHeight, 0.25) + 0.35, 0.0, 1.6);
        float back = pow(max(dot(uKey, -V), 0.0), 3.0) * crest * pow(clamp(0.5 - 0.5 * dot(uKey, N), 0.0, 1.0), 1.5);
        vec3 body = uBody * (uAmbient * 2.6 + uDirect * (0.12 + 0.88 * max(uKey.y, 0.0)) * 0.32) + uGlow * uDirect * back * 0.85 + uGlow * uAmbient * crest * (0.10 + 0.30 * (1.0 - nv)) * 0.7;

        // White water.
        vec4 f0 = texture(uMove[0], vRest / PATCH[0]), f1 = texture(uMove[1], vRest / PATCH[1]);
        float froth = texture(uNoise, vRest / 4.3 + s.xy * 0.02).b * 0.62 + texture(uNoise, vRest.yx / 1.37).b * 0.38;
        float patchy = texture(uNoise, vRest / 23.0).a;
        float raw = clamp(f0.a * 1.05 + f1.a * 0.75, 0.0, 1.2) * smoothstep(0.24, 0.62, patchy + 0.22 * f0.a);
        float foam = smoothstep(1.0 - raw, 1.32 - raw * 0.72, froth + 0.12) * smoothstep(0.02, 0.25, raw);
        foam = mix(foam, raw * 0.42, smoothstep(0.15, 1.2, foot));
        // A thin line of froth where the hull meets the water.
        float ring = hull.x < 0.0 ? 0.0 : smoothstep(0.30, 0.0, abs(b.z) - hull.x * uFit.z);
        foam = max(foam, ring * smoothstep(0.32, 0.85, froth + ring * 0.34) * 0.75);

        vec3 L = uLamp - vWorld; float l = length(L); L /= l; vec3 LH = normalize(L + V); float lh = max(dot(N, LH), 1e-3), lt = (1.0 - lh * lh) / (lh * lh), lm = mss + 0.004;
        vec3 lamp = uLampColor / (1.0 + l * l) * (max(dot(N, L), 0.0) * (uGlow * 0.35 + foam * 0.5) + 0.02 * exp(-lt / lm) / (3.14159 * lm) / (4.0 * max(nv, 0.12)));

        float shadow = 1.0 - 0.55 * smoothstep(1.9, 0.4, length(vec2(max(abs(b.x) - uHull.x * 0.8, 0.0), max(abs(b.z) - uHull.y * 0.5, 0.0))));
        vec3 c = mix(body * shadow, mirror, F) + sun;
        vec3 white = vec3(0.80, 0.84, 0.85) * (uDirect * max(dot(N, uKey), 0.0) * 0.30 + uAmbient * 1.9);
        c = mix(c, white, clamp(foam, 0.0, 0.94)) + lamp;

        vec3 along = -V; vec3 air = textureLod(uMirror, skyUv(normalize(vec3(along.x, 0.004, along.z))), 1.5).rgb;
        c = mix(air, c, exp(-d * uHazeRate));
        color = vec4(c, 1.0);
      }` });
    this.mesh = new THREE.Mesh(fan(), this.material);
    this.mesh.frustumCulled = false;
  }

  update(camera, height) {
    const u = this.uniforms, look = new THREE.Vector3();
    PATCHES.forEach((_, i) => { const t = this.waves.textures(i); u.uMove.value[i] = t[0]; u.uSlope.value[i] = t[1]; });
    camera.getWorldDirection(look);
    u.uYaw.value = Math.atan2(look.z, look.x);
    // A picture moved sideways to make room for a panel sees farther to one side, so the water must reach there too.
    const v = camera.view?.enabled ? camera.view : null, aside = v ? 1 + 2 * Math.abs(v.offsetX / v.fullWidth) : 1;
    const half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect * aside);
    const pitch = Math.asin(-look.y), down = Math.cos(pitch) - Math.max(Math.sin(pitch), 0) * Math.tan(camera.fov * Math.PI / 360);
    u.uWide.value = Math.min(Math.atan2(Math.tan(half), down) + 0.05, Math.PI);
    u.uReach.value = 0.5 + u.uHeight.value * 1.6;
    u.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height;
    u.uDirect.value.copy(this.sky.direct); u.uAmbient.value.copy(this.sky.ambient);
    u.uLost.value.fromArray(this.waves.spectrum.slope);
  }
}
