#!/usr/bin/env python3
"""Quality gate and build the Up/ deployment bundle.

Usage:
    python scripts/copy-to-up.py

The quality gate always runs before any file is copied, so a failing lint or
test can never produce a fresh Up/ bundle.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UP_DIR = ROOT / "Up"
DIST_DIR = ROOT / "dist"

# Runtime files copied into the deploy bundle (tests and tooling stay local).
INCLUDE_FILES = [
    "main.js",
    "preload.js",
    "package.json",
    "package-lock.json",
    "README.md",
    "LICENSE",
]
INCLUDE_DIRS = ["src", "build", "docs"]
EXCLUDE_NAMES = {"__pycache__", ".DS_Store", "Thumbs.db"}
EXCLUDE_SUFFIXES = {".pyc", ".pyo", ".log"}


def package_version() -> str:
    """The version the installers in dist/ are built for."""
    try:
        manifest = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise RuntimeError(f"无法读取 package.json: {exc}") from exc
    version = str(manifest.get("version") or "").strip()
    if not version:
        raise RuntimeError("package.json 缺少 version")
    return version


def installer_names() -> list[str]:
    """Built installers that must live in the deploy bundle next to the sources.

    The names carry the version, so they are derived from package.json instead
    of being hard coded: a version bump would otherwise silently drop the
    installers from the bundle.
    """
    version = package_version()
    return [
        f"Booming-AI-PPT-{version}-Portable.exe",
        f"Booming-AI-PPT-{version}-Setup.exe",
    ]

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


def build_installers() -> None:
    npm = resolve_binary("npm")
    if not npm:
        raise RuntimeError("未找到 npm，无法构建安装包")
    run_step("build:ppt", [npm, "run", "build:ppt"])


def should_skip(path: Path) -> bool:
    return path.name in EXCLUDE_NAMES or path.suffix.lower() in EXCLUDE_SUFFIXES


def newest_source_mtime() -> float:
    """Latest mtime across everything that ends up inside the installers."""
    candidates = [ROOT / "main.js", ROOT / "preload.js", ROOT / "package.json"]
    for rel_dir in INCLUDE_DIRS:
        candidates.extend(p for p in (ROOT / rel_dir).rglob("*") if p.is_file())
    times = [p.stat().st_mtime for p in candidates if p.exists()]
    return max(times) if times else 0.0


def copy_installers() -> tuple[int, list[str]]:
    """Copy the built installers from dist/ into the deploy bundle.

    The bundle is wiped on every sync, so without this step the installers
    would silently disappear from Up/. When the sources are newer than the
    installers, the bundle is reported as stale instead of shipping an old
    build.
    """
    copied = 0
    warnings: list[str] = []
    source_mtime = newest_source_mtime()
    for name in installer_names():
        src = DIST_DIR / name
        if not src.is_file():
            warnings.append(f"dist/{name} 不存在，Up/ 未包含该安装包")
            continue
        if src.stat().st_mtime < source_mtime:
            warnings.append(
                f"dist/{name} 比源码旧，Up/ 里的安装包不含最新改动（请先执行 npm run build:ppt）"
            )
        try:
            shutil.copy2(src, UP_DIR / name)
        except OSError as exc:
            warnings.append(f"复制 dist/{name} 失败（文件被占用）: {exc}")
            continue
        copied += 1
    return copied, warnings


def reset_up_dir() -> None:
    """Wipe the bundle so stale files never survive a sync.

    A running Portable exe (or an antivirus scan) can lock one of the files,
    which must not fail the whole sync: in that case the folder is kept and
    the copy step simply overwrites the files in place.
    """
    if not UP_DIR.exists():
        UP_DIR.mkdir(parents=True)
        return
    try:
        shutil.rmtree(UP_DIR)
    except OSError as exc:
        print(f"[warn] 无法清空 Up/（文件被占用），改为就地覆盖: {exc}")
        return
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
            try:
                shutil.copy2(src, dest)
            except OSError as exc:
                print(f"[warn] 复制失败 {rel}: {exc}")
                continue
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
    # --build 先重建安装包，再同步，保证 Up/ 里的 exe 含最新改动。
    build = "--build" in sys.argv[1:]
    try:
        if build:
            build_installers()
        run_quality_gate()
        file_count = copy_runtime_files() + write_launchers()
        installer_count, warnings = copy_installers()
        file_count += installer_count
    except RuntimeError as exc:
        print(f"[error] {exc}", file=sys.stderr)
        return 1
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    print(f"[ok] Up/ 已更新: {UP_DIR}")
    print(f"[ok] 更新时间: {stamp}, 文件数: {file_count}（含安装包 {installer_count} 个）")
    for warning in warnings:
        print(f"[warn] {warning}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
