import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import type { BufferGeometry, ColorRepresentation, Material, Object3D } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export function material(
  color: ColorRepresentation,
  roughness = 0.7,
  metalness = 0,
): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness });
}

export function mesh<G extends BufferGeometry, M extends Material>(
  parent: Object3D,
  geometry: G,
  mat: M,
  x = 0,
  y = 0,
  z = 0,
): Mesh<G, M> {
  const object = new Mesh(geometry, mat);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

export function box(
  parent: Object3D,
  mat: Material,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  radius = 0,
): Mesh<BufferGeometry, Material> {
  const geometry =
    radius > 0
      ? new RoundedBoxGeometry(width, height, depth, 2, radius)
      : new BoxGeometry(width, height, depth);
  return mesh(parent, geometry, mat, x, y, z);
}

export function group(parent: Object3D, x = 0, y = 0, z = 0): Group {
  const object = new Group();
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}
