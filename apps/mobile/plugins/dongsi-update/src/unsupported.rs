//! Android 밖(데스크톱 등): 모든 명령이 [`Error::Unsupported`]를 돌려준다. 데스크톱 앱은 tauri-plugin-updater를 쓴다.

use std::marker::PhantomData;
use std::path::{Path, PathBuf};

use serde_json::Value;
use tauri::ipc::Channel;

use crate::error::{Error, Result};
use crate::updater::Native;

pub(crate) struct Unsupported<R>(PhantomData<fn() -> R>);

impl<R> Default for Unsupported<R> {
    fn default() -> Self {
        Self(PhantomData)
    }
}

impl<R: 'static> Native for Unsupported<R> {
    async fn fetch(&self, _url: &str) -> Result<String> {
        Err(Error::Unsupported)
    }

    async fn download(
        &self,
        _url: &str,
        _file_name: &str,
        _progress: Option<Channel<Value>>,
    ) -> Result<PathBuf> {
        Err(Error::Unsupported)
    }

    async fn cancel_download(&self) -> Result<()> {
        Err(Error::Unsupported)
    }

    async fn can_install(&self) -> Result<bool> {
        Err(Error::Unsupported)
    }

    async fn open_install_settings(&self) -> Result<bool> {
        Err(Error::Unsupported)
    }

    async fn install(&self, _path: &Path) -> Result<()> {
        Err(Error::Unsupported)
    }

    async fn open_url(&self, _url: &str) -> Result<()> {
        Err(Error::Unsupported)
    }
}
