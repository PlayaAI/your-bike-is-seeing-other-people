/** Adds decimated index buffers (LOD1 ≈ 30%, LOD2 ≈ 7%) to each GLB primitive, stored in primitive.extras.lods. */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';
await S.ready;
const dir = process.argv[2];
for (const f of readdirSync(dir).filter((f) => f.endsWith('.glb'))) {
  const buf = readFileSync(`${dir}/${f}`), jl = buf.readUInt32LE(12);
  const j = JSON.parse(buf.subarray(20, 20 + jl).toString()); let bin = Buffer.from(buf.subarray(28 + jl)); let n0 = 0, n2 = 0;
  for (const m of j.meshes) {
    const p = m.primitives[0]; if (p.extras) continue;
    const pa = j.accessors[p.attributes.POSITION], pv = j.bufferViews[pa.bufferView];
    const pos = new Float32Array(bin.buffer.slice(bin.byteOffset + pv.byteOffset, bin.byteOffset + pv.byteOffset + pa.count * 12));
    const ia = j.accessors[p.indices], iv = j.bufferViews[ia.bufferView];
    const idx = new Uint32Array(new Uint16Array(bin.buffer.slice(bin.byteOffset + iv.byteOffset, bin.byteOffset + iv.byteOffset + ia.count * 2)));
    const lods: number[] = []; const cards = /hair|brows|beard/.test(m.name);
    for (const [r, e] of [[0.3, 0.02], [0.07, 0.12]]) {
      let out: Uint32Array;
      if (cards) { // thin the cards instead of melting them
        const keep: number[] = []; const step = r > 0.2 ? 2 : 5; let strand = 0;
        for (let i = 0; i < idx.length; i += 6) { if (i && idx[i] !== idx[i - 6] + 2) strand++; if (strand % step === 0) for (let k = 0; k < 6; k++) keep.push(idx[i + k]); }
        out = new Uint32Array(keep);
      } else [out] = S.simplify(idx, pos, 3, Math.floor(idx.length * r / 3) * 3, e, []);
      while (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(1)]);
      const raw = Buffer.from(new Uint16Array(out).buffer);
      j.bufferViews.push({ buffer: 0, byteOffset: bin.length, byteLength: raw.length, target: 34963 });
      j.accessors.push({ bufferView: j.bufferViews.length - 1, componentType: 5123, count: out.length, type: 'SCALAR' });
      bin = Buffer.concat([bin, raw]); lods.push(j.accessors.length - 1); if (r < 0.1) n2 += out.length / 3;
    }
    n0 += idx.length / 3; p.extras = { lods };
  }
  while (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(1)]);
  j.buffers[0].byteLength = bin.length; let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const h = Buffer.alloc(20); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + js.length + bin.length, 8); h.writeUInt32LE(js.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
  const h2 = Buffer.alloc(8); h2.writeUInt32LE(bin.length, 0); h2.writeUInt32LE(0x004e4942, 4);
  writeFileSync(`${dir}/${f}`, Buffer.concat([h, js, h2, bin])); console.log(f, n0, '->', n2, bin.length >> 10, 'KB');
}
