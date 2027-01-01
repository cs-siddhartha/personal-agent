import asyncio
import json
import logging
import os
import sys
from contextlib import redirect_stdout
from typing import TextIO

from dotenv import load_dotenv
from openai import AuthenticationError

# Register the tools supported by the desktop worker.
import tools.file_tools
import tools.memory_tool
import tools.web_tool  # noqa: F401
from agent import Agent
from gateway import Gateway

logger = logging.getLogger(__name__)


def write_message(output: TextIO, **message: str):
    print(json.dumps(message), file=output, flush=True)


async def reply_to_message(gateway: Gateway, text: str, output: TextIO):
    """Send one message through the desktop session and report recoverable errors."""
    try:
        reply = await gateway.handle_message("desktop", "desktop_user", text)
    except AuthenticationError:
        write_message(
            output,
            kind="error",
            message="Check OPENAI_API_KEY in .env and restart the desktop app.",
        )
    # Report failed turns without exposing provider details or stopping the worker.
    except Exception as error:  # noqa: BLE001
        logger.error("Desktop request failed (%s)", type(error).__name__)
        write_message(
            output,
            kind="error",
            message="The agent could not reply. Try sending your message again.",
        )
    else:
        write_message(output, kind="reply", text=reply)


async def serve(requests: TextIO, output: TextIO):
    """Keep one agent session alive while responding to the desktop app's pipe."""
    load_dotenv()
    if not os.environ.get("OPENAI_API_KEY"):
        write_message(
            output,
            kind="error",
            message="Set OPENAI_API_KEY in the project .env file, then send again.",
        )
        return

    gateway = Gateway(Agent())
    write_message(output, kind="ready")
    for line in requests:
        await reply_to_message(gateway, json.loads(line), output)


if __name__ == "__main__":
    # Keep diagnostics from the agent and its tools out of the reply pipe.
    replies = sys.stdout
    with redirect_stdout(sys.stderr):
        asyncio.run(serve(sys.stdin, replies))
