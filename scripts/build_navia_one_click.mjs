// Run from WSL on the Windows checkout. No install, registration or service start.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "dist");
const target = join(dist, "navia-one-click");
const native = join(root, "apps/windows-companion");
const csc = "/mnt/c/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe";
const win = path => execFileSync("wslpath", ["-w", path], {encoding:"utf8"}).trim();
mkdirSync(dist, {recursive:true});
if (existsSync(target)) throw Error("请先退出托盘并将现有 navia-one-click 目录移至备份位置。");
const stage = mkdtempSync(join(dist,".ux003-"));
try {
  const sources = ["Bootstrap.cs","Setup.cs","Manager.cs"];
  const args = ["/nologo","/codepage:65001","/optimize+","/r:System.Windows.Forms.dll",
    "/r:System.Drawing.dll","/r:System.Web.Extensions.dll","/r:Microsoft.CSharp.dll",
    ...["navia","busy","ready"].map(n=>"/resource:brand\\"+n+".ico,"+n+".ico")];
  function compile(name, extra) {
    execFileSync(csc,[...args,"/out:"+win(join(stage,name)),...extra,...sources],{cwd:native,stdio:"inherit"});
  }
  compile("Checks.exe",["/target:exe","/main:Navia.Checks","Checks.cs"]);
  execFileSync(join(stage,"Checks.exe"),[],{cwd:stage,stdio:"inherit"});
  rmSync(join(stage,"Checks.exe"));
  compile("Navia.exe",["/target:winexe","/win32icon:brand\\navia.ico"]);
  const extension = join(stage,"chrome-mv3-unpacked");
  execFileSync(process.execPath,["--input-type=module","-e",
    'import {build} from "wxt";await build({outDir:process.env.NAVIA_OUT,outDirTemplate:".",browser:"chrome",manifestVersion:3})'],
    {cwd:join(root,"apps/chrome-extension"),stdio:"inherit",
     env:{...process.env,NAVIA_OUT:extension,NAVIA_MANAGED_BUILD:"1",NAVIA_E2E_BRIDGE:"0"}});
  const manifest = JSON.parse(readFileSync(join(extension,"manifest.json"),"utf8"));
  const id = createHash("sha256").update(Buffer.from(manifest.key,"base64")).digest("hex")
    .slice(0,32).replace(/./g,c=>String.fromCharCode(97+parseInt(c,16)));
  if(id!=="jmjganemebepphmnhidpgfkflgbpeapf" || !manifest.permissions.includes("nativeMessaging"))
    throw Error("扩展配对校验失败");
  for(const size of [16,20,24,32,48,64,128,256]){
    const path=manifest.icons[size];
    if(path!==manifest.action.default_icon[size] || !existsSync(join(extension,path))) throw Error("图标缺失");
  }
  copyFileSync(join(native,"guide.html"),join(stage,"使用说明.html"));
  renameSync(stage,target);
  console.log(target,id);
} finally {
  rmSync(stage,{recursive:true,force:true});
}
