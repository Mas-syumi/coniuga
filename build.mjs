// index.html（Artifact 版と同じ中身）から、配信用の dist/ を作る。
// - HTML の外枠（doctype, head, manifest, アイコン, 登録スクリプト）を付ける
// - pwa/ のファイルをコピーする
// - 電波なしで出すファイルの一覧 shell-manifest.json を、中身の指紋（rev）つきで書き出す
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';

const root = new URL('.', import.meta.url).pathname;
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(root, 'pwa'), dist, { recursive: true });

let app = readFileSync(join(root, 'index.html'), 'utf8');
// Google Fonts は描画を止めないように読む（電波が弱いときに画面が出るのを待たせない）
app = app.replace(
  /<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com[^"]+)">/,
  '<link rel="stylesheet" href="$1" media="print" onload="this.media=\'all\'">'
);

const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1F6B57">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Coniuga">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png" type="image/png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<style>
:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
body{margin:0;font:14px/1.5 system-ui,-apple-system,sans-serif}
img{max-width:100%}
[hidden]{display:none!important}
</style>
<script src="register.js" defer></script>
</head>
<body>
${app}
</body>
</html>
`;
writeFileSync(join(dist, 'index.html'), html);

// 一覧: dist 内のファイル全部（sw.js と一覧自身を除く）。index.html は "./" として載せる
function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const files = walk(dist)
  .map((p) => relative(dist, p).split(sep).join('/'))
  .filter((f) => f !== 'sw.js' && f !== 'shell-manifest.json')
  .sort()
  .map((f) => ({
    url: f === 'index.html' ? './' : f,
    rev: createHash('sha256').update(readFileSync(join(dist, f))).digest('hex').slice(0, 12),
  }));
const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
writeFileSync(join(dist, 'shell-manifest.json'), JSON.stringify({ version, files }, null, 2) + '\n');
console.log(`dist/ を作りました（${files.length} ファイル, version ${version}）`);
for (const f of files) console.log(`  ${f.rev}  ${f.url}`);
