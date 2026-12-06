import {writeFile} from 'node:fs/promises';
import {applyPrivateOwnerStorage,planPrivateOwnerStorage} from '../src/hogwarts/owner-storage-setup.ts';
const args=process.argv.slice(2);
if(args.length===0||args.length===1&&args[0]==='plan'){
 const plan=await planPrivateOwnerStorage();await writeFile('data/diagnostics/hogwarts-owner-storage-plan.json',JSON.stringify(plan,null,2),'utf8');console.log(JSON.stringify(plan,null,2));
}else if(args.length===3&&args[0]==='apply'&&args[1]==='--reviewed-digest'&&/^[a-f0-9]{64}$/.test(args[2]))console.log(JSON.stringify(await applyPrivateOwnerStorage(args[2]),null,2));
else throw Error('Use plan, or apply --reviewed-digest <exact owner-approved SHA-256>.');
