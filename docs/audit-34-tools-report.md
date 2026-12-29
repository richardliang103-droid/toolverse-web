# ToolVerse 全站巡檢與回歸測試

以 `c153c86` 的 `lib/tool-manifest.ts` 為準，共 33 個工具。沿用委託檔名。

|完成|批次|工具|slug|狀態|檢查與結果|
|---|---:|---|---|---|---|
|[ ]|1|隨機抽名單|`lottery`|待檢|—|
|[ ]|1|圖片去背|`background-remover`|待檢|—|
|[ ]|1|流程圖|`ai-flowchart`|待檢|—|
|[ ]|1|甘特圖|`gantt`|待檢|—|
|[ ]|2|股權架構圖|`equity-chart`|待檢|—|
|[ ]|2|營運架構圖|`operations-chart`|待檢|—|
|[ ]|2|隨機分組|`random-groups`|待檢|—|
|[ ]|2|圖片壓縮|`image-compressor`|待檢|—|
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
|[x]|6|圖片格式轉換|`image-converter`|通過|混合好壞檔轉 JPG，核對警示、輸出檔頭及格式切換。|
|[x]|6|音訊剪輯|`audio-trimmer`|通過|裁切靜音 WAV 並驗證時長與檔頭。|
|[x]|6|月曆|`calendar`|已修復|跨年、假日、切換星夜、加入備忘、週曆。補列語意、日期對比與儲存受阻時的當頁狀態。|
|[x]|6|現場互動問答|`live-quiz`|通過|本機改題、設定正解、單人試玩，檢查答對得 1000 分並切換下一題。無連線開房。|
|[x]|7|活動抽獎控制台|`event-lottery`|已修復|名單與獎項、CSV 匯入對話框、下一獎、拒寫警示。補控制項名稱、文字對比及手機按鈕點擊時的版面穩定性。|
|[x]|7|字幕編輯器|`subtitle-editor`|已修復|字幕編輯、偏移 0.5 秒與 VTT 下載。擋下過時的檔案結果及錯誤。|
|[x]|7|報價單產生器|`quote-builder`|已修復|稅別、總額與 SVG 下載。避免延遲匯入蓋掉新標題或誤報錯誤。|
|[x]|7|截圖美化|`screenshot-beautifier`|通過|1:1 預覽、調整留白與下載 PNG 尺寸。|
|[ ]|8|分帳結算|`expense-splitter`|待檢|—|
|[ ]|8|賓果卡與叫號機|`bingo`|待檢|—|
|[ ]|8|交換禮物配對|`secret-santa`|待檢|—|
|[ ]|8|賽程表產生器|`tournament-bracket`|待檢|—|
|[ ]|9|抽獎券產生器|`raffle-tickets`|待檢|—|
