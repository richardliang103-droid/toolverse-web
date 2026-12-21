/**
 * 抽獎券的純邏輯（零依賴，可用 node --test 直接測）。
 * 連號、存根同號；每頁 8 張 A4。
 */

export type RaffleTicket = { index: number; number: number; label: string };

export const RAFFLE_TICKETS_PER_PAGE = 8;
export const RAFFLE_MAX_TICKETS = 500;
export const RAFFLE_MAX_NUMBER = 99999;

/** 依起始號碼與張數產生連號票；回傳的 label 會補零到整段最大號的位數（最少 3 位）。 */
export function buildRaffleTickets(start: number, count: number): RaffleTicket[] {
  if (!Number.isInteger(start) || start < 1 || start > RAFFLE_MAX_NUMBER) {
    throw new Error(`起始號碼需為 1–${RAFFLE_MAX_NUMBER} 的整數`);
  }
  if (!Number.isInteger(count) || count < 1 || count > RAFFLE_MAX_TICKETS) {
    throw new Error(`張數需為 1–${RAFFLE_MAX_TICKETS} 的整數`);
  }
  const end = start + count - 1;
  if (end > RAFFLE_MAX_NUMBER) {
    throw new Error(`號碼最多到 ${RAFFLE_MAX_NUMBER}，請調小起始號碼或張數`);
  }
  const width = Math.max(3, String(end).length);
  return Array.from({ length: count }, (_, index) => {
    const number = start + index;
    return { index, number, label: String(number).padStart(width, "0") };
  });
}

export function paginateRaffleTickets(tickets: RaffleTicket[], perPage = RAFFLE_TICKETS_PER_PAGE): RaffleTicket[][] {
  if (!Number.isInteger(perPage) || perPage < 1) throw new Error("每頁張數必須大於 0");
  const pages: RaffleTicket[][] = [];
  for (let index = 0; index < tickets.length; index += perPage) {
    pages.push(tickets.slice(index, index + perPage));
  }
  return pages;
}

/** 抽獎券上要顯示的欄位（空白就代表不用印）。 */
export type RaffleFieldOptions = { showName: boolean; showPhone: boolean };

export function raffleFieldLabels(options: RaffleFieldOptions): string[] {
  return [...(options.showName ? ["姓名"] : []), ...(options.showPhone ? ["電話"] : [])];
}
