#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
python=services/local-runtime/.venv/bin/python
export PYTHONPATH="$PWD/services/local-runtime"
config="$HOME/.navia/navia-human-preview.json"

if [[ ! -x "$python" ]]; then
  echo "找不到本机伴侣 Python 环境，请检查项目目录及 WSL 发行版。" >&2
  exit 1
fi
if ! listeners=$(ss -H -ltn 'sport = :17861'); then
  echo "无法检查 17861 端口，未启动。" >&2
  exit 1
fi
if [[ -n "$listeners" ]]; then
  echo "17861 端口已占用，未停止任何进程。若已启动，请直接检查 Navia 连接。" >&2
  exit 1
fi
if [[ -L "$config" || -L "$HOME/.navia" ]]; then
  echo "配对路径是符号链接，已停止。" >&2
  exit 1
fi
if [[ ! -f "$config" || ${1:-} == --pair ]]; then
  echo "在 Chrome 打开 chrome://extensions/，开启开发者模式，复制 Navia 的扩展 ID。"
  echo "若尚未安装，请加载已解压的扩展程序："
  wslpath -w "$PWD/dist/navia-human-preview/chrome-mv3-unpacked"
  while true; do
    read -r -p "粘贴 32 位扩展 ID 后按回车（留空退出）：" id || exit 1
    id=${id%$'\r'}
    [[ -n "$id" ]] || exit 0
    [[ "$id" =~ ^[a-p]{32}$ ]] && break
    echo "ID 应为 32 个 a 到 p 的小写字母，请重新复制。"
  done
  umask 077
  "$python" -m navia_runtime.companion --config "$config" --install-extension-id "$id"
fi
echo "正在启动 Navia 本机伴侣，请保持此窗口打开。按 Ctrl+C 停止。"
echo "连接检查：http://127.0.0.1:17861/v1/health"
exec "$python" -m navia_runtime.companion --config "$config"
