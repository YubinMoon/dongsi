/** 주소를 화면에 보일 모양: 포트가 없으면 기본 포트 7884를 붙인다(서버 메뉴·이름 변경 대화 상자). */
export const DEFAULT_PORT = 7884;

export function withPort(addr: string): string {
  const a = addr.trim();
  if (a.startsWith("[")) return /\]:\d+$/.test(a) ? a : a + ":" + DEFAULT_PORT;
  if ((a.match(/:/g) ?? []).length > 1) return "[" + a + "]:" + DEFAULT_PORT; // 괄호 없는 IPv6
  return /:\d+$/.test(a) ? a : a + ":" + DEFAULT_PORT;
}

/** 초대 코드 칸에 주소를 적은 것 같은가(초대 코드 오류 Tip을 "주소 탭에 적어 보아요"로 고른다). */
export function looksLikeAddress(text: string): boolean {
  const s = text.trim();
  if (s === "" || /\s/.test(s)) return false;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return true;
  if (/^\[[0-9a-f:.]+\](:\d+)?$/i.test(s)) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(s)) return true;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i.test(s) || /^localhost(:\d+)?$/i.test(s);
}

/** 서버 목록의 주소 후보를 한 줄로("203.0.113.7, 192.168.0.40"). */
export function addrList(addrs: readonly string[]): string {
  return addrs.join(", ");
}
