//! 시험 클라이언트(시험용 방송자 `raw_publisher.rs`·시청자 `viewer.rs`)의 UDP 받기 스레드.
//!
//! 예전에는 str0m 루프가 소켓에 짧은 받기 시간 초과(`set_read_timeout`, 1~20ms)를 루프마다 다시 걸고 `recv_from`으로
//! 기다렸다. 이렇게 하면 Windows에서 전체 시험이 병렬로 돌 때, 서버가 보낸(`send_to` 성공) 데이터그램을 받지 못하는 일이
//! 잦았다(측정: 서버 → 시험용 방송자 RTCP 846개 중 247개, 받는 스레드는 30ms 넘게 멈춘 적도 오류도 없음. 이 모듈로 바꾼 뒤
//! 856개 중 0개). 시간 초과된 받기를 취소하는 순간 도착한 데이터그램이 버려지는 것으로 본다(`SO_RCVTIMEO` 문서도
//! 시간 초과된 받기가 끝나는 순간 취소될 수 있다고 적는다). 손실이 NACK·PLI에 겹치면 손실 복구 시험이 간헐적으로
//! 실패했다(`recovery::broken_video_withheld_until_keyframe`의 RTX 0, `keyframe_request_retry_interval_500ms`의 PLI 간격 약 1초).
//!
//! 그래서 받기는 전용 스레드가 고정 시간 초과(`READ_TIMEOUT`, 실제 송출 `dongsi_net::publish`·서버 SFU와 같은 값)로 하고,
//! str0m 루프는 채널을 기다린다(`UdpRx::recv_timeout`). 멈출 때는 자기 포트로 빈 데이터그램을 보내 받기를 깨운다.

use std::net::{Ipv4Addr, SocketAddr, UdpSocket};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::thread;
use std::time::Duration;

/// 받기 스레드의 소켓 시간 초과. 멈출 때 깨우는 데이터그램이 빠져도 이 시간 안에 끝난다.
const READ_TIMEOUT: Duration = Duration::from_millis(200);

pub struct UdpRx {
    packets: Receiver<(SocketAddr, Vec<u8>)>,
    stop: Arc<AtomicBool>,
    socket: UdpSocket,
    thread: Option<thread::JoinHandle<()>>,
}

impl UdpRx {
    /// `socket`을 복제해 받기 스레드를 띄운다. 보내기는 원래 소켓으로 그대로 한다.
    pub fn spawn(socket: &UdpSocket) -> Self {
        let reader = socket.try_clone().unwrap();
        reader.set_read_timeout(Some(READ_TIMEOUT)).unwrap();
        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = stop.clone();
        let (tx, packets) = mpsc::channel();
        let thread = thread::spawn(move || {
            let mut buf = vec![0u8; 2048];
            while !thread_stop.load(Ordering::Relaxed) {
                // 시간 초과와 오류(Windows에서 ICMP port unreachable 뒤의 WSAECONNRESET 등)는 넘기고 다시 받는다.
                if let Ok((n, source)) = reader.recv_from(&mut buf)
                    && tx.send((source, buf[..n].to_vec())).is_err()
                {
                    return;
                }
            }
        });
        Self {
            packets,
            stop,
            socket: socket.try_clone().unwrap(),
            thread: Some(thread),
        }
    }

    /// 받은 데이터그램(출발지, 내용)을 `wait`까지 기다린다. 없으면 `None`.
    pub fn recv_timeout(&self, wait: Duration) -> Option<(SocketAddr, Vec<u8>)> {
        self.packets.recv_timeout(wait).ok()
    }
}

impl Drop for UdpRx {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Ok(local) = self.socket.local_addr() {
            let wake = SocketAddr::new(Ipv4Addr::LOCALHOST.into(), local.port());
            let _ = self.socket.send_to(&[], wake);
        }
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}
