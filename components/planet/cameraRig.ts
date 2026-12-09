import * as THREE from "three";
import { gsap } from "gsap";

const DEG = Math.PI / 180;

/** The zoomed-in view: how big the planet gets, where its horizon and the city land on screen. */
export const ZOOM = {
  /** Planet radius when zoomed, as a multiple of the globe radius (at least wide enough to fill the screen). */
  scale: 3.2,
  /** Horizon height, as a share of the screen height from the bottom. */
  horizon: 0.7,
  /** City height, as a share of the screen height from the bottom. */
  city: 0.43,
  /** Seconds to zoom in, and to zoom back out. */
  inTime: 1.7,
  outTime: 1.25,
  /** Seconds to travel to another city while zoomed in. */
  travelTime: 1.3,
};

/** yaw/pitch turn the planet; zoom goes from the whole globe (0) to the horizon view (1). GSAP tweens these. */
export type CameraState = { yaw: number; pitch: number; zoom: number };

export type Framing = {
  /** Planet radius on screen, in art pixels */
  radius: number;
  /** Extra pitch that tips the planet back so the city rises toward the horizon */
  tilt: number;
  /** Planet centre on screen, in art pixels from the bottom left */
  cx: number;
  cy: number;
  /** Atmosphere thickness as a share of the radius, and the height of one atmosphere band in art pixels */
  atmo: number;
  bandPx: number;
};

/** Angle in (-PI, PI]: used to turn the planet the short way round. */
export const wrapAngle = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

/**
 * Place the orthographic camera for a zoom level. The radius grows geometrically (so the zoom feels even from
 * start to finish) and the planet's centre moves in step with it, which is a zoom about one fixed screen point.
 * As it zooms the planet tilts back so the city rises toward the horizon, like looking down from orbit.
 * `r0` is the globe radius in art pixels.
 */
export function frameCamera(camera: THREE.OrthographicCamera, zoom: number, renderW: number, renderH: number, r0: number): Framing {
  const r1 = Math.max(ZOOM.scale * r0, renderW * 0.95);
  const hY = renderH * ZOOM.horizon, cY = renderH * ZOOM.city; // from the bottom, in art pixels
  const c0y = renderH / 2, c1y = hY - r1;
  const radius = r0 * Math.pow(r1 / r0, zoom);
  const s = (radius - r0) / (r1 - r0 || 1);
  const cx = renderW / 2, cy = c0y + (c1y - c0y) * s;
  // City sits radius * sin(tilt) above the centre: solve for the tilt that puts it at cY when fully zoomed
  const tilt = Math.asin(Math.min(Math.sin(62 * DEG), Math.max(Math.sin(8 * DEG), 1 - (hY - cY) / r1))) * zoom;
  camera.left = -cx / radius; camera.right = (renderW - cx) / radius;
  camera.bottom = -cy / radius; camera.top = (renderH - cy) / radius;
  camera.updateProjectionMatrix();
  // Zoomed in, the atmosphere fills most of the sky above the horizon in about 13 bands (tall phones included)
  const atmo1 = Math.max(0.24 * r1, 0.85 * (renderH - hY));
  return {
    radius, tilt, cx, cy,
    atmo: 0.16 + (atmo1 / r1 - 0.16) * zoom,
    bandPx: 9 + (atmo1 / 13 - 9) * zoom,
  };
}

/** The camera moves: fly down to a city, travel between cities, fly back out. */
export function createFlights(cam: CameraState, pinShow: { value: number }, reduceMotion: boolean) {
  let flight: gsap.core.Timeline | null = null;
  const speed = (s: number) => (reduceMotion ? 0.001 : s);
  const start = (onComplete?: () => void) => {
    flight?.kill();
    const tl = gsap.timeline({ onComplete: () => { flight = null; onComplete?.(); } });
    flight = tl;
    return tl;
  };

  return {
    /** True while a move is playing. */
    get active() { return flight !== null; },
    /** Turn to a place and, unless `zoomIn` is false, sweep down to its horizon; then show the pin. */
    flyTo(lat: number, lon: number, zoomIn: boolean) {
      const yaw = cam.yaw + wrapAngle(lon * DEG - cam.yaw);
      const pitch = -lat * DEG;
      const zoomed = cam.zoom > 0.98;
      const tl = start();
      if (zoomed) {
        // Already down at the horizon: lift the pin, glide over to the next city, drop it again
        const dur = speed(ZOOM.travelTime);
        tl.to(pinShow, { value: 0, duration: speed(0.25), ease: "power2.in" }, 0)
          .to(cam, { yaw, pitch, duration: dur, ease: "power2.inOut" }, 0)
          .to(pinShow, { value: 1, duration: speed(0.55), ease: "power2.out" }, dur - speed(0.15));
      } else {
        // Turn toward the city while sweeping in; the pin drops once the camera settles
        const dur = speed(ZOOM.inTime);
        tl.to(cam, { yaw, pitch, duration: dur * 0.85, ease: "power2.inOut" }, 0);
        if (zoomIn) tl.to(cam, { zoom: 1, duration: dur, ease: "power3.inOut" }, dur * 0.08);
        tl.to(pinShow, { value: 1, duration: speed(0.6), ease: "power2.out" }, dur * 0.82);
      }
    },
    /** Hide the pin and pull back out to the whole globe. */
    zoomOut(onComplete: () => void) {
      start(onComplete)
        .to(pinShow, { value: 0, duration: speed(0.25), ease: "power2.in" }, 0)
        .to(cam, { zoom: 0, duration: speed(ZOOM.outTime), ease: "power3.inOut" }, speed(0.08));
    },
    /** A drag takes over from any turn in progress; the zoom itself carries on. */
    releaseTurn() { if (flight) gsap.killTweensOf(cam, "yaw,pitch"); },
    stop() { flight?.kill(); flight = null; },
    dispose() { flight?.kill(); gsap.killTweensOf(cam); gsap.killTweensOf(pinShow); },
  };
}
