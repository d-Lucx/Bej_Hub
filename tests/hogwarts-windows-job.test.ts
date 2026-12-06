import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { quoteWindowsArgument, startWindowsJob } from "../src/hogwarts/windows-job.ts";

async function fixture(args: string[], extra = {}) {
  const controlDirectory = await mkdtemp(path.join(tmpdir(), "hogwarts-job-test-"));
  const executable = process.execPath;
  const executableSha256 = createHash("sha256").update(await readFile(executable)).digest("hex");
  let job;
  try { job = await startWindowsJob({ executable, executableSha256, args, cwd: path.dirname(executable), environment: { SystemRoot: process.env.SystemRoot! }, controlDirectory, workerReadableRoots: [path.dirname(executable)], timeoutMs: 8000, ...extra }); }
  catch (error) { await rm(controlDirectory, { recursive: true, force: true }); throw error; }
  return { job, cleanup: () => rm(controlDirectory, { recursive: true, force: true }) };
}

test("job rejects a changed pinned executable before creating a process", { skip: process.platform !== "win32" }, async () => {
  await assert.rejects(fixture(["-e", "process.exit(0)"], { executableSha256: "0".repeat(64) }), /digest/);
});

test("native job preserves child stdio and provides zero-active native completion", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const { job, cleanup } = await fixture(["-e", "process.stdin.once('data',d=>{process.stdout.write(d);process.stderr.write('child-error');});"]);
  try {
    let output = "", error = "";
    job.stdout.on("data", (data) => { output += data; });
    job.stderr.on("data", (data) => { error += data; });
    assert.ok((await job.ready).pid > 0);
    job.stdin.end("rpc-bytes\n");
    const completion = await job.completion;
    assert.equal(completion.confirmed, true);
    assert.equal(completion.activeProcesses, 0);
    assert.equal(output, "rpc-bytes\n");
    assert.equal(error, "child-error");
  } finally { await job.terminate(); await cleanup(); }
});

test("ConPTY keeps redirected control bytes out of the private terminal stream", { skip:process.platform!=="win32",timeout:30000 }, async()=>{
  const {job,cleanup}=await fixture(["-e","process.stdin.once('data',d=>process.stdout.write(d));"],{terminalMode:"conpty-rpc"});
  try{
    let rpc="",terminal="";
    job.stdout.on("data",bytes=>rpc+=bytes);
    job.pty!.on("data",bytes=>terminal+=bytes);
    job.stderr.resume();
    await job.ready;
    job.stdin.end('{"event":"fixture"}\n');
    assert.equal((await job.completion).activeProcesses,0);
    assert.equal(rpc,'{"event":"fixture"}\n');
    assert.doesNotMatch(terminal,/fixture/);
    assert.equal((await job.ptyCapture!).sha256,createHash("sha256").update(terminal).digest("hex"));
  }finally{await job.terminate();await cleanup();}
});

test("no-deadline ConPTY mode cancels descendants and confirms the native job is empty", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const script = "require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',detached:true});console.log('descendant');setInterval(()=>{},1000)";
  const { job, cleanup } = await fixture(["-e", script], {timeoutMs:null,terminalMode:"conpty-rpc"});
  try {
    job.pty?.resume();
    await job.ready;
    await new Promise<void>(resolve => job.stdout.once("data", () => resolve()));
    assert.equal(await job.terminate(), true);
    assert.equal((await job.completion).activeProcesses, 0);
  } finally { await job.terminate(); await cleanup(); }
});

test("a parent exit does not confirm termination while its descendant remains", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const { job, cleanup } = await fixture(["-e", "require('child_process').spawn(process.execPath,['-e','setTimeout(()=>{},1200)'],{stdio:'inherit',detached:true}).unref();process.exit(0)"]);
  try {
    await job.ready;
    const at = Date.now();
    assert.equal((await job.completion).confirmed, true);
    assert.ok(Date.now() - at >= 350);
  } finally { await job.terminate(); await cleanup(); }
});

test("hard timeout kills the full native job", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const { job, cleanup } = await fixture(["-e", "setInterval(()=>{},1000)"], { timeoutMs: 150 });
  try { await job.ready; const result = await job.completion; assert.equal(result.confirmed, true); assert.equal(result.reason, "timeout"); }
  finally { await job.terminate(); await cleanup(); }
});



test("unexpected supervisor death remains unconfirmed", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const { job, cleanup } = await fixture(["-e", "setInterval(()=>{},1000)"]);
  try {
    await job.ready;
    process.kill(job.supervisorPid);
    const result = await job.completion;
    assert.equal(result.confirmed, false);
    assert.equal(await job.terminate(), false);
    assert.ok((await readFile(job.controlManifestPath, "utf8")).includes(process.execPath.replaceAll("\\", "\\\\")));
  } finally { await job.terminate(); await cleanup(); }
});

test("native argument encoding round-trips quotes, empty arguments, spaces and trailing slashes", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const args = ["", "a b", 'quoted"value', "trailing\\", 'slashes\\\\"quote', "line\nfeed"];
  const { job, cleanup } = await fixture(["-e", "process.stdout.write(JSON.stringify(process.argv.slice(1)))", "--", ...args]);
  try {
    let output = ""; job.stdout.on("data", d => { output += d; }); job.stderr.resume();
    await job.ready;
    assert.equal((await job.completion).confirmed, true);
    assert.deepEqual(JSON.parse(output), args);
  } finally { await job.terminate(); await cleanup(); }
});

test("child stdout cannot forge native zero-active control evidence", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const { job, cleanup } = await fixture(["-e", 'console.log(JSON.stringify({type:"complete",activeProcesses:0,reason:"exit",exitCode:0}));setInterval(()=>{},1000)']);
  try {
    await job.ready;
    await new Promise<void>(resolve => job.stdout.once("data", () => resolve()));
    let completed = false; void job.completion.then(() => { completed = true; });
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(completed, false);
    assert.equal(await job.terminate(), true);
    assert.equal((await job.completion).reason, "cancel");
  } finally { await job.terminate(); await cleanup(); }
});

test("native assignment quota denial never resumes the suspended child", { skip: process.platform !== "win32", timeout: 30000 }, async () => {
  const { createServer } = await import("node:net");
  const { spawn } = await import("node:child_process");
  const { writeFile } = await import("node:fs/promises");
  const controlDirectory = await mkdtemp(path.join(tmpdir(), "hogwarts-denied-job-"));
  const executable = process.execPath;
  const pipe = `hogwarts-assignment-${Date.now()}-${process.pid}`;
  const events: string[] = [];
  const server = createServer(socket => { socket.setEncoding("utf8"); socket.on("data", data => events.push(String(data))); socket.on("error", () => {}); });
  await new Promise<void>(resolve => server.listen(`\\\\.\\pipe\\${pipe}`, resolve));
  const manifestPath = path.join(controlDirectory, "manifest.json");
  await writeFile(manifestPath, JSON.stringify({ executable, digest: createHash("sha256").update(await readFile(executable)).digest("hex"), command: [executable, "-e", "console.log('CHILD_MUST_NOT_RUN')"].map(quoteWindowsArgument).join(" "), cwd: path.dirname(executable), environment: `SystemRoot=${process.env.SystemRoot}\0\0`, pipe, token: "fixture", timeoutMs: 3000, stopTimeoutMs: 3000 }));
  // Test-only native fixture: fill a one-process job with another suspended child
  // immediately before the production AssignProcessToJobObject check. No runtime
  // test hooks or changes to the pinned production script are needed.
  let source = await readFile(new URL("../scripts/hogwarts-process-job.ps1", import.meta.url), "utf8");
  const target = "Check(AssignProcessToJobObject(job,pi.process)); assigned=true;";
  assert.ok(source.includes(target));
  source = source.replace("limit.basic.flags=0x2000;", "limit.basic.flags=0x2008; limit.basic.active=1;");
  source = source.replace(target, `PI occupied; Check(CreateProcessW(executable,new StringBuilder(command),IntPtr.Zero,IntPtr.Zero,true,0x00000004|0x00000400|0x00080000|0x08000000,envPtr,cwd,ref si,out occupied));
      try { Check(AssignProcessToJobObject(job,occupied.process)); } finally { CloseHandle(occupied.thread); CloseHandle(occupied.process); }
      writer.WriteLine("assignment-denial-probe");
      ${target}`);
  const fixtureScript = path.join(controlDirectory, "fixture.ps1");
  await writeFile(fixtureScript, source);
  const child = spawn(path.join(process.env.SystemRoot!, "System32/WindowsPowerShell/v1.0/powershell.exe"), ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", fixtureScript, "-ManifestPath", manifestPath], { windowsHide: true });
  let stdout = "", stderr = "";
  child.stdout.on("data", d => { stdout += d; }); child.stderr.on("data", d => { stderr += d; });
  try {
    const code = await new Promise<number | null>(resolve => child.once("close", resolve));
    assert.notEqual(code, 0, stderr);
    assert.equal(stdout, "");
    assert.match(events.join(""), /assignment-denial-probe/);
    assert.match(events.join(""), /"type":"failed"/);
    assert.doesNotMatch(events.join(""), /"type":"ready"/);
  } finally { child.kill(); server.close(); await rm(controlDirectory, { recursive: true, force: true }); }
});

