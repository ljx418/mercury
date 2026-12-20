using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

namespace Navia
{
    internal static class Bootstrap
    {
        internal const string ExtensionId = "jmjganemebepphmnhidpgfkflgbpeapf";
        internal const string Origin = "chrome-extension://" + ExtensionId + "/";
        internal static readonly string Folder = AppDomain.CurrentDomain.BaseDirectory;
        internal static readonly string Root = Path.GetFullPath(Path.Combine(Folder, @"..\.."));
        internal static readonly string PipeName = "Navia.Launch." + WindowsIdentity.GetCurrent().User.Value;
        internal static readonly string Extension = Path.Combine(Folder, "chrome-mv3-unpacked");

        internal static Icon Icon(string state)
        {
            string file = state == "ready" ? "ready" : state == "busy" ? "busy" : "navia";
            using (var stream = typeof(Bootstrap).Assembly.GetManifestResourceStream(file + ".ico"))
            using (var icon = new Icon(stream, 32, 32))
                return (Icon)icon.Clone();
        }

        internal static string Reply(string state, string id)
        {
            bool live = state == "ready" || state == "busy";
            if (!Regex.IsMatch(state ?? "", @"\A(ready|busy|offline|starting|wsl_missing|pairing_required|port_conflict|failed)\z")
                || (live && !Regex.IsMatch(id ?? "", @"\Aruntime_[0-9a-f]{32}\z")))
                return Reply("failed", null);
            return "{\"state\":\"" + state + "\",\"runtimeInstanceId\":" + (live ? "\"" + id + "\"" : "null") + "}";
        }

        // Native Messaging is one bounded frame per invocation. Only two verbs
        // exist; neither the extension nor the web page supplies executable paths.
        internal static string ReadAction(Stream input)
        {
            var reader = new BinaryReader(input);
            uint size = reader.ReadUInt32();
            if (size == 0 || size > 256) throw new InvalidDataException();
            byte[] data = reader.ReadBytes((int)size);
            if (data.Length != size) throw new EndOfStreamException();
            string json = new UTF8Encoding(false, true).GetString(data);
            Match m = Regex.Match(json, "\\A\\s*\\{\\s*\"action\"\\s*:\\s*\"(getStatus|ensureRunning)\"\\s*\\}\\s*\\z");
            if (!m.Success) throw new InvalidDataException();
            return m.Groups[1].Value;
        }

        internal static bool ValidOrigin(string[] args)
        {
            return (args.Length == 1 || (args.Length == 2 &&
                Regex.IsMatch(args[1], @"\A--parent-window=[0-9]{1,20}\z"))) && args[0] == Origin;
        }

        internal static string Query(string action, int timeout)
        {
            using (var client = new NamedPipeClientStream(".", PipeName, PipeDirection.InOut,
                       PipeOptions.Asynchronous, TokenImpersonationLevel.Identification))
            {
                try { client.Connect(timeout); }
                catch (TimeoutException) { return null; }
                var data = Encoding.ASCII.GetBytes(action + "\n");
                client.Write(data, 0, data.Length);
                using (var reader = new StreamReader(client, Encoding.ASCII, false, 256, true))
                {
                    var line = reader.ReadLineAsync();
                    if (!line.Wait(2500) || line.Result == null || line.Result.Length > 180)
                        throw new IOException();
                    string response = line.Result;
                    var match = Regex.Match(response, "runtime_[0-9a-f]{32}");
                    foreach (var state in new[] {"starting","ready","busy","offline","wsl_missing","pairing_required","port_conflict","failed"})
                        if (response == Reply(state, match.Value)) return response;
                    throw new InvalidDataException();
                }
            }
        }

        internal static string Handle(string action)
        {
            string response = Query(action, 200);
            if (response != null) return response;
            if (action == "getStatus") return Reply("offline", null);
            using (var gate = new Mutex(false, @"Local\" + PipeName + ".launch"))
            {
                try { if (!gate.WaitOne(0)) return Reply("starting", null); }
                catch (AbandonedMutexException) { }
                try
                {
                    response = Query(action, 100);
                    if (response != null) return response;
                    // Ask the desktop shell to own the tray process. Never inherit
                    // Chrome's stdin, stdout, or the lifetime of its message port.
                    dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
                    shell.ShellExecute(Application.ExecutablePath, "--tray", Folder, "open", 0);
                    return Query("getStatus", 3500) ?? Reply("failed", null);
                }
                finally { gate.ReleaseMutex(); }
            }
        }

        [STAThread]
        internal static int Main(string[] args)
        {
            if (ValidOrigin(args))
            {
                string response;
                try { response = Handle(ReadAction(Console.OpenStandardInput())); }
                catch { response = Reply("failed", null); }
                var bytes = Encoding.UTF8.GetBytes(response);
                using (var writer = new BinaryWriter(Console.OpenStandardOutput()))
                {
                    writer.Write(bytes.Length);
                    writer.Write(bytes);
                }
                return 0;
            }
            if (args.Length > 1 || (args.Length == 1 && args[0] != "--tray" && args[0] != "--settings"))
                return 2;
            Application.EnableVisualStyles();
            try
            {
                if (args.Length == 1 && args[0] == "--tray") Manager.Run();
                else Settings();
                return 0;
            }
            catch
            {
                MessageBox.Show("无法打开本机伴侣。请检查安装目录和当前用户权限。", "Navia");
                return 1;
            }
        }

        internal static void Settings() { Setup.Show(); }
    }
}
