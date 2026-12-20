using System;
using System.IO;
using System.Text;

namespace Navia
{
    internal static class Checks
    {
        static void Require(bool condition)
        {
            if (!condition) throw new InvalidDataException();
        }

        static string Parse(string text, int extra)
        {
            var data = Encoding.UTF8.GetBytes(text);
            using (var input = new MemoryStream())
            {
                var writer = new BinaryWriter(input);
                writer.Write(data.Length + extra);
                writer.Write(data);
                input.Position = 0;
                try { return Bootstrap.ReadAction(input); }
                catch (IOException) { return null; }
                catch (InvalidDataException) { return null; }
            }
        }

        internal static void Main()
        {
            Require(Bootstrap.ValidOrigin(new[]{Bootstrap.Origin,"--parent-window=0"}));
            Require(!Bootstrap.ValidOrigin(new[]{Bootstrap.Origin+"x"}));
            Require(!Bootstrap.ValidOrigin(new[]{Bootstrap.Origin,"--tray"}));
            foreach (var action in new[]{"ensureRunning","getStatus"})
                Require(Parse("{\"action\":\""+action+"\"}",0)==action);
            foreach (var bad in new[]{"{}","{\"action\":\"stop\"}","{\"action\":\"getStatus\",\"path\":\"x\"}",
                "{\"action\":\"ensureRunning\",\"action\":\"getStatus\"}",new string(' ',257)})
                Require(Parse(bad,0)==null);
            Require(Parse("{\"action\":\"getStatus\"}",1)==null);
            Require(Bootstrap.Reply("ready",null)==Bootstrap.Reply("failed",null));
            Require(Manager.TerminalState("pairing_required",false)=="pairing_required");
            Require(Manager.TerminalState("port_conflict",false)=="port_conflict");
            Require(Manager.TerminalState("ready",false)=="failed");
            Require(Manager.TerminalState("stopping",true)=="offline");
            Require(Setup.HostJson("Navia.exe").Contains(Bootstrap.Origin));
            foreach (var state in new[]{"offline","busy","ready"})
                using (var icon = Bootstrap.Icon(state)) Require(icon.Width == 32);
            Console.WriteLine("Native framing, origin, reply, manifest and icons OK");
        }
    }
}
