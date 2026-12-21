import { lstatSync, mkdirSync, readFileSync, readdirSync, unlinkSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const command = process.argv[2];
if (!['install', 'remove'].includes(command)) throw Error('用法：node install.mjs install | remove');
const home = resolve(process.env.DSH_HOME || join(homedir(), '.dsh'));
const skills = join(home, 'skills');
const target = join(skills, 'navia-watch');
const stat = p => lstatSync(p, {throwIfNoEntry: false});
for (const path of [home, skills]) {
  if (!stat(path) && command === 'install') mkdirSync(path, {mode: 0o700});
  if (stat(path) && !stat(path).isDirectory()) throw Error('安装目录不是普通目录');
}
const row = {id:'navia-watch', name:'@deepseek-ai/dsh-mcp-client', config:{
  transport:'stdio', serverName:'navia', command:process.execPath, args:[join(target,'server.mjs')],
  reconnect:{enabled:false}
}};
const files = new Map([['navia.patch.yml', Buffer.from(JSON.stringify([{insert:[row]}], null, 2) + '\n')]]);
for (const name of ['server.mjs','demo.json','SKILL.md']) {
  files.set(name, readFileSync(new URL(name === 'SKILL.md' ? 'navia-watch/SKILL.md' : name, import.meta.url)));
}
if (stat(target)) {
  if (!stat(target).isDirectory() || readdirSync(target).length !== files.size ||
      [...files].some(([name, bytes]) => {
        const file = join(target,name);
        return !stat(file)?.isFile() || !readFileSync(file).equals(bytes);
      })) throw Error('同名目录或文件有变动，拒绝覆盖或移除');
  if (command === 'remove') {
    for (const name of files.keys()) unlinkSync(join(target,name));
    rmdirSync(target);
  }
} else if (command === 'install') {
  mkdirSync(target,{mode:0o700});
  const created = [];
  try {
    for (const [name,bytes] of files) {
      const path = join(target,name);
      writeFileSync(path, bytes, {flag:'wx',mode:0o600});
      created.push(path);
    }
  } catch (error) {
    for (const path of created) unlinkSync(path);
    rmdirSync(target);
    throw error;
  }
}
console.log(command === 'install' ? 'Navia 演示已安装；使用独立 --patch 启动。' : 'Navia 演示已移除。');
