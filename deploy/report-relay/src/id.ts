// 제보 번호: Crockford base32 6자(0·O, 1·I·L, U처럼 헷갈리는 글자가 없다). 약 10억 가지라 찾기용으로 충분하다.

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const ID_LENGTH = 6;

export function newReportId(random: (bytes: Uint8Array) => void = (b) => crypto.getRandomValues(b)): string {
  const bytes = new Uint8Array(ID_LENGTH);
  random(bytes);
  let id = "";
  for (const b of bytes) id += ALPHABET[b & 31];
  return id;
}

export const ID_PATTERN = new RegExp(`^[${ALPHABET}]{${ID_LENGTH}}$`);
