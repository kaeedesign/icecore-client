// Accessories made in Blockbench (.bbmodel) or Blender (.glb/.gltf), turned into three.js objects and put on the player
// in the 3D skin viewer. Units: one Blockbench pixel is one skin pixel; one Blender metre is a block (16 pixels).
//
// Where a model sits (its origin, 0 0 0):
//   hat, face          → the neck: the head spans x -4..4, y 0..8, z -4..4 (front is +z).
//   cape, back, wings, aura → the neck too: the body spans x -4..4, y -12..0, z -2..2.
//   pet                → the ground next to the player.
import { BoxGeometry, DoubleSide, Group, Mesh, MeshLambertMaterial, NearestFilter, SRGBColorSpace, Texture, TextureLoader, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type Cosmetic = { id: string; slot: string; model: string; modelType: string; texture: string | null };

type Face = { uv?: number[]; texture?: number | null; rotation?: number };
type Element = { uuid?: string; type?: string; from: number[]; to: number[]; origin?: number[]; rotation?: number[] | { angle: number; axis: 'x' | 'y' | 'z'; origin: number[] }; inflate?: number; faces?: Record<string, Face>; visibility?: boolean };
type OutlinerGroup = { uuid?: string; origin?: number[]; rotation?: number[]; children?: Array<string | OutlinerGroup>; visibility?: boolean };
type BbModel = {
  resolution?: { width: number; height: number };
  elements?: Element[];
  outliner?: Array<string | OutlinerGroup>;
  textures?: Array<{ source?: string; width?: number; height?: number; uv_width?: number; uv_height?: number }>;
  texture_size?: number[];
};

const RAD = Math.PI / 180;
// BoxGeometry faces in order: +x (east), -x (west), +y (up), -y (down), +z (south), -z (north).
const FACE_ORDER = ['east', 'west', 'up', 'down', 'south', 'north'];

function loadTexture(url: string): Promise<Texture> {
  return new Promise((resolve, reject) => {
    new TextureLoader().load(url, (texture) => {
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      texture.colorSpace = SRGBColorSpace;
      resolve(texture);
    }, undefined, () => reject(new Error('The texture could not be loaded.')));
  });
}

const material = (texture?: Texture) => new MeshLambertMaterial({ map: texture ?? null, color: texture ? 0xffffff : 0xb8d8ff, transparent: true, alphaTest: 0.1, side: DoubleSide });

function cube(element: Element, materials: Material[], sizes: Array<{ width: number; height: number }>) {
  const inflate = element.inflate ?? 0;
  const from = element.from.map((value) => value - inflate);
  const to = element.to.map((value) => value + inflate);
  const size = [0, 1, 2].map((axis) => Math.max(0.001, to[axis] - from[axis]));
  const geometry = new BoxGeometry(size[0], size[1], size[2]);
  const uv = geometry.getAttribute('uv');
  const groups: number[] = [];
  FACE_ORDER.forEach((name, faceIndex) => {
    const face = element.faces?.[name];
    const textureIndex = typeof face?.texture === 'number' ? face.texture : -1;
    groups.push(face && face.uv && textureIndex >= 0 && materials[textureIndex] ? textureIndex : materials.length - 1);
    if (!face?.uv) return;
    const { width, height } = sizes[textureIndex] ?? sizes[0] ?? { width: 16, height: 16 };
    const [u1, v1, u2, v2] = face.uv;
    // Corners: top-left, top-right, bottom-left, bottom-right; a turned face starts elsewhere.
    let corners = [[u1, v1], [u2, v1], [u1, v2], [u2, v2]];
    const turns = ((face.rotation ?? 0) / 90) % 4;
    for (let turn = 0; turn < turns; turn++) corners = [corners[2], corners[0], corners[3], corners[1]];
    corners.forEach(([u, v], corner) => uv.setXY(faceIndex * 4 + corner, u / width, 1 - v / height));
  });
  uv.needsUpdate = true;
  geometry.clearGroups();
  groups.forEach((materialIndex, faceIndex) => geometry.addGroup(faceIndex * 6, 6, materialIndex));
  const mesh = new Mesh(geometry, materials);
  // A cube turns around its own origin (pivot).
  const pivot = element.origin ?? (Array.isArray(element.rotation) ? [0, 0, 0] : element.rotation?.origin) ?? [0, 0, 0];
  const holder = new Group();
  holder.position.set(pivot[0], pivot[1], pivot[2]);
  mesh.position.set((from[0] + to[0]) / 2 - pivot[0], (from[1] + to[1]) / 2 - pivot[1], (from[2] + to[2]) / 2 - pivot[2]);
  if (Array.isArray(element.rotation)) {
    holder.rotation.set(element.rotation[0] * RAD, element.rotation[1] * RAD, element.rotation[2] * RAD, 'ZYX');
  } else if (element.rotation) {
    holder.rotation[element.rotation.axis] = element.rotation.angle * RAD;
  }
  holder.add(mesh);
  return holder;
}

async function fromBlockbench(text: string): Promise<Object3D> {
  const model = JSON.parse(text) as BbModel;
  const sizes: Array<{ width: number; height: number }> = [];
  const materials: Material[] = [];
  for (const texture of model.textures ?? []) {
    const loaded = texture.source ? await loadTexture(texture.source).catch(() => undefined) : undefined;
    materials.push(material(loaded));
    sizes.push({ width: texture.uv_width ?? model.resolution?.width ?? model.texture_size?.[0] ?? 16, height: texture.uv_height ?? model.resolution?.height ?? model.texture_size?.[1] ?? 16 });
  }
  materials.push(material());
  const byId = new Map((model.elements ?? []).filter((element) => element.from && element.to && element.visibility !== false && (element.type ?? 'cube') === 'cube').map((element, index) => [element.uuid ?? String(index), element]));
  const root = new Group();
  const used = new Set<string>();
  const place = (parent: Group, children: Array<string | OutlinerGroup>) => {
    for (const child of children) {
      if (typeof child === 'string') {
        const element = byId.get(child);
        if (element) { parent.add(cube(element, materials, sizes)); used.add(child); }
        continue;
      }
      if (child.visibility === false) continue;
      // Groups turn around their origin, like bones.
      const origin = child.origin ?? [0, 0, 0];
      const bone = new Group();
      bone.position.set(origin[0], origin[1], origin[2]);
      if (child.rotation) bone.rotation.set(child.rotation[0] * RAD, child.rotation[1] * RAD, child.rotation[2] * RAD, 'ZYX');
      const inner = new Group();
      inner.position.set(-origin[0], -origin[1], -origin[2]);
      bone.add(inner);
      parent.add(bone);
      place(inner, child.children ?? []);
    }
  };
  place(root, model.outliner ?? []);
  for (const [id, element] of byId) if (!used.has(id)) root.add(cube(element, materials, sizes));
  return root;
}

async function fromGltf(url: string): Promise<Object3D> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const scene = gltf.scene;
  scene.scale.setScalar(16);
  scene.traverse((node) => {
    const mesh = node as Mesh;
    const map = (mesh.material as MeshLambertMaterial | undefined)?.map;
    if (map) { map.magFilter = NearestFilter; map.minFilter = NearestFilter; }
  });
  return scene;
}

const cache = new Map<string, Promise<Object3D>>();

/** The model as a three.js object (made once, cloned for each use). */
export async function loadCosmetic(item: Cosmetic): Promise<Object3D> {
  let made = cache.get(item.model);
  if (!made) {
    made = (async () => {
      if (item.modelType === 'glb' || item.modelType === 'gltf') return fromGltf(item.model);
      if (item.modelType !== 'bbmodel') throw new Error('This model type has no preview yet.');
      const response = await fetch(item.model);
      if (!response.ok) throw new Error('The model could not be loaded.');
      const object = await fromBlockbench(await response.text());
      // A separate texture (uploaded next to the model) replaces the ones inside.
      if (item.texture) {
        const texture = await loadTexture(item.texture).catch(() => undefined);
        if (texture) object.traverse((node) => { const mesh = node as Mesh; if (mesh.isMesh) mesh.material = material(texture); });
      }
      return object;
    })();
    cache.set(item.model, made);
    made.catch(() => cache.delete(item.model));
  }
  return (await made).clone();
}

/** Reads a local file for the admin's preview before uploading. */
export async function previewFile(file: File, texture?: File): Promise<Object3D> {
  const url = URL.createObjectURL(file);
  const textureUrl = texture ? URL.createObjectURL(texture) : null;
  const type = /\.glb$/i.test(file.name) ? 'glb' : /\.gltf$/i.test(file.name) ? 'gltf' : 'bbmodel';
  try {
    return await loadCosmetic({ id: url, slot: '', model: url, modelType: type, texture: textureUrl });
  } finally {
    setTimeout(() => { URL.revokeObjectURL(url); if (textureUrl) URL.revokeObjectURL(textureUrl); }, 5000);
  }
}

type PlayerLike = { skin: { head: Object3D; body: Object3D }; add(object: Object3D): void; remove(object: Object3D): void };

/** Puts the object where its slot belongs on the skinview3d player; returns a function that takes it off. */
export function wear(player: PlayerLike, slot: string, object: Object3D) {
  const holder = new Group();
  holder.name = `cosmetic-${slot}`;
  holder.add(object);
  if (slot === 'hat' || slot === 'face') {
    player.skin.head.add(holder);
    return () => player.skin.head.remove(holder);
  }
  if (slot === 'pet') {
    holder.position.set(14, -24 + 8, 0);
    player.add(holder);
    return () => player.remove(holder);
  }
  // The body part's centre is 6 pixels below the neck.
  holder.position.y = 6;
  player.skin.body.add(holder);
  return () => player.skin.body.remove(holder);
}
