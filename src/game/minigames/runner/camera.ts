/** Keep the complete deck and both outside lanes in view, even when the
 * camera is stationary for reduced motion. Only wide screens have pan room. */
export function runnerCamera(aspect: number, reduced: boolean) {
  const portrait = Math.max(0, Math.min(1, (1.12 - aspect) / 0.68));
  const fov = 51 + 14 * portrait;
  const follow = reduced ? 0 : Math.max(0, Math.min(0.22, (aspect - 1.2) * 0.45));
  const halfWidth = 3.38;
  const z = Math.max(5.35, halfWidth / (Math.max(0.16, aspect) * Math.tan(fov * Math.PI / 360)));
  return {
    fov, follow, z,
    y: 3.12 + (z - 5.35) * 0.38,
    pitch: -0.291 + 0.033 * portrait,
    intro: 0.065 * portrait,
  };
}
