# ToolVerse 全站工具巡檢

以本機 HEAD `f4c989c` 的 `lib/tool-manifest.ts` 為準，共 32 個 slug。檔名沿用委託名稱。

|完成|批次|工具|slug|狀態|核心流程與發現|
|---|---:|---|---|---|---|
|[x]|1|隨機抽名單|`lottery`|已修復|空名單警示、去重、抽出與排除，補還原旗標、儲存失敗及名單庫保護。|
|[x]|1|圖片去背|`background-remover`|已修復|鍵盤選檔、錯誤格式與切換 API，拆開巢狀上傳控制項，修正深色上傳提示。|
|[x]|1|流程圖|`ai-flowchart`|已修復|空金鑰警示與本機範例 SVG，修正深色珊瑚底徽章對比。|
|[x]|1|甘特圖|`gantt`|已修復|新增、命名及關閉任務編輯器，修正儲存失敗與群組欄位角色。|
|[x]|2|股權架構圖|`equity-chart`|已修復|鍵盤選取實體、下載 SVG，移除隱藏副本焦點並保護草稿寫入。|
|[x]|2|營運架構圖|`operations-chart`|已修復|新增上游、重新命名、驗證 SVG 和備份 JSON，修正儲存受限崩潰。|
|[x]|2|隨機分組|`random-groups`|已修復|四人分組、鎖組後重抽，修正儲存受限崩潰。|
|[x]|2|圖片壓縮|`image-compressor`|已修復|PNG 壓成 WebP 並讀取檔頭，修正巢狀上傳控制項與設定寫入。|
|[ ]|3|QR Code 產生器|`qr-code`|待檢|—|
|[ ]|3|倒數計時器|`countdown-timer`|待檢|—|
|[ ]|3|PDF 合併與取頁|`pdf-toolkit`|待檢|—|
|[ ]|3|文字清理|`text-cleaner`|待檢|—|
|[ ]|4|照片隱私清除|`exif-cleaner`|待檢|—|
|[ ]|4|繁簡轉換|`chinese-converter`|待檢|—|
|[ ]|4|Favicon 產生器|`favicon-generator`|待檢|—|
|[ ]|4|圖片裁切|`image-crop`|待檢|—|
|[ ]|5|文字比較|`text-compare`|待檢|—|
|[ ]|5|文件轉 Markdown|`document-to-markdown`|待檢|—|
|[ ]|5|Markdown 編輯器|`markdown-editor`|待檢|—|
|[ ]|5|CSV 編輯器|`csv-editor`|待檢|—|
|[ ]|6|圖片格式轉換|`image-converter`|待檢|—|
|[ ]|6|音訊剪輯|`audio-trimmer`|待檢|—|
|[ ]|6|月曆|`calendar`|待檢|—|
|[ ]|6|活動抽獎控制台|`event-lottery`|待檢|—|
|[ ]|7|字幕編輯器|`subtitle-editor`|待檢|—|
|[ ]|7|報價單產生器|`quote-builder`|待檢|—|
|[ ]|7|截圖美化|`screenshot-beautifier`|待檢|—|
|[ ]|7|分帳結算|`expense-splitter`|待檢|—|
|[ ]|8|賓果卡與叫號機|`bingo`|待檢|—|
|[ ]|8|交換禮物配對|`secret-santa`|待檢|—|
|[ ]|8|賽程表產生器|`tournament-bracket`|待檢|—|
|[ ]|8|抽獎券產生器|`raffle-tickets`|待檢|—|

## 執行紀錄

### 第 1 批 · 13 案通過

- 儲存被拒時，舊版讀取的 catch 會再呼叫 removeItem，寫入也可能拋錯。偏好及草稿改用 saveLocal，儲存失敗仍可在記憶體操作。抽名單僅在新資料存妥後才移除舊鍵，另測 QuotaExceededError。
- axe-core 找出流程圖徽章深色對比 2.37:1、去背按鈕內嵌檔案輸入、甘特圖輸入框誤用 gridcell。徽章改用既有深色按鈕前景，gridcell 移至外層保留輸入框與刪除按鈕角色。四組尺寸與主題複掃均未再報上述問題。

### 第 2 批 · 16 案通過

- 股權圖的預覽改用群組角色，保留可鍵盤操作的節點。原本隱藏的匯出副本也有按鈕並進入 Tab 順序，現僅互動版接收選取事件。四頁初始畫面複掃未再出現巢狀互動或隱藏焦點。
- 既有壓縮測試驗證完成後重新排程，本批另驗證實際下載格式。
