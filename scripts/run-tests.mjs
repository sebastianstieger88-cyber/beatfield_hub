import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const files=readdirSync(new URL('../tests/',import.meta.url)).filter(name=>name.endsWith('.test.mjs')).map(name=>`tests/${name}`);
const result=spawnSync(process.execPath,['--test','--test-isolation=none',...files],{stdio:'inherit',cwd:new URL('../',import.meta.url)});
if(result.error)throw result.error;
process.exitCode=result.status??1;
