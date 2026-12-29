#!/usr/bin/env python3
"""Quality gate and build the Up/ deployment bundle.

Usage:
    python scripts/copy-to-up.py

The quality gate always runs before any file is copied, so a failing lint or
test can never produce a fresh Up/ bundle.
"""

from __future__ import annotations

import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UP_DIR = ROOT / "Up"

# Runtime files copied into the deploy bundle (tests and tooling stay local).
INCLUDE_FILES = [
    "main.js",
    "preload.js",
    "package.json",
    "package-lock.json",
    "README.md",
    "LICENSE",
]
INCLUDE_DIRS = ["src", "build"]
EXCLUDE_NAMES = {"__pycache__", ".DS_Store", "Thumbs.db"}
EXCLUDE_SUFFIXES = {".pyc", ".pyo", ".log"}

# Portable ("green") launchers generated into Up/: they reference Electron from
# Up/node_modules, the parent project's node_modules, or the global PATH, so the
# bundle runs directly without `npm install` or a build step inside Up/.
RUN_CMD = r"""@echo off
setlocal
set "APP_DIR=%~dp0"
set "ELECTRON_EXE="
set "ELECTRON_CMD="
if exist "%APP_DIR%node_modules\electron\dist\electron.exe" set "ELECTRON_EXE=%APP_DIR%node_modules\electron\dist\electron.exe"
if not defined ELECTRON_EXE if exist "%APP_DIR%..\node_modules\electron\dist\electron.exe" set "ELECTRON_EXE=%APP_DIR%..\node_modules\electron\dist\electron.exe"
if not defined ELECTRON_EXE if exist "%APP_DIR%node_modules\.bin\electron.cmd" set "ELECTRON_CMD=%APP_DIR%node_modules\.bin\electron.cmd"
if not defined ELECTRON_EXE if not defined ELECTRON_CMD if exist "%APP_DIR%..\node_modules\.bin\electron.cmd" set "ELECTRON_CMD=%APP_DIR%..\node_modules\.bin\electron.cmd"
if not defined ELECTRON_EXE if not defined ELECTRON_CMD for %%I in (electron.cmd) do set "ELECTRON_CMD=%%~$PATH:I"
if not defined ELECTRON_EXE if not defined ELECTRON_CMD (
  echo [ERROR] Electron not found. Run "npm install" in this folder or its parent project first.
  exit /b 1
)
if defined ELECTRON_EXE (
  start "" "%ELECTRON_EXE%" "%APP_DIR%." %*
  exit /b 0
)
call "%ELECTRON_CMD%" "%APP_DIR%." %*
"""

RUN_SH = """#!/usr/bin/env sh
# Booming AI PPT 生成器 green launcher: uses Electron from Up/node_modules,
# the parent project's node_modules, or the global PATH.
APP_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ -x "$APP_DIR/node_modules/electron/dist/electron" ]; then
  ELECTRON="$APP_DIR/node_modules/electron/dist/electron"
elif [ -x "$APP_DIR/../node_modules/electron/dist/electron" ]; then
  ELECTRON="$APP_DIR/../node_modules/electron/dist/electron"
elif [ -x "$APP_DIR/node_modules/.bin/electron" ]; then
  ELECTRON="$APP_DIR/node_modules/.bin/electron"
elif [ -x "$APP_DIR/../node_modules/.bin/electron" ]; then
  ELECTRON="$APP_DIR/../node_modules/.bin/electron"
elif command -v electron >/dev/null 2>&1; then
  ELECTRON=$(command -v electron)
else
  echo "[ERROR] Electron not found. Run npm install in this folder or its parent project first." >&2
  exit 1
fi
exec "$ELECTRON" "$APP_DIR" "$@"
"""


def run_step(label: str, command: list[str]) -> None:
    print(f"[gate] {label}: {' '.join(command)}")
    try:
        subprocess.run(command, cwd=ROOT, check=True)
    except FileNotFoundError as exc:
        raise RuntimeError(f"命令不可用: {command[0]}（请确认已安装并在 PATH 中）") from exc
    except subprocess.CalledProcessError as exc:
        raise RuntimeError(f"质量门禁失败: {label}（exit code {exc.returncode}）") from exc


def resolve_binary(name: str) -> str:
    return shutil.which(f"{name}.cmd") or shutil.which(name) or ""


def run_quality_gate() -> None:
    npm = resolve_binary("npm")
    if not npm:
        raise RuntimeError("未找到 npm，请先安装 Node.js 并加入 PATH")
    run_step("lint", [npm, "run", "lint"])
    run_step("test", [npm, "test"])

    tsconfig = ROOT / "tsconfig.build.json"
    if not tsconfig.exists():
        tsconfig = ROOT / "tsconfig.json"
    if tsconfig.exists():
        npx = resolve_binary("npx")
        if not npx:
            raise RuntimeError("存在 tsconfig 但未找到 npx，无法执行类型检查")
        run_step("typecheck", [npx, "tsc", "--noEmit", "-p", tsconfig.name])


def should_skip(path: Path) -> bool:
    return path.name in EXCLUDE_NAMES or path.suffix.lower() in EXCLUDE_SUFFIXES


def reset_up_dir() -> None:
    if UP_DIR.exists():
        try:
            shutil.rmtree(UP_DIR)
        except OSError as exc:
            raise RuntimeError(f"清理旧 Up/ 失败: {exc}") from exc
    UP_DIR.mkdir(parents=True)


def copy_runtime_files() -> int:
    reset_up_dir()
    copied = 0
    for rel in INCLUDE_FILES:
        src = ROOT / rel
        if not src.is_file():
            raise RuntimeError(f"缺少部署文件: {rel}")
        shutil.copy2(src, UP_DIR / rel)
        copied += 1

    for rel_dir in INCLUDE_DIRS:
        src_dir = ROOT / rel_dir
        if not src_dir.is_dir():
            raise RuntimeError(f"缺少部署目录: {rel_dir}")
        for src in src_dir.rglob("*"):
            if not src.is_file() or should_skip(src):
                continue
            dest = UP_DIR / src.relative_to(ROOT)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
            copied += 1
    return copied


def write_launchers() -> int:
    cmd_path = UP_DIR / "run.cmd"
    cmd_path.write_bytes(RUN_CMD.replace("\n", "\r\n").encode("utf-8"))

    sh_path = UP_DIR / "run.sh"
    sh_path.write_bytes(RUN_SH.encode("utf-8"))
    try:
        sh_path.chmod(0o755)
    except OSError as exc:
        raise RuntimeError(f"设置 run.sh 可执行权限失败: {exc}") from exc
    return 2


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    try:
        run_quality_gate()
        file_count = copy_runtime_files() + write_launchers()
    except RuntimeError as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 1
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    print(f"[ok] Up/ 已更新: {UP_DIR}")
    print(f"[ok] 更新时间: {stamp}, 文件数: {file_count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
