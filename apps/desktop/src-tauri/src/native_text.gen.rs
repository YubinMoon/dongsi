// 생성 파일: ko.yml·en.yml의 `native` 영역에서 `npm run i18n`(apps/desktop/src/lib/i18n/generate.mjs)이 만든다.
// 손으로 고치지 말고 yml을 고친 뒤 다시 만든다. 최신인지는 `npm test`와 `npm run check`가 확인한다.

/// 백엔드가 직접 쓰는 문구의 키(ko.yml의 `native.<키>`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Key {
    DiscordDetails,
    DiscordViewers,
    WatchWindowTitle,
}

impl Key {
    pub const ALL: [Key; 3] = [Key::DiscordDetails, Key::DiscordViewers, Key::WatchWindowTitle];
}

pub fn ko(key: Key) -> &'static str {
    match key {
        Key::DiscordDetails => "방송 중",
        Key::DiscordViewers => "시청자 {count}명",
        Key::WatchWindowTitle => "dongsi 시청",
    }
}

pub fn en(key: Key) -> &'static str {
    match key {
        Key::DiscordDetails => "Broadcasting",
        Key::DiscordViewers => "Viewers: {count}",
        Key::WatchWindowTitle => "dongsi Watch",
    }
}
