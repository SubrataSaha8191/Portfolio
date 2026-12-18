"""Read the source rig: bind-pose joint positions, inverse binds and skinned body vertices, all in world metres."""
import json, struct, numpy as np

def load(path='figure-src.glb'):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + n]); blob = b[28 + n:]
    T = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
    C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; c = C[a['type']]; dt = np.dtype(T[a['componentType']])
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or dt.itemsize * c
        if st == dt.itemsize * c: return np.frombuffer(blob, dt, a['count'] * c, off).reshape(-1, c).copy()
        return np.stack([np.frombuffer(blob, dt, c, off + k * st) for k in range(a['count'])])
    return j, acc, blob

def rest(j, acc):
    skin = j['skins'][0]; ib = acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    names = [j['nodes'][k]['name'].replace('mixamorig:', '') for k in skin['joints']]
    bind = np.linalg.inv(ib)
    return names, bind, ib
if __name__ == '__main__':
    j, acc, _ = load(); names, bind, ib = rest(j, acc)
    for n, m in zip(names, bind):
        if not n.startswith('Right'): print(n, np.round(m[:3, 3], 4))
    for i,s in enumerate(j['skins']): print(i, len(s['joints']), s.get('skeleton'))
    for m in j['meshes']:
        p=m['primitives'][0]; P=acc(p['attributes']['POSITION']); print(m['name'], P.min(0), P.max(0))
    print([ (n.get('name'),n.get('mesh'),n.get('skin'),n.get('rotation'),n.get('translation')) for n in j['nodes'] if 'mesh' in n or n.get('name') in('Armature','mixamorig:Hips')])
