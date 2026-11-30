// 생성 파일: ko.yml·en.yml에서 `npm run i18n`(generate.mjs)이 만든다. 손으로 고치지 말고 yml을 고친 뒤 다시 만든다.
// 최신인지는 `npm test`(i18n.test.ts)와 `npm run check`가 확인한다.

/** 문구 키: ko.yml의 영역과 키를 점으로 이은 것 */
export type MessageKey =
  | "language.switchLabel"
  | "language.saveFailed"
  | "displayName.chars"
  | "displayName.length"
  | "nameSetup.title"
  | "nameSetup.lead"
  | "nameSetup.label"
  | "nameSetup.hint"
  | "nameSetup.submit"
  | "settings.language";

/** 자리 표시가 있는 문구에 넘길 값 */
export interface MessageParams {
}

export const ko: Readonly<Record<MessageKey, string>> = {
  "language.switchLabel": "영어로 보기",
  "language.saveFailed": "언어 설정을 저장하지 못했습니다.",
  "displayName.chars": "한글·영어·숫자·공백·하이픈(-)·언더바(_)만 쓸 수 있습니다.",
  "displayName.length": "이름은 2자 이상 9자 이하로 적어야 합니다.",
  "nameSetup.title": "닉네임을 정해주세요",
  "nameSetup.lead": "방송 목록과 시청자 목록에서 다른 사람에게 보이는 이름입니다. 나중에 설정에서 바꿀 수 있습니다.",
  "nameSetup.label": "닉네임",
  "nameSetup.hint": "2~9자, 한글·영어·숫자·공백·하이픈(-)·언더바(_)",
  "nameSetup.submit": "확인",
  "settings.language": "언어",
};

export const en: Readonly<Partial<Record<MessageKey, string>>> = {
  "language.switchLabel": "Show in English",
  "language.saveFailed": "Couldn't save the language setting.",
  "displayName.chars": "Only Korean, English letters, numbers, spaces, hyphens (-) and underscores (_) are allowed.",
  "displayName.length": "Names must be 2 to 9 characters long.",
  "nameSetup.title": "Choose a nickname",
  "nameSetup.lead": "Others see this name in the broadcast and viewer lists. You can change it later in Settings.",
  "nameSetup.label": "Nickname",
  "nameSetup.hint": "2–9 characters: Korean, English letters, numbers, spaces, hyphens (-) and underscores (_)",
  "nameSetup.submit": "Continue",
  "settings.language": "Language",
};
