/** 偏好與草稿仍可在記憶體中使用。需保證存檔成功的交易（例如正式抽獎）另行處理。 */
export function saveLocal(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    // 瀏覽器可能封鎖 localStorage 本身，或只拒絕寫入。
    return false;
  }
}
