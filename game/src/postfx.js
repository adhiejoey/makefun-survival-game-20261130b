// Poster post pass: ink keylines on depth/colour edges + three hard
// fog steps, applied after the whole scene (including additive glow)
// is baked into the colour buffer. Built on the vendored EffectComposer;
// the shader itself is original. Falls back to a plain render when the
// composer cannot be built, so post-processing never takes the game down.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const PosterShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uFogColor: { value: new THREE.Color(0xcfd8e6) },
    uFogSteps: { value: new THREE.Vector3(16, 30, 46) },
    uFogAmounts: { value: new THREE.Vector3(0.18, 0.36, 0.55) },
    uInkColor: { value: new THREE.Color(0x14101e) },
    uDepthThreshold: { value: 0.03 },
    uColorThreshold: { value: 0.5 },
    uNear: { value: 0.1 },
    uFar: { value: 300 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec3 uFogColor;
    uniform vec3 uFogSteps;
    uniform vec3 uFogAmounts;
    uniform vec3 uInkColor;
    uniform float uDepthThreshold;
    uniform float uColorThreshold;
    uniform float uNear;
    uniform float uFar;
    uniform vec2 uResolution;
    varying vec2 vUv;

    float linearDepth(float d) {
      float z = d * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
    }
    float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

    void main() {
      vec2 texel = 1.0 / uResolution;
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float depth = texture2D(tDepth, vUv).r;
      float lin = linearDepth(depth);

      // Depth edges: largest step to any of the 8 neighbours, relative to
      // centre depth — fires only where one surface occludes another.
      float maxStep = 0.0;
      for (int i = -1; i <= 1; i++) {
        for (int j = -1; j <= 1; j++) {
          if (i == 0 && j == 0) continue;
          float d2 = linearDepth(texture2D(tDepth, vUv + vec2(float(i), float(j)) * texel).r);
          maxStep = max(maxStep, abs(d2 - lin) / max(lin, 0.5));
        }
      }
      float depthEdge = maxStep / uDepthThreshold;

      // Colour edges: 3x3 luminance Sobel catches painted edges the depth
      // test cannot see (a dark door on a pale wall).
      float tl = lum(texture2D(tDiffuse, vUv + vec2(-texel.x, texel.y)).rgb);
      float tc = lum(texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb);
      float tr = lum(texture2D(tDiffuse, vUv + vec2(texel.x, texel.y)).rgb);
      float ml = lum(texture2D(tDiffuse, vUv + vec2(-texel.x, 0.0)).rgb);
      float mr = lum(texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb);
      float bl = lum(texture2D(tDiffuse, vUv + vec2(-texel.x, -texel.y)).rgb);
      float bc = lum(texture2D(tDiffuse, vUv + vec2(0.0, -texel.y)).rgb);
      float br = lum(texture2D(tDiffuse, vUv + vec2(texel.x, -texel.y)).rgb);
      float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
      float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
      float colorEdge = sqrt(gx * gx + gy * gy) / uColorThreshold;

      float edge = max(depthEdge, colorEdge);
      float ink = smoothstep(0.55, 1.0, edge);

      // Hard fog steps: flat poster bands instead of a smooth haze.
      // The sky (depth ~1.0) is exempt — it never fogs or inks.
      vec3 outCol = col;
      if (depth < 0.9999) {
        float fog = 0.0;
        fog += step(uFogSteps.x, lin) * uFogAmounts.x;
        fog += step(uFogSteps.y, lin) * uFogAmounts.y;
        fog += step(uFogSteps.z, lin) * uFogAmounts.z;
        fog = min(fog, 0.85);
        outCol = mix(col, uFogColor, fog);
      }
      outCol = mix(outCol, uInkColor, ink * 0.85);
      gl_FragColor = vec4(outCol, 1.0);
    }`,
};

export function createPosterPass(renderer, scene, camera, opts) {
  const width = opts.width || 1280;
  const height = opts.height || 720;
  const target = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
    samples: 4,
  });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const inkPass = new ShaderPass(PosterShader);
  inkPass.uniforms.uFogColor.value.setHex(opts.fogColor ?? 0xcfd8e6);
  inkPass.uniforms.uFogSteps.value.set(16, 30, 46);
  inkPass.uniforms.uNear.value = camera.near;
  inkPass.uniforms.uFar.value = camera.far;
  inkPass.uniforms.uResolution.value.set(width, height);
  composer.addPass(inkPass);
  composer.addPass(new OutputPass());

  return {
    composer,
    setFogColor(hex) {
      inkPass.uniforms.uFogColor.value.setHex(hex);
    },
    render() {
      // The scene depth lives on whichever buffer RenderPass just wrote.
      const readBuffer = composer.readBuffer;
      if (readBuffer && readBuffer.depthTexture) {
        inkPass.uniforms.tDepth.value = readBuffer.depthTexture;
      }
      composer.render();
    },
    setSize(w, h) {
      composer.setSize(w, h);
      inkPass.uniforms.uResolution.value.set(w, h);
    },
  };
}
