# Pakuje .gltf z zewnętrznymi .bin i obrazami w jeden plik .glb.
import json, struct, sys, os
def pack(src, dst):
    base = os.path.dirname(src); g = json.load(open(src))
    blob = bytearray()
    def add(data):
        off = len(blob); blob.extend(data)
        while len(blob) % 4: blob.append(0)
        return off
    offsets = [add(open(os.path.join(base, b['uri']), 'rb').read()) for b in g['buffers']]
    for bv in g.get('bufferViews', []):
        bv['byteOffset'] = bv.get('byteOffset', 0) + offsets[bv['buffer']]; bv['buffer'] = 0
    for im in g.get('images', []):
        if 'uri' in im:
            data = open(os.path.join(base, im['uri']), 'rb').read()
            g['bufferViews'].append({'buffer': 0, 'byteOffset': add(data), 'byteLength': len(data)})
            im['bufferView'] = len(g['bufferViews']) - 1; im['mimeType'] = 'image/png'; del im['uri']
    g['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(g, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob))
    out += struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    open(dst, 'wb').write(out)
for s in sys.argv[2:]: pack(s, os.path.join(sys.argv[1], os.path.basename(s)[:-5] + '.glb'))
