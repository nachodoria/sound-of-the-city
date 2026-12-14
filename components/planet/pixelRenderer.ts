import * as THREE from "three";

export type ArtSize = {
  /** CSS pixels per art pixel */
  pxSize: number;
  /** Render target size in art pixels */
  renderW: number;
  renderH: number;
};

export type PixelRenderer = {
  canvas: HTMLCanvasElement;
  /** Fit the canvas to the container again. */
  resize: () => ArtSize;
  render: (scene: THREE.Scene, camera: THREE.Camera) => void;
  dispose: () => void;
};

/**
 * Draws a scene as pixel art. The scene is drawn into a small art-resolution target, then blown up onto a full
 * device-resolution canvas with nearest sampling. The browser shows the canvas 1:1, so its own image smoothing
 * never touches the art (CSS image-rendering is not honoured everywhere, which made the planet blurry on some screens).
 */
export function createPixelRenderer(container: HTMLElement, opts: { pixelSize?: number; artResolution?: number }): PixelRenderer {
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x05060f, 1);
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", display: "block", touchAction: "none", cursor: "var(--cursor-default)" });

  const art = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true,
  });
  const blitScene = new THREE.Scene(), blitCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blit = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uArt: { value: art.texture } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "precision highp float; uniform sampler2D uArt; varying vec2 vUv; void main() { gl_FragColor = texture2D(uArt, vUv); }",
    depthTest: false, depthWrite: false,
  }));
  blit.frustumCulled = false;
  blitScene.add(blit);

  if (getComputedStyle(container).position === "static") container.style.position = "relative";
  container.style.overflow = "hidden";
  container.appendChild(canvas);

  return {
    canvas,
    resize() {
      const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
      // Work in device pixels so high-density screens get whole, crisp art pixels.
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      const minDev = dpr >= 2 ? 2 : 1; // keep the pixel-art look on retina screens
      const devPx = opts.pixelSize
        ? Math.max(1, Math.round(opts.pixelSize * dpr))
        : Math.max(minDev, Math.round((Math.min(w, h) * dpr) / (opts.artResolution ?? 900)));
      const pxSize = devPx / dpr;
      const renderW = Math.ceil(w / pxSize), renderH = Math.ceil(h / pxSize);
      art.setSize(renderW, renderH);
      // Exactly devPx device pixels per art pixel, shown 1:1; any overhang (under one art pixel) is clipped by the container.
      renderer.setSize(renderW * devPx, renderH * devPx, false);
      canvas.style.width = `${renderW * pxSize}px`; canvas.style.height = `${renderH * pxSize}px`;
      return { pxSize, renderW, renderH };
    },
    render(scene, camera) {
      renderer.setRenderTarget(art);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(blitScene, blitCam);
    },
    dispose() {
      art.dispose(); blit.geometry.dispose(); (blit.material as THREE.Material).dispose();
      renderer.dispose(); canvas.remove();
    },
  };
}
