/** Controller-only native supervision. Job membership is not a filesystem sandbox.
 * The supplied control directory must also be denied by the worker's OS profile. */
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { lstat, realpath, readFile, writeFile, unlink } from "node:fs/promises";
import { createServer, type Socket } from "node:net";
import path from "node:path";
import { PassThrough, type Readable, type Writable } from "node:stream";

const SCRIPT_SHA256 = "6180e656ebe5c6c25b68f23097175f61e361c8e0c60782eb7cf2e9447325858d";
export interface WindowsJobOptions {
  executable: string;
  executableSha256: string;
  args: readonly string[];
  cwd: string;
  environment: Readonly<Record<string, string>>;
  controlDirectory: string;
  workerReadableRoots: readonly string[];
  timeoutMs?: number | null;
  terminationTimeoutMs?: number;
  terminalMode?: "conpty-rpc" | "conpty-stdio";
}
export interface WindowsJobCompletion {
  confirmed: boolean;
  reason: string;
  activeProcesses?: 0;
  exitCode?: number;
}
export interface WindowsJobHandle {
  /** Private controller identity; never model-provided termination proof. */
  supervisorPid: number;
  /** Retained for explicit reconciliation if completion cannot prove zero active processes. */
  controlManifestPath: string;
  stdin: Writable;
  stdout: Readable;
  stderr: Readable;
  /** Private terminal stream. Never pipe it to RPC, the browser, or audit logs. */
  pty?: Readable;
  ptyCapture?: Promise<{ bytes:number; sha256:string; truncated:boolean }>;
  ready: Promise<{ pid: number }>;
  completion: Promise<WindowsJobCompletion>;
  terminate(): Promise<boolean>;
}
function hash(bytes: Buffer) { return createHash("sha256").update(bytes).digest("hex"); }
function bounded(value: unknown, limit: number): asserts value is string {
  if (typeof value !== "string" || value.includes("\0") || value.length > limit) throw new Error("invalid bounded process manifest");
}
async function canonical(input: string, directory: boolean, allowHardlinks = false) {
  bounded(input, 1024);
  if (!path.isAbsolute(input) || input.startsWith("\\\\") || input.slice(2).includes(":")) throw new Error("absolute local canonical path required");
  const resolved = path.resolve(input);
  let cursor = resolved;
  for (;;) {
    const stat = await lstat(cursor);
    if (stat.isSymbolicLink()) throw new Error("linked process path refused");
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  const actual = await realpath(resolved);
  if (actual.toLowerCase() !== resolved.toLowerCase()) throw new Error("noncanonical process path refused");
  const stat = await lstat(actual);
  if (directory ? !stat.isDirectory() : !stat.isFile() || (!allowHardlinks && stat.nlink !== 1)) throw new Error("invalid process path type or hard link");
  return actual;
}
function within(root: string, target: string) {
  const relative = path.relative(root.toLowerCase(), target.toLowerCase());
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}
/** Windows CRT argv encoding; the executable is separately bound via lpApplicationName. */
export function quoteWindowsArgument(value: string) {
  return '"' + value.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1') + '"';
}
export async function startWindowsJob(options: WindowsJobOptions): Promise<WindowsJobHandle> {
  if (process.platform !== "win32") throw new Error("native Windows Job Objects required");
  if (options.terminalMode!==undefined && !["conpty-rpc","conpty-stdio"].includes(options.terminalMode)) throw new Error("invalid pseudoconsole mode");
  if (!/^[a-f0-9]{64}$/.test(options.executableSha256)) throw new Error("invalid executable digest");
  if (!Array.isArray(options.args) || options.args.length > 128) throw new Error("argument bound exceeded");
  for (const arg of options.args) bounded(arg, 8192);
  const timeoutMs = options.timeoutMs === null ? 0 : options.timeoutMs ?? 30 * 60_000;
  const stopTimeoutMs = options.terminationTimeoutMs ?? 10_000;
  if (!(options.timeoutMs===null||Number.isSafeInteger(timeoutMs)&&timeoutMs>=1&&timeoutMs<=30*60_000)||!Number.isSafeInteger(stopTimeoutMs)||stopTimeoutMs<1||stopTimeoutMs>30*60_000) throw new Error("invalid supervision timeout");
  const executable = await canonical(options.executable, false);
  if (!executable.toLowerCase().endsWith(".exe")) throw new Error("native executable required");
  if (hash(await readFile(executable)) !== options.executableSha256) throw new Error("executable digest mismatch");
  const cwd = await canonical(options.cwd, true);
  const controlDirectory = await canonical(options.controlDirectory, true);
  if (!Array.isArray(options.workerReadableRoots) || options.workerReadableRoots.length < 1 || options.workerReadableRoots.length > 128) throw new Error("explicit worker-readable roots required");
  for (const root of options.workerReadableRoots) {
    if (within(await canonical(root, true), controlDirectory)) throw new Error("control directory is worker-readable");
  }
  const entries = Object.entries(options.environment);
  if (entries.length > 64) throw new Error("environment bound exceeded");
  const seen = new Set<string>();
  for (const [key, value] of entries) {
    bounded(key, 128); bounded(value, 8192);
    if (!key || key.includes("=") || seen.has(key.toLowerCase())) throw new Error("invalid environment key");
    seen.add(key.toLowerCase());
  }
  const environment = entries.sort(([a], [b]) => a.toLowerCase().localeCompare(b.toLowerCase())).map(([key, value]) => `${key}=${value}`).join("\0") + "\0\0";
  const command = [executable, ...options.args].map(quoteWindowsArgument).join(" ");
  if (command.length > 24000 || environment.length > 24000) throw new Error("process manifest exceeds native bounds");
  // Hub and its probe scripts run from the checkout root. Next turns module URLs
  // for static assets into web paths, which cannot be passed to PowerShell.
  const scriptPath = await canonical(path.resolve("scripts", "hogwarts-process-job.ps1"), false);
  const script = await readFile(scriptPath);
  if (hash(script) !== SCRIPT_SHA256) throw new Error("supervisor script digest mismatch");
  const systemRoot = await canonical(process.env.SystemRoot ?? "C:\\Windows", true);
  const powershell = await canonical(path.join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"), false, true);
  const token = randomBytes(32).toString("hex");
  const pipe = `hogwarts-job-${randomBytes(24).toString("hex")}`;
  const manifestPath = path.join(controlDirectory, `${randomBytes(24).toString("hex")}.json`);
  const manifest = JSON.stringify({ executable, digest: options.executableSha256, command, cwd, environment, pipe, token, timeoutMs, stopTimeoutMs,terminalMode:options.terminalMode??"pipe" });
  if (Buffer.byteLength(manifest) > 128 * 1024) throw new Error("process manifest bound exceeded");
  await writeFile(manifestPath, manifest, { flag: "wx", mode: 0o600 });
  let channel: Socket | undefined;
  let finished = false;
  let requested = false;
  let proof: WindowsJobCompletion | undefined;
  const pty = options.terminalMode ? new PassThrough() : undefined;
  const ptyHash = createHash("sha256");
  let ptyBytes = 0, ptyTruncated = false;
  let resolvePty!: (facts:{bytes:number;sha256:string;truncated:boolean})=>void;
  const ptyCapture = pty ? new Promise<{bytes:number;sha256:string;truncated:boolean}>(resolve=>{resolvePty=resolve;}) : undefined;
  let resolveReady!: (value: { pid: number }) => void;
  let rejectReady!: (error: Error) => void;
  const ready = new Promise<{ pid: number }>((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  // Observe internally as callers may await completion instead of ready after launch failure.
  void ready.catch(() => {});
  let resolveCompletion!: (value: WindowsJobCompletion) => void;
  const completion = new Promise<WindowsJobCompletion>(resolve => { resolveCompletion = resolve; });
  const server = createServer(socket => {
    if (channel) { socket.destroy(); return; }
    let authenticated = false;
    let nativeReady = false;
    let buffer = "";
    socket.setEncoding("utf8");
    socket.on("error", () => {});
    socket.on("data", chunk => {
      const discard = () => { if (channel === socket) proof = undefined; socket.destroy(); };
      buffer += chunk;
      for (;;) {
        const newline = buffer.indexOf("\n");
        if (newline < 0) { if (buffer.length>4096) discard(); break; }
        if (newline>4096) { discard(); return; }
        const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
        let event: Record<string, unknown>;
        try { event = JSON.parse(line); } catch { discard(); return; }
        if (!event || typeof event !== "object" || Array.isArray(event)) { discard(); return; }
        if (!authenticated) {
          if (channel || event.type !== "hello" || event.token !== token) { socket.destroy(); return; }
          authenticated = true; channel = socket;
          if (requested) socket.write("terminate\n");
          continue;
        }
        if (channel !== socket) { socket.destroy(); return; }
        if (event.type === "ready" && !nativeReady && event.conpty===!!pty && Number.isSafeInteger(event.pid) && (event.pid as number) > 0) { nativeReady = true; resolveReady({ pid: event.pid as number }); }
        else if (event.type==="pty" && pty && !proof && !ptyTruncated && typeof event.bytes==="string" &&
          /^[A-Za-z0-9+/]+={0,2}$/.test(event.bytes)) {
          const bytes=Buffer.from(event.bytes,"base64");
          if(bytes.length>2048||ptyBytes+bytes.length>65536||bytes.toString("base64")!==event.bytes) { discard(); return; }
          ptyBytes+=bytes.length;ptyHash.update(bytes);pty.write(bytes);
        }
        else if (event.type==="pty-limit" && pty && !proof && ptyBytes===65536 && !ptyTruncated) {
          ptyTruncated=true;pty.emit("capture-limit");
        }
        else if (event.type === "complete" && nativeReady && !proof && event.activeProcesses === 0 && Number.isSafeInteger(event.exitCode) && ["exit", "cancel", "timeout", "controller-disconnected"].includes(event.reason as string)) proof = { confirmed: true, reason: event.reason as string, activeProcesses: 0, exitCode: event.exitCode as number };
        else if (event.type === "failed") { proof = undefined; rejectReady(new Error("native job supervisor failed")); discard(); return; }
        else { discard(); return; }
      }
    });
  });
  try {
    await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(`\\\\.\\pipe\\${pipe}`, resolve); });
  } catch (error) {
    server.close();
    await unlink(manifestPath).catch(() => {});
    throw error;
  }
  // Execute the exact hash-checked bytes instead of reopening an alterable script path.
  const encoded = Buffer.from(`& {\n${script.toString("utf8")}\n} '${manifestPath.replaceAll("'", "''")}'`, "utf16le").toString("base64");
  const wrapper = spawn(powershell, ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], {
    cwd: controlDirectory, windowsHide: true, stdio: ["pipe", "pipe", "pipe"],
    env: { NODE_ENV: "production", SystemRoot: systemRoot, WINDIR: systemRoot, TEMP: controlDirectory, TMP: controlDirectory, PATH: path.join(systemRoot, "System32") },
  });
  const watchdog = timeoutMs>0 ? setTimeout(() => { wrapper.kill(); }, timeoutMs + stopTimeoutMs + 30_000) : undefined;
  const startupWatchdog = setTimeout(() => { requested = true; channel?.write("terminate\n"); wrapper.kill(); }, 25_000);
  void ready.then(() => clearTimeout(startupWatchdog), () => {});
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(watchdog); clearTimeout(startupWatchdog);
    rejectReady(new Error("native supervisor closed before ready"));
    channel?.destroy(); server.close();
    if (proof?.confirmed) void unlink(manifestPath).catch(() => {});
    if(pty){pty.end();resolvePty({bytes:ptyBytes,sha256:ptyHash.digest("hex"),truncated:ptyTruncated});}
    resolveCompletion(proof ?? { confirmed: false, reason: "supervisor-lost-or-unconfirmed" });
  }
  wrapper.once("error", finish);
  wrapper.once("close", finish);
  return {
    supervisorPid: wrapper.pid!, controlManifestPath: manifestPath, stdin: wrapper.stdin, stdout: wrapper.stdout, stderr: wrapper.stderr, ready, completion,pty,ptyCapture,
    async terminate() {
      if (!finished) { requested = true; channel?.write("terminate\n"); }
      return (await completion).confirmed;
    },
  };
}

