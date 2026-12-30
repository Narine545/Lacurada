import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

/** Small authored surface builders. Profiles are in metres, not placeholder
 * cones/boxes: rolled lips, hollow bells, moulded wood and irregular wax share
 * continuous normals and actual thickness. */
export function surface(name: string, scene: Scene, positions: number[], indices: number[], uvs: number[]): Mesh {
  const mesh = new Mesh(name, scene), data = new VertexData(), normals: number[] = [];
  // Profiles above use the conventional outward cross product. Babylon's
  // left-handed front winding is reversed, for BOTH culling and lighting.
  const winding: number[] = [];
  for (let i = 0; i < indices.length; i += 3) winding.push(indices[i], indices[i + 2], indices[i + 1]);
  VertexData.ComputeNormals(positions, winding, normals);
  Object.assign(data, { positions, indices: winding, normals, uvs }); data.applyToMesh(mesh);
  mesh.isPickable = false; return mesh;
}
/** Local, tessellated card stock. Reuse the surface builder's left-handed
 * upward winding: a raw conventional cross product lights the paper's BACK
 * and also culls its contact shadow from the seated eye. */
export function paperSurface(name:string,scene:Scene,width:number,depth:number,segments=10):Mesh {
  const positions:number[]=[],uvs:number[]=[],indices:number[]=[],rows=Math.ceil(segments*1.5);
  for(let v=0;v<=rows;v++)for(let u=0;u<=segments;u++){
    positions.push((.5-u/segments)*width,0,(v/rows-.5)*depth);uvs.push(u/segments,1-v/rows);
  }
  for(let v=0;v<rows;v++)for(let u=0;u<segments;u++){
    const a=v*(segments+1)+u,b=a+1,d=a+segments+1,c=d+1;indices.push(a,b,c,a,c,d);
  }
  return surface(name,scene,positions,indices,uvs);
}
export function turned(name: string, scene: Scene, profile: readonly (readonly [number, number])[], segments = 64,
  warp: (radius: number, y: number, angle: number) => number = r => r): Mesh {
  const p: number[] = [], uv: number[] = [], ix: number[] = [];
  profile.forEach(([radius, y], row) => {
    for (let i = 0; i <= segments; i++) {
      const a = i / segments * Math.PI * 2, r = warp(radius, y, a);
      p.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push(i / segments, row / (profile.length - 1));
      if (row && i) { const b = row * (segments + 1) + i; ix.push(b, b - segments - 1, b - 1, b - 1, b - segments - 1, b - segments - 2); }
    }
  });
  return surface(name, scene, p, ix, uv);
}
export function roundedSlab(name: string, scene: Scene, width: number, depth: number, centerZ: number,
  levels: readonly (readonly [number, number, number])[]): Mesh {
  const p: number[] = [], uv: number[] = [], ix: number[] = [], count = 52;
  levels.forEach(([y, inset, radius], row) => {
    for (let q = 0; q < 4; q++) for (let i = 0; i <= 12; i++) {
      const a = q * Math.PI / 2 + i / 12 * Math.PI / 2;
      const x = (q === 0 || q === 3 ? 1 : -1) * (width / 2 - inset - radius) + Math.cos(a) * radius;
      const z = (q < 2 ? 1 : -1) * (depth / 2 - inset - radius) + Math.sin(a) * radius;
      p.push(x, y, z + centerZ); uv.push(x / width + .5, z / depth + .5);
    }
    if (row) for (let i = 0; i < count; i++) { const a = row * count + i, b = row * count + (i + 1) % count; ix.push(a, b, a - count, b, b - count, a - count); }
  });
  // The flat cap must NOT share its normals with the vertical moulding.
  // Averaging them made every large cap triangle look like a warped lens.
  const cap = p.length / 3;
  p.push(...p.slice(0, count * 3)); uv.push(...uv.slice(0, count * 2));
  p.push(0, levels[0][0], centerZ); uv.push(.5, .5);
  for (let i = 0; i < count; i++) ix.push(p.length / 3 - 1, cap + (i + 1) % count, cap + i);
  return surface(name, scene, p, ix, uv);
}
export function cord(name: string, scene: Scene, path: readonly Vector3[], radius: number, sides = 8, closed = false): Mesh {
  const p: number[] = [], uv: number[] = [], ix: number[] = [], n = path.length;
  for (let i = 0; i < n; i++) {
    const tangent = path[(i + 1) % n].subtract(path[i ? i - 1 : closed ? n - 1 : 0]).normalize();
    if (!closed && i === n - 1) tangent.copyFrom(path[i].subtract(path[i - 1]).normalize());
    const right = Vector3.Cross(tangent, Math.abs(tangent.z) < .9 ? Vector3.Forward() : Vector3.Up()).normalize();
    const up = Vector3.Cross(right, tangent).normalize();
    for (let j = 0; j <= sides; j++) {
      const a = j / sides * Math.PI * 2, v = path[i].add(right.scale(Math.cos(a) * radius)).add(up.scale(Math.sin(a) * radius));
      p.push(v.x, v.y, v.z); uv.push(j / sides, i / Math.max(1, n - 1));
      if (i && j) { const b = i * (sides + 1) + j; ix.push(b, b - sides - 1, b - 1, b - 1, b - sides - 1, b - sides - 2); }
    }
  }
  return surface(name, scene, p, ix, uv);
}
export const ovalPath = (rx: number, ry: number, count = 28): Vector3[] => Array.from({ length: count + 1 }, (_, i) => new Vector3(Math.cos(i / count * Math.PI * 2) * rx, Math.sin(i / count * Math.PI * 2) * ry, 0));
