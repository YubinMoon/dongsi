//! 제보에 넣기 전에 가리는 규칙(`report.rs`). 모두 순수 함수다.
//!
//! [`Redactor::redact`]는 아래 순서로 바꾼다. 앞 단계가 넣은 표시(`<server>` 등)는 뒤 단계가 다시 건드리지 않는다.
//! 1. 아는 값([`Redactor::add`]): 저장한 서버 이름·호스트 이름, 방송자·시청자 닉네임, 캡처 대상 창 제목, 내 닉네임,
//!    PC·Windows 사용자 이름, 사용자 폴더, 설치 ID. 한 번 훑으며 긴 값부터 맞춘다. ASCII 영숫자로 시작하거나 끝나는 값은
//!    단어 경계에서만 바꾼다("dev"가 "dev_probe"를 지우지 않게). [`MIN_KNOWN_CHARS`]보다 짧은 값은 넣지 않는다.
//! 2. 로그 필드([`FIELDS`]): tracing이 `이름=값`으로 찍는 칸 가운데 창 제목·닉네임·서버 이름·지문 등의 값을
//!    [`HIDDEN`]으로. 따옴표 값은 따옴표 안을, 아니면 다음 ` 필드=` 또는 줄 끝까지(지난 실행의 창 제목처럼
//!    지금 모르는 값도 잡는다).
//! 3. 다른 사용자 폴더: `X:\Users\<이름>` → `X:\Users\<user>`(구분자 `\`·`/` 여러 개, 대소문자 무시).
//! 4. 초대 코드 `dongsi1:…` → `<invite>`.
//! 5. IP(v4, v6, 존 ID, `[v6]:포트`): 종류만 남긴다(`<ip:lan>`, `<ip:cgnat>`, `<ip:public>`). 포트는 남긴다(포트 문제 진단).
//!    루프백·미지정(`0.0.0.0`, `::`)·멀티캐스트·브로드캐스트는 누구의 주소도 아니라 그대로 둔다.
//! 6. `호스트이름:포트`(`a.example.com:7890`) → `<host>:7890`. 경로 안(앞이 `\`·`/`)과 소스 파일 꼴(`hub.rs:504`)은 둔다.
//!    포트 없는 도메인은 일반 규칙으로 잡지 않는다(파일 이름과 구분할 수 없다). 저장한 서버의 호스트 이름은 1단계가 가린다.

use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};

/// 로그 필드 값을 가린 자리.
pub const HIDDEN: &str = "<가림>";
/// 아는 값의 최소 길이(문자).
pub const MIN_KNOWN_CHARS: usize = 2;

/// 값을 가리는 tracing 필드(`이름=값`). 캡처 대상·창 제목(`source`·`from`·`to`·`window`·`title`), 닉네임·서버 이름
/// (`name`·`server`·`viewer`), 서버 인증서 지문(`fingerprint`), 다른 사람의 설치 ID(`broadcaster`).
/// 주소 필드(`peer`·`external_ip`·`local`·`candidate`)는 5단계가 종류를 남겨 가린다.
pub const FIELDS: &[&str] = &[
    "source",
    "from",
    "to",
    "window",
    "title",
    "name",
    "server",
    "viewer",
    "fingerprint",
    "broadcaster",
];

/// 소스 파일 꼴이라 `호스트이름:포트`로 보지 않는 끝 글자.
const FILE_EXTS: &[&str] = &[
    "rs", "js", "mjs", "ts", "svelte", "toml", "json", "jsonc", "log", "txt", "dll", "exe", "c",
    "h", "cpp", "md",
];

/// 아는 값의 종류. 바꿔 넣는 표시가 다르다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// 내 닉네임.
    Me,
    /// 저장한 서버 이름.
    Server,
    /// 서버 호스트 이름(도메인).
    Host,
    /// 다른 사람 닉네임(방송자·시청자).
    Name,
    /// 캡처 대상(창 제목·화면 이름).
    Window,
    /// PC 이름(`COMPUTERNAME`).
    Pc,
    /// Windows 사용자 이름(`USERNAME`).
    User,
    /// 사용자 폴더(`USERPROFILE`).
    Profile,
    /// 이 앱의 설치 ID.
    InstallId,
}

impl Kind {
    pub fn tag(self) -> &'static str {
        match self {
            Kind::Me => "<me>",
            Kind::Server => "<server>",
            Kind::Host => "<host>",
            Kind::Name => "<name>",
            Kind::Window => "<window>",
            Kind::Pc => "<pc>",
            Kind::User => "<user>",
            Kind::Profile => "%USERPROFILE%",
            Kind::InstallId => "<install-id>",
        }
    }

    /// Windows가 대소문자를 가리지 않는 값.
    fn ignore_case(self) -> bool {
        matches!(
            self,
            Kind::Host | Kind::Pc | Kind::User | Kind::Profile | Kind::InstallId
        )
    }
}

/// 가리기 규칙과 아는 값.
#[derive(Debug, Default, Clone)]
pub struct Redactor {
    known: Vec<(String, Kind)>,
}

impl Redactor {
    /// 가릴 값을 더한다. 앞뒤 공백은 떼고, 짧은 값·IP 리터럴(5단계가 가린다)·이미 있는 값은 넣지 않는다.
    pub fn add(&mut self, kind: Kind, value: &str) {
        let value = value.trim();
        if value.chars().count() < MIN_KNOWN_CHARS || value.parse::<IpAddr>().is_ok() {
            return;
        }
        self.push(value.to_owned(), kind);
        if kind == Kind::Profile {
            // Debug 출력("C:\\Users\\a")과 / 구분자 꼴도 같은 폴더다.
            self.push(value.replace('\\', r"\\"), kind);
            self.push(value.replace('\\', "/"), kind);
        }
    }

    fn push(&mut self, value: String, kind: Kind) {
        if !self.known.iter().any(|(v, _)| *v == value) {
            self.known.push((value, kind));
        }
    }

    pub fn redact(&self, text: &str) -> String {
        let mut known: Vec<&(String, Kind)> = self.known.iter().collect();
        // 긴 값부터(같은 길이는 더한 순서): "민수네 서버"를 "민수"보다 먼저 맞춘다.
        known.sort_by_key(|(v, _)| std::cmp::Reverse(v.len()));
        let text = replace_known(text, &known);
        let text = redact_fields(&text);
        let text = redact_user_dirs(&text);
        let text = redact_invites(&text);
        let text = redact_ips(&text);
        redact_host_ports(&text)
    }
}

fn is_word(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'_'
}

fn is_sep(c: u8) -> bool {
    c == b'\\' || c == b'/'
}

fn matches_at(hay: &[u8], at: usize, needle: &[u8], ignore_case: bool) -> bool {
    let Some(part) = hay.get(at..at + needle.len()) else {
        return false;
    };
    if ignore_case {
        part.eq_ignore_ascii_case(needle)
    } else {
        part == needle
    }
}

/// 값이 ASCII 영숫자로 시작(끝)하면 앞(뒤) 글자가 단어 글자가 아니어야 한다.
fn bounded(hay: &[u8], at: usize, needle: &[u8]) -> bool {
    let end = at + needle.len();
    let before = !is_word(needle[0]) || at == 0 || !is_word(hay[at - 1]);
    let after = !is_word(needle[needle.len() - 1]) || end == hay.len() || !is_word(hay[end]);
    before && after
}

/// 1단계: 아는 값을 표시로. 한 번 훑으므로 넣은 표시 안을 다시 맞추지 않는다.
fn replace_known(text: &str, known: &[&(String, Kind)]) -> String {
    if known.is_empty() {
        return text.to_owned();
    }
    let b = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let (mut last, mut i) = (0, 0);
    while i < b.len() {
        if text.is_char_boundary(i) {
            let hit = known.iter().find(|(v, kind)| {
                let v = v.as_bytes();
                matches_at(b, i, v, kind.ignore_case()) && bounded(b, i, v)
            });
            if let Some((value, kind)) = hit {
                out.push_str(&text[last..i]);
                out.push_str(kind.tag());
                i += value.len();
                last = i;
                continue;
            }
        }
        i += 1;
    }
    out.push_str(&text[last..]);
    out
}

/// 2단계: 줄마다 [`FIELDS`]의 값을 가린다.
fn redact_fields(text: &str) -> String {
    text.split_inclusive('\n').map(redact_line_fields).collect()
}

fn redact_line_fields(line: &str) -> String {
    let b = line.as_bytes();
    let mut out = String::with_capacity(line.len());
    let (mut last, mut i) = (0, 0);
    while i < b.len() {
        let starts = i == 0 || matches!(b[i - 1], b' ' | b'\t' | b'{' | b',');
        if starts && let Some(name) = field_at(b, i) {
            let (start, end) = value_span(b, i + name + 1);
            if end > start && !is_measure(&line[start..end]) {
                out.push_str(&line[last..start]);
                out.push_str(HIDDEN);
                last = end;
                i = end;
                continue;
            }
        }
        i += 1;
    }
    out.push_str(&line[last..]);
    out
}

/// 숫자(단위 포함)나 "-"만 든 값(`watch-event buffer from=150 to=223`)은 진단 값이라 그대로 둔다.
fn is_measure(value: &str) -> bool {
    let digits = value.trim_start_matches(['-', '+']);
    let unit = digits.trim_start_matches(|c: char| c.is_ascii_digit() || c == '.');
    value == "-"
        || (unit.len() < digits.len()
            && digits.starts_with(|c: char| c.is_ascii_digit())
            && unit.len() <= 3
            && unit.bytes().all(|c| c.is_ascii_lowercase() || c == b'%'))
}

/// `i`에서 가릴 필드 이름과 `=`이 시작하면 이름 길이.
fn field_at(b: &[u8], i: usize) -> Option<usize> {
    FIELDS
        .iter()
        .find(|f| b[i..].starts_with(f.as_bytes()) && b.get(i + f.len()) == Some(&b'='))
        .map(|f| f.len())
}

/// 가릴 값의 범위. 따옴표 값은 따옴표 안, 아니면 다음 ` 이름=` 또는 줄 끝(줄바꿈 앞)까지.
fn value_span(b: &[u8], v: usize) -> (usize, usize) {
    if b.get(v) == Some(&b'"') {
        let mut k = v + 1;
        while k < b.len() && b[k] != b'"' && b[k] != b'\n' {
            k += if b[k] == b'\\' { 2 } else { 1 };
        }
        return (v + 1, k.min(b.len()));
    }
    let mut k = v;
    while k < b.len() && b[k] != b'\n' && b[k] != b'\r' {
        // 값이 공백으로 시작하면 빈 값이다(tracing은 빈 문자열을 따옴표로 찍는다).
        if b[k] == b' ' && (k == v || next_is_field(b, k + 1)) {
            break;
        }
        k += 1;
    }
    (v, k)
}

/// `at`이 `[A-Za-z_][A-Za-z0-9_.]*=` 꼴(다음 tracing 필드)인가.
fn next_is_field(b: &[u8], at: usize) -> bool {
    match b.get(at) {
        Some(c) if c.is_ascii_alphabetic() || *c == b'_' => {}
        _ => return false,
    }
    let mut k = at;
    while k < b.len() && (is_word(b[k]) || b[k] == b'.') {
        k += 1;
    }
    b.get(k) == Some(&b'=')
}

/// 3단계: `X:\Users\<이름>`의 이름을 `<user>`로.
fn redact_user_dirs(text: &str) -> String {
    let b = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let (mut last, mut i) = (0, 0);
    while i + 1 < b.len() {
        if b[i].is_ascii_alphabetic()
            && b[i + 1] == b':'
            && (i == 0 || !is_word(b[i - 1]))
            && let Some((start, end)) = user_segment(b, i + 2)
        {
            out.push_str(&text[last..start]);
            out.push_str(Kind::User.tag());
            last = end;
            i = end;
            continue;
        }
        i += 1;
    }
    out.push_str(&text[last..]);
    out
}

/// 드라이브 뒤(`at`)가 `\Users\<이름>` 꼴이면 이름의 범위.
fn user_segment(b: &[u8], at: usize) -> Option<(usize, usize)> {
    let skip_seps = |mut k: usize| {
        while k < b.len() && is_sep(b[k]) {
            k += 1;
        }
        k
    };
    let k = skip_seps(at);
    if k == at || !b.get(k..k + 5)?.eq_ignore_ascii_case(b"users") {
        return None;
    }
    let start = skip_seps(k + 5);
    if start == k + 5 {
        return None;
    }
    let stop = |c: u8| {
        is_sep(c)
            || matches!(
                c,
                b'"' | b'\''
                    | b'\n'
                    | b'\r'
                    | b'\t'
                    | b'<'
                    | b'>'
                    | b'|'
                    | b'*'
                    | b'?'
                    | b':'
                    | b'%'
            )
    };
    let mut end = start;
    while end < b.len() && !stop(b[end]) {
        end += 1;
    }
    // 뒤에 구분자가 오면 공백이 든 이름("John Smith")도 통째로, 아니면 첫 공백까지("…\Users\a 에서").
    if !(end < b.len() && is_sep(b[end]))
        && let Some(space) = b[start..end].iter().position(|&c| c == b' ')
    {
        end = start + space;
    }
    (end > start).then_some((start, end))
}

const INVITE_PREFIX: &str = "dongsi1:";

/// 4단계: 초대 코드를 `<invite>`로.
fn redact_invites(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(at) = rest.find(INVITE_PREFIX) {
        let tail = &rest[at + INVITE_PREFIX.len()..];
        let len = tail
            .bytes()
            .take_while(|c| c.is_ascii_alphanumeric() || *c == b'-' || *c == b'_')
            .count();
        out.push_str(&rest[..at]);
        if len > 0 {
            out.push_str("<invite>");
        } else {
            out.push_str(INVITE_PREFIX);
        }
        rest = &tail[len..];
    }
    out.push_str(rest);
    out
}

/// IPv4의 표시. 누구의 주소도 아닌 것(루프백·미지정·멀티캐스트·브로드캐스트)은 그대로.
fn tag_v4(ip: Ipv4Addr) -> String {
    if ip.is_loopback() || ip.is_unspecified() || ip.is_multicast() || ip.is_broadcast() {
        return ip.to_string();
    }
    let [a, b, ..] = ip.octets();
    let kind = if ip.is_private() || ip.is_link_local() {
        "lan"
    } else if a == 100 && (64..128).contains(&b) {
        // 100.64.0.0/10: CGNAT(Tailscale 주소도 여기)
        "cgnat"
    } else {
        "public"
    };
    format!("<ip:{kind}>")
}

fn tag_v6(ip: Ipv6Addr) -> String {
    if ip.is_loopback() || ip.is_unspecified() || ip.is_multicast() {
        return ip.to_string();
    }
    if let Some(v4) = ip.to_ipv4_mapped() {
        return tag_v4(v4);
    }
    let first = ip.segments()[0];
    // fe80::/10 링크 로컬, fc00::/7 ULA
    let lan = first & 0xffc0 == 0xfe80 || first & 0xfe00 == 0xfc00;
    format!("<ip:{}>", if lan { "lan" } else { "public" })
}

/// `end` 뒤가 단어 글자가 아닌가(주소가 더 긴 낱말의 일부가 아닌가).
fn ends_word(b: &[u8], end: usize) -> bool {
    end == b.len() || !is_word(b[end])
}

/// `:포트`가 있으면 (끝, 포트 글자).
fn port_after(text: &str, at: usize) -> Option<(usize, &str)> {
    let b = text.as_bytes();
    if b.get(at) != Some(&b':') {
        return None;
    }
    let digits = b[at + 1..]
        .iter()
        .take_while(|c| c.is_ascii_digit())
        .count();
    let end = at + 1 + digits;
    let port = &text[at + 1..end];
    (digits > 0 && port.parse::<u16>().is_ok() && ends_word(b, end)).then_some((end, port))
}

/// `i`에서 시작하는 IP 주소를 찾으면 (끝, 바꿀 글자).
fn ip_at(text: &str, i: usize) -> Option<(usize, String)> {
    let b = text.as_bytes();
    if b[i] == b'[' {
        let close = i + 1 + b[i + 1..].iter().take(64).position(|&c| c == b']')?;
        let inner = &text[i + 1..close];
        let addr = inner.split('%').next()?.parse::<Ipv6Addr>().ok()?;
        let tag = tag_v6(addr);
        return Some(match port_after(text, close + 1) {
            Some((end, port)) => (end, format!("[{tag}]:{port}")),
            None => (close + 1, format!("[{tag}]")),
        });
    }
    let mut run = i;
    while run < b.len() && (b[run].is_ascii_hexdigit() || b[run] == b':' || b[run] == b'.') {
        run += 1;
    }
    let whole = &text[i..run];
    let trimmed = whole.trim_end_matches(['.', ':']);
    for cand in [whole, trimmed] {
        if cand.is_empty() {
            continue;
        }
        let end = i + cand.len();
        if let Ok(v6) = cand.parse::<Ipv6Addr>() {
            // 존 ID(fe80::1%12)는 주소에 붙여 함께 가린다.
            let mut stop = end;
            if end == run && b.get(run) == Some(&b'%') {
                let zone = b[run + 1..]
                    .iter()
                    .take_while(|c| c.is_ascii_alphanumeric())
                    .count();
                if zone > 0 {
                    stop = run + 1 + zone;
                }
            }
            if ends_word(b, stop) {
                return Some((stop, tag_v6(v6)));
            }
        }
        if let Ok(v4) = cand.parse::<Ipv4Addr>()
            && ends_word(b, end)
        {
            return Some((end, tag_v4(v4)));
        }
        if let Some((host, port)) = cand.rsplit_once(':')
            && let Ok(v4) = host.parse::<Ipv4Addr>()
            && !port.is_empty()
            && port.parse::<u16>().is_ok()
            && ends_word(b, end)
        {
            return Some((end, format!("{}:{port}", tag_v4(v4))));
        }
    }
    None
}

/// 5단계: IP 주소를 종류 표시로.
fn redact_ips(text: &str) -> String {
    let b = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let (mut last, mut i) = (0, 0);
    while i < b.len() {
        let c = b[i];
        let boundary = i == 0 || !(is_word(b[i - 1]) || b[i - 1] == b'.' || b[i - 1] == b':');
        if boundary && (c == b'[' || c == b':' || c.is_ascii_hexdigit()) {
            if let Some((end, tag)) = ip_at(text, i) {
                out.push_str(&text[last..i]);
                out.push_str(&tag);
                last = end;
                i = end;
                continue;
            }
            // 주소가 아닌 덩어리는 통째로 넘긴다("1.2.3.4.5" 안의 "2.3.4.5"를 맞추지 않게).
            let mut k = i + 1;
            while c != b'['
                && k < b.len()
                && (b[k].is_ascii_hexdigit() || b[k] == b':' || b[k] == b'.')
            {
                k += 1;
            }
            i = k;
            continue;
        }
        i += 1;
    }
    out.push_str(&text[last..]);
    out
}

fn is_hostname(host: &str) -> bool {
    let labels: Vec<&str> = host.split('.').collect();
    let Some(tld) = labels.last() else {
        return false;
    };
    labels.len() >= 2
        && labels
            .iter()
            .all(|l| !l.is_empty() && !l.starts_with('-') && !l.ends_with('-'))
        && tld.bytes().any(|c| c.is_ascii_alphabetic())
        && !FILE_EXTS.contains(&tld.to_ascii_lowercase().as_str())
        // TLS SNI 고정값(crates/net/src/tls.rs): 누구의 주소도 아니다.
        && !host.eq_ignore_ascii_case("dongsi.invalid")
}

/// 6단계: `호스트이름:포트`를 `<host>:포트`로.
fn redact_host_ports(text: &str) -> String {
    let b = text.as_bytes();
    let mut out = String::with_capacity(text.len());
    let (mut last, mut i) = (0, 0);
    while i < b.len() {
        let boundary = i == 0
            || !(is_word(b[i - 1])
                || matches!(
                    b[i - 1],
                    b'.' | b'-' | b'/' | b'\\' | b':' | b'@' | b'%' | b'<'
                ));
        if boundary && b[i].is_ascii_alphanumeric() {
            let mut k = i;
            while k < b.len() && (b[k].is_ascii_alphanumeric() || b[k] == b'-' || b[k] == b'.') {
                k += 1;
            }
            if is_hostname(&text[i..k])
                && let Some((end, port)) = port_after(text, k)
            {
                out.push_str(&text[last..i]);
                out.push_str(Kind::Host.tag());
                out.push(':');
                out.push_str(port);
                last = end;
                i = end;
                continue;
            }
            i = k;
            continue;
        }
        i += 1;
    }
    out.push_str(&text[last..]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn plain(text: &str) -> String {
        Redactor::default().redact(text)
    }

    #[test]
    fn ipv4_keeps_kind_and_port() {
        assert_eq!(plain("peer=203.0.113.7:7884"), "peer=<ip:public>:7884");
        assert_eq!(
            plain("192.168.0.12에 접속하지 못했습니다"),
            "<ip:lan>에 접속하지 못했습니다"
        );
        assert_eq!(
            plain("(10.1.2.3) 172.16.5.4, 169.254.1.1"),
            "(<ip:lan>) <ip:lan>, <ip:lan>"
        );
        assert_eq!(plain("tailnet 100.101.102.103"), "tailnet <ip:cgnat>");
        assert_eq!(plain("외부 IP 8.8.8.8."), "외부 IP <ip:public>.");
        assert_eq!(plain("주소 1.2.3.4: 실패"), "주소 <ip:public>: 실패");
    }

    #[test]
    fn loopback_and_unspecified_stay() {
        for text in [
            "127.0.0.1:7884",
            "0.0.0.0:7884",
            "[::1]:7884",
            "::",
            "239.255.255.250:1900",
        ] {
            assert_eq!(plain(text), text);
        }
    }

    #[test]
    fn ipv6_forms() {
        assert_eq!(
            plain("candidate 2001:db8::1 udp"),
            "candidate <ip:public> udp"
        );
        assert_eq!(plain("[2001:db8::5]:7884"), "[<ip:public>]:7884");
        assert_eq!(plain("fe80::1%12 이 주소"), "<ip:lan> 이 주소");
        assert_eq!(plain("local=fd7a:115c:a1e0::1"), "local=<ip:lan>");
        assert_eq!(plain("::ffff:192.168.1.9"), "<ip:lan>");
        assert_eq!(plain("::ffff:52.1.2.3"), "<ip:public>");
    }

    #[test]
    fn things_that_look_like_numbers_stay() {
        for text in [
            "버전 0.2.0 프로토콜 6",
            "빌드 10.0.26200.7171",
            "1.2.3.4.5",
            "2026-11-29T06:03:34.085Z  INFO dongsi_desktop_lib::hub: 서버 연결",
            "dongsi_core::proto::Hello",
            "bitrate=7000 rtt=12.5",
            "h264_nvenc 1920x1080",
            "MAC 00:1a:2b:3c:4d:5e",
            "deadbeef cafe",
        ] {
            assert_eq!(plain(text), text, "{text}");
        }
    }

    #[test]
    fn known_values_are_replaced_longest_first() {
        let mut r = Redactor::default();
        r.add(Kind::Name, "민수");
        r.add(Kind::Server, "민수네 서버");
        r.add(Kind::Window, "League of Legends (TM) Client");
        r.add(Kind::Me, "유빈");
        assert_eq!(
            r.redact(
                "민수네 서버에서 민수님의 방송, League of Legends (TM) Client 캡처, 나는 유빈"
            ),
            "<server>에서 <name>님의 방송, <window> 캡처, 나는 <me>"
        );
    }

    #[test]
    fn short_ascii_values_need_word_boundaries() {
        let mut r = Redactor::default();
        r.add(Kind::Name, "dev");
        r.add(Kind::Name, "x"); // 너무 짧아 넣지 않는다
        assert_eq!(
            r.redact("dev_probe dev devs dev."),
            "dev_probe <name> devs <name>."
        );
        assert_eq!(r.redact("x y"), "x y");
    }

    #[test]
    fn tags_are_not_matched_again() {
        let mut r = Redactor::default();
        r.add(Kind::Name, "server");
        r.add(Kind::Server, "abc");
        assert_eq!(r.redact("abc server"), "<server> <name>");
    }

    #[test]
    fn hosts_and_user_names_ignore_case() {
        let mut r = Redactor::default();
        r.add(Kind::Host, "dongsi.example.com");
        r.add(Kind::Pc, "DESKTOP-AB12CD");
        r.add(Kind::User, "yubin");
        assert_eq!(
            r.redact("Dongsi.Example.COM에 접속, desktop-ab12cd, YUBIN"),
            "<host>에 접속, <pc>, <user>"
        );
    }

    #[test]
    fn ip_literals_are_not_known_values() {
        let mut r = Redactor::default();
        r.add(Kind::Host, "192.168.0.5");
        assert_eq!(r.redact("192.168.0.5:7884"), "<ip:lan>:7884");
    }

    #[test]
    fn log_fields_are_hidden() {
        let line = r#"2026-11-29T06:00:00.000Z  INFO dongsi_desktop_lib::hub: 서버 연결 key="9f3a" server=민수네 서버 peer=203.0.113.7:7884"#;
        assert_eq!(
            plain(line),
            r#"2026-11-29T06:00:00.000Z  INFO dongsi_desktop_lib::hub: 서버 연결 key="9f3a" server=<가림> peer=<ip:public>:7884"#
        );
        assert_eq!(
            plain(
                "방송 캡처 대상 변경 from=크롬 - 유튜브 to=메모장 audio=App follow=None\n다음 줄"
            ),
            "방송 캡처 대상 변경 from=<가림> to=<가림> audio=App follow=None\n다음 줄"
        );
        assert_eq!(
            plain(r#"window="제목 \"따옴표\" 창" ok=1"#),
            r#"window="<가림>" ok=1"#
        );
        assert_eq!(plain("name=끝까지 가림\r\n"), "name=<가림>\r\n");
        // 숫자 값은 진단 값이라 둔다.
        assert_eq!(
            plain("watch-event buffer from=150 to=223 source=12ms name=- window=3.5% title=v7"),
            "watch-event buffer from=150 to=223 source=12ms name=- window=3.5% title=<가림>"
        );
        // 필드 이름의 일부(file_name=)나 값이 빈 필드는 그대로
        assert_eq!(plain("file_name=a.txt name= x"), "file_name=a.txt name= x");
    }

    #[test]
    fn user_folders() {
        let mut r = Redactor::default();
        r.add(Kind::Profile, r"C:\Users\yubin");
        assert_eq!(
            r.redact(r"로그 파일: C:\Users\Yubin\AppData\Local\com.dongsi.desktop\logs\dongsi.log"),
            r"로그 파일: %USERPROFILE%\AppData\Local\com.dongsi.desktop\logs\dongsi.log"
        );
        assert_eq!(
            r.redact(r#"path="C:\\Users\\yubin\\x""#),
            r#"path="%USERPROFILE%\\x""#
        );
        assert_eq!(r.redact("C:/Users/yubin/x"), "%USERPROFILE%/x");
        // 다른 사용자 폴더는 이름만
        assert_eq!(
            plain(r"D:\users\John Smith\Videos"),
            r"D:\users\<user>\Videos"
        );
        assert_eq!(plain(r"C:\Users\guest 폴더"), r"C:\Users\<user> 폴더");
        assert_eq!(
            plain(r"C:\Program Files\dongsi"),
            r"C:\Program Files\dongsi"
        );
    }

    #[test]
    fn invites() {
        assert_eq!(
            plain("코드 dongsi1:eyJhIjpbIjEuMi4zLjQiXX0_-x 붙여 넣음"),
            "코드 <invite> 붙여 넣음"
        );
        assert_eq!(plain("dongsi1: 없음"), "dongsi1: 없음");
    }

    #[test]
    fn host_ports() {
        assert_eq!(plain("relay.example.com:7890에 접속"), "<host>:7890에 접속");
        assert_eq!(plain("(my-server.home.arpa:7884)"), "(<host>:7884)");
        for text in [
            r"panicked at apps\desktop\src-tauri\src\hub.rs:504:9",
            "hub.rs:504",
            "dongsi.invalid:7884",
            "https://github.com/YubinMoon/dongsi/releases",
            "버전 1.2:3",
        ] {
            assert_eq!(plain(text), text, "{text}");
        }
    }

    #[test]
    fn multibyte_text_survives() {
        let mut r = Redactor::default();
        r.add(Kind::Name, "가나");
        let text = "한글 가나다 😀 1.2.3.4 끝";
        assert_eq!(r.redact(text), "한글 <name>다 😀 <ip:public> 끝");
    }
}
