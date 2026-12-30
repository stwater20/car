# 🚗 停好停滿 Park Formosa｜3D 停車遊戲＋汽車駕照場考模擬

**▶ 立即遊玩：<https://car.sectools.tw/>**

瀏覽器就能玩的 3D 停車遊戲。12 個一般關卡結合倒車入庫、路邊停車、S 形前進與倒退、加油站、三點迴轉、夜市街道、山崖觀景台、B3 地下停車場與透天車庫。另有巷弄勤務、每日派車、環島集章、雨港夜班與駕照場考。

- **[進階停車](https://car.sectools.tw/play/#parking)** 挑戰天空車庫、夜歸下坡、機械車塔、星光代泊、末班進站、冷鏈交貨、聯結車倒庫與搶停市集。八關共 24 星，另有不計星的自由練習場，可以放置車輛、路錐和停車格，自動保留配置。「真實駕駛」會鎖定駕駛座並關閉地圖、雷達與輔助線，暫停時也能切換。
- **[拖車挑戰](https://car.sectools.tw/play/#trailer)** 開休旅車挑戰湖畔倒艇、果園轉運和燈會補給。小地圖會預測車頭和拖斗的路徑。把拖斗停進綠框一秒，牽引折角達 62° 會失敗。三關共 9 星，進度存在 `park.trailer`，累計 6 星解鎖珊瑚橙
- **[精準駕訓](https://car.sectools.tw/play/#academy)** 在屏東跑道三段煞停、南投茶園折返和基隆夜港倒庫。三關共八個量測點，結算顯示停車偏移與角度誤差。9 顆星獨立存在 `park.academy`，累計 6 星解鎖極光靛
- **[巷弄勤務](https://car.sectools.tw/play/#dispatch)** 提供專用車。開胖卡在社區門前停穩鳴笛，開小車取冰等魚販過街，再開小黃到戲院接客、倒進旅店送客、回到排班站。各趟可單獨挑戰，9 顆星獨立存在 `park.district`，累計 6 星解鎖金桔橘
- **[每日派車](https://car.sectools.tw/play/#daily)** 每天依台灣時間輪換一般關卡、指定車輛和額外目標。符合目標、沒有罰單且不用提示或倒帶就獲得當日獎章。每個日期只能取得一枚，累計 3 枚解鎖葡萄紅。成績存在 `park.daily`，不改變車庫選車或一般關卡進度
- 行人會等候通行空間，機車和汽車會減速停讓。讓行人通過再轉彎，路線提示只考慮固定障礙。鳴笛可以和路人打招呼、提前開啟透天厝車庫。B3 車位燈條顯示車尾距離
- **丟東西會吃罰單**。飲料杯、汽水罐和外帶盒會依序從車窗拋出。警察每開一張遊戲罰單，當趟用時增加 5 秒，倒帶不撤單，重來會清零。有罰單仍能停車過關，但不能完成本趟車手委託或取得每日獎章。鳴笛和丟東西在場考中停用
- 引擎、胎噪、鳴笛、落地聲、警笛、腳步與環境音由 Web Audio 即時合成。車流和雷達音效有方向性，暫停會靜音

- **駕照場考模擬（小型車）**：起步檢查、行人穿越道、號誌右轉、平交道、坡道起步、路邊停車、倒車入庫、S 形彎道，依公路局扣分表評分（含 2026-03-31 新制）
- **[七款車圖鑑](https://car.sectools.tw/cars/)** 可以比較車長、車寬和迴轉半徑。小車與跑車初始開放，休旅車和發財車分別需要 10 顆與 20 顆星星
- **[環島集章](https://car.sectools.tw/tour/)** 開旅行車到台東、在信義街頭接客、把胖卡倒進廟埕、在嘉義等小火車。前三站分別解鎖三台車，四章集滿解鎖山櫻粉。進度存在 `park.tour`，與原有車色、一般星星與雨港夜班分開
- **[雨港夜班](https://car.sectools.tw/harbor/)** 提供 PF-07 發財車，三趟碼頭任務都要先取貨再交貨。夜班的 9 顆星和個人最佳時間獨立存放在 `park.harbor`
- **車手委託**每關一份，累積完成 3、8、12 份可解鎖限定車色。委託條件與三星評分各自計算
- **小地圖**的虛線會隨方向盤預估後輪軸路徑，紅框標示沿目前轉角可能碰到固定障礙或壓線的位置。移動中的車輛仍要自己觀察
- **路線提示**：以遊戲本身的車輛運動模型跑 Hybrid A* 規劃
- **停車輔助**提供鏡像倒車顯影、隨前輪轉向的距離線、車頭、車尾與兩側雷達。雷達數字是車身離最近障礙的距離，進格提示則顯示超出車格幾公分。撞到後可倒轉 3 秒
- 另有開放世界模式（花蓮海岸）
- 手機可直向或橫向操作，左邊方向盤、右邊油門煞車

## [共用單人生涯](https://car.sectools.tw/drive/#career)

兩款遊戲會讀取同一個網站、同一個瀏覽器使用者的 `formosa.career`。初始資金 $12,000，完成挑戰可取得獎金和經驗值。每日、每週任務完成後到「駕照任務」領獎。升上 B 級、A 級分別開放購買 TW-6X Trail 和 TW-RS Apex。

- 在「車市」買新車或中古車，回到主畫面的「收藏車庫」選車。GT 兩款共用，KEI-02 可在停好停滿使用，另四款可在花蓮使用。原本可開的旅行車與競技跑車仍可借用。
- 「性能工坊」提供引擎、變速箱、輪胎、懸吊和煞車各三級升級。行駛會消耗燃油、累計磨損和髒汙，碰撞可能造成車損。可直接在工坊保養，也能開到南城的服務站。
- 「帳本與存檔」可將兩款遊戲的進度與設定匯出成 JSON。換裝置前請先匯出，匯入時關閉其他遊戲分頁，先備份目的裝置的資料。按下確認後會取代兩款的本機進度並重新載入，沒有雲端同步。

## 單人車手中心

[停好停滿](https://car.sectools.tw/play/) 和 [花蓮自由駕駛](https://car.sectools.tw/drive/) 可從標題的「改裝・成就・設定」、「換車・改裝・設定」或暫停選單進入。兩款都是單人遊戲。幽靈車是自己的最佳路線，不參與碰撞，成績和車牌只存在目前的瀏覽器。

- 按 `I` 或手把 L3 切換自動、近光、遠光，按 `V` 或 R3 開關雙黃燈。也可以直接點燈號。自動模式在夜間、隧道等環境開近光。場考維持原操作。
- 按 `O` 選擇依場景、晴朗、陣雨、薄霧或晴雨交替。濕路的抓地力較低，煞車要提早。駕駛座可以看到雨刷。室內和場考維持原有條件。
- 改裝能分車款保存彩繪、輪圈、車牌底色和英數車號。每款遊戲有 12 枚永久勳章，集滿 2、4、6 枚依序解鎖櫻花粉車牌、古銅色輪圈、拉力賽事塗裝。每週三個挑戰在台灣時間週一重計。
- 按 `K` 暫停取景，拖曳旋轉，滾輪或雙指縮放。可改角度、色調、構圖格線與照片標註，下載無操作介面的 PNG。場考不開放拍照、改裝和幽靈車。
- 停車正式挑戰不使用提示、倒帶且沒有罰單，或花蓮旅程零罰時完賽，就能留下最快的 3D 幽靈車。設定可隱藏或清除本機車影。
- 在結算開啟「行車回放」，按 `C` 或手把 Y 切換地圖、3D 追車、路邊與環繞。可拖動時間軸、改倍速、暫停，環繞視角可拖曳旋轉、雙擊復位。回放依本趟軌跡重建，保留到下一趟開始。水花、丟物等瞬間效果不逐幀錄製。
- 回放中開啟「分析」可拖曳速度、油門、煞車和轉向曲線，點選最高速或煞車點直接跳到該時刻，拖車另有最大折角。開啟「循環」會反覆播放選取處附近的四秒，可在播放中切換鏡頭。手把 X 開關分析，Select 開關循環。
- 按 `O` 可選標準、精細（停車）或舒適（花蓮）、靈敏。手機按住油門往上滑可減輕力道，往下滑恢復。設定可關閉「滑動微調油門」。場考保留原操作。
- 「紀錄」按挑戰列出最近 80 趟完賽裡最快的五筆，時間含罰時。兩款分別使用 `park.` 和 `formosa.` 前綴，沿用舊星等與最佳成績，新增的里程與行車紀錄從本版起累計。清除瀏覽器網站資料也會清除進度。
- 可調整畫質、幀率顯示、總音量、引擎音量、鍵盤配置、轉向反應、手把死區、左右手踏板、對比與減少晃動。車手中心支援手把方向鍵、A 確定、B 返回與 Start 關閉。

## 停好停滿操作

| 按鍵 | 功能 |
| --- | --- |
| `W` / `S` 或 `↑` / `↓` | 前進 / 倒車，反向按住會先煞停再換向 |
| `A` / `D` 或 `←` / `→` | 短按微調方向，長按加快轉動，放開回正 |
| 按住 `Shift` | 慢行，前進與倒車都可降至時速 2 公里，精細模式可降至 1 公里 |
| `N` 或點小地圖 | 切換近距環景，看車身四角預估路徑與障礙距離 |
| `Space` | 煞車 |
| `C` | 切換追車、俯視、駕駛座 |
| `H` | 路線提示 |
| `F` ／ `T` | 鳴笛 ／ 丟東西 |
| `M` | 切換聲音，設定會保留 |
| `R` | 重來 |
| `Esc` | 暫停 |
| 滑鼠拖曳 | 環顧四周 |

手機可同時轉方向盤和踩踏板。放手後方向盤會維持角度，點「回正」就能直行。點「慢行」切換低速模式，另有「鳴笛」和「丟東西」按鈕。標準配置的手把可用左搖桿轉向，RT／LT 前進或倒車，A 煞車，按住 LB 慢行，X 鳴笛、Y 丟東西。

## [花蓮自由駕駛 Formosa Drive](https://car.sectools.tw/drive/)

從「換車・改裝・設定」選擇 TW-9 GT、回穩較快的 TW-6 Coast 旅行車或反應直接的 TW-7R Sprint 競技跑車。每款車分開保存改裝與最佳路線車影，旅程星等共用。回到標題就能換車。

自由兜風，或按「挑選旅程」挑戰七星潭追風、斷崖集章、花蓮夜市外送、山線穿針、太魯閣擺尾與 24 站花東環線。藍色拱門要依序通過，金色停靠區須靠右停穩一秒。成績、星等和最佳分段存於此瀏覽器的 `formosa.trips`。每日依台灣時間輪換一條路線，當日首次完成加 2,000 分。

- **[花蓮南城](https://car.sectools.tw/drive/#explore)** 是花蓮主題的虛構縮比例路網。從地圖選擇九個景點或服務站，可直接前往或沿路導航。點左上路名重開地圖，可開關日夜循環，或在「單人挑戰」參加三場比賽。
- **下車步行** 在自由駕駛時停穩，按 `E` 或點「下車」。用 WASD、方向鍵或螢幕按鈕在車旁移動，拖曳環顧。按 `Q` 開關駕駛座車門、`T` 開關後艙。在服務區停妥後下車可加油、洗車或維修。靠近車子按 `E` 上車，按 `Esc` 可直接返回。
- **交通執法** 自由駕駛有定點與區間測速、巡邏、逆向、紅燈和違停檢查。收到攔查提示後請停穩兩秒。在禁止停車處下車，10 秒後開單，25 秒後開始拖吊。金額、時限和規則皆為遊戲設定。
- **[山海拉力](https://car.sectools.tw/drive/#rally)** 在封閉路段挑戰七星潭變線、峽谷連彎和山脊髮夾。參考路書的彎向與建議時速，依序穿過橘門。漏門每次加 3 秒，三星需在時限內全數通過。成績存於 `formosa.rally`，累計 3、6、9 星分別獲得銅、銀、金盃和一次性風格分獎勵。
- **[載客勤務](https://car.sectools.tw/drive/#taxi)** 有市區通勤、七星潭取景和峽谷專車。靠右停妥接送乘客，在海景台停滿三秒供拍照，山路注意急轉與急煞。服務分、收入與趟次存於 `formosa.fares`。
- **環線導航** 在自由駕駛點小地圖，選擇五處景點之一或點選公路自訂目的地。沿金線前進，抵達金色標記後停穩就能取得景點章，存在 `formosa.stamps`。自訂地點不發章，進行旅程或載客時只能查看原路線。
- **限速** 點時速表循環切換關閉、40、60、80 km/h。限速開啟時不能噴射，進彎、遇紅燈或靠站仍要自行煞車。

| 操作 | 鍵盤 | 標準手把 |
| --- | --- | --- |
| 加速、煞車、轉向 | W、S、A / D 或方向鍵 | RT、LT、左搖桿 |
| 手煞車甩尾、噴射 | 空白鍵、Shift | A、B 或 RB |
| 切換視角、看後方 | C、按住 B | Y、按住 LB |
| 鳴笛、丟東西 | F、G | X、十字下 |
| 旅程、回到道路、暫停 | J、R、Esc | Select、十字上、Start |
| 環線導航、切換限速 | N、L | 十字左、十字右 |

煞停後持續踩煞車會倒車。等紅燈可用手煞車停穩。手機用左側拖曳轉向、右側踏板加減速。按 T 切換時段、M 開關音效，也可從暫停選單設定。旅程中碰撞加 3 秒、重置回上一站加 4 秒、闖紅燈或亂丟垃圾加 5 秒。丟東西還會被開單，扣最多 500 風格分並中斷連段。

## 本機預覽與發布檢查

在專案根目錄執行以下指令，使用和 GitHub Pages 相同的建置流程。

```sh
python3 tools/build_guides.py
python3 tools/build_site.py
python3 tools/check_site.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory _site
```

環島關卡與車輛數值維護在 `index.html` 的 `tour-data` 與 `car-data`。`tools/build_guides.py` 會呼叫 `tools/build_tour.py`，同步產生 `site/tour/`、`site/cars/` 與圖片網站地圖。

開啟 [本機首頁](http://127.0.0.1:8080/) 即可預覽。遊戲放在 `/play/` 和 `/drive/`。雨港夜班的路線和攻略在 `site/harbor/`，入口為 `/play/#port-pier`、`/play/#port-crossing` 和 `/play/#port-berth`，對應 `index.html` 裡的 `PORT`。修改委託時請同步檢查 `index.html` 裡的 `contracts`、判定函式與 `tools/build_guides.py` 裡的攻略。網站地圖的更新日期請依實際內容修改時間維護。

### 遊戲操作測試

巷弄勤務關卡位於 `index.html` 的 `DISTRICT`，可從 `#duty-bakery`、`#duty-fish`、`#duty-cinema` 直達。`--street` 會測試連續丟物、罰時、委託、每日派車獎章和鳴笛叫門。

如已安裝 Chrome、Node.js 和 npm，可在專案根目錄執行以下測試。套件裝在暫存目錄，Chrome 使用獨立存檔。測試會從正式入口駛入加油位，檢查換向、慢行、暫停、倒車顯影、手機多點觸控、碰撞與倒帶。`--routes` 另驗證所有可選車款與一般關卡的靜態路線。`--built` 改測建置後的 `_site/play/`。

```sh
testdir=$(mktemp -d)
npm install --prefix "$testdir" playwright-core@1.58.2 three@0.160.0
NODE_PATH="$testdir/node_modules" node tools/test_parking.cjs --routes --street
NODE_PATH="$testdir/node_modules" node tools/test_drive.cjs --built --trips
NODE_PATH="$testdir/node_modules" node tools/test_club.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_academy.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_coast.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_replay.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_dynamics.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_trailer.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_rally.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_fleet.cjs --built --trips
NODE_PATH="$testdir/node_modules" node tools/test_lights.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_vehicle.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_advanced.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_roads.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_career.cjs --built
NODE_PATH="$testdir/node_modules" node tools/test_street.cjs --built --tow
```

`test_vehicle.cjs` 檢查減速丘、四輪接地、雨天抓地力與曝光變化。`test_advanced.cjs` 與 `test_roads.cjs` 實駕進階停車和南城競速。`test_career.cjs` 驗證購車、改裝、存檔往返與特別版選車，高等級測試使用獨立的模擬進度。`test_street.cjs --tow` 測試下車、車門、三種服務、測速與拖吊。

`test_drive.cjs` 以隔離的 Chrome 測試自由駕駛的鍵盤、模擬手把、多點觸控、碰撞、鳴笛、罰單與暫停。加上 `--built` 會讀取已建置的 `_site/drive/`，加上 `--trips` 會透過手把輸入依序開完六條旅程，約需八分鐘。

兩款實駕測試也檢查結算回放與重新載入後的幽靈車。`test_club.cjs` 驗證兩款的改裝、照片下載、成就、設定存檔、鍵盤改綁、濕地駕駛與暫停復原。

`test_academy.cjs` 和 `test_coast.cjs` 用模擬手把分別開完三座駕訓場與三趟載客勤務。`test_replay.cjs` 檢查 3D 回放、鏡頭、時間軸與場景復原。`test_dynamics.cjs` 測試調校、濕地、環景、導航集章、限速和左右手踏板。

`test_trailer.cjs` 和 `test_rally.cjs` 檢查六個單人關卡的完賽、失誤、重試和存檔。`test_fleet.cjs --trips` 驗證換車、操控和各車的最佳車影。`test_lights.cjs` 檢查車燈、雨夜畫面、場考和手機配置。

## English

**停好停滿 Park Formosa** — a hard, original parking game in the browser. Twelve levels mixing the Taiwanese driving-test items (reverse bay, parallel parking, S-curve forward and in reverse) with a gas station, a three-point turn, a night-market street, a cliffside lookout, a B3 garage and a townhouse garage. Seven cars include a surf wagon, a city taxi and a food van, unlocked on the four-stop island tour. Other features include a route hint planned by hybrid A* on the game's own kinematics; a 3-second rewind after a crash. Touching a line or anything solid fails the level. Rear camera with guide lines, parking sensors, real wheel angles.

- `index.html` — the parking game with three articulated trailer challenges, plus a Taiwanese small-car driving-test simulation (小型車場考: start-off checks, crosswalk, signalised right turn, railway crossing, hill start, parallel parking, reverse bay, S-curve) scored with the Highway Bureau deduction sheet incl. the 2026-03-31 rules (Three.js from CDN, procedural car models and audio)
- `site/assets/driver-club.js` and `driver-club.css` handle customization, photo mode, achievements and preferences for both single-player games. Saved runs and ghosts stay in the browser.
- `drive.html` — Formosa Drive, with an open Hualien road loop, cockpit view, two-way traffic, pedestrian crossings, three selectable cars, three rally stages, six road trips and daily bonuses
- `site/` — the searchable intro page plus guide articles in `site/guide/` (generated by `tools/build_guides.py`, which also writes `sitemap.xml`); GitHub Pages serves it at `/`, the game at `/play/`, open world at `/drive/`

Use `W`/`S` to drive and reverse, `A`/`D` to steer, `Space` to brake and `Shift` to creep at 2 km/h. Press `C` for the camera, `H` for a route hint, `R` to retry or `Esc` to pause. Drag to look around. On phones, tap 慢行 to toggle creep and 回正 to centre the wheel.

---

由 [SecTools.tw](https://sectools.tw/) 製作與維護，更多免費線上工具與小遊戲：[sectools.tw/tools](https://sectools.tw/tools)
