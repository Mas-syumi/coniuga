# Coniuga

イタリア語の動詞活用ドリル。電波がなくても開ける PWA。

- `index.html` … アプリ本体（claude.ai の Artifact 版と同じ中身）
- `pwa/` … Service Worker、manifest、アイコン、登録スクリプト
- `build.mjs` … `node build.mjs` で配信用の `dist/` と `shell-manifest.json` を作る
- `.github/workflows/pages.yml` … main に push すると GitHub Pages に公開

Service Worker の処理を変えたときは `pwa/sw.js` の `CACHE` の番号（`coniuga-shell-v1`）を上げる。
