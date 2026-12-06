param([string]$ManifestPath)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$taskManifest = Get-Content -LiteralPath $ManifestPath -Raw | ConvertFrom-Json
Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using Microsoft.Win32.SafeHandles;
public static class HogwartsJob {
 [StructLayout(LayoutKind.Sequential)] struct SI { public int cb; public IntPtr reserved,desktop,title; public int x,y,xs,ys,xc,yc,fill,flags; public short show,cb2; public IntPtr reserved2,input,output,error; }
 [StructLayout(LayoutKind.Sequential)] struct SIX { public SI si; public IntPtr attributes; }
 [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr process,thread; public uint pid,tid; }
 [StructLayout(LayoutKind.Sequential)] struct BASIC { public long processTime,jobTime; public uint flags; public UIntPtr min,max; public uint active; public UIntPtr affinity; public uint priority,scheduling; }
 [StructLayout(LayoutKind.Sequential)] struct IO { public ulong r,w,o,rb,wb,ob; }
 [StructLayout(LayoutKind.Sequential)] struct LIMIT { public BASIC basic; public IO io; public UIntPtr processMemory,jobMemory,peakProcess,peakJob; }
 [StructLayout(LayoutKind.Sequential)] struct ACCOUNT { public long user,kernel,periodUser,periodKernel; public uint faults,total,active,terminated; }
 [StructLayout(LayoutKind.Sequential)] struct COORD { public short x,y; }
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool CreatePipe(out IntPtr read,out IntPtr write,IntPtr sa,uint size);
 [DllImport("kernel32.dll")] static extern int CreatePseudoConsole(COORD size,IntPtr input,IntPtr output,uint flags,out IntPtr console);
 [DllImport("kernel32.dll")] static extern void ClosePseudoConsole(IntPtr console);
 [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr sa,string name);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,int cls,ref LIMIT info,uint len);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job,int cls,out ACCOUNT info,uint len,IntPtr ret);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateJobObject(IntPtr job,uint code);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process,out uint code);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint ms);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
 [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
 [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int id);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool DuplicateHandle(IntPtr source,IntPtr handle,IntPtr target,out IntPtr copy,uint access,bool inherit,uint options);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool InitializeProcThreadAttributeList(IntPtr list,int count,int flags,ref IntPtr size);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool UpdateProcThreadAttribute(IntPtr list,uint flags,IntPtr attribute,IntPtr value,IntPtr size,IntPtr previous,IntPtr returned);
 [DllImport("kernel32.dll")] static extern void DeleteProcThreadAttributeList(IntPtr list);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcessW(string app,StringBuilder command,IntPtr pa,IntPtr ta,bool inherit,uint flags,IntPtr env,string cwd,ref SIX startup,out PI info);
 static void Check(bool okay) { if(!okay) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()); }
 public static void Run(string executable,string digest,string command,string cwd,string env,string pipe,string token,int timeout,int stopTimeout,string terminalMode) {
  IntPtr job=IntPtr.Zero,envPtr=IntPtr.Zero,attrs=IntPtr.Zero,handles=IntPtr.Zero,console=IntPtr.Zero;
  IntPtr inputRead=IntPtr.Zero,inputWrite=IntPtr.Zero,outputRead=IntPtr.Zero,outputWrite=IntPtr.Zero;
  PI pi=new PI(); IntPtr[] copies=new IntPtr[3]; bool assigned=false,attrsReady=false;
  Task pump=null;
  bool pseudoconsole=terminalMode=="conpty-rpc"||terminalMode=="conpty-stdio";
  bool redirected=terminalMode!="conpty-stdio";
  using(var channel=new NamedPipeClientStream(".",pipe,PipeDirection.InOut,PipeOptions.Asynchronous)) {
   channel.Connect(15000);
   using(var reader=new StreamReader(channel,new UTF8Encoding(false),false,1024,true))
   using(var writer=new StreamWriter(channel,new UTF8Encoding(false),1024,true) { AutoFlush=true }) {
    writer.WriteLine("{\"type\":\"hello\",\"token\":\""+token+"\"}");
    try {
     // Keep a non-write/non-delete-sharing handle open from hashing through child completion.
     using(var pin=new FileStream(executable,FileMode.Open,FileAccess.Read,FileShare.Read)) {
      using(var hash=SHA256.Create()) { if(BitConverter.ToString(hash.ComputeHash(pin)).Replace("-","").ToLowerInvariant()!=digest) throw new Exception("executable digest changed"); }
      job=CreateJobObject(IntPtr.Zero,null); Check(job!=IntPtr.Zero);
      LIMIT limit=new LIMIT(); limit.basic.flags=0x2000; Check(SetInformationJobObject(job,9,ref limit,(uint)Marshal.SizeOf(typeof(LIMIT))));
      int attributeCount=(pseudoconsole?1:0)+(redirected?1:0);
      IntPtr size=IntPtr.Zero; InitializeProcThreadAttributeList(IntPtr.Zero,attributeCount,0,ref size); attrs=Marshal.AllocHGlobal(size);
      Check(InitializeProcThreadAttributeList(attrs,attributeCount,0,ref size)); attrsReady=true;
      SIX si=new SIX(); si.si.cb=Marshal.SizeOf(typeof(SIX)); si.attributes=attrs;
      if(redirected) {
       handles=Marshal.AllocHGlobal(IntPtr.Size*3);
       for(int i=0;i<3;i++) { Check(DuplicateHandle(GetCurrentProcess(),GetStdHandle(-10-i),GetCurrentProcess(),out copies[i],0,true,2)); Marshal.WriteIntPtr(handles,i*IntPtr.Size,copies[i]); }
       Check(UpdateProcThreadAttribute(attrs,0,new IntPtr(0x20002),handles,new IntPtr(IntPtr.Size*3),IntPtr.Zero,IntPtr.Zero));
       si.si.flags=0x100; si.si.input=copies[0]; si.si.output=copies[1]; si.si.error=copies[2];
      }
      if(pseudoconsole) {
       Check(CreatePipe(out inputRead,out inputWrite,IntPtr.Zero,0));
       Check(CreatePipe(out outputRead,out outputWrite,IntPtr.Zero,0));
       Marshal.ThrowExceptionForHR(CreatePseudoConsole(new COORD { x=120,y=32 },inputRead,outputWrite,0,out console));
       CloseHandle(inputRead); inputRead=IntPtr.Zero; CloseHandle(outputWrite); outputWrite=IntPtr.Zero;
       var output=new SafeFileHandle(outputRead,true); outputRead=IntPtr.Zero;
       // Drain on a different thread even after the private capture limit is reached.
       pump=Task.Run(() => {
        using(output)
        using(var stream=new FileStream(output,FileAccess.Read,2048,false)) {
         var buffer=new byte[2048]; int read,sent=0; bool overflow=false;
         while((read=stream.Read(buffer,0,buffer.Length))>0) {
          int keep=Math.Min(read,65536-sent);
          if(keep>0) {
           lock(writer) writer.WriteLine("{\"type\":\"pty\",\"bytes\":\""+Convert.ToBase64String(buffer,0,keep)+"\"}");
           sent+=keep;
          }
          if(keep<read&&!overflow) { lock(writer) writer.WriteLine("{\"type\":\"pty-limit\"}"); overflow=true; }
         }
        }
       });
       Check(UpdateProcThreadAttribute(attrs,0,new IntPtr(0x20016),console,new IntPtr(IntPtr.Size),IntPtr.Zero,IntPtr.Zero));
      }
      envPtr=Marshal.StringToHGlobalUni(env);
      uint flags=0x00000004|0x00000400|0x00080000|(pseudoconsole?0u:0x08000000u);
      Check(CreateProcessW(executable,new StringBuilder(command),IntPtr.Zero,IntPtr.Zero,redirected,flags,envPtr,cwd,ref si,out pi));
      // Never resume a process unless the kernel has assigned it to this no-breakaway job.
      Check(AssignProcessToJobObject(job,pi.process)); assigned=true;
      if(ResumeThread(pi.thread)==0xffffffff) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
      CloseHandle(pi.thread); pi.thread=IntPtr.Zero;
      lock(writer) writer.WriteLine("{\"type\":\"ready\",\"pid\":"+pi.pid+",\"conpty\":"+(pseudoconsole?"true":"false")+"}");
      var watch=Stopwatch.StartNew(); var incoming=reader.ReadLineAsync(); string reason="exit"; long stopping=-1;
      for(;;) {
       ACCOUNT account; Check(QueryInformationJobObject(job,1,out account,(uint)Marshal.SizeOf(typeof(ACCOUNT)),IntPtr.Zero));
       if(account.active==0) {
        uint exitCode; Check(GetExitCodeProcess(pi.process,out exitCode));
        if(console!=IntPtr.Zero) { ClosePseudoConsole(console); console=IntPtr.Zero; }
        if(pump!=null&&!pump.Wait(stopTimeout)) throw new Exception("pseudoconsole output did not close");
        lock(writer) writer.WriteLine("{\"type\":\"complete\",\"activeProcesses\":0,\"exitCode\":"+exitCode+",\"reason\":\""+reason+"\"}"); break;
       }
       if(stopping<0 && (incoming.IsCompleted || (timeout>0 && watch.ElapsedMilliseconds>=timeout))) {
        reason=timeout>0 && watch.ElapsedMilliseconds>=timeout ? "timeout" : "cancel";
        if(incoming.IsCompleted && incoming.Result!="terminate") reason="controller-disconnected";
        Check(TerminateJobObject(job,1)); stopping=watch.ElapsedMilliseconds;
       }
       if(stopping>=0 && watch.ElapsedMilliseconds-stopping>=stopTimeout) throw new Exception("native zero-active confirmation timed out");
       System.Threading.Thread.Sleep(20);
      }
     }
    } catch(Exception) { try { lock(writer) writer.WriteLine("{\"type\":\"failed\"}"); } catch {} throw; }
    finally {
     if(pi.process!=IntPtr.Zero) { if(!assigned) { TerminateProcess(pi.process,1); WaitForSingleObject(pi.process,5000); } CloseHandle(pi.process); }
     if(pi.thread!=IntPtr.Zero) CloseHandle(pi.thread);
     if(job!=IntPtr.Zero) CloseHandle(job);
     foreach(var h in copies) if(h!=IntPtr.Zero) CloseHandle(h);
     if(console!=IntPtr.Zero) ClosePseudoConsole(console);
     foreach(var h in new[]{inputRead,inputWrite,outputRead,outputWrite}) if(h!=IntPtr.Zero) CloseHandle(h);
     if(attrs!=IntPtr.Zero) { if(attrsReady) DeleteProcThreadAttributeList(attrs); Marshal.FreeHGlobal(attrs); }
     if(handles!=IntPtr.Zero) Marshal.FreeHGlobal(handles);
     if(envPtr!=IntPtr.Zero) Marshal.FreeHGlobal(envPtr);
    }
   }
  }
 }
}
"@
[HogwartsJob]::Run($taskManifest.executable, $taskManifest.digest, $taskManifest.command, $taskManifest.cwd, $taskManifest.environment, $taskManifest.pipe, $taskManifest.token, $taskManifest.timeoutMs, $taskManifest.stopTimeoutMs, $taskManifest.terminalMode)
