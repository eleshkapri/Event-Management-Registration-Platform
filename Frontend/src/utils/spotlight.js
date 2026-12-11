const spotlightState = new WeakMap();

/**
 * rAF-throttled pointer updater for --bx/--by spotlights and --mx/--my 3D card micro-tilts,
 * preventing synchronous layout thrash during high-rate mouse movement or scrolling.
 */
export function trackPointerSpotlight(e) {
  const el = e.currentTarget;
  const clientX = e.clientX;
  const clientY = e.clientY;
  let state = spotlightState.get(el);
  if (!state) {
    state = { rafId: 0, clientX, clientY };
    spotlightState.set(el, state);
  } else {
    state.clientX = clientX;
    state.clientY = clientY;
  }

  if (state.rafId) return;

  state.rafId = requestAnimationFrame(() => {
    state.rafId = 0;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const relX = state.clientX - rect.left;
    const relY = state.clientY - rect.top;
    const normX = (relX / rect.width) * 2 - 1;
    const normY = (relY / rect.height) * 2 - 1;

    el.style.setProperty("--bx", `${relX.toFixed(1)}px`);
    el.style.setProperty("--by", `${relY.toFixed(1)}px`);
    el.style.setProperty("--mx", normX.toFixed(3));
    el.style.setProperty("--my", normY.toFixed(3));
  });
}

export function resetPointerSpotlight(e) {
  const el = e.currentTarget;
  const state = spotlightState.get(el);
  if (state?.rafId) {
    cancelAnimationFrame(state.rafId);
    state.rafId = 0;
  }
  el.style.setProperty("--mx", "0");
  el.style.setProperty("--my", "0");
}
