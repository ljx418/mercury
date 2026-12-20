using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace Navia
{
    // Portable, current-user registration. The bundle stays beside the existing
    // WSL project and is never copied to an elevated or shared system location.
    internal static class Setup
    {
        const string Host = "com.navia.companion";
        const string Key = @"Software\Google\Chrome\NativeMessagingHosts\" + Host;
        static readonly string Manifest = Path.Combine(Bootstrap.Folder, Host + ".json");
        static readonly string Shortcut = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Navia 伴侣.lnk");

        internal static string HostJson(string executable)
        {
            return new JavaScriptSerializer().Serialize(new {
                name = Host, description = "Navia Companion", path = executable,
                type = "stdio", allowed_origins = new[] { Bootstrap.Origin }
            });
        }

        static string Registration()
        {
            using (var k = Registry.CurrentUser.OpenSubKey(Key))
                return k == null ? null : (k.GetValue("") as string ?? "");
        }

        static bool Same(string value, string expected)
        {
            return string.Equals(value, expected, StringComparison.OrdinalIgnoreCase);
        }

        static void CheckBundle()
        {
            var manifest = new JavaScriptSerializer().DeserializeObject(
                File.ReadAllText(Path.Combine(Bootstrap.Extension, "manifest.json"))) as System.Collections.Generic.Dictionary<string, object>;
            using (var sha = SHA256.Create())
            {
                var bytes = sha.ComputeHash(Convert.FromBase64String((string)manifest["key"]));
                var id = new StringBuilder();
                for (int i = 0; i < 16; i++) id.Append((char)('a' + (bytes[i] >> 4))).Append((char)('a' + (bytes[i] & 15)));
                if (id.ToString() != Bootstrap.ExtensionId) throw new InvalidDataException();
            }
            if (!File.Exists(Path.Combine(Bootstrap.Root, @"scripts\pair_managed_companion.py")))
                throw new InvalidDataException();
        }

        static void Link(bool install)
        {
            dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic link = shell.CreateShortcut(Shortcut);
            if (File.Exists(Shortcut) && !Same((string)link.TargetPath, Application.ExecutablePath)) return;
            if (!install) { File.Delete(Shortcut); return; }
            link.TargetPath = Application.ExecutablePath;
            link.Arguments = "--settings";
            link.WorkingDirectory = Bootstrap.Folder;
            link.IconLocation = Application.ExecutablePath + ",0";
            link.Save();
        }

        static string Install()
        {
            try
            {
                CheckBundle();
                var old = Registration();
                if (old != null && !Same(old, Manifest)) return "已有其他安装位置，请从原位置解除关联后再试。";
                var json = HostJson(Application.ExecutablePath);
                if (File.Exists(Manifest) && File.ReadAllText(Manifest) != json)
                    return "本机连接文件不匹配，请先检查原安装位置。";
                var start = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "wsl.exe"),
                    "-d Ubuntu-24.04 --cd \"" + Bootstrap.Root + "\" --exec /usr/bin/env PYTHONPATH=services/local-runtime " +
                    "services/local-runtime/.venv/bin/python -B scripts/pair_managed_companion.py")
                    { UseShellExecute = false, CreateNoWindow = true };
                using (var p = Process.Start(start))
                {
                    if (!p.WaitForExit(45000)) return "本机环境仍未就绪，稍后请重新检查。";
                    if (p.ExitCode != 0) return "无法完成配对。请检查 Ubuntu-24.04、运行环境和原有配对设置。";
                }
                if (!File.Exists(Manifest))
                {
                    using (var f = new FileStream(Manifest, FileMode.CreateNew, FileAccess.Write))
                    {
                        var data = new UTF8Encoding(false).GetBytes(json);
                        f.Write(data, 0, data.Length);
                    }
                }
                try
                {
                    using (var k = Registry.CurrentUser.CreateSubKey(Key))
                    {
                        var current = k.GetValue("");
                        if (current != null && !Same(current as string, Manifest)) return "检测到其他安装，请检查配对。";
                        k.SetValue("", Manifest, RegistryValueKind.String);
                    }
                    if (!Same(Registration(), Manifest)) throw new IOException();
                }
                catch
                {
                    if (old == null && Same(Registration(), Manifest)) RemoveRegistration();
                    throw;
                }
                try { Link(true); }
                catch { return "关联已完成。未创建桌面快捷方式，请保留此安装入口。"; }
                return "关联已完成。请在 Chrome 加载下方扩展目录，并固定 Navia。";
            }
            catch { return "安装未完成，请检查完整安装包、当前用户权限和本机环境。"; }
        }

        static void RemoveRegistration()
        {
            using (var k = Registry.CurrentUser.OpenSubKey(Key, true))
            {
                if (k == null || !Same(k.GetValue("") as string, Manifest)) return;
                k.DeleteValue("", false);
                if (k.SubKeyCount != 0 || k.ValueCount != 0) return;
            }
            Registry.CurrentUser.DeleteSubKey(Key, false);
        }

        static string Uninstall()
        {
            try
            {
                if (Bootstrap.Query("getStatus", 500) != null)
                    return "请先在托盘安全退出 Navia，再解除关联。";
                if (!Same(Registration(), Manifest)) return "当前目录没有已注册的连接组件。";
                Link(false);
                RemoveRegistration();
                if (File.Exists(Manifest) && File.ReadAllText(Manifest) == HostJson(Application.ExecutablePath))
                    File.Delete(Manifest);
                return "已解除关联。请在 Chrome 中移除扩展；本机数据、配对和模型均已保留。";
            }
            catch { return "无法确认已安全解除关联，请检查托盘状态和当前用户权限。"; }
        }

        internal static void Show()
        {
            using (var form = new Form { Text = "Navia · 本机伴侣", Icon = Bootstrap.Icon("ready"),
                Font = new Font("Microsoft YaHei UI", 10), ClientSize = new Size(570, 392),
                AutoScaleMode = AutoScaleMode.Dpi, StartPosition = FormStartPosition.CenterScreen,
                MaximizeBox = false, FormBorderStyle = FormBorderStyle.FixedDialog, BackColor = Color.White })
            {
                var title = new Label { Text = "Navia    本机伴侣", Font = new Font(form.Font.FontFamily, 18, FontStyle.Bold),
                    ForeColor = Color.FromArgb(6,99,86), Left = 26, Top = 22, Width = 510, Height = 42 };
                var info = new Label { Left = 28, Top = 76, Width = 520, Height = 78,
                    Text = "首次使用请先安装关联，再到 chrome://extensions 开启开发者模式，选择「加载已解压的扩展程序」。升级后只需重新加载。请停用旧扩展，新版不会复制旧扩展的偏好设置。" };
                var install = new Button { Text = "安装 / 修复关联", Left = 28, Top = 160, Width = 162, Height = 40,
                    BackColor = title.ForeColor, ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
                var open = new Button { Text = "打开扩展目录", Left = 201, Top = 160, Width = 150, Height = 40 };
                var remove = new Button { Text = "卸载关联", Left = 416, Top = 160, Width = 120, Height = 40 };
                var path = new TextBox { ReadOnly = true, Text = Bootstrap.Extension, Left = 28, Top = 220, Width = 508 };
                var status = new Label { Text = Same(Registration(), Manifest) ? "已注册。日常使用请点击 Chrome 工具栏上的 Navia。" : "仅安装到当前 Windows 账户，不修改系统启动项。",
                    Left = 28, Top = 266, Height = 60, Width = 508 };
                var start = new Button { Text = "启动托盘伴侣", Left = 28, Top = 328, Width = 160, Height = 38 };
                form.Controls.AddRange(new Control[] { title, info, install, open, remove, path, status, start });
                form.FormClosing += (s,e) => { if (!install.Enabled) e.Cancel = true; };
                open.Click += (s,e) => {
                    if (Directory.Exists(Bootstrap.Extension))
                        Process.Start(new ProcessStartInfo(Bootstrap.Extension) { UseShellExecute = true });
                    else status.Text = "未找到扩展目录，请重新构建。";
                };
                start.Click += (s,e) => {
                    if (Same(Registration(), Manifest)) Process.Start(Application.ExecutablePath, "--tray");
                    else status.Text = "请先安装关联。";
                };
                EventHandler change = async (s,e) => {
                    bool adding = s == install;
                    if (MessageBox.Show(form, adding ? "为当前用户关联此目录中的 Navia，配置本机配对并创建桌面快捷方式？"
                        : "解除当前用户的 Chrome 关联并移除快捷方式？不会删除数据。",
                        "Navia", MessageBoxButtons.OKCancel) != DialogResult.OK) return;
                    install.Enabled = remove.Enabled = start.Enabled = false;
                    status.Text = "正在检查本机环境…";
                    status.Text = await Task.Run(() => adding ? Install() : Uninstall());
                    install.Enabled = remove.Enabled = start.Enabled = true;
                };
                install.Click += change; remove.Click += change;
                form.ShowDialog();
            }
        }
    }
}
