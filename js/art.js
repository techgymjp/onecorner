import * as THREE from '../vendor/three.module.min.js';
const base = new URL('../img/tex/', import.meta.url), loader = new THREE.TextureLoader();
async function picture(name) {
  let t; for (let i = 0; !t; i++) try { t = await loader.loadAsync(new URL(name, base).href); } catch (e) { if (i > 1) throw e; } // 電波が弱い時は、もう2回まで試す
  t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 天気ごとの空。選ばれた時に読み込む
const SKY = { day: '', cold: '_cold', rain: '_rain', tail: '_wind', head: '_wind', dusk: '_dusk' }, kept = {};
export const loadSky = (w) => (kept[SKY[w]] ??= Promise.all([picture(`sky${SKY[w]}.jpg`), picture(`mirror${SKY[w]}.jpg`)]).then(([sky, mirror]) => ({ id: SKY[w].slice(1) || 'day', sky, mirror })).catch((e) => { delete kept[SKY[w]]; throw e; }));

// 写真素材を読み込む。すべてCC0（img/tex/CREDITS.txt）

export async function loadArt(onStep) {
  const names = { road: 'road.jpg', gravel: 'gravel.jpg', grass: 'grass.jpg', trees: 'trees.webp', forest: 'forest.webp' };
  const art = {}, keys = Object.keys(names); let done = 0;
  const step = () => onStep?.(++done / (keys.length + 1));
  await Promise.all([
    ...keys.map(async (k) => {
      const t = await picture(names[k]); if (['road', 'gravel', 'grass'].includes(k)) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (k === 'forest') t.wrapS = THREE.RepeatWrapping; art[k] = t; step();
    }),
    fetch(new URL('info.json', base)).then((r) => r.json()).then((j) => { art.info = j; step(); }),
  ]);
  return art;
}
