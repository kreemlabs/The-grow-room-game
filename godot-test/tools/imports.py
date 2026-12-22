import os,glob
for f in glob.glob('/home/user/gd/proj/tex/*.png'):
    b=os.path.basename(f);n=b.endswith('n.png') or b.startswith('leafn')
    open(f+'.import','w').write(f'''[remap]

importer="texture"
type="CompressedTexture2D"

[deps]

source_file="res://tex/{b}"

[params]

compress/mode=2
compress/high_quality={'false' if n else 'true'}
compress/lossy_quality=0.7
compress/normal_map={1 if n else 2}
compress/channel_pack=0
mipmaps/generate=true
mipmaps/limit=-1
process/fix_alpha_border=true
detect_3d/compress_to=0
''')
