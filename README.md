# ElderMagic 魔術師名鑑（検討用のプロトタイプ）

魔術師 15 人のキャラクター紹介のページ。GitHub Pages で配っている: https://mintiatian.github.io/eldermagic-wizards/

- `index.html`・`viewer.js`: ページ本体と 3D の表示（three.js は `vendor/` に同梱）
- `chars.json`: キャラクターごとの物語・役割・スキルの候補・新しい魔法の案。`staff` は杖の名前・読み・ひとこと・ストーリーの案（本体のリポジトリの `FPSGame/Docs/design/staff_lore_20261223/apply_staff_lore.py` で入れる。手で直さない）
- `skills.json`: 今ある魔法の名前と説明（魔法スキルの表の 2026-12-05 の書き出しから）
- `keyart/`: 1 枚絵、`img/`: 元の絵と杖、`model/`・`tex/`: 3D モデルとテクスチャ、`anim/`: ポーズ用の動き 5 つ
- `video/<キャラ>/<行>.mp4`・`videos.json`: キャラごとの魔法の動画（ゲームで案山子へ撃った録画。作るのは本体のリポジトリの `FPSGame/tool/Claude/char_skill_movies.py`）
- `tools/export_glb.py`: Blender で FBX を GLB に書き出す道具（そのあと JSON に包んでいる）

手元で見る: このフォルダで `python -m http.server 8731` を動かし、http://127.0.0.1:8731/ を開く。
直したら commit して `git push origin main`。1 分ほどでページに反映される。
