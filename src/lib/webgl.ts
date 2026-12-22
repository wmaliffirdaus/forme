let can: boolean | undefined;
/** Whether this browser can show the 3D figures (WebGL 2, and unpacking the compressed files). */
export function hasWebGL(): boolean {
  if (can === undefined) {
    try {
      const gl = typeof DecompressionStream === 'undefined' ? null : document.createElement('canvas').getContext('webgl2');
      can = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { can = false; }
  }
  return can;
}
