// ゲームのファイルを www/ にまとめる。アプリに入れる時は --app を付ける（Web 版は main をそのまま公開しているので、ふだんは使わない）
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..'), out = path.join(root, 'www'), app = process.argv.includes('--app');
fs.rmSync(out, { recursive: true, force: true });
for (const item of ['index.html', 'css', 'js', 'img', 'vendor']) fs.cpSync(path.join(root, item), path.join(out, item), { recursive: true });

// Google Play 用のビルドだけ、本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test';
fs.writeFileSync(path.join(out, 'js/ads-config.js'), `// ビルド時に生成\nexport const AD_MODE = '${mode}';\n`);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || pkg.version} (build ${process.env.VERSION_CODE})` : 'dev';
fs.writeFileSync(path.join(out, 'js/build-info.js'), `// ビルド時に生成\nexport const APP_VERSION = '${version}';\n`);

// アプリには、Web 版だけの部分（紹介用のタグ、シェアの小窓、確認用の window.game）を入れない
if (app) {
  for (const [file, cut] of [['index.html', /[ \t]*<!-- web-only[\s\S]*?<!-- \/web-only -->\n?/g], ['js/main.js', /^.*\/\/ @web-only.*\n?/gm]]) {
    const f = path.join(out, file), was = fs.readFileSync(f, 'utf8'), now = was.replace(cut, '');
    if (now === was) throw new Error(`${file} に web-only の目印がない`);
    if (/web-only|window\.game|shareBox|og:image/.test(now)) throw new Error(`${file} に Web 版だけの部分が残っている`);
    fs.writeFileSync(f, now);
  }
  fs.rmSync(path.join(out, 'img/ogp.png'));
}
console.log(`www/ を作った（${app ? 'アプリ' : 'Web'}、広告 ${mode}、${version}）`);
