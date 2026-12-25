// Keep the original Blender file untouched. Rebuild only the shipped GLB.
// The distant mountains are now generated in the scene. Round subpixel
// precision in the remaining meshes for better HTTP compression.
export function packTree(source) {
  const n = source.readUInt32LE(12);
  const doc = JSON.parse(source.toString('utf8',20,20+n));
  const bin = source.subarray(28+n);
  const meshes = [], nodes = [], accessors = [], bufferViews = [], parts = [];
  let offset = 0;
  function emit(index, semantic) {
    const acc = {...doc.accessors[index]}, v = doc.bufferViews[acc.bufferView];
    if (v.byteStride || acc.byteOffset || acc.sparse) throw Error('Expected separate Blender buffers');
    let b = Buffer.from(bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength));
    if (semantic==='COLOR_0' && acc.componentType===5123) {
      const bytes=Buffer.alloc(b.length/2);
      for(let i=0;i<bytes.length;i++)bytes[i]=Math.round(b.readUInt16LE(i*2)/257);
      b=bytes;acc.componentType=5121;acc.normalized=true;
    } else if(acc.componentType===5126) {
      const scale=semantic==='POSITION'?4096:semantic==='NORMAL'?512:2048;
      const q=x=>Math.round(x*scale)/scale;
      for(let i=0;i<b.length;i+=4)b.writeFloatLE(q(b.readFloatLE(i)),i);
      for(const k of ['min','max']) if(acc[k])acc[k]=acc[k].map(q);
    }
    acc.bufferView=bufferViews.length;
    bufferViews.push({...v,byteOffset:offset,byteLength:b.length});
    const pad=(-b.length)&3;
    parts.push(b,Buffer.alloc(pad));offset+=b.length+pad;
    return accessors.push(acc)-1;
  }
  for(const node of doc.nodes) {
    if(node.name.includes('HorizonRange'))continue;
    const m=doc.meshes[node.mesh];
    for(const p of m.primitives) {
      for(const k of Object.keys(p.attributes))p.attributes[k]=emit(p.attributes[k],k);
      p.indices=emit(p.indices,'index');
    }
    nodes.push({...node,mesh:meshes.push(m)-1});
  }
  const out={...doc,meshes,nodes,scenes:[{nodes:nodes.map((_,i)=>i)}],scene:0,accessors,bufferViews,buffers:[{byteLength:offset}]};
  let json=Buffer.from(JSON.stringify(out));json=Buffer.concat([json,Buffer.alloc((-json.length)&3,32)]);
  const head=Buffer.from(source.subarray(0,20)),chunk=Buffer.from(source.subarray(20+n,28+n));
  head.writeUInt32LE(28+json.length+offset,8);head.writeUInt32LE(json.length,12);chunk.writeUInt32LE(offset,0);
  return Buffer.concat([head,json,chunk,...parts]);
}
