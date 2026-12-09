// 문구 사전(ko.yml·en.yml)용 작은 YAML 읽기. 빌드·시험 때만 쓰고(generate.mjs, i18n.test.ts) 앱 코드에는 들어가지 않는다.
//
// 사전에 필요한 YAML의 부분 집합만 읽고, 그 밖의 문법은 줄 번호와 함께 오류로 알린다(실제 YAML과 다르게 읽는 일이 없게).
// - 들여쓰기(공백)로 묶은 맵. 키는 영문 식별자([A-Za-z_][A-Za-z0-9_]*).
// - 값은 한 줄 문자열: 따옴표 없는 글자, "큰따옴표"(이스케이프는 역슬래시·큰따옴표·n·t만), '작은따옴표'('' = ').
// - # 주석(줄 전체, 또는 값 뒤 공백 다음).
// 따옴표 없는 값은 YAML이 문자열이 아닌 것으로 읽을 수 있는 경우(숫자·true·null, 기호로 시작, ": " 포함)에 오류다.
// 그럴 때는 따옴표로 감싼다. 목록(-), 여러 줄 값(|, >), 앵커·태그, 흐름 표기({ }, [ ])는 쓰지 않는다.

/**
 * @typedef {{ [key: string]: string | Dict }} Dict
 */

const KEY = /^([A-Za-z_][A-Za-z0-9_]*):(?:[ \t]+(.*))?$/;
/** YAML 1.2 core 스키마가 문자열이 아닌 값으로 읽는 글자 */
const NON_STRING =
  /^(?:~|null|Null|NULL|true|True|TRUE|false|False|FALSE|[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?|0o[0-7]+|0x[0-9a-fA-F]+|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/;
/** 따옴표 없는 값의 첫 글자로 쓸 수 없는 YAML 기호(\x60 = 백틱) */
const INDICATOR = /^[-?:,[\]{}#&*!|>%@\x60]/;
const BOM = 0xfeff;

/**
 * @param {string} message
 * @param {string} source
 * @param {number} line 1부터
 */
function fail(message, source, line) {
  return new Error(source + ":" + line + ": " + message);
}

/**
 * 닫는 따옴표 뒤에는 공백과 주석만 올 수 있다.
 * @param {string} tail
 * @param {(message: string) => Error} error
 */
function rest(tail, error) {
  if (tail.trim() !== "" && !/^[ \t]+#/.test(tail)) throw error("닫는 따옴표 뒤에 글자가 있습니다: " + tail.trim());
}

/**
 * 값 부분(키 뒤)을 문자열로 읽는다. 값이 없으면(주석뿐) null.
 * @param {string} raw
 * @param {(message: string) => Error} error
 * @returns {string | null}
 */
function scalar(raw, error) {
  const text = raw.trim();
  if (text === "" || text.startsWith("#")) return null;
  if (text.startsWith('"')) {
    let out = "";
    let i = 1;
    for (; i < text.length && text[i] !== '"'; i++) {
      if (text[i] !== "\\") {
        out += text[i];
        continue;
      }
      const e = text[++i];
      if (e === "\\" || e === '"') out += e;
      else if (e === "n") out += "\n";
      else if (e === "t") out += "\t";
      else throw error("큰따옴표 안에서 쓸 수 없는 이스케이프: \\" + (e ?? ""));
    }
    if (i >= text.length) throw error("큰따옴표가 닫히지 않았습니다");
    rest(text.slice(i + 1), error);
    return out;
  }
  if (text.startsWith("'")) {
    let out = "";
    let i = 1;
    for (; i < text.length; i++) {
      if (text[i] !== "'") out += text[i];
      else if (text[i + 1] === "'") {
        out += "'";
        i++;
      } else break;
    }
    if (i >= text.length) throw error("작은따옴표가 닫히지 않았습니다");
    rest(text.slice(i + 1), error);
    return out;
  }
  // 따옴표 없는 값: 공백 뒤의 #부터는 주석이다.
  const plain = text.replace(/[ \t]#.*$/, "").trimEnd();
  if (INDICATOR.test(plain)) throw error("기호로 시작하는 값은 따옴표로 감싸세요: " + plain);
  if (/:(?:[ \t]|$)/.test(plain)) throw error('": "가 든 값은 따옴표로 감싸세요: ' + plain);
  if (NON_STRING.test(plain)) throw error("YAML이 문자열로 읽지 않는 값은 따옴표로 감싸세요: " + plain);
  return plain;
}

/**
 * 문구 사전 YAML을 읽는다.
 * @param {string} text 파일 내용
 * @param {string} [source] 오류에 붙일 파일 이름
 * @returns {Dict}
 */
export function parseYaml(text, source = "yaml") {
  /** @type {Dict} */
  const root = {};
  /** @type {{ indent: number; map: Dict; childIndent: number | null }[]} 열린 맵(그 키의 들여쓰기, 자식의 들여쓰기) */
  const stack = [{ indent: -1, map: root, childIndent: null }];
  /** @type {{ indent: number; line: number; key: string } | null} 값이 없어 아래에 맵이 와야 하는 키 */
  let open = null;
  const body = text.charCodeAt(0) === BOM ? text.slice(1) : text;

  body.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    /** @param {string} message */
    const error = (message) => fail(message, source, line);
    if (raw.trim() === "" || raw.trim().startsWith("#")) return;
    const indent = raw.length - raw.trimStart().length;
    if (raw.slice(0, indent).includes("\t")) throw error("들여쓰기에 탭을 쓸 수 없습니다");
    if (open) {
      if (indent <= open.indent) throw fail("'" + open.key + "' 아래에 문구가 없습니다", source, open.line);
      open = null;
    }
    while (indent <= stack[stack.length - 1].indent) stack.pop();
    const parent = stack[stack.length - 1];
    parent.childIndent ??= indent;
    if (indent !== parent.childIndent) throw error("들여쓰기가 같은 깊이의 다른 키와 맞지 않습니다");
    const m = KEY.exec(raw.trim());
    if (!m) throw error("'키: 값' 꼴이 아닙니다(키는 영문 식별자): " + raw.trim());
    const [, key, value = ""] = m;
    if (Object.prototype.hasOwnProperty.call(parent.map, key)) throw error("키가 겹칩니다: " + key);
    const parsed = scalar(value, error);
    if (parsed !== null) {
      parent.map[key] = parsed;
      return;
    }
    /** @type {Dict} */
    const child = {};
    parent.map[key] = child;
    stack.push({ indent, map: child, childIndent: null });
    open = { indent, line, key };
  });
  if (open) {
    const o = /** @type {{ indent: number; line: number; key: string }} */ (open);
    throw fail("'" + o.key + "' 아래에 문구가 없습니다", source, o.line);
  }
  return root;
}
