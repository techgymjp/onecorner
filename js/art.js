// 写真素材を読み込む。すべてCC0（img/tex/CREDITS.txt）
import * as THREE from '../vendor/three.module.min.js';

export async function loadArt(onStep) {
  const base = new URL('../img/tex/', import.meta.url), names = { sky: 'sky.jpg', road: 'road.jpg', gravel: 'gravel.jpg', grass: 'grass.jpg', mirror: 'mirror.jpg', trees: 'trees.webp', forest: 'forest.webp' };
  const loader = new THREE.TextureLoader(), art = {}, keys = Object.keys(names); let done = 0;
  const step = () => onStep?.(++done / (keys.length + 1));
  await Promise.all([
    ...keys.map(async (k) => {
      let t; for (let i = 0; !t; i++) try { t = await loader.loadAsync(new URL(names[k], base).href); } catch (e) { if (i > 1) throw e; } // 電波が弱い時は、もう2回まで試す
      t.colorSpace = THREE.SRGBColorSpace; if (['road', 'gravel', 'grass'].includes(k)) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (k === 'forest') t.wrapS = THREE.RepeatWrapping; art[k] = t; step();
    }),
    fetch(new URL('info.json', base)).then((r) => r.json()).then((j) => { art.info = j; step(); }),
  ]);
  return art;
}
