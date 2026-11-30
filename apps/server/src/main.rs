//! dongsi 전용 서버.
//!
//! ```text
//! dongsi-server [--data <폴더>] [--port <번호>] [--public-port <번호>] [--name <이름>]
//!               [--address <주소>]... [--no-auto-addresses] [--metrics-addr <IP:포트>]
//! ```
//!
//! - 설정 우선순위는 명령줄 > 환경 변수(`DONGSI_*`) > 설정 파일 > 기본값이다. `--help`에 전부 있다.
//! - 데이터 폴더(기본: 현재 폴더의 `dongsi-data`)에 인증서(`cert.pem`, `key.pem`)와 설정
//!   (`dongsi-server.toml`)을 둔다. 처음 실행하면 만든다. 인증서를 지우면 지문이 바뀌어 클라이언트가
//!   다시 추가해야 한다.
//! - 시작하면 서버 초대 코드를 출력한다. 클라이언트의 "서버 추가"에 붙여 넣는다.
//! - SIGINT·SIGTERM(`docker stop`)을 받으면 접속자에게 닫힘을 알리고 종료 코드 0으로 끝난다.
//! - 로그 수준은 `RUST_LOG`로 바꾼다(기본 `info`).
//! - `--metrics-addr`(`DONGSI_METRICS_ADDR`)를 주면 그 주소에서 Prometheus 지표를 `GET /metrics`로 내준다(D-083).

mod addrs;
mod config;
mod metrics;

use std::io::IsTerminal;
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::path::Path;
use std::process::ExitCode;
use std::time::Duration;

use dongsi_core::Invite;
use dongsi_net::ifaces::ipv4_interfaces;
use dongsi_net::tls::Identity;
use dongsi_server::ServerConfig;
use tracing::{error, info, warn};

use config::{Cli, EnvConfig, Settings};

#[tokio::main]
async fn main() -> ExitCode {
    // docker logs 같은 파이프에는 색 코드를 넣지 않는다.
    let ansi = std::io::stdout().is_terminal() && std::env::var_os("NO_COLOR").is_none();
    tracing_subscriber::fmt()
        .with_ansi(ansi)
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    let cli = match config::parse_cli(std::env::args().skip(1)) {
        Ok(cli) => cli,
        Err(msg) => return usage_error(&msg),
    };
    if cli.help {
        println!("{}", config::usage());
        return ExitCode::SUCCESS;
    }
    let env = match config::parse_env(|k| std::env::var(k).ok()) {
        Ok(env) => env,
        Err(msg) => return usage_error(&msg),
    };

    if cli.healthcheck {
        return healthcheck(&cli, &env);
    }

    match run(cli, env).await {
        Ok(()) => ExitCode::SUCCESS,
        Err(RunError::Config(msg)) => usage_error(&msg),
        Err(RunError::Failed(msg)) => {
            error!("{msg}");
            ExitCode::FAILURE
        }
    }
}

/// 설정 오류: 메시지와 사용법을 보이고 종료 코드 2.
fn usage_error(msg: &str) -> ExitCode {
    eprintln!("Config error: {msg}\n");
    eprintln!("{}", config::usage());
    ExitCode::from(2)
}

enum RunError {
    /// 설정이 올바르지 않다(종료 코드 2).
    Config(String),
    /// 시작하거나 도는 중 실패했다(종료 코드 1).
    Failed(String),
}

/// `--healthcheck`: 서버가 이 기계의 TCP 포트에서 접속을 받는지만 본다. 설정 파일은 읽기만 한다.
fn healthcheck(cli: &Cli, env: &EnvConfig) -> ExitCode {
    let dir = config::data_dir(cli, env);
    let file = match config::load_file(&dir, false) {
        Ok(f) => f,
        Err(msg) => return usage_error(&msg),
    };
    let port = cli.port.or(env.port).unwrap_or(file.port);
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    match TcpStream::connect_timeout(&addr, Duration::from_secs(2)) {
        Ok(_) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("Could not connect to {addr}: {e}");
            ExitCode::FAILURE
        }
    }
}

async fn run(cli: Cli, env: EnvConfig) -> Result<(), RunError> {
    let dir = config::data_dir(&cli, &env);
    std::fs::create_dir_all(&dir)
        .map_err(|e| RunError::Failed(format!("could not create {}: {e}", dir.display())))?;
    let file = config::load_file(&dir, true).map_err(RunError::Config)?;
    let settings = Settings::resolve(&cli, &env, file).map_err(RunError::Config)?;

    let identity = Identity::load_or_generate(&dir).map_err(|e| RunError::Failed(e.to_string()))?;
    restrict_key_permissions(&dir);
    // Windows에서 돌 때: 기본 타이머 해상도(15.6ms)면 SFU 스레드가 패킷을 16ms 단위로 몰아 보낸다(D-081).
    // 리눅스(Docker)에서는 아무것도 하지 않는다.
    let _timer = dongsi_core::priority::TimerResolution::request_1ms();
    // 지표 포트는 서버보다 먼저 연다(못 열면 서버를 띄우지 않고 끝낸다).
    let metrics_listener = match settings.metrics_addr {
        Some(addr) => Some(tokio::net::TcpListener::bind(addr).await.map_err(|e| {
            RunError::Failed(format!("could not open metrics address {addr}: {e}"))
        })?),
        None => None,
    };
    let metrics_addr = metrics_listener.as_ref().and_then(|l| l.local_addr().ok());
    let server = dongsi_server::start(
        ServerConfig {
            name: settings.name.clone(),
            port: settings.port,
            external_port: settings.external_port(),
            max_broadcasts: settings.max_broadcasts,
            max_viewers_per_broadcast: settings.max_viewers_per_broadcast,
            discovery: settings.discovery,
            ..Default::default()
        },
        &identity,
    )
    .await
    .map_err(|e| RunError::Failed(e.to_string()))?;
    let metrics_task = metrics_listener.map(|listener| {
        let metrics = server.metrics();
        tokio::spawn(metrics::serve(listener, move || metrics.render()))
    });

    let port = server.port();
    let public_port = settings.public_port.unwrap_or(port);
    let invite_addrs = addrs::invite_addrs(
        &settings.addresses,
        settings.auto_addresses,
        public_port,
        port,
        ipv4_interfaces(),
    );
    let invite = Invite::for_server(
        invite_addrs.addrs.clone(),
        server.fingerprint(),
        Some(settings.name.clone()),
    )
    .map_err(|e| RunError::Failed(format!("could not create the invite code: {e:?}")))?;

    println!();
    match settings.external_port() {
        Some(public) => println!(
            "  dongsi server \"{}\"  port {port} (TCP/UDP), public port {public}",
            settings.name
        ),
        None => println!(
            "  dongsi server \"{}\"  port {port} (TCP/UDP)",
            settings.name
        ),
    }
    println!(
        "  Addresses: {}",
        invite_addrs
            .addrs
            .iter()
            .map(ToString::to_string)
            .collect::<Vec<_>>()
            .join(", ")
    );
    println!("  Fingerprint: {}", server.fingerprint().to_base64url());
    if let Some(addr) = metrics_addr {
        println!("  Metrics (Prometheus): http://{addr}/metrics");
    }
    println!();
    println!("  Invite code (paste it into \"Add server\" in the app):");
    println!("  {}", invite.encode());
    println!();
    if settings.addresses.is_empty() {
        println!(
            "  To accept connections over the internet, pass --address <domain or public IP> (or DONGSI_ADDRESSES) and open TCP and UDP port {public_port} on your router."
        );
        println!();
    }
    if settings.addresses.is_empty() && is_container() {
        warn!(
            "running in a container. On a bridge network the detected addresses (inside the container) are not reachable from outside, so put the host address in DONGSI_ADDRESSES (ignore this on a host network)"
        );
    }
    if let Some(addr) = metrics_addr
        && !addr.ip().is_loopback()
        && !is_container()
    {
        warn!(
            "metrics ({addr}) have no authentication. Firewall them so only trusted networks can reach them (use 127.0.0.1 to read them only on this machine)"
        );
    }
    if invite_addrs.loopback_fallback {
        warn!(
            "no address for the invite code, so 127.0.0.1 was used. It only works on this PC. Set an address with --address or DONGSI_ADDRESSES"
        );
    }

    let signal = wait_for_shutdown()
        .await
        .map_err(|e| RunError::Failed(format!("could not wait for the shutdown signal: {e}")))?;
    info!("received {signal}, shutting down");
    if let Some(task) = metrics_task {
        task.abort();
    }
    server.shutdown().await;
    Ok(())
}

fn is_container() -> bool {
    config::in_container(|k| std::env::var(k).ok(), Path::new("/.dockerenv").exists())
}

/// SIGINT·SIGTERM(unix), Ctrl+C(Windows) 중 먼저 오는 것을 기다린다.
#[cfg(unix)]
async fn wait_for_shutdown() -> Result<&'static str, std::io::Error> {
    use tokio::signal::unix::{SignalKind, signal};
    let mut term = signal(SignalKind::terminate())?;
    let mut int = signal(SignalKind::interrupt())?;
    Ok(tokio::select! {
        _ = term.recv() => "SIGTERM",
        _ = int.recv() => "SIGINT",
    })
}

#[cfg(not(unix))]
async fn wait_for_shutdown() -> Result<&'static str, std::io::Error> {
    tokio::signal::ctrl_c().await?;
    Ok("Ctrl+C")
}

/// 개인 키는 소유자만 읽게 한다(unix). 볼륨을 다른 권한으로 만든 경우도 바로잡는다.
#[cfg(unix)]
fn restrict_key_permissions(dir: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let key = dir.join("key.pem");
    if let Err(e) = std::fs::set_permissions(&key, std::fs::Permissions::from_mode(0o600)) {
        warn!(
            "could not set the permissions of {} to 0600: {e}",
            key.display()
        );
    }
}

#[cfg(not(unix))]
fn restrict_key_permissions(_dir: &Path) {}
