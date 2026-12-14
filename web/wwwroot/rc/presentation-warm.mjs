// Shader compile and texture upload belong before the opening camera moves.
// Three's compile walks visible materials; initTexture forces the first upload
// that would otherwise stall a later frame.

function consider(value, take, depth) {
  if (!value || typeof value !== 'object' || depth > 4) return;
  if (value.isTexture) {
    take(value);
    return;
  }
  if (value.isColor || value.isVector2 || value.isVector3 || value.isMatrix3 || value.isMatrix4) return;
  const nested = Array.isArray(value) ? value : Object.values(value);
  for (const item of nested) consider(item, take, depth + 1);
}

export function presentationTextures(scene) {
  const seen = new Set();
  const textures = [];
  const take = texture => {
    if (!texture?.isTexture || seen.has(texture)) return;
    seen.add(texture);
    textures.push(texture);
  };
  scene.traverse?.(object => {
    for (const material of [].concat(object.material ?? [])) consider(material, take, 0);
  });
  consider(scene.environment, take, 0);
  consider(scene.background, take, 0);
  return textures;
}

export async function warmPresentation(renderer, scene, camera, {target, uploaded = new Set()} = {}) {
  if (typeof renderer?.compileAsync === 'function') await renderer.compileAsync(scene, camera, target);
  else renderer?.compile?.(scene, camera, target);
  for (const texture of presentationTextures(scene)) {
    if (uploaded.has(texture)) continue;
    try {
      renderer?.initTexture?.(texture);
      uploaded.add(texture);
    } catch {
      // An image that is not decoded yet uploads on first use instead.
    }
  }
}

// Three compiles hidden meshes too. Hand it only the current material batch so
// the renderer can use the destination scene's environment and lights up front.
export async function warmDistrict(renderer, root, camera, target, batch, yieldFrame) {
  const groups = new Map(),
    uploaded = new Set();
  root.traverse(object => {
    if (!object.isMesh) return;
    if (!groups.has(object.material)) groups.set(object.material, []);
    groups.get(object.material).push(object);
  });
  for (const meshes of groups.values()) {
    const group = batch();
    for (const mesh of meshes) group.add(mesh.clone(false));
    await warmPresentation(renderer, group, camera, {target, uploaded});
    await yieldFrame();
  }
}
