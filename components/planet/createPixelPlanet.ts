import * as THREE from "three";
import { sunVector, solarTime, sunAltitude, subsolarPoint, latLonToVec } from "./sun";
import { loadAssets, loadDetailMesh, type Assets } from "./assets";
import { createPixelRenderer } from "./pixelRenderer";
import { createFlights, frameCamera, wrapAngle, type CameraState } from "./cameraRig";
import { createUniforms, createPlanet, createSky, createMarkers, createPin, surfacePoint } from "./layers";
import { nearestCity, surfaceAt, countryAt, RIM } from "./picking";
import { createNameTag } from "./nameTag";
import type { City, PlanetPoint, PixelPlanet, PixelPlanetOptions } from "./types";

export type { City, Country, PlanetPoint, PixelPlanet, PixelPlanetOptions } from "./types";

const DEG = Math.PI / 180;


/** Auto-spin speed while a city is hovered, relative to normal: the globe eases to a stop under the cursor. */
const HOVER_SPIN_SCALE = 0;
/** How fast the spin eases out when a city is hovered, and back in when it is left (per second). */
const SPIN_EASE_STOP = 4, SPIN_EASE_RESUME = 1.5;
/**
 * A pixel-art Earth whose day and night follow the real sun. Drag to spin it; pick a city to zoom down to its
 * horizon. This wires the pieces together: assets, layers, camera moves, picking, the name tag and the render loop.
 */
export function createPixelPlanet(container: HTMLElement, opts: PixelPlanetOptions = {}): PixelPlanet {
  const base = (opts.assetBase ?? "/planet/").replace(/\/?$/, "/");
  const view = createPixelRenderer(container, opts);
  const canvas = view.canvas;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.z = 5;
  const pivot = new THREE.Group(); // turns the planet and its markers together
  pivot.rotation.order = "XYZ";
  scene.add(pivot);
  const u = createUniforms();
  const tag = createNameTag(container);
  // Today's Tone: a quieter tag that stays beside each featured city (the hover/selection tag wins on its city)
  const featuredTags = [createNameTag(container), createNameTag(container)];
  let featured: number[] = [];

  // ---- state
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  let assets: Assets | null = null, disposed = false;
  let planet: ReturnType<typeof createPlanet> | null = null, pin: ReturnType<typeof createPin> | null = null;
  let markerGeo: THREE.BufferGeometry | null = null;
  let cities: City[] = [], cityPos = new Float32Array(0), cityState = new Float32Array(0);
  let offsetMin = 0, hoveredKey = "", hoverCity = -1, selCity = -1, pendingSelect: string | null | undefined;
  let pendingFeatured: string[] = [];
  let spinScale = 1;
  const s0 = subsolarPoint(new Date());
  const cam: CameraState = { yaw: (s0.lon + 72) * DEG, pitch: -0.35, zoom: 0 }; // open on the terminator
  const flights = createFlights(cam, u.pin.uShow, reduceMotion);
  let vYaw = 0, vPitch = 0, lastInteract = 0, r0 = 1, radius = 1, tilt = 0;
  let size = { pxSize: 3, renderW: 1, renderH: 1 };
  const now = () => new Date(Date.now() + offsetMin * 6e4);

  function resize() {
    size = view.resize();
    r0 = Math.min(size.renderW, size.renderH) * 0.4;
    u.uScale.value = Math.max(1, Math.round(r0 / 190));
    u.pin.uScale.value = Math.max(2, Math.round(32 / (11 * size.pxSize))); // the 11-pixel-wide pin is about 32 CSS px
    u.pin.uRes.value.set(size.renderW, size.renderH);
    draw(); // setSize clears the canvas; redraw now so a resize never flashes blank
  }

  function updateCamera() {
    const f = frameCamera(camera, cam.zoom, size.renderW, size.renderH, r0);
    radius = f.radius; tilt = f.tilt;
    u.sky.uCenter.value.set(f.cx, f.cy);
    u.sky.uRadius.value = f.radius;
    u.sky.uAtmo.value = f.atmo;
    u.sky.uBandPx.value = f.bandPx;
    u.uZoom.value = cam.zoom;
    planet?.update(f.radius);
  }

  // ---- build the scene once the globe's assets arrive
  const ready = loadAssets(base).then((a) => {
    if (disposed) return;
    assets = a;
    (THREE.ShaderChunk as Record<string, string>)["pp_common"] = a.shaders["common"];
    planet = createPlanet(a, u, opts);
    pivot.add(planet.object);
    scene.add(createSky(a, u));

    cities = a.cities;
    cityPos = new Float32Array(cities.length * 3); cityState = new Float32Array(cities.length);
    cities.forEach((c, i) => cityPos.set(surfacePoint(c.lat, c.lon), i * 3));
    const markers = createMarkers(a, u, cityPos, cityState);
    markerGeo = markers.geometry;
    pivot.add(markers);
    pin = createPin(a, u);
    pivot.add(pin.object);

    if (pendingSelect !== undefined) api.select(pendingSelect);
    api.setFeatured(pendingFeatured);
    draw();
    whenIdle(loadDetail);
  });
  ready.catch((e: unknown) => opts.onError?.(e instanceof Error ? e : new Error(String(e))));

  /** The dense horizon mesh isn't needed for the first frame, so it loads once the globe is up. */
  function loadDetail() {
    loadDetailMesh(base).then((m) => {
      if (disposed || !planet) { m.geometry.dispose(); return; }
      planet.addLevel(m);
    }).catch((e: unknown) => {
      // Not fatal: the globe mesh still draws the zoomed view, with a slightly faceted horizon
      console.warn("Planet detail mesh failed to load", e);
    });
  }
  function whenIdle(fn: () => void) {
    if ("requestIdleCallback" in window) window.requestIdleCallback(fn, { timeout: 1500 });
    else setTimeout(fn, 300);
  }

  const ro = new ResizeObserver(resize); ro.observe(container);

  // ---- picking
  function pointAt(lat: number, lon: number, city: City | null = null): PlanetPoint {
    const d = now(), alt = sunAltitude(d, lat, lon);
    return { lat, lon, city, country: assets ? countryAt(assets, lat, lon) : null, isDay: alt > 0, solarTime: solarTime(d, lon), sunAltitude: alt };
  }
  function pick(e: { clientX: number; clientY: number }): PlanetPoint | null {
    if (!assets) return null;
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const reach = Math.max(16, 9 * size.pxSize); // CSS px
    const ci = nearestCity(cityPos, pivot, camera, r, x, y, reach, hoverCity);
    if (ci >= 0) return pointAt(cities[ci].lat, cities[ci].lon, cities[ci]);
    const p = surfaceAt(camera, pivot, r, x, y);
    return p ? pointAt(p.lat, p.lon) : null;
  }
  const setState = () => {
    for (let i = 0; i < cities.length; i++) cityState[i] = i === selCity ? 2 : i === hoverCity ? 1 : 0;
    if (markerGeo) markerGeo.attributes.state.needsUpdate = true;
  };
  function selectIndex(ci: number) {
    selCity = ci; setState();
    const c = cities[ci];
    u.uSelected.value = c ? pointAt(c.lat, c.lon).country?.index ?? 0 : 0;
  }

  // ---- the zoom: fly down to a city, travel between cities, fly back out
  function flyTo(ci: number) {
    const c = cities[ci];
    if (!c) return;
    selectIndex(ci);
    pin?.place(c.lat, c.lon);
    vYaw = vPitch = 0;
    flights.flyTo(c.lat, c.lon, opts.zoomOnSelect ?? true);
  }
  function zoomOut() {
    selectIndex(-1);
    vYaw = vPitch = 0;
    flights.zoomOut(() => { lastInteract = performance.now(); });
  }
  function deselect() {
    if (selCity < 0 && cam.zoom === 0) return;
    zoomOut();
    opts.onDeselect?.();
  }

  // ---- input: drag to spin with inertia, click/tap to tune in, hover to preview
  let drag: { x: number; y: number; moved: number } | null = null;
  // Last mouse position over the canvas, so a city spinning under a still cursor still gets hovered
  let mouse: { clientX: number; clientY: number } | null = null, lastRepick = 0;
  const onDown = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic events have no capture target */ }
    canvas.style.cursor = "var(--cursor-grabbing)";
    vYaw = vPitch = 0; lastInteract = performance.now();
  };
  const onMove = (e: PointerEvent) => {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved >= 6) {
        flights.releaseTurn();
        const k = 0.006 * (r0 / radius); // when zoomed in, the ground follows the pointer instead of racing past it
        vYaw = -dx * k; vPitch = -dy * k;
        cam.yaw += vYaw; cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + vPitch));
      }
      lastInteract = performance.now();
    }
    if (e.pointerType === "mouse") mouse = { clientX: e.clientX, clientY: e.clientY };
    if (e.pointerType === "mouse" || drag) emitHover(pick(e));
  };
  const onUp = (e: PointerEvent) => {
    const wasClick = drag && drag.moved < 6;
    drag = null; canvas.style.cursor = "var(--cursor-default)";
    if (!wasClick) return;
    const p = pick(e);
    if (p?.city) {
      const ci = cities.indexOf(p.city);
      if (ci !== selCity || cam.zoom < 0.98) flyTo(ci);
      opts.onSelect?.(p as PlanetPoint & { city: City });
    } else if (selCity >= 0 || cam.zoom > 0) {
      deselect(); // a click away from the cities goes back to the globe
    }
  };
  const onLeave = () => { mouse = null; emitHover(null); };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") deselect(); };
  function emitHover(p: PlanetPoint | null) {
    const ci = p?.city ? cities.indexOf(p.city) : -1;
    if (ci !== hoverCity) { hoverCity = ci; setState(); }
    if (!drag) canvas.style.cursor = p?.city ? "var(--cursor-pointer)" : "var(--cursor-default)";
    const key = p?.city?.id ?? (p ? "planet" : "");
    if (key !== hoveredKey) { hoveredKey = key; opts.onHover?.(p); }
  }
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  window.addEventListener("keydown", onKey);

  // ---- render loop (paused while off screen)
  let visible = true, raf = 0, prev = performance.now();
  const t0 = prev, m3 = new THREE.Matrix3(), tmp = new THREE.Vector3();
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); });
  io.observe(container);

  function frame(t: number) {
    raf = 0;
    const dt = Math.min(0.05, (t - prev) / 1000); prev = t;
    if (!drag) {
      cam.yaw += vYaw; cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + vPitch));
      vYaw *= 0.93; vPitch *= 0.93;
      // Spin slowly on the globe view only: while a city is selected or zoomed in, the planet holds still
      const idle = selCity < 0 && cam.zoom === 0 && !flights.active;
      // The globe moves under a still mouse, so check what is under the cursor a few times a second
      if (mouse && t - lastRepick > 80) { lastRepick = t; emitHover(pick(mouse)); }
      // Hovering a city (its sound previewing) eases the spin to a stop so the city stays under the cursor;
      // leaving it eases the spin back in
      const hovering = hoverCity >= 0;
      spinScale += ((hovering ? HOVER_SPIN_SCALE : 1) - spinScale) * Math.min(1, dt * (hovering ? SPIN_EASE_STOP : SPIN_EASE_RESUME));
      if ((opts.autoSpin ?? true) && !reduceMotion && idle && t - lastInteract > 2500) cam.yaw -= dt * 0.08 * spinScale;
    }
    u.uTime.value = reduceMotion ? 0 : (t - t0) / 1000;
    draw();
    if (visible && !disposed) raf = requestAnimationFrame(frame);
  }
  function draw() {
    if (disposed) return;
    updateCamera();
    pivot.rotation.set(-(cam.pitch + tilt), -cam.yaw, 0);
    pivot.updateMatrixWorld();
    m3.setFromMatrix4(pivot.matrixWorld);
    const s = sunVector(now());
    u.uSun.value.set(s[0], s[1], s[2]);
    u.sky.uSunView.value.set(s[0], s[1], s[2]).applyMatrix3(m3);
    u.uEye.value.set(0, 0, 1).applyMatrix3(m3.transpose()); // rotation only, so the inverse is the transpose
    view.render(scene, camera);
    placeTag();
    placeFeatured();
  }
  function placeFeatured() {
    const active = hoverCity >= 0 ? hoverCity : selCity;
    featuredTags.forEach((ft, i) => {
      const ci = featured[i];
      if (ci === undefined || ci < 0 || !cities[ci] || ci === active) return ft.hide();
      tmp.fromArray(cityPos, ci * 3).applyMatrix4(pivot.matrixWorld);
      if (tmp.z < RIM) return ft.hide();
      ft.setContent(`${ci}`, () => ({ name: cities[ci].name, meta: "Today's Tone", accent: "#ffd65c" }));
      tmp.project(camera);
      const { pxSize, renderW, renderH } = size;
      ft.placeBeside((tmp.x + 1) / 2 * renderW * pxSize, (1 - tmp.y) / 2 * renderH * pxSize, 9 * pxSize * u.uScale.value);
    });
  }
  function placeTag() {
    const ci = hoverCity >= 0 ? hoverCity : selCity;
    if (opts.showTag === false || ci < 0 || !cities[ci]) return tag.hide();
    tmp.fromArray(cityPos, ci * 3).applyMatrix4(pivot.matrixWorld);
    if (tmp.z < RIM) return tag.hide();
    const c = cities[ci], d = now();
    tag.setContent(`${ci}|${ci === selCity}|${ci === hoverCity}|${d.getUTCHours()}:${d.getUTCMinutes()}`, () => ({
      name: c.name,
      meta: `${sunAltitude(d, c.lat, c.lon) > 0 ? "Day" : "Night"}, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZone: c.tz })}`,
      accent: ci === selCity && ci !== hoverCity ? "#ff6b4d" : "#ffd65c",
    }));
    tmp.project(camera);
    const { pxSize, renderW, renderH } = size;
    const x = (tmp.x + 1) / 2 * renderW * pxSize, y = (1 - tmp.y) / 2 * renderH * pxSize; // canvas may overhang the container slightly
    if (ci === selCity && u.pin.uShow.value > 0.5) {
      // Above the pin's highest bob: 8 pin pixels of lift, 15 of pin, a little air
      tag.placeAbove(x, y - (8 + 15 + 4) * pxSize * u.pin.uScale.value);
    } else {
      tag.placeBeside(x, y, 9 * pxSize * u.uScale.value);
    }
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
      const c = cities[ci];
      if (!c) { if (selCity >= 0 || cam.zoom > 0) zoomOut(); return; }
      if (ci !== selCity || cam.zoom < 0.98) flyTo(ci);
      opts.onSelect?.(pointAt(c.lat, c.lon, c) as PlanetPoint & { city: City });
    },
    setFeatured: (ids) => {
      pendingFeatured = ids;
      featured = assets ? ids.slice(0, 2).map((id) => cities.findIndex((c) => c.id === id)) : [];
    },
    focus: (lat, lon) => {
      flights.stop();
      cam.yaw = cam.yaw + wrapAngle(lon * DEG - cam.yaw); cam.pitch = -lat * DEG;
      vYaw = vPitch = 0; lastInteract = performance.now();
    },
    dispose: () => {
      disposed = true;
      flights.dispose();
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp); canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("keydown", onKey);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((x) => x.dispose());
      });
      if (assets) [assets.albedo, assets.night, assets.clouds, assets.countries].forEach((t) => t.dispose());
      view.dispose(); tag.dispose(); featuredTags.forEach((t) => t.dispose());
    },
  };
  return api;
}

export { latLonToVec, subsolarPoint };
