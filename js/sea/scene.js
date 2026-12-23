/** Puts the sea, sky and boat together and draws them. */
import * as THREE from "../../vendor/three/three.module.min.js";
import { Spectrum } from "./spectrum.js";
import { Waves, Pass } from "./waves.js";
import { Sky } from "./sky.js";
import { Water } from "./water.js";

export class SeaScene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    const gl = this.renderer.getContext();
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("This device cannot draw the sea.");
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = true;
    this.spectrum = new Spectrum();
    this.waves = new Waves(this.renderer, this.spectrum);
    this.sky = new Sky(this.renderer);
    this.water = new Water(this.waves, this.sky);
    this.scene = new THREE.Scene();
    this.scene.add(this.sky.dome, this.water.mesh);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40000);
    this.boat = new THREE.Group();
    this.scene.add(this.boat);
    this.key = new THREE.DirectionalLight(0xffffff, 1);
    this.scene.add(this.key, this.key.target);
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.key.castShadow = true; this.key.shadow.mapSize.set(1536, 1536); this.key.shadow.bias = -0.0006; this.key.shadow.normalBias = 0.02; this.key.shadow.radius = 2.5;
    Object.assign(this.key.shadow.camera, { left: -4.8, right: 4.8, top: 4.8, bottom: -4.8, near: 1, far: 60 });
    this.lamp = new THREE.PointLight(0xffd9a0, 0, 40, 2);
    this.boat.add(this.lamp);
    this.scene.environment = this.sky.round.texture;
    this.pose = { y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0 };
    this.heading = 0.5; this.time = 40; this.frame = 0; this.scale = 1;
    this.view = { yaw: 2.5, up: 0.16, distance: 12.5, look: 0.9 };
    this.makePicture();
    this.size();
  }

  makePicture() {
    const make = (w, h, more = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...more });
    this.picture = make(4, 4, { depthBuffer: true, samples: 4 });
    this.boatMirror = make(4, 4, { depthBuffer: true });
    this.blur = [0, 1, 2, 3, 4].map(() => make(4, 4));
    this.downPass = new Pass(`uniform sampler2D uFrom; uniform vec2 uStep; uniform bool uFirst; out vec4 color; void main() { vec2 uv = gl_FragCoord.xy * uStep; vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 s = texture(uFrom, uv + vec2(x, y) * uStep * 0.75).rgb; if (uFirst) s = min(s, vec3(60.0)); c += s * float((2 - abs(x)) * (2 - abs(y))) / 16.0; } color = vec4(c, 1.0); }`, { uFrom: { value: null }, uStep: { value: new THREE.Vector2() }, uFirst: { value: false } });
    // Tone curve: AgX by Troy Sobotka, in the polynomial form by Benjamin Wrensch (MIT).
    this.finalPass = new Pass(/* glsl */ `
      uniform sampler2D uFrom, uB1, uB2, uB3, uB4; uniform vec2 uStep; uniform float uExposure, uBloom, uNight, uStorm, uRainy, uClock, uSlant; out vec4 color;
      float dice(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
      vec3 curve(vec3 x) { vec3 x2 = x*x, x4 = x2*x2; return 15.5*x4*x2 - 40.14*x4*x + 31.96*x4 - 6.868*x2*x + 0.4298*x2 + 0.1191*x - 0.00232; }
      vec3 agx(vec3 c) {
        const mat3 A = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
        const mat3 B = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
        c = clamp((log2(max(A * c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0); c = curve(c);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = pow(max(c, 0.0), vec3(1.16)); c = mix(vec3(l), c, 1.24);
        return clamp(B * c, 0.0, 1.0);
      }
      void main() {
        vec2 uv = gl_FragCoord.xy * uStep; vec3 c = texture(uFrom, uv).rgb;
        vec3 g = texture(uB1, uv).rgb * 0.4 + texture(uB2, uv).rgb * 0.3 + texture(uB3, uv).rgb * 0.18 + texture(uB4, uv).rgb * 0.12;
        c = mix(c, g, uBloom) * uExposure;
        // Eyes lose colour in the dark and see blue-grey.
        float l = dot(c, vec3(0.25, 0.55, 0.30)); c = mix(c, l * vec3(0.72, 0.90, 1.22), uNight * 0.45 * smoothstep(0.35, 0.0, l));
        c = agx(c);
        // Storm light: deeper shadows, colder tone.
        c = mix(c, pow(max(c, 0.0), vec3(1.42)) * vec3(0.98, 1.07, 1.16), uStorm);
        // Rain close to the eye, in three depths.
        if (uRainy > 0.01) { float wet = 0.0, tall = uStep.x / uStep.y;
          for (int i = 0; i < 3; i++) { float s = 26.0 + float(i) * 30.0; vec2 q = vec2(uv.x / tall + uv.y * uSlant, uv.y) * vec2(s, s * 0.075);
            q.y += uClock * (3.4 - float(i) * 0.7); q.y += dice(vec2(floor(q.x), float(i))) * 9.0; vec2 cell = floor(q), f = fract(q); float r = dice(cell + float(i) * 17.0);
            wet += step(1.0 - uRainy * 0.55, r) * smoothstep(0.10, 0.0, abs(f.x - 0.2 - r * 0.6)) * smoothstep(0.0, 0.5, f.y) * smoothstep(1.0, 0.8, f.y) * (0.11 - float(i) * 0.03); }
          c += wet * (0.25 + dot(c, vec3(0.6))); }
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); color = vec4(c + (n - 0.5) / 255.0, 1.0);
      }`, { uFrom: { value: null }, uB1: { value: null }, uB2: { value: null }, uB3: { value: null }, uB4: { value: null }, uStep: { value: new THREE.Vector2() }, uExposure: { value: 1 }, uBloom: { value: 0.09 }, uNight: { value: 0 }, uStorm: { value: 0 }, uRainy: { value: 0 }, uClock: { value: 0 }, uSlant: { value: 0.15 } });
  }

  size() {
    const canvas = this.renderer.domElement, ratio = Math.min(devicePixelRatio, 1.5) * this.scale;
    const w = Math.max(Math.round(canvas.clientWidth * ratio), 8), h = Math.max(Math.round(canvas.clientHeight * ratio), 8);
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    this.picture.setSize(w, h);
    this.boatMirror.setSize(w >> 1, h >> 1);
    this.blur.forEach((t, i) => t.setSize(Math.max(w >> (i + 1), 2), Math.max(h >> (i + 1), 2)));
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.water.uniforms.uScreen.value.set(w, h);
  }

  /** Show a forecast hour. */
  set(hour) {
    this.hour = hour;
    this.spectrum.set({ wind: hour.wind, swell: hour.swell, windSpeed: hour.windSpeed });
    this.waves.apply();
    this.sky.set(hour);
    const s = this.sky, w = this.water.uniforms;
    w.uHazeRate.value = 2.2 / Math.max(hour.visibility, 700);
    w.uHeight.value = Math.hypot(hour.wind.height, hour.swell.height);
    w.uRain.value = Math.min((hour.rain || 0) / 8, 1);
    this.key.color.copy(s.direct); this.key.intensity = 1.15;
    this.scene.environmentIntensity = 0.16 + 1.19 * s.day;
    // The eye adapts: dark scenes are brightened, but night still looks like night.
    const light = 0.2126 * s.ambient.r + 0.7152 * s.ambient.g + 0.0722 * s.ambient.b + 0.06 * (s.direct.r + s.direct.g + s.direct.b) * Math.max(s.uniforms.uKey.value.y, 0.1);
    this.exposure = (0.36 + 0.36 * s.day) / Math.max(light, 0.0004) ** (0.80 - 0.07 * (1 - s.day)) * (hour.storm ? 1 - 0.3 * hour.storm : 1);
    this.night = 1 - THREE.MathUtils.smoothstep(s.sunHeight, -0.16, -0.02);
    const lamp = THREE.MathUtils.smoothstep(0.04 - s.sunHeight, 0, 0.12);
    this.lampPower = lamp * 1.9 / Math.max(this.exposure, 0.01) * 6;
  }

  addBoat(object, { length, beam, lamp }) {
    this.boat.add(object);
    this.model = { object, length, beam, lamp };
    this.setBoatSize(this.length || length, this.beam || beam);
  }

  /** Stretch the model to the real length and width of the person's boat. */
  setBoatSize(length, beam) {
    this.length = length; this.beam = beam;
    if (!this.model) return;
    const along = length / this.model.length, across = beam / this.model.beam, up = Math.sqrt(along * across);
    this.model.object.scale.set(along, up, across);
    this.lamp.position.copy(this.model.lamp).multiply(this.model.object.scale);
    this.water.uniforms.uHull.value.set(length / 2, beam / 2, 0, 0); this.water.uniforms.uFit.value.set(along, up, across);
  }

  /** The boat rises, pitches and rolls with the water under its hull. */
  floatBoat(dt) {
    // Small steps keep her steady on the water even when a slow device draws few pictures.
    const steps = Math.max(1, Math.min(8, Math.ceil(dt * 60))), end = this.time;
    for (let i = steps - 1; i >= 0; i--) { this.time = end - (dt * i) / steps; this.stepBoat(dt / steps); }
    this.boat.position.set(0, this.pose.y, 0);
    this.boat.quaternion.setFromEuler(new THREE.Euler(this.pose.roll, -this.heading, this.pose.pitch, "YZX"));
    this.boat.updateMatrixWorld();
    this.water.uniforms.uBoat.value.copy(this.boat.matrixWorld).invert();
  }

  stepBoat(dt) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading), L = (this.length || 7) * 0.36, B = (this.beam || 1.9) * 0.45, t = this.time;
    let probe = 0; const known = this.probes || (this.probes = Array.from({ length: 24 }, () => ({ x: 0, y: 0, z: 0 })));
    const at = (a, b) => this.spectrum.heightAt(a * c - b * s, a * s + b * c, t, known[probe++]);
    const bow = at(L, 0), stern = at(-L, 0), left = at(0, -B * 1.6), right = at(0, B * 1.6), mid = at(0, 0);
    let y = (bow + stern + left + right + 2 * mid) / 6;
    const pitch = Math.atan2(bow - stern, 2 * L), roll = Math.atan2(left - right, 3.2 * B);
    const p = this.pose, step = Math.min(dt, 0.05);
    // Damping works against the moving water, not against still air, so she keeps up with big waves.
    const spring = (value, speed, goal, rate, damping) => {
      const last = `${value}Goal`, flow = `${value}Flow`;
      if (step > 0) p[flow] = (p[flow] || 0) * 0.6 + 0.4 * Math.max(-8, Math.min(8, (goal - (p[last] ?? goal)) / step));
      p[last] = goal;
      const a = (goal - p[value]) * rate * rate - 2 * damping * rate * (p[speed] - (p[flow] || 0)); p[speed] += a * step; p[value] += p[speed] * step; };
    // She lifts before the sea comes over her side.
    for (const a of [-0.9, -0.45, 0, 0.45]) for (const b of [-0.95, 0.95]) {
      const x = a * (this.length || 7) / 2, w = b * (this.beam || 1.9) / 2;
      y = Math.max(y, at(x, w) - x * Math.sin(p.pitch) + w * Math.sin(p.roll) - 0.30);
    }
    spring("y", "vy", y, 5.2, 0.7); spring("pitch", "vp", pitch, 3.6, 0.42); spring("roll", "vr", roll, 3.1, 0.24);
  }

  placeCamera() {
    const v = this.view, target = new THREE.Vector3(0, this.pose.y * 0.55 + v.look, 0);
    const e = v.up, eye = new THREE.Vector3(Math.cos(v.yaw) * Math.cos(e), Math.sin(e), Math.sin(v.yaw) * Math.cos(e)).multiplyScalar(v.distance).add(target);
    // Stay above the water so a wave never swallows the view.
    const water = this.spectrum.heightAt(eye.x, eye.z, this.time, this.underEye || (this.underEye = { x: 0, y: 0, z: 0 }));
    this.lift = Math.max(water + 0.55 - eye.y, (this.lift || 0) * 0.97, 0);
    eye.y += this.lift;
    this.camera.position.copy(eye);
    this.camera.lookAt(target);
    if (v.shift) this.camera.setViewOffset(this.width, this.height, v.shift[0] * this.width, v.shift[1] * this.height, this.width, this.height); else this.camera.clearViewOffset();
    this.camera.updateMatrixWorld();
  }

  drawBoatMirror() {
    const eye = this.mirrorEye || (this.mirrorEye = new THREE.PerspectiveCamera()), level = this.pose.y;
    const flip = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * level, 0, 0, 1, 0, 0, 0, 0, 1);
    this.sky.dome.visible = this.water.mesh.visible = false;
    eye.projectionMatrix.copy(this.camera.projectionMatrix); eye.projectionMatrixInverse.copy(this.camera.projectionMatrixInverse);
    // Mirror the boat, not the camera, so faces keep their winding by flipping the target instead.
    const keep = this.boat.matrixWorld.clone();
    this.scene.matrixAutoUpdate = false; this.scene.matrix.copy(flip); this.scene.matrixWorldNeedsUpdate = true;
    this.renderer.setClearColor(0, 0);
    this.renderer.setRenderTarget(this.boatMirror); this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.scene.matrix.identity(); this.scene.matrixWorldNeedsUpdate = true; this.scene.updateMatrixWorld(true);
    this.boat.matrixWorld.copy(keep);
    this.sky.dome.visible = this.water.mesh.visible = true;
    this.water.uniforms.uBoatMirror.value = this.boatMirror.texture;
  }

  draw(dt) {
    if (!this.hour) return;
    this.size();
    this.time += dt; this.frame++;
    this.waves.update(this.time, dt);
    this.sky.update(this.time, this.frame);
    this.floatBoat(dt);
    this.placeCamera();
    const s = this.sky, u = this.water.uniforms;
    this.key.position.copy(s.uniforms.uKey.value).multiplyScalar(25).add(this.boat.position); this.key.target.position.copy(this.boat.position);
    this.lamp.intensity = this.lampPower;
    u.uLamp.value.copy(this.lamp.position).applyMatrix4(this.boat.matrixWorld);
    u.uLampColor.value.copy(this.lamp.color).multiplyScalar(this.lampPower * 1.2);
    u.uClock.value = this.time;
    this.drawBoatMirror();
    this.water.update(this.camera, this.height);
    this.renderer.setRenderTarget(this.picture);
    this.renderer.render(this.scene, this.camera);
    const d = this.downPass.material.uniforms; let from = this.picture;
    this.blur.forEach((t, i) => { d.uFrom.value = from.texture; d.uFirst.value = i === 0; d.uStep.value.set(1 / t.width, 1 / t.height); this.downPass.render(this.renderer, t); from = t; });
    const f = this.finalPass.material.uniforms;
    f.uFrom.value = this.picture.texture; f.uB1.value = this.blur[1].texture; f.uB2.value = this.blur[2].texture; f.uB3.value = this.blur[3].texture; f.uB4.value = this.blur[4].texture;
    f.uStep.value.set(1 / this.width, 1 / this.height); f.uExposure.value = this.exposure; f.uNight.value = this.night; f.uStorm.value = 0.75 * (this.hour.storm || 0); f.uRainy.value = Math.min((this.hour.rain || 0) / 5, 1); f.uClock.value = this.time; f.uSlant.value = Math.min(this.hour.windSpeed / 45, 0.5);
    this.finalPass.render(this.renderer, null);
  }
}
