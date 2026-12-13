<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project guidance

Read `CLAUDE.md` at the repository root first. It is the source of truth for this
project's rules (hackathon constraints, what must never be committed, how Claude is
used in the product) and applies to every coding agent working here.


<!-- BEGIN:agent-pointer -->

## エージェント共通の要点

`CLAUDE.md` 冒頭の「本人の決まり（聞き直さない）」（このファイルの末尾に写しがある）・「エージェント共通の要点」と本文を読む。公開repoで秘密・実メールを扱わず、仕様・計画・報告はrepo外へ置く。iOS用のparcels UPDATE権限と本人/lease/世代/更新版の検証を保つ。

DBはU→G→E→C→L→Rの部分順序。候補鍵はprivateな `public.lock_parcel_owner(p_user uuid)` に統一し、owner不明を固定キーへ倒さない。mark/restoreはU/G/E後・R前、mail coreは本人/run/lease確認後に呼ぶ。130000のdownもhelperを保ち、140000 → 130000 → 121000 → 120000 → 110000 → 100000 → 090000 → 181000 → 180000で戻す（120000・121000のdownは130000が残っていれば55000で止まる。130000のdownは140000の有無を見ないので、先に `supabase/verify/20261113140000_cleared_mail_marks.rolled-back.sql` が OK であることを確かめる）。before/verifyはABI・owner・ACLを確認する。

undoはDB証跡と現在のreceived_at/updated_atで照合し、3結果を分ける。通信200件と論理全件を混同しない。verifyはファイル別の判定列を読み、自己試験と実SQL測定を区別する。全件vitestは負荷20未満で1プロセス、専用PGは停止・listener0・専用データ削除まで確認する。

本番 DB には、dev の作業で当てた migration 20261117100000〜120000 が当たっている（2026-11-25 読むだけで確認・報告 ~/goro-runs/share/otodoke-parcel-exclusions-1125/REPORT.md）。この 3 本は同じ日に 2c90b4e で main にも入った。当て直さない。20261125100000 は 2026-11-25 13:03 に本番 DB へ当てた（`supabase db push`、前後の verify は OK。記録 ~/goro-runs/share/otodoke-security-audit-20261125/fix/RELEASE.md）。当て直さない。それより後の migration が本番 DB に当たっているかは、この記録の範囲の外。

<!-- END:agent-pointer -->

## 本人の決まり（聞き直さない）

このリポジトリの持ち主（本人）が決めたこと。聞き直さずに従う。下の節や `docs/` と食い違ったらここが正しい。変えるときは本人に聞いてここを直す。括弧は決めた日と理由。

**使う人の手間を増やさない**
- 転送の設定は最初の 1 回だけ。店ごとの設定・店のドメインの列挙・差出人の許可リストを作らない。サーバーのふるいも文面だけで判定する（2026-11-02・11-05。最初に設定すればあとは何もしない、がこのアプリの約束。知らない店で買っても動くため）
- 画面・README・説明文に「転送するだけ」と書かない。「設定は最初の 1 回」「あとは何もしない」のように、一度きりで自動だと分かる言い方にする（2026-11-05。1 通ずつ転送すると読めて、面倒に見えるため）。キャッチコピーは「荷物に、予定を合わせない。」（2026-11-05）
- メールの暗号化は自動で行う。パスワードはログインのパスワード 1 つだけ。「暗号化する」ボタン・鍵の別の設定・「運営者が読める」と思わせる言い方を出さない（2026-11-08。使う人に手間をかけさせず、不審に思わせないため）
- 使い方の説明は実画面の動画にし、その設定をする画面そのものに置く。画面の上に「右上」などの文字の札を足さない。字幕は最小。やらなくてよい確認の手順を案内に足さない（2026-11-07・11-08。人は文字を読まず押す位置で覚えるため。誰でも簡単に手間なく、が一番大事なため）

**画面**
- iOS アプリで始めた操作はアプリの中で終える。Web（Safari）へ飛ばすボタンを作らない。「ブラウザで開きます」の注記では代わりにならない（2026-11-08）
- 荷物タブの「届いた荷物 ›」「キャンセルした荷物 ›」の行に件数を出さない。件数は開いた先で出す。Web と iOS の両方（2026-11-08・2 回目の指示。移植で落とさないよう試験で固定）
- 荷物でないメールから出来た荷物は、一覧で右にスワイプして外せる。ボタンの字は「外す」（2026-11-17。削除の仕方が分かりにくいので右スワイプでできるように、という本人の依頼。字は本人が「外す」を選んだ）
- 「荷物ではありません」にした荷物は、今月の支出からも外す（2026-11-17）
- 確認メールの受け取りは 1 人 1 日 10 通まで。超えた分は保存せず、リンクだけ残す（2026-11-25。普段の使い方では届かない見込み）

**保存量と費用の歯止め（2026-12-08・12-09 本人・安全点検の直し）**
- 保存できるメールは 1 人 200MB まで。超えた分は保存せず、使う人に知らせる（2026-12-08「1人200MBで作る（手元まで）」。手元で作るところまで。本番に出すのは別に本人の YES）
- 読み取りの精度を測る試験用に、API の管理画面へ専用の区画と鍵を作り、月 20 ドルで止まる上限を掛ける（2026-12-08「作ってよい（月20ドル）」・12-09「この3つだけ作ってよい」）。鍵の値は書かない
- 毎月 1 回、保存の量を読んで知らせる（2026-12-08）
- 古い決定との関係: 上の「確認メールは 1 人 1 日 10 通まで」と別の歯止め（あちらは 1 日の通数、こちらは 1 人の保存量の合計）

**品質と公開物**
- 品質と完成度を最優先にする。品質や完成度の低いものは出さない（2026-11-11）
- 公開物（README・画面・ストアの説明・動画の説明欄）に失敗談や本人の評価の引用を書かない。連絡先はサービス専用のものを使い、本人の本名や個人のアドレスを出さない（2026-10-07・11-07。公開リポで、主役は作品のため）
- 作った動画は YouTube に上げる前提で、題・説明欄・サムネイル・アプリへのリンクまで用意する。告知は YouTube で動画と一緒に行う。上げる前に最終の動画と題・説明欄を本人に見せて YES を取る（2026-11-11・11-15）

**ブランチ・push・配布**
- 日々の作業は `dev` にコミットして push する（Vercel の Preview だけが動く）。`main` への反映＝本番デプロイなので、毎回本人の YES を取ってからマージ・push する。force push は禁止（hook で止める）（2026-11-02）
- 公開リポなので、どの枝でも push の前に `<base>..HEAD` の範囲で gitleaks と名指しの検査（ホームの絶対パス・repo の外のパス・内部の呼び名）を各コミットの足した行に流し、0 件を見てから push する（2026-11-08。一度出たコミットは消せないため）
- Preview は本番と同じ Supabase（下の「ログインとパスワード」）。Preview で荷物を外す・戻すと、本番の荷物が変わる
- iOS: App Store Connect のビルドの付け替えや文の書き換えは、画面でなく API の台本で行う（2026-11-17。台本は repo の外）。TestFlight の内部テストへの送信と審査の扱いは全体の決まりのとおり（審査に出すのは毎回本人の YES の後）
- 本番に出した後の画面の確かめは、iOS シミュレータで作業側が行う（2026-11-29）
- 審査用アカウントの値は、記録・報告・写真に出さない（2026-11-17）
