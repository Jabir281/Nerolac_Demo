import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const cache=path.join(root,'.cache');const temp=path.join(cache,'tmp');mkdirSync(temp,{recursive:true});
const env={...process.env,TEMP:temp,TMP:temp,TMPDIR:temp,npm_config_cache:path.join(cache,'npm'),PLAYWRIGHT_BROWSERS_PATH:path.join(cache,'browsers')};
const [task,...args]=process.argv.slice(2);
const exec=(file,argv=[])=>{const result=spawnSync(process.execPath,[path.join(root,'node_modules',file),...argv],{cwd:root,env,stdio:'inherit'});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status??1);};
if(task==='build'){exec('typescript/bin/tsc',['-b']);exec('vite/bin/vite.js',['build',...args]);}
else if(task==='test')exec('@playwright/test/cli.js',['test',...args]);
else if(task==='vite')exec('vite/bin/vite.js',args);
else throw new Error(`Unknown project command: ${task}`);
