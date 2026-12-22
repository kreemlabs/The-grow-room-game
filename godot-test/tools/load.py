import json,numpy as np
RAW='/home/user/gd/raw/'
r=json.load(open(RAW+'meta.json')); ib=np.fromfile(RAW+'inst.bin',np.uint8); gb=np.fromfile(RAW+'geo.bin',np.uint8)
def geo(i):
    g=r['geos'][i];n=g['nv']*40;o=g['off']
    return ib[o:o+n].view(np.float32).reshape(-1,10), ib[o+n:o+n+g['ni']*4].view(np.uint32).reshape(-1,3).astype(np.int64)
def batch(b):
    w=28 if b.get('pist') else 24
    return ib[b['off']:b['off']+b['n']*w*4].view(np.float32).reshape(-1,w)
def mesh(m):
    n=m['nv']*48;o=m['off'];return gb[o:o+n].view(np.float32).reshape(-1,12), gb[o+n:o+n+m['ni']*4].view(np.uint32).reshape(-1,3).astype(np.int64)
