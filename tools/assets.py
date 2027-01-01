"""python3 tools/assets.py <作業フォルダ> : CC0の写真素材を取り寄せ、スマホ向けに小さくして img/tex に置く。
素材: Poly Haven と ambientCG（どちらもCC0）。"""
import io, json, os, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
W = sys.argv[1]; OUT = 'img/tex'; os.makedirs(W, exist_ok=True); os.makedirs(OUT, exist_ok=True)
SKY = 'kloofendal_48d_partly_cloudy_puresky'
def get(url, name):
    p = os.path.join(W, name)
    if not os.path.exists(p):
        r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(r, timeout=90) as f: data = f.read()
        open(p, 'wb').write(data)
    return p
def ph(n, m): return get(f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{n}/{n}_{m}_1k.jpg', f'{n}_{m}.jpg')
def ac(n): return get(f'https://ambientcg.com/get?file={n}_1K-JPG.zip', n + '.zip')
def thumb(n): return get(f'https://cdn.polyhaven.com/asset_img/thumbs/{n}.png?width=1600&height=1400', n + '.png')
TREES = ['jacaranda_tree', 'island_tree_02', 'tree_small_02', 'searsia_burchellii', 'fir_tree_01', 'pine_tree_01']
jobs = [lambda n=n: thumb(n) for n in TREES] + [lambda: ac('Grass004'), lambda: ac('Grass001')] + \
       [lambda a=a: ph(*a) for a in [('asphalt_track', 'diff'), ('asphalt_track', 'nor_gl'), ('clean_asphalt', 'diff'), ('gravel_floor_02', 'diff'), ('gravel_floor_02', 'nor_gl')]] + \
       [lambda: get(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/{SKY}.jpg', 'sky.jpg')]
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda f: f(), jobs))

arr = lambda im: np.asarray(im.convert('RGB'), np.float32) / 255
def save(a, name, q=80): Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}', quality=q)
# 凹凸の絵から光の当たり方を焼き込み、平らな板でも立体に見せる
def lit(d, n, k):
    n = n * 2 - 1; s = np.array([0.55, 0.45, 0.70]); return d * (1 + k * ((n * s).sum(-1, keepdims=True) - s[2]))
def tone(a, mean, sat=1, con=1):
    g = a.mean(-1, keepdims=True); a = g + (a - g) * sat; m = a.mean((0, 1)); return (a - m) * con + np.array(mean)
def even(a):  # 大きなむらを消し、くり返しを目立たなくする
    im = Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')); t = Image.new('RGB', (im.width * 3, im.height * 3))
    for i in range(9): t.paste(im, (i % 3 * im.width, i // 3 * im.height))
    b = arr(t.filter(ImageFilter.GaussianBlur(70)).crop((im.width, im.height, im.width * 2, im.height * 2))); return a - b + a.mean((0, 1))
def zipimg(n, m):
    z = zipfile.ZipFile(os.path.join(W, n + '.zip')); return Image.open(io.BytesIO(z.read(next(f for f in z.namelist() if m in f and f.endswith('.jpg')))))
save(tone(even(lit(arr(Image.open(ph('asphalt_track', 'diff'))), arr(Image.open(ph('asphalt_track', 'nor_gl'))), 1.4)), [.345, .345, .352], .4, 2.2), 'road.jpg', 78)
save(tone(even(lit(arr(Image.open(ph('gravel_floor_02', 'diff'))), arr(Image.open(ph('gravel_floor_02', 'nor_gl'))), .9)), [.66, .59, .49], 1.1, 1.0).clip(0, 1), 'gravel.jpg', 58)
g = arr(zipimg('Grass004', '_Color')); save(tone(even(g), [.30, .38, .16], .9, 1.0), 'grass.jpg', 72)

sky = Image.open(os.path.join(W, 'sky.jpg')).convert('RGB'); H = sky.height; w = sky.width
a = arr(sky.resize((1024, 512))); lum = np.asarray(Image.fromarray((a.min(-1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(4)), np.float32)[:256]
y, x = np.unravel_index(lum.argmax(), lum.shape); sun = {'u': round(float(x) / 1024, 4), 'elevation': round(90 - float(y) / 512 * 180, 1)}
sky.crop((0, 0, w, H // 2)).resize((4096, 1024), Image.LANCZOS).save(f'{OUT}/sky.jpg', quality=80)
# 車に映り込む景色（上は空、下は路面と芝）
e = arr(sky.resize((512, 256))); e[132:] = [.30, .31, .29]; e[126:132] = [.24, .30, .18]; save(e, 'mirror.jpg', 85)
hz = arr(sky)[int(H * .485):int(H * .497)].mean((0, 1)); sun['horizon'] = [round(float(v), 3) for v in hz]

# 木の絵を1枚に集める
cut = []
for n in TREES:
    im = Image.open(thumb(n)).convert('RGBA'); al = np.asarray(im)[..., 3] > 40; cols = al.any(0); runs = []; s = None
    for i, c in enumerate(list(cols) + [False] * 9):
        if c and s is None: s = i
        if s is not None and not c and not cols[i:i + 8].any(): runs.append((s, i)); s = None
    for (p, q) in [r for r in runs if r[1] - r[0] > 60]:
        rows = np.where(al[:, p:q].any(1))[0]; cut.append((n, im.crop((p, rows[0], q, rows[-1] + 1))))
print([(n, c.size) for n, c in cut])
pick = {}; [pick.setdefault(n, []).append(c) for n, c in cut]
use = [(n, max(v, key=lambda c: c.width * c.height)) for n, v in pick.items()]
AT = Image.new('RGBA', (2048, 1024)); rects = {}
for i, (n, im) in enumerate(use):
    im = im.copy(); im.thumbnail((670, 500), Image.LANCZOS); k = np.asarray(im, np.float32).copy()
    # 葉のない所にも葉の色を広げ、縁が白く光るのを防ぐ
    rgb = k[..., :3]; al = k[..., 3:] / 255; base = (rgb * al).sum((0, 1)) / al.sum(); bl = lambda q: np.asarray(Image.fromarray(q.clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)), np.float32)
    num, den = bl(rgb * al), bl(np.repeat(al * 255, 3, 2)) / 255; fill = np.where(den > .02, num / np.maximum(den, .02), base); k[..., :3] = rgb * al + fill * (1 - al)
    im = Image.fromarray(k.clip(0, 255).astype('uint8'), 'RGBA'); X = 6 + i % 3 * 682; Y = 6 + i // 3 * 512; AT.paste(im, (X, Y)); rects[n] = [X / 2048, 1 - (Y + im.height) / 1024, im.width / 2048, im.height / 1024]
AT.save(f'{OUT}/trees.webp', quality=78, alpha_quality=80, exact=True)
# 遠くの林。木を何列も重ねた、横につながる帯
rng = np.random.default_rng(4); FW, FH = 2048, 320; fo = np.zeros((FH, FW, 4), np.float32); names = {n: im for n, im in use}
for layer, (shade, tall) in enumerate([(.42, .96), (.6, .84), (.82, .7)]):
    for k in range(64):
        n = rng.choice(['jacaranda_tree', 'tree_small_02', 'fir_tree_01', 'jacaranda_tree', 'island_tree_02', 'pine_tree_01']); im = names[n]
        if 'fir' in n or 'pine' in n: im = im.crop((0, 0, int(im.width * .36), im.height))
        h = int(FH * tall * rng.uniform(.72, 1)); im = im.resize((max(8, int(im.width * h / im.height)), h), Image.LANCZOS)
        if rng.random() < .5: im = im.transpose(Image.FLIP_LEFT_RIGHT)
        t = np.asarray(im, np.float32) / 255; x0 = int((k + rng.uniform(-.5, .5)) * FW / 64); y0 = FH - h + int(h * .16)
        t = t[:FH - y0]; xs = (np.arange(t.shape[1]) + x0) % FW; al = t[..., 3:]; reg = fo[y0:y0 + t.shape[0]][:, xs]
        fo[y0:y0 + t.shape[0], xs] = np.concatenate([t[..., :3] * shade * rng.uniform(.88, 1.1) * al + reg[..., :3] * (1 - al), al + reg[..., 3:] * (1 - al)], -1)
fl = np.clip((np.arange(FH) - FH * .55) / (FH * .2), 0, 1)[:, None, None]; under = np.array([.055, .075, .03]); al = fo[..., 3:]
fo = np.concatenate([fo[..., :3] + under * (1 - al), np.maximum(al, fl)], -1)  # 根元は暗くふさぐ
Image.fromarray((fo.clip(0, 1) * 255).astype('uint8'), 'RGBA').save(f'{OUT}/forest.webp', quality=76, alpha_quality=80, exact=True)
# 天気ごとの空
SKIES = {'cold': 'kloofendal_misty_morning_puresky', 'rain': 'kloofendal_overcast_puresky', 'wind': 'farm_field_puresky', 'dusk': 'qwantani_sunset_puresky'}
def other(k):
    im = Image.open(get(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/{SKIES[k]}.jpg', f'sky_{k}.jpg')).convert('RGB'); a = arr(im.resize((1024, 512)))
    lum = np.asarray(Image.fromarray((a.min(-1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(4)), np.float32)[:262]; y, x = np.unravel_index(lum.argmax(), lum.shape)
    im.crop((0, 0, im.width, im.height // 2)).resize((3072, 768), Image.LANCZOS).save(f'{OUT}/sky_{k}.jpg', quality=78)
    e = arr(im.resize((512, 256))); e[128:] = np.array([.30, .31, .29]) * (.5 + e[:128].mean() * .9); save(e, f'mirror_{k}.jpg', 85)
    return k, {'u': round(float(x) / 1024, 4), 'elevation': round(90 - float(y) / 512 * 180, 1), 'horizon': [round(float(v), 3) for v in arr(im)[int(im.height * .47):int(im.height * .495)].mean((0, 1))]}
with ThreadPoolExecutor(4) as ex: suns = {'day': sun, **dict(ex.map(other, SKIES))}
suns['dusk']['elevation'] = 6  # 雲の明るさに引かれるので、目で見て合わせた値
json.dump({'sun': suns, 'trees': rects}, open(f'{OUT}/info.json', 'w')); print(sun, rects)
print({f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in os.listdir(OUT)}, 'KB')
