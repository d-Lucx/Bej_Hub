import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
const execute = promisify(execFile);
export type SecretaryScope='snapshot'|'planning'|'reminders'|'outlook';
export async function secretaryCredential(scope:SecretaryScope='snapshot'):Promise<string> {
  const root=resolve(process.env.BEJ_SECRETARY_ROOT || resolve(process.cwd(),'..','Bej-Secretary'));
  const python=resolve(root,'.bej-local','venv','Scripts','python.exe');
  try {
    const {stdout}=await execute(python,['-B',resolve(root,'bej-companion','hub_pair.py'),'read-credential','--scope',scope],{timeout:2000,maxBuffer:1024,windowsHide:true});
    const value=stdout.trim();
    if (!/^[\w-]{43}$/.test(value)) throw new Error();
    return value;
  } catch { throw new Error(`Pair the Secretary ${scope} bridge locally.`); }
}
