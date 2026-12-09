/** A city's local time and the sun's height there, computed in the browser from its timezone and position. */

export type LocalClock = {
  hour: number;
  minute: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  /** Degrees above the horizon (negative below) */
  sunElevation: number;
  /** True before solar noon */
  sunRising: boolean;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const RAD = Math.PI / 180;

export function localClock(tz: string, lat: number, lon: number, now: Date = new Date()): LocalClock {
  let hour = now.getUTCHours();
  let minute = now.getUTCMinutes();
  let weekday = now.getUTCDay();
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hour: "numeric",
      minute: "numeric",
      weekday: "short",
      hourCycle: "h23",
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    hour = Number(get("hour")) % 24;
    minute = Number(get("minute"));
    weekday = Math.max(0, WEEKDAYS.indexOf(get("weekday")));
  } catch {
    // Unknown timezone: fall back to UTC so the engine still has a clock.
  }
  const sun = solarPosition(now, lat, lon);
  return { hour, minute, weekday, ...sun };
}

/** Low-precision solar position (accurate to well under a degree), enough for dawn and golden hour. */
function solarPosition(now: Date, lat: number, lon: number): { sunElevation: number; sunRising: boolean } {
  const d = now.getTime() / 86_400_000 - 10_957.5; // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15;
  const hourAngle = ((((gmst + lon) * RAD - ra) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  const elevation = Math.asin(
    Math.sin(lat * RAD) * Math.sin(dec) + Math.cos(lat * RAD) * Math.cos(dec) * Math.cos(hourAngle),
  );
  return { sunElevation: elevation / RAD, sunRising: hourAngle < 0 };
}
