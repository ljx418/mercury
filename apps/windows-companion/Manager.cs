using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Navia
{
    /// <summary>
    /// 独立托盘后台管理器：同用户 SID 命名管道服务 + 受管 WSL 运行时子进程。
    /// 只负责“确保运行 / 报告状态”。启动本机伴侣不授权任何媒体、Provider 或付费能力。
    /// 状态只来自我们自己启动的子进程 stdout；托盘不读取任何私有数据或用户配置。
    /// </summary>
    internal static class Manager
    {
        // 一次连接只处理一行请求：读取长度与等待全部有界，超时即丢弃该连接。
        private const int RequestMaxBytes = 32;
        private const int RequestTimeoutMs = 1500;
        private const int ReplyTimeoutMs = 1500;
        private const int ConnectSliceMs = 200;
        private const int SpawnMinIntervalMs = 3000;
        private const int StopConfirmMs = 10000;
        private const int StateLineMaxLength = 96;
        private const int GraveyardLimit = 4;

        // 只接受契约内的 stdout 行；任何其他输出（含带 ID 的非 ready/busy）一律忽略。
        private static readonly Regex LiveLine = new Regex(
            @"\ANAVIA_STATE (ready|busy) (runtime_[0-9a-f]{32})\z", RegexOptions.CultureInvariant);
        private static readonly Regex PlainLine = new Regex(
            @"\ANAVIA_STATE (pairing_required|port_conflict|failed|starting|stopping)\z", RegexOptions.CultureInvariant);
        private static readonly Regex ExtensionIdPattern = new Regex(@"\A[a-p]{32}\z", RegexOptions.CultureInvariant);

        private static readonly object Gate = new object();
        private static readonly List<Process> Graveyard = new List<Process>();
        private static readonly Queue<string> Notes = new Queue<string>();

        private static string _state = "offline";
        private static string _instanceId;
        private static Process _child;
        private static int _generation;
        private static bool _spawnPending;
        private static bool _childExited;
        private static bool _stopRequested;
        private static bool _quitting;
        private static bool _pipeListening;
        private static DateTime _lastSpawnAttemptUtc = DateTime.MinValue;
        private static DateTime _lastStateUtc = DateTime.MinValue;
        private static readonly Stopwatch Startup = new Stopwatch();
        private static long? _readyAfterMs;
        private static int? _lastExitCode;

        /// <summary>由调用方在 STA 线程上调用；阻塞直到托盘退出。</summary>
        internal static void Run()
        {
            using (var single = new Mutex(false, @"Local\Navia.Companion.Tray." + CurrentSid()))
            {
                bool owned = false;
                try { owned = single.WaitOne(0); }
                catch (AbandonedMutexException) { owned = true; }
                if (!owned) return; // 已有托盘实例：防多开
                try
                {
                    var context = new TrayContext();
                    var pipe = new Thread(PipeLoop);
                    pipe.IsBackground = true;
                    pipe.Name = "Navia.Companion.Pipe";
                    pipe.Start();
                    Ensure(); // 默认自动 ensure 一次；之后只由显式请求触发
                    try { Application.Run(context); }
                    finally { context.Dispose(); DisposeGraveyard(); }
                }
                finally
                {
                    try { single.ReleaseMutex(); }
                    catch (ApplicationException) { }
                }
            }
        }

        private static string CurrentSid()
        {
            SecurityIdentifier user = WindowsIdentity.GetCurrent().User;
            return user == null ? "default" : user.Value;
        }

        internal static bool Quitting
        {
            get { lock (Gate) { return _quitting; } }
        }

        // ---------- 状态与回复 ----------

        private static string ReplyFor(string state, string id)
        {
            if (state == "ready" || state == "busy") return Bootstrap.Reply(state, id);
            if (state == "starting" || state == "offline" || state == "wsl_missing"
                || state == "pairing_required" || state == "port_conflict" || state == "failed")
                return Bootstrap.Reply(state, null);
            // stopping / 未知：不谎报运行中，也不暴露实例 ID。
            return Bootstrap.Reply("offline", null);
        }

        private static string ReplyNow()
        {
            string state;
            string id;
            lock (Gate) { state = _state; id = _instanceId; }
            return ReplyFor(state, id);
        }

        private static string Describe(string state)
        {
            switch (state)
            {
                case "ready": return "已就绪";
                case "busy": return "正忙";
                case "starting": return "正在启动";
                case "stopping": return "正在退出";
                case "wsl_missing": return "未检测到 WSL";
                case "pairing_required": return "需要配对";
                case "port_conflict": return "端口被占用";
                case "failed": return "启动失败";
                case "offline": return "未启动";
                default: return "未知";
            }
        }

        private static string TaskText(string state)
        {
            switch (state)
            {
                case "ready": return "空闲";
                case "busy": return "处理中";
                case "starting":
                case "stopping": return "等待中";
                default: return "无（未运行）";
            }
        }

        internal static string StatusSnapshot()
        {
            lock (Gate) { return _state; }
        }

        internal static void Notify(string text)
        {
            lock (Gate) { if (Notes.Count < 4) Notes.Enqueue(text); }
        }

        internal static string TakeNote()
        {
            lock (Gate) { return Notes.Count == 0 ? null : Notes.Dequeue(); }
        }

        internal static string Diagnostics()
        {
            string state;
            bool running;
            bool listening;
            int? exit;
            double age = -1;
            long? startup;
            lock (Gate)
            {
                state = _state;
                running = _child != null;
                listening = _pipeListening;
                exit = _lastExitCode;
                startup = _readyAfterMs;
                if (_lastStateUtc != DateTime.MinValue) age = (DateTime.UtcNow - _lastStateUtc).TotalSeconds;
            }
            var text = new StringBuilder();
            text.AppendLine("当前状态：" + Describe(state));
            text.AppendLine("运行时进程：" + (running ? "运行中" : "未运行"));
            text.AppendLine("WSL 环境：" + (WslAvailable() ? "可用" : "未检测到"));
            text.AppendLine("本机通道：" + (listening ? "监听中" : "未监听"));
            text.AppendLine("本次启动至服务就绪（含 WSL）：" + (startup.HasValue ? startup.Value + " 毫秒" : "尚无记录"));
            text.AppendLine("最近状态更新：" + (age < 0 ? "无" : ((int)age) + " 秒前"));
            text.AppendLine("最近退出码：" + (exit.HasValue ? exit.Value.ToString() : "无"));
            return text.ToString();
        }

        // ---------- 启动 / 退出 ----------

        private static bool WslAvailable()
        {
            try { return File.Exists(WslPath()); }
            catch { return false; }
        }

        private static string WslPath()
        {
            // 固定系统目录下的 wsl.exe；不搜索 PATH，不经过 shell。
            return Path.Combine(Environment.SystemDirectory, "wsl.exe");
        }

        private static string BuildArguments(string root, string extensionId)
        {
            return "-d Ubuntu-24.04 --cd \"" + root + "\" --exec /usr/bin/env PYTHONPATH=services/local-runtime "
                + "services/local-runtime/.venv/bin/python -B -m navia_runtime.companion --managed "
                + "--expected-extension-id " + extensionId;
        }

        /// <summary>ensureRunning：没有子进程时才启动一次；已有实例、正在退出或刚启动过都拒绝重复开。</summary>
        internal static string Ensure()
        {
            TryBeginSpawn();
            return ReplyNow();
        }

        private static bool TryBeginSpawn()
        {
            int generation;
            lock (Gate)
            {
                if (_quitting || _stopRequested || _child != null || _spawnPending) return false;
                DateTime now = DateTime.UtcNow;
                if (now - _lastSpawnAttemptUtc < TimeSpan.FromMilliseconds(SpawnMinIntervalMs)) return false;
                _lastSpawnAttemptUtc = now;
                Startup.Restart();
                _readyAfterMs = null;
                _spawnPending = true;
                _childExited = false;
                _state = "starting";
                _instanceId = null;
                _lastStateUtc = now;
                generation = ++_generation;
            }
            ThreadPool.QueueUserWorkItem(delegate { Launch(generation); });
            return true;
        }

        private static void Launch(int generation)
        {
            string root = Bootstrap.Root;
            string extensionId = Bootstrap.ExtensionId;
            string failure = null;
            if (string.IsNullOrEmpty(root) || !Path.IsPathRooted(root)
                || root.IndexOf('"') >= 0 || root.IndexOf('\r') >= 0 || root.IndexOf('\n') >= 0)
                failure = "failed";
            else if (string.IsNullOrEmpty(extensionId) || !ExtensionIdPattern.IsMatch(extensionId))
                failure = "failed";
            else if (!WslAvailable())
                failure = "wsl_missing";
            if (failure != null) { FailSpawn(generation, failure); return; }

            var info = new ProcessStartInfo();
            info.FileName = WslPath();
            info.Arguments = BuildArguments(root, extensionId);
            info.UseShellExecute = false;
            info.CreateNoWindow = true;
            info.WindowStyle = ProcessWindowStyle.Hidden;
            info.RedirectStandardInput = true;
            info.RedirectStandardOutput = true;
            info.RedirectStandardError = true;
            info.StandardOutputEncoding = new UTF8Encoding(false);
            info.StandardErrorEncoding = new UTF8Encoding(false);
            info.WorkingDirectory = Environment.SystemDirectory;
            info.ErrorDialog = false;

            var process = new Process();
            process.StartInfo = info;
            process.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e) { OnOutputLine(generation, e.Data); };
            process.ErrorDataReceived += delegate(object sender, DataReceivedEventArgs e) { /* 只排空，不保存内容 */ };
            try
            {
                process.Start();
            }
            catch (Win32Exception) { process.Dispose(); FailSpawn(generation, "failed"); return; }
            catch (InvalidOperationException) { process.Dispose(); FailSpawn(generation, "failed"); return; }

            lock (Gate)
            {
                if (generation != _generation || _childExited || _quitting)
                {
                    Graveyard.Add(process);
                }
                else
                {
                    _child = process;
                    _spawnPending = false;
                    _state = "starting";
                    _instanceId = null;
                    _lastStateUtc = DateTime.UtcNow;
                }
            }
            try { process.BeginOutputReadLine(); process.BeginErrorReadLine(); }
            catch (InvalidOperationException) { }
            // The parameterless wait also drains async stdout. An Exited event
            // can race the final refusal line or even the assignment of _child.
            process.WaitForExit();
            OnChildExited(generation, process);
            TrimGraveyard();
        }

        private static void FailSpawn(int generation, string state)
        {
            lock (Gate)
            {
                if (generation != _generation) return;
                _spawnPending = false;
                _childExited = true;
                _state = state;
                _instanceId = null;
                _lastStateUtc = DateTime.UtcNow;
            }
            if (state == "wsl_missing") Notify("未检测到 WSL 运行环境，本机伴侣无法启动。");
        }

        private static void OnOutputLine(int generation, string line)
        {
            if (line == null) return;
            if (line.Length > StateLineMaxLength) return;
            string text = line.TrimEnd('\r');
            Match live = LiveLine.Match(text);
            Match plain = live.Success ? null : PlainLine.Match(text);
            if (!live.Success && (plain == null || !plain.Success)) return;
            lock (Gate)
            {
                if (generation != _generation || _childExited || _child == null) return;
                if (live.Success)
                {
                    if (!_readyAfterMs.HasValue)
                    {
                        Startup.Stop();
                        _readyAfterMs = Startup.ElapsedMilliseconds;
                    }
                    _state = live.Groups[1].Value;
                    _instanceId = live.Groups[2].Value;
                }
                else
                {
                    _state = plain.Groups[1].Value;
                    _instanceId = null;
                }
                _lastStateUtc = DateTime.UtcNow;
            }
        }

        internal static string TerminalState(string reported, bool requested)
        {
            if (requested) return "offline";
            if (reported == "pairing_required" || reported == "port_conflict") return reported;
            return "failed";
        }

        private static void OnChildExited(int generation, Process process)
        {
            int code;
            try { code = process.ExitCode; }
            catch (InvalidOperationException) { code = -1; }
            bool unexpected;
            lock (Gate)
            {
                if (generation != _generation) return;
                unexpected = !_stopRequested;
                if (_stopRequested) _quitting = true;
                if (_child == process) _child = null;
                _spawnPending = false;
                _childExited = true;
                _stopRequested = false;
                _state = TerminalState(_state, !unexpected);
                _instanceId = null;
                _lastExitCode = code;
                _lastStateUtc = DateTime.UtcNow;
                Graveyard.Add(process);
            }
            TrimGraveyard();
            if (unexpected) Notify("本机伴侣已退出，未自动重启。可在托盘菜单选择重新连接。");
        }

        private static void TrimGraveyard()
        {
            while (true)
            {
                Process old;
                lock (Gate)
                {
                    if (Graveyard.Count <= GraveyardLimit) return;
                    old = Graveyard[0];
                    Graveyard.RemoveAt(0);
                }
                try { old.Dispose(); }
                catch (InvalidOperationException) { }
            }
        }

        private static void DisposeGraveyard()
        {
            List<Process> all;
            lock (Gate) { all = new List<Process>(Graveyard); Graveyard.Clear(); }
            foreach (Process process in all)
            {
                try { process.Dispose(); }
                catch (InvalidOperationException) { }
            }
        }

        /// <summary>托盘“重连”：显式用户动作，允许在没有子进程时再启动一次。</summary>
        internal static void Reconnect()
        {
            Notify(TryBeginSpawn() ? "已发起重新连接。" : "本机伴侣已在运行或正在退出，未重复启动。");
        }

        /// <summary>安全退出：只向我们自己启动的子进程 stdin 写 stop；busy 或未知状态不强停。</summary>
        internal static void SafeExit()
        {
            Process child;
            string state;
            lock (Gate)
            {
                if (_quitting || _stopRequested) return;
                child = _child;
                state = _state;
                if (child == null && !_spawnPending)
                {
                    _quitting = true;
                    return;
                }
                if (child != null && state == "ready") _stopRequested = true;
            }
            bool stoppable = child != null && state == "ready";
            if (!stoppable)
            {
                Notify("当前状态未知或正在处理任务，未停止本机伴侣，托盘保持运行。");
                return;
            }
            if (!TryWriteStop(child))
            {
                lock (Gate) { if (_child == child) _stopRequested = false; }
                Notify("未能通知本机伴侣退出，托盘保持运行。");
                return;
            }
            bool exited;
            try { exited = child.WaitForExit(StopConfirmMs); }
            catch (InvalidOperationException) { exited = false; }
            if (!exited)
            {
                Notify("正在等待本机伴侣安全退出，完成后托盘会自动关闭。");
                return;
            }
            lock (Gate) { _quitting = true; }
        }

        private static bool TryWriteStop(Process child)
        {
            try
            {
                StreamWriter input = child.StandardInput;
                if (input == null) return false;
                input.Write("stop\n");
                input.Flush();
                return true;
            }
            catch (IOException) { return false; }
            catch (ObjectDisposedException) { return false; }
            catch (InvalidOperationException) { return false; }
        }

        // ---------- 命名管道服务 ----------

        private static NamedPipeServerStream CreateServer()
        {
            SecurityIdentifier self = WindowsIdentity.GetCurrent().User;
            if (self == null) throw new InvalidOperationException();
            var security = new PipeSecurity();
            // 只授权当前用户 SID；其他账户没有允许项，直接被拒绝。
            security.AddAccessRule(new PipeAccessRule(self, PipeAccessRights.FullControl, AccessControlType.Allow));
            return new NamedPipeServerStream(Bootstrap.PipeName, PipeDirection.InOut, 1,
                PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 512, 512, security);
        }

        private static void PipeLoop()
        {
            while (true)
            {
                lock (Gate) { if (_quitting) { _pipeListening = false; return; } }
                NamedPipeServerStream server = null;
                try
                {
                    server = CreateServer();
                    lock (Gate) { _pipeListening = true; }
                    Task connect = server.WaitForConnectionAsync();
                    Observe(connect);
                    while (!connect.Wait(ConnectSliceMs))
                    {
                        lock (Gate) { if (_quitting) break; }
                    }
                    if (!connect.IsCompleted || connect.IsFaulted) continue;
                    string action = ReadRequestLine(server);
                    string reply;
                    if (action == "getStatus") reply = ReplyNow();
                    else if (action == "ensureRunning") reply = Ensure();
                    else reply = Bootstrap.Reply("failed", null);
                    WriteReply(server, reply);
                }
                catch (Exception)
                {
                    // 单次连接失败：丢弃并重建，不影响托盘；退避避免空转。
                    lock (Gate) { _pipeListening = false; }
                    Thread.Sleep(500);
                }
                finally
                {
                    if (server != null)
                    {
                        try { server.Dispose(); }
                        catch (IOException) { }
                        catch (ObjectDisposedException) { }
                    }
                }
                Thread.Sleep(5);
            }
        }

        private static string ReadRequestLine(NamedPipeServerStream server)
        {
            var buffer = new byte[RequestMaxBytes];
            int count = 0;
            var watch = Stopwatch.StartNew();
            while (true)
            {
                if (count == RequestMaxBytes) return null; // 超长：拒绝
                int remaining = RequestTimeoutMs - (int)watch.ElapsedMilliseconds;
                if (remaining <= 0) return null; // 超时：丢弃连接
                Task<int> read = server.ReadAsync(buffer, count, 1);
                Observe(read);
                if (!read.Wait(remaining)) return null;
                int size = read.Result;
                if (size <= 0) return null;
                byte value = buffer[count];
                count++;
                if (value == (byte)'\n') break;
                if (value == 0 || value > 0x7F) return null; // 仅 ASCII
            }
            string text = Encoding.ASCII.GetString(buffer, 0, count - 1);
            if (text.Length > 0 && text[text.Length - 1] == '\r') text = text.Substring(0, text.Length - 1);
            return (text == "ensureRunning" || text == "getStatus") ? text : null;
        }

        private static void WriteReply(NamedPipeServerStream server, string reply)
        {
            if (reply == null) return;
            byte[] data = Encoding.ASCII.GetBytes(reply + "\n");
            Task write = server.WriteAsync(data, 0, data.Length);
            Observe(write);
            if (!write.Wait(ReplyTimeoutMs)) return;
            server.Flush();
        }

        private static void Observe(Task task)
        {
            task.ContinueWith(delegate(Task faulted) { ObserveFault(faulted); },
                TaskContinuationOptions.OnlyOnFaulted);
        }

        private static void ObserveFault(Task task)
        {
            if (task.Exception == null) return; // 读取即标记为已观察，避免未观察异常
        }

        // ---------- 托盘 ----------

        private sealed class TrayContext : ApplicationContext
        {
            private readonly NotifyIcon _tray;
            private readonly ContextMenuStrip _menu;
            private readonly ToolStripMenuItem _statusItem;
            private readonly ToolStripMenuItem _taskItem;
            private readonly System.Windows.Forms.Timer _timer;
            private Icon _icon;
            private string _shown;
            private bool _disposed;

            internal TrayContext()
            {
                _statusItem = new ToolStripMenuItem("状态：未启动");
                _statusItem.Enabled = false;
                _taskItem = new ToolStripMenuItem("任务：无（未运行）");
                _taskItem.Enabled = false;
                var reconnect = new ToolStripMenuItem("重新连接");
                reconnect.Click += delegate { Manager.Reconnect(); };
                var diagnose = new ToolStripMenuItem("诊断");
                diagnose.Click += delegate { ShowDiagnostics(); };
                var settings = new ToolStripMenuItem("设置");
                settings.Click += delegate { OpenSettings(); };
                var exit = new ToolStripMenuItem("安全退出");
                exit.Click += delegate { ThreadPool.QueueUserWorkItem(delegate { Manager.SafeExit(); }); };

                _menu = new ContextMenuStrip();
                _menu.Items.Add(_statusItem);
                _menu.Items.Add(_taskItem);
                _menu.Items.Add(new ToolStripSeparator());
                _menu.Items.Add(reconnect);
                _menu.Items.Add(diagnose);
                _menu.Items.Add(settings);
                _menu.Items.Add(new ToolStripSeparator());
                _menu.Items.Add(exit);

                _tray = new NotifyIcon();
                _tray.Text = "Navia 本机伴侣";
                _tray.ContextMenuStrip = _menu;
                _tray.Visible = true;
                ApplyIcon(Manager.StatusSnapshot());

                _timer = new System.Windows.Forms.Timer();
                _timer.Interval = 500;
                _timer.Tick += delegate { OnTick(); };
                _timer.Start();
            }

            private void OnTick()
            {
                if (Manager.Quitting)
                {
                    _timer.Stop();
                    ExitThread();
                    return;
                }
                string state = Manager.StatusSnapshot();
                if (state != _shown)
                {
                    _statusItem.Text = "状态：" + Describe(state);
                    _taskItem.Text = "任务：" + TaskText(state);
                    _tray.Text = "Navia 本机伴侣：" + Describe(state);
                    ApplyIcon(state);
                }
                string note = Manager.TakeNote();
                if (note != null)
                {
                    _tray.BalloonTipTitle = "Navia 本机伴侣";
                    _tray.BalloonTipText = note;
                    _tray.ShowBalloonTip(5000);
                }
            }

            private void ApplyIcon(string state)
            {
                Icon fresh = null;
                try { fresh = Bootstrap.Icon(state); }
                catch (Exception) { return; }
                Icon previous = _icon;
                _icon = fresh;
                _tray.Icon = fresh;
                _shown = state;
                if (previous != null) previous.Dispose();
            }

            private void ShowDiagnostics()
            {
                MessageBox.Show(Manager.Diagnostics(), "Navia 本机伴侣诊断", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }

            private void OpenSettings()
            {
                try { Bootstrap.Settings(); }
                catch (Exception) { MessageBox.Show("无法打开设置。", "Navia", MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }

            protected override void Dispose(bool disposing)
            {
                if (_disposed) { base.Dispose(disposing); return; }
                _disposed = true;
                if (disposing)
                {
                    _timer.Stop();
                    _timer.Dispose();
                    _tray.Visible = false;
                    _tray.Dispose();
                    _menu.Dispose();
                    if (_icon != null) { _icon.Dispose(); _icon = null; }
                }
                base.Dispose(disposing);
            }
        }
    }
}
