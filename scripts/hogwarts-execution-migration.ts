import {previewExecutionMigration,applyExecutionMigration} from '../src/hogwarts/execution-migration.ts';
import {executionDirectory} from '../src/hogwarts/execution-lease.ts';
// Deliberately no directory override on the operator CLI. Synthetic tests call the utility directly.
try{
 const args=process.argv.slice(2),directory=executionDirectory();
 if(!args.length)console.log(JSON.stringify(previewExecutionMigration(directory)));
 else if(args.length===2&&args[0]==='--apply'&&/^[a-f0-9]{64}$/.test(args[1]))console.log(JSON.stringify(applyExecutionMigration({directory,reviewedDigest:args[1]})));
 else throw Error('Usage: preview with no arguments; apply only with --apply <exact reviewed digest>.');
}catch(error){console.error(error instanceof Error?error.message:'Migration refused.');process.exitCode=1;}
