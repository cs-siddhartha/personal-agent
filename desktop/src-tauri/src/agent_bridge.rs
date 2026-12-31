use std::{env, path::PathBuf, process::Stdio, time::Duration};

use serde::Deserialize;
use tauri::{AppHandle, Manager};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, ChildStdout, Command},
    sync::Mutex,
    time::timeout,
};

#[cfg(windows)]
const PYTHON_PATH: &str = ".venv/Scripts/python.exe";
#[cfg(not(windows))]
const PYTHON_PATH: &str = ".venv/bin/python";

/// Serializes desktop turns and owns the worker that holds their conversation history.
#[derive(Default)]
pub struct AgentBridge(Mutex<Option<AgentProcess>>);

struct AgentProcess {
    _child: Child,
    requests: ChildStdin,
    replies: BufReader<ChildStdout>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
enum WorkerMessage {
    Ready,
    Reply { text: String },
    Error { message: String },
}

impl AgentBridge {
    /// Reuses a healthy worker and discards a broken pipe before the next send.
    async fn send(&self, text: String) -> Result<String, String> {
        let mut process = self.0.lock().await;
        let worker = match &mut *process {
            Some(worker) => worker,
            empty @ None => empty.insert(AgentProcess::start().await?),
        };
        match worker.send(text).await {
            Ok(message) => message.into_reply(),
            Err(error) => {
                *process = None;
                Err(error)
            }
        }
    }
}

impl WorkerMessage {
    /// Unwraps the reply or the recoverable error returned by the agent.
    fn into_reply(self) -> Result<String, String> {
        match self {
            Self::Reply { text } => Ok(text),
            Self::Error { message } => Err(message),
            Self::Ready => Err("The Python agent sent an unexpected reply.".into()),
        }
    }
}

impl AgentProcess {
    /// Starts the repository's Python interpreter and waits for its startup message.
    async fn start() -> Result<Self, String> {
        let mut worker = Self::spawn()?;
        worker.wait_until_ready().await?;
        Ok(worker)
    }

    /// Reports setup errors before the app writes any messages to the agent.
    async fn wait_until_ready(&mut self) -> Result<(), String> {
        let ready = timeout(Duration::from_secs(10), self.read_message())
            .await
            .map_err(|_| "The Python agent did not start in time.")??;
        match ready {
            WorkerMessage::Ready => Ok(()),
            WorkerMessage::Error { message } => Err(message),
            WorkerMessage::Reply { .. } => {
                Err("The Python agent sent an unexpected startup message.".into())
            }
        }
    }

    /// Opens private stdin and stdout pipes using the project's existing virtual environment.
    fn spawn() -> Result<Self, String> {
        let root = project_root()?;
        let mut child = Command::new(root.join(PYTHON_PATH))
            .current_dir(root)
            .args(["-u", "-m", "channels.desktop_worker"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .kill_on_drop(true)
            .spawn()
            .map_err(|error| format!("Could not start the Python agent. Run uv sync --locked in the project directory. ({error})"))?;
        let requests = child
            .stdin
            .take()
            .ok_or("Could not open the agent request pipe.")?;
        let replies = child
            .stdout
            .take()
            .ok_or("Could not open the agent reply pipe.")?;
        Ok(Self {
            _child: child,
            requests,
            replies: BufReader::new(replies),
        })
    }

    /// Exchanges a JSON line without leaving the composer pending indefinitely.
    async fn send(&mut self, text: String) -> Result<WorkerMessage, String> {
        let mut request = serde_json::to_vec(&text).map_err(|error| error.to_string())?;
        request.push(b'\n');
        timeout(Duration::from_secs(120), async {
            self.requests
                .write_all(&request)
                .await
                .map_err(|_| "The Python agent stopped receiving messages.")?;
            self.read_message().await
        })
        .await
        .map_err(|_| "The agent timed out. Sending again will start a new agent session.")?
    }

    /// Reads a single reply, treating EOF and invalid JSON as a lost connection.
    async fn read_message(&mut self) -> Result<WorkerMessage, String> {
        let mut line = String::new();
        let bytes = self
            .replies
            .read_line(&mut line)
            .await
            .map_err(|_| "Could not read the Python agent's reply.")?;
        if bytes == 0 {
            return Err(
                "The Python agent exited. Check the terminal for details, then try again.".into(),
            );
        }
        serde_json::from_str(&line).map_err(|_| "The Python agent sent an invalid reply.".into())
    }
}

/// Resolves the agent checkout independently of the desktop app's working directory.
fn project_root() -> Result<PathBuf, String> {
    env::var_os("PERSONAL_AGENT_ROOT")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.."))
        .canonicalize()
        .map_err(|_| "Set PERSONAL_AGENT_ROOT to the Personal Agent project directory.".into())
}

/// Sends a composer message to the local Python worker through Tauri IPC.
#[tauri::command]
pub async fn send_agent_message(app: AppHandle, text: String) -> Result<String, String> {
    if text.trim().is_empty() {
        return Err("Enter a message to send.".into());
    }
    app.state::<AgentBridge>().send(text).await
}
