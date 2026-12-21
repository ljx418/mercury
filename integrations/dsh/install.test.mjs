import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

test('repeat install preserves user files; refuse conflicts and tampering', t => {
  const home = mkdtempSync(join(tmpdir(),'navia-ux005-'));
  t.after(()=>rmSync(home,{recursive:true}));
  const run = verb => spawnSync(process.execPath,[fileURLToPath(new URL('./install.mjs',import.meta.url)),verb],
    {env:{DSH_HOME:home}}).status;
  const dir = join(home,'skills','navia-watch');
  const user = join(home,'cordis.patch.yml');
  writeFileSync(user,'unchanged');
  assert.equal(run('install'),0);
  assert.equal(run('install'),0);
  assert.equal(run('remove'),0);
  assert.equal(existsSync(dir),false);
  mkdirSync(dir);
  assert.notEqual(run('install'),0);
  rmSync(dir,{recursive:true});
  assert.equal(run('install'),0);
  const skill = join(dir,'SKILL.md');
  writeFileSync(skill,'user');
  assert.notEqual(run('remove'),0);
  assert.equal(readFileSync(skill,'utf8'),'user');
  assert.equal(readFileSync(user,'utf8'),'unchanged');
});
