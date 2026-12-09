import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { sunVector, latLonToVec, vecToLatLon, solarTime, sunAltitude, subsolarPoint } from "./sun";

/** A city the listener can pick. `id` is the stable key for the soundtrack lookup. */
export type City = { id: string; name: string; country: string; lat: number; lon: number; tz: string };
export type Country = { index: number; id: string; name: string };

export type PlanetPoint = {
  lat: number;
  lon: number;
  /** Nearest city marker under the pointer, or null */
  city: City | null;
  /** null over the ocean */
  country: Country | null;
  isDay: boolean;
  /** Local apparent solar time, "HH:MM" */
  solarTime: string;
  /** Degrees above (positive) or below (negative) the horizon */
  sunAltitude: number;
};

export type PixelPlanetOptions = {
  /** URL of the folder holding models/, textures/, shaders/ and data/. Default "/planet/". */
  assetBase?: string;
  /** Fired when the pointer moves onto a different city (or off one). Use it for the audio preview. */
  onHover?: (p: PlanetPoint | null) => void;
  /** Fired when a city is clicked, tapped or selected with select(). */
  onSelect?: (p: PlanetPoint & { city: City }) => void;
  /** Fired once if an asset fails to load. */
  onError?: (err: Error) => void;
  /** Size of one art pixel in CSS pixels. Default: about 450 art pixels across the shorter side. */
  pixelSize?: number;
  autoSpin?: boolean;
  /** Show the small name tag on the hovered or selected city. Default true. */
  showTag?: boolean;
  /** 0..1 share of the sky with cloud. Default 0.38. */
  cloudCover?: number;
  /** 0..1 opacity of thick cloud. Default 0.7. */
  cloudOpacity?: number;
};

export type PixelPlanet = {
  /** Resolves when the model, textures and shaders are loaded and the planet is drawn. */
  ready: Promise<void>;
  /** Shift the clock by minutes from now (0 = live). */
  setTimeOffset: (minutes: number) => void;
  getDate: () => Date;
  /** Select a city by id (null clears) and turn the planet to face it. */
  select: (cityId: string | null) => void;
  /** Turn the planet so a place faces the viewer. */
  focus: (lat: number, lon: number) => void;
  dispose: () => void;
};

type Assets = {
  geometry: THREE.BufferGeometry;
  albedo: THREE.Texture; night: THREE.Texture; clouds: THREE.Texture; countries: THREE.DataTexture;
  countryIds: Uint8Array; idW: number; idH: number;
  shaders: Record<string, string>;
  cities: City[]; countryList: Country[];
};

const DEG = Math.PI / 180;
const SHADERS = ["common", "planet.vert", "planet.frag", "sky.vert", "sky.frag", "marker.vert", "marker.frag"];

async function fetchOk(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
  return r;
}

async function loadAssets(base: string): Promise<Assets> {
  // Textures are fetched and decoded as ImageBitmaps: exact pixel values, and no cross-origin <img> rules to trip over.
  const bitmap = (url: string) => fetchOk(url).then((r) => r.blob())
    .then((b) => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" }));
  const tex = (name: string) => bitmap(`${base}textures/${name}`).then((img) => {
    const t = new THREE.Texture(img);
    t.flipY = false; // UVs follow the glTF convention: v = 0 at the north pole (ImageBitmaps are never flipped)
    t.colorSpace = THREE.NoColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter; // smooth when shrunk, so the spin doesn't shimmer
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
  const [gltf, albedo, night, clouds, bmp, cities, countryList, ...shaderSrc] = await Promise.all([
    new GLTFLoader().loadAsync(`${base}models/planet.glb`),
    tex("earth_albedo.png"),
    tex("earth_night.png"),
    tex("earth_clouds.png"),
    bitmap(`${base}textures/earth_countries.png`),
    fetchOk(`${base}data/cities.json`).then((r) => r.json() as Promise<City[]>),
    fetchOk(`${base}data/countries.json`).then((r) => r.json() as Promise<Country[]>),
    ...SHADERS.map((n) => fetchOk(`${base}shaders/${n}.glsl`).then((r) => r.text())),
  ]);
  clouds.wrapS = THREE.RepeatWrapping;

  // Read the country index map on the CPU for picking (exact values, no colour conversion).
  const cv = document.createElement("canvas");
  cv.width = bmp.width; cv.height = bmp.height;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const rgba = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const countryIds = new Uint8Array(bmp.width * bmp.height);
  for (let i = 0; i < countryIds.length; i++) countryIds[i] = rgba[i * 4];
  bmp.close();
  const countries = new THREE.DataTexture(countryIds, cv.width, cv.height, THREE.RedFormat, THREE.UnsignedByteType);
  countries.magFilter = countries.minFilter = THREE.NearestFilter;
  countries.generateMipmaps = false; countries.flipY = false; countries.needsUpdate = true;

  let geometry: THREE.BufferGeometry | null = null;
  gltf.scene.traverse((o) => { if (!geometry && (o as THREE.Mesh).isMesh) geometry = (o as THREE.Mesh).geometry; });
  if (!geometry) throw new Error("planet.glb has no mesh");
  const shaders: Record<string, string> = {};
  SHADERS.forEach((n, i) => { shaders[n] = shaderSrc[i]; });
  return { geometry, albedo, night, clouds, countries, countryIds, idW: cv.width, idH: cv.height, shaders, cities, countryList };
}

export function createPixelPlanet(container: HTMLElement, opts: PixelPlanetOptions = {}): PixelPlanet {
  const base = (opts.assetBase ?? "/planet/").replace(/\/?$/, "/");
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "low-power" });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x05060f, 1);
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { width: "100%", height: "100%", display: "block", imageRendering: "pixelated", touchAction: "none", cursor: "grab" });
  if (getComputedStyle(container).position === "static") container.style.position = "relative";
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 5;
  const pivot = new THREE.Group(); // turns the planet and its markers together
  pivot.rotation.order = "XYZ";
  scene.add(pivot);

  // Uniform objects exist before loading so sizing and time work immediately.
  const uSun = { value: new THREE.Vector3() }, uTime = { value: 0 };
  const skyUniforms = { uCenter: { value: new THREE.Vector2() }, uRadius: { value: 1 }, uSunView: { value: new THREE.Vector3() }, uTime };
  const markerUniforms = { uSun, uTime, uScale: { value: 1 } };
  const uSelected = { value: 0 };

  // ---- state
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let assets: Assets | null = null, disposed = false;
  let cities: City[] = [], cityPos = new Float32Array(0), cityState = new Float32Array(0);
  let markerGeo: THREE.BufferGeometry | null = null;
  let offsetMin = 0, hoveredKey = "", hoverCity = -1, selCity = -1, pendingSelect: string | null | undefined;
  const s0 = subsolarPoint(new Date());
  let yaw = (s0.lon + 72) * DEG, pitch = -0.35, vYaw = 0, vPitch = 0; // open on the terminator
  let lastInteract = 0, R = 1, pxSize = 3, renderW = 1, renderH = 1;
  const now = () => new Date(Date.now() + offsetMin * 6e4);

  // ---- floating name tag (DOM, so it stays sharp)
  const tag = document.createElement("div");
  tag.setAttribute("aria-hidden", "true");
  Object.assign(tag.style, {
    position: "absolute", left: "0", top: "0", pointerEvents: "none", zIndex: "1", whiteSpace: "nowrap",
    font: "12px/1.35 Silkscreen, 'Press Start 2P', monospace", color: "#f4f7ff", background: "#0b1130",
    border: "2px solid #ffd65c", boxShadow: "3px 3px 0 #000", padding: "5px 8px 4px", display: "none",
  } as Partial<CSSStyleDeclaration>);
  const tagName = document.createElement("div"), tagMeta = document.createElement("div");
  tagMeta.style.opacity = "0.78"; tagMeta.style.fontSize = "10px";
  tag.append(tagName, tagMeta);
  container.appendChild(tag);
  let tagKey = "";

  function resize() {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    // Work in device pixels so high-density screens get whole, crisp art pixels.
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const devPx = opts.pixelSize ? opts.pixelSize * dpr : Math.max(1, Math.round((Math.min(w, h) * dpr) / 450));
    pxSize = devPx / dpr;
    renderW = Math.ceil(w / pxSize); renderH = Math.ceil(h / pxSize);
    renderer.setSize(renderW, renderH, false);
    R = Math.min(renderW, renderH) * 0.4;
    const cy = renderH * 0.5;
    camera.left = -renderW / 2 / R; camera.right = renderW / 2 / R;
    camera.top = (renderH - cy) / R; camera.bottom = -cy / R;
    camera.updateProjectionMatrix();
    skyUniforms.uCenter.value.set(renderW / 2, cy);
    skyUniforms.uRadius.value = R;
    markerUniforms.uScale.value = Math.max(1, Math.round(R / 190));
    draw(); // setSize clears the canvas; redraw now so a resize never flashes blank
  }

  // ---- build the scene once assets arrive
  const ready = loadAssets(base).then((a) => {
    if (disposed) return;
    assets = a;
    (THREE.ShaderChunk as Record<string, string>)["pp_common"] = a.shaders["common"];
    const planetMat = new THREE.ShaderMaterial({
      vertexShader: a.shaders["planet.vert"], fragmentShader: a.shaders["planet.frag"],
      uniforms: {
        uAlbedo: { value: a.albedo }, uNight: { value: a.night }, uClouds: { value: a.clouds }, uCountries: { value: a.countries },
        uSun, uTime, uSelected,
        uCloudCover: { value: opts.cloudCover ?? 0.38 }, uCloudOpacity: { value: opts.cloudOpacity ?? 0.7 },
      },
    });
    const planet = new THREE.Mesh(a.geometry, planetMat);
    planet.name = "planet";
    pivot.add(planet);

    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ vertexShader: a.shaders["sky.vert"], fragmentShader: a.shaders["sky.frag"], uniforms: skyUniforms, depthWrite: false }));
    sky.frustumCulled = false; sky.renderOrder = -1;
    scene.add(sky);

    cities = a.cities;
    cityPos = new Float32Array(cities.length * 3); cityState = new Float32Array(cities.length);
    cities.forEach((c, i) => { const v = latLonToVec(c.lat, c.lon); cityPos.set([v[0] * 1.004, v[1] * 1.004, v[2] * 1.004], i * 3); });
    markerGeo = new THREE.BufferGeometry();
    markerGeo.setAttribute("position", new THREE.BufferAttribute(cityPos, 3));
    markerGeo.setAttribute("state", new THREE.BufferAttribute(cityState, 1));
    const markers = new THREE.Points(markerGeo, new THREE.ShaderMaterial({
      vertexShader: a.shaders["marker.vert"], fragmentShader: a.shaders["marker.frag"], uniforms: markerUniforms,
      depthTest: false, // the vertex shader already hides far-side cities; this keeps rings whole near the rim
    }));
    markers.renderOrder = 1;
    markers.frustumCulled = false;
    pivot.add(markers);

    if (pendingSelect !== undefined) api.select(pendingSelect);
    draw();
  });
  ready.catch((e: unknown) => opts.onError?.(e instanceof Error ? e : new Error(String(e))));

  const ro = new ResizeObserver(resize); ro.observe(container);

  // ---- picking
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
  function nearestCity(e: PointerEvent): number {
    const r = canvas.getBoundingClientRect();
    const reach = Math.max(16, 9 * pxSize); // CSS px
    let best = -1, bestD = reach * reach, stickyD = Infinity;
    for (let i = 0; i < cities.length; i++) {
      tmp.fromArray(cityPos, i * 3).applyMatrix4(pivot.matrixWorld);
      if (tmp.z < 0.12) continue; // far side or right at the rim
      tmp.project(camera);
      const x = (tmp.x + 1) / 2 * r.width, y = (1 - tmp.y) / 2 * r.height;
      const d = (x - (e.clientX - r.left)) ** 2 + (y - (e.clientY - r.top)) ** 2;
      if (i === hoverCity) stickyD = d;
      if (d < bestD) { bestD = d; best = i; }
    }
    // Keep the current city while the pointer stays near it, so the tag doesn't flicker between neighbours.
    if (hoverCity >= 0 && stickyD < (reach * 1.4) ** 2 && stickyD < bestD * 2.2) return hoverCity;
    return best;
  }
  function pointAt(lat: number, lon: number, city: City | null = null): PlanetPoint {
    let country: Country | null = null;
    if (assets) {
      const i = Math.min(assets.idW - 1, Math.floor(((lon + 180) / 360) * assets.idW));
      const j = Math.min(assets.idH - 1, Math.floor(((90 - lat) / 180) * assets.idH));
      const idx = assets.countryIds[j * assets.idW + i];
      country = idx ? assets.countryList[idx - 1] ?? null : null;
    }
    const d = now(), alt = sunAltitude(d, lat, lon);
    return { lat, lon, city, country, isDay: alt > 0, solarTime: solarTime(d, lon), sunAltitude: alt };
  }
  function pick(e: PointerEvent): PlanetPoint | null {
    if (!assets) return null;
    const ci = nearestCity(e);
    if (ci >= 0) return pointAt(cities[ci].lat, cities[ci].lon, cities[ci]);
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const planet = pivot.getObjectByName("planet");
    const hit = planet && raycaster.intersectObject(planet, false)[0];
    if (!hit) return null;
    const p = pivot.worldToLocal(hit.point.clone()).normalize();
    const { lat, lon } = vecToLatLon([p.x, p.y, p.z]);
    return pointAt(lat, lon);
  }
  const setState = () => {
    for (let i = 0; i < cities.length; i++) cityState[i] = i === selCity ? 2 : i === hoverCity ? 1 : 0;
    if (markerGeo) markerGeo.attributes.state.needsUpdate = true;
  };
  function selectIndex(ci: number) {
    selCity = ci; setState();
    const c = cities[ci];
    uSelected.value = c ? pointAt(c.lat, c.lon).country?.index ?? 0 : 0;
  }

  // ---- input: drag to spin with inertia, click/tap to tune in, hover to preview
  let drag: { x: number; y: number; moved: number } | null = null;
  const onDown = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capture target */ }
    canvas.style.cursor = "grabbing";
    vYaw = vPitch = 0; lastInteract = performance.now();
  };
  const onMove = (e: PointerEvent) => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      vYaw = -dx * 0.006; vPitch = -dy * 0.006;
      yaw += vYaw; pitch = Math.max(-1.2, Math.min(1.2, pitch + vPitch));
      lastInteract = performance.now();
    }
    if (e.pointerType === "mouse" || drag) emitHover(pick(e));
  };
  const onUp = (e: PointerEvent) => {
    const wasClick = drag && drag.moved < 6;
    drag = null; canvas.style.cursor = "grab";
    if (!wasClick) return;
    const p = pick(e);
    if (p?.city) {
      selectIndex(cities.indexOf(p.city));
      opts.onSelect?.(p as PlanetPoint & { city: City });
    }
  };
  const onLeave = () => emitHover(null);
  function emitHover(p: PlanetPoint | null) {
    const ci = p?.city ? cities.indexOf(p.city) : -1;
    if (ci !== hoverCity) { hoverCity = ci; setState(); }
    if (!drag) canvas.style.cursor = p?.city ? "pointer" : "grab";
    const key = p?.city?.id ?? (p ? "planet" : "");
    if (key !== hoveredKey) { hoveredKey = key; opts.onHover?.(p); }
  }
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);

  // ---- render loop (paused while off screen)
  let visible = true, raf = 0, prev = performance.now();
  const t0 = prev, m3 = new THREE.Matrix3();
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); });
  io.observe(container);

  function frame(t: number) {
    raf = 0;
    const dt = Math.min(0.05, (t - prev) / 1000); prev = t;
    if (!drag) {
      yaw += vYaw; pitch = Math.max(-1.2, Math.min(1.2, pitch + vPitch));
      vYaw *= 0.93; vPitch *= 0.93;
      if ((opts.autoSpin ?? true) && !reduceMotion && t - lastInteract > 2500) yaw -= dt * 0.08;
    }
    uTime.value = reduceMotion ? 0 : (t - t0) / 1000;
    draw();
    if (visible && !disposed) raf = requestAnimationFrame(frame);
  }
  function draw() {
    if (disposed) return;
    pivot.rotation.set(-pitch, -yaw, 0);
    pivot.updateMatrixWorld();
    const s = sunVector(now());
    uSun.value.set(s[0], s[1], s[2]);
    skyUniforms.uSunView.value.set(s[0], s[1], s[2]).applyMatrix3(m3.setFromMatrix4(pivot.matrixWorld));
    renderer.render(scene, camera);
    placeTag();
  }
  function placeTag() {
    const ci = hoverCity >= 0 ? hoverCity : selCity;
    if (opts.showTag === false || ci < 0 || !cities[ci]) { tag.style.display = "none"; return; }
    tmp.fromArray(cityPos, ci * 3).applyMatrix4(pivot.matrixWorld);
    if (tmp.z < 0.12) { tag.style.display = "none"; return; }
    const c = cities[ci], d = now();
    const key = `${ci}|${ci === selCity}|${ci === hoverCity}|${d.getUTCHours()}:${d.getUTCMinutes()}`;
    if (key !== tagKey) {
      tagKey = key;
      const day = sunAltitude(d, c.lat, c.lon) > 0;
      tagName.textContent = c.name;
      tagMeta.textContent = `${day ? "Day" : "Night"} · ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: c.tz })}`;
      tag.style.borderColor = ci === selCity && ci !== hoverCity ? "#ff6b4d" : "#ffd65c";
    }
    tmp.project(camera);
    const w = container.clientWidth, h = container.clientHeight;
    const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h;
    tag.style.display = "block";
    const tw = tag.offsetWidth, th = tag.offsetHeight, gap = 9 * pxSize * markerUniforms.uScale.value;
    const left = x + gap + tw > w - 8 ? x - gap - tw : x + gap;
    tag.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(8, y - th - gap * 0.4))}px)`;
  }
  resize();
  raf = requestAnimationFrame(frame);

  const api: PixelPlanet = {
    ready,
    setTimeOffset: (m) => { offsetMin = m; },
    getDate: now,
    select: (id) => {
      if (!assets) { pendingSelect = id; return; }
      const ci = id ? cities.findIndex((c) => c.id === id) : -1;
      selectIndex(ci);
      const c = cities[ci];
      if (c) {
        yaw = c.lon * DEG; pitch = -c.lat * DEG; vYaw = vPitch = 0; lastInteract = performance.now();
        opts.onSelect?.(pointAt(c.lat, c.lon, c) as PlanetPoint & { city: City });
      }
    },
    focus: (lat, lon) => { yaw = lon * DEG; pitch = -lat * DEG; vYaw = vPitch = 0; lastInteract = performance.now(); },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((x) => x.dispose());
      });
      if (assets) [assets.albedo, assets.night, assets.clouds, assets.countries].forEach((t) => t.dispose());
      renderer.dispose(); canvas.remove(); tag.remove();
    },
  };
  return api;
}

export { latLonToVec, subsolarPoint };
