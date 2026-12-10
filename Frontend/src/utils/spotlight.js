/**
 * Updates --bx/--by pointer coordinates plus normalized --mx/--my tilt offsets
 * (-1..1) so CSS ::before spotlights and subtle 3D card micro-tilts respond together.
 */
export function trackPointerSpotlight(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const relX = e.clientX - rect.left;
  const relY = e.clientY - rect.top;
  const normX = (relX / rect.width) * 2 - 1;
  const normY = (relY / rect.height) * 2 - 1;

  e.currentTarget.style.setProperty("--bx", `${relX.toFixed(1)}px`);
  e.currentTarget.style.setProperty("--by", `${relY.toFixed(1)}px`);
  e.currentTarget.style.setProperty("--mx", normX.toFixed(3));
  e.currentTarget.style.setProperty("--my", normY.toFixed(3));
}

export function resetPointerSpotlight(e) {
  e.currentTarget.style.setProperty("--mx", "0");
  e.currentTarget.style.setProperty("--my", "0");
}
