import { lstatSync, mkdirSync, readFileSync, readdirSync, unlinkSync, rmdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { appendFileSync, truncateSync } from 'node:fs';
import { join, resolve } from 'node:path';

const command = process.argv[2];
if (!['install', 'remove', 'connect', 'disconnect'].includes(command)) throw Error('用法：node install.mjs install | connect | disconnect | remove');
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
// Keep the original profile bytes intact. Never re-serialize the user's YAML.
function profile(connect) {
  const dir = join(home, 'profiles', 'dsh-tui');
  const file = join(dir, 'cordis.patch.yml');
  if (!stat(file) && !connect) return;
  if (!stat(join(home,'profiles'))?.isDirectory() || !stat(dir)?.isDirectory()
    || !stat(file)?.isFile() || stat(file).nlink !== 1) throw Error('需要现有普通 dsh-tui 配置档');
  const block = Buffer.from('\n# Navia Watch S1 (managed)\n- insert: ' + JSON.stringify([row]) + '\n');
  const before = readFileSync(file);
  const attached = before.length >= block.length && before.subarray(-block.length).equals(block);
  if (attached === connect && attached) return;
  if (!attached) {
    const yaml = before.toString();
    if (/navia-watch|serverName:\s*['"]?navia\b/i.test(yaml)) throw Error('同名注册或配置已经变化，保留原状');
    if (!connect) return;
    if (!/^\s*- (id|insert):/m.test(yaml)) throw Error('不是可追加的 DSH 列表配置');
  }
  if (!readFileSync(file).equals(before)) throw Error('配置已变化');
  if (connect) appendFileSync(file,block);
  else truncateSync(file,before.length-block.length);
}
if (stat(target)) {
  if (!stat(target).isDirectory() || readdirSync(target).length !== files.size ||
      [...files].some(([name, bytes]) => {
        const file = join(target,name);
        return !stat(file)?.isFile() || !readFileSync(file).equals(bytes);
      })) throw Error('同名目录或文件有变动，拒绝覆盖或移除');
  if (command !== 'install') profile(command === 'connect');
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
} else if (command !== 'remove') throw Error('请先安装 Navia Skill');
console.log('Navia Watch:',command,'OK');
