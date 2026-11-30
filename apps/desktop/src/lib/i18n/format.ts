import { isJosaKind, withJosa } from "$lib/josa";

/** 문구의 자리 표시에 넣는 값 */
export type Param = string | number;
export type Params = Readonly<Record<string, Param>>;

/** 자리 표시 {name} 또는 조사를 붙이는 {name:이/가}. compile.js의 PLACEHOLDER와 같다(i18n.test.ts가 확인). */
export const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)(?::([^{}]+))?\}/g;

/**
 * 문구의 자리 표시를 값으로 채운다. {name:이/가}는 값 뒤에 받침에 맞는 조사를 붙인다(josa.ts).
 * 값이 없는 자리 표시는 그대로 둔다(문구 사전 검사와 타입이 막으므로 보통은 없다).
 * 예: format("{name:이/가} 방송을 시작했습니다", { name: "하린" }) → "하린이 방송을 시작했습니다".
 */
export function format(template: string, params: Params): string {
  return template.replace(PLACEHOLDER, (whole: string, name: string, kind: string | undefined) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return whole;
    const value = String(params[name]);
    return kind !== undefined && isJosaKind(kind) ? withJosa(value, kind) : value;
  });
}
