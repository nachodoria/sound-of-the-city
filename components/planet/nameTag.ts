/** The floating name tag over a city. It is DOM, not part of the pixel art, so its text stays sharp. */
export function createNameTag(container: HTMLElement) {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    position: "absolute", left: "0", top: "0", pointerEvents: "none", zIndex: "1", whiteSpace: "nowrap",
    // Same tokens as the app UI (app/globals.css): pixel type for the name, the legible sans for the time.
    font: "600 15px/1.25 var(--font-pixel)", color: "var(--color-text)", background: "var(--color-ink)",
    border: "2px solid var(--color-accent)", borderRadius: "var(--radius-control)", padding: "6px 10px", display: "none",
  } as Partial<CSSStyleDeclaration>);
  const name = document.createElement("div"), meta = document.createElement("div");
  Object.assign(meta.style, { font: "400 13px/1.3 var(--font-sans)", color: "var(--color-muted)", marginTop: "2px" });
  el.append(name, meta);
  container.appendChild(el);
  let key = "";

  const move = (left: number, top: number) => {
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(8, top))}px)`;
  };

  return {
    hide() { el.style.display = "none"; },
    /** Update the text; `content` only runs when `nextKey` changes. */
    setContent(nextKey: string, content: () => { name: string; meta: string; accent: string }) {
      if (nextKey === key) return;
      key = nextKey;
      const c = content();
      name.textContent = c.name;
      meta.textContent = c.meta;
      el.style.borderColor = c.accent;
    },
    /** Centre the tag above a point (CSS px), e.g. the top of the pin. */
    placeAbove(x: number, y: number) {
      el.style.display = "block";
      const w = container.clientWidth, tw = el.offsetWidth, th = el.offsetHeight;
      move(Math.min(w - tw - 8, Math.max(8, x - tw / 2)), y - th);
    },
    /** Put the tag beside a city dot, flipping to its left near the right edge. */
    placeBeside(x: number, y: number, gap: number) {
      el.style.display = "block";
      const w = container.clientWidth, tw = el.offsetWidth, th = el.offsetHeight;
      move(x + gap + tw > w - 8 ? x - gap - tw : x + gap, y - th - gap * 0.4);
    },
    dispose() { el.remove(); },
  };
}
