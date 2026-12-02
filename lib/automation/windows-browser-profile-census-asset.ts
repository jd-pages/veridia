// Immutable .NET 4 read-only profile census. No runtime compilation, prewarm or process termination.
export const WINDOWS_BROWSER_PROFILE_CENSUS_SOURCE_SHA256 = "6f6e7b2aefe80e9ab4930cfbf6cf0936f14abb4f576f6e4fc72139efded6a40b";
export const WINDOWS_BROWSER_PROFILE_CENSUS_ASSEMBLY_SHA256 = "d043ece6bbee5dcb88e305e2d357029f5d749f1ac44c1cd0ebff50ce5891895f";
export const WINDOWS_BROWSER_PROFILE_CENSUS_SOURCE = String.raw`// Profile census: copied bounded SPI parsing from the already verified runtime observer.
using System;using System.IO;using System.Text;using System.Collections.Generic;using System.Diagnostics;using System.Globalization;using System.Runtime.InteropServices;
public static class VeridiaBrowserProfileCensus {
  const int SpiCapacity=8388608, SpiHeaderSize=256, SpiThreadSize=80, SpiMaxRows=32768, SpiMaxImageChars=260;
  const string SpiLayoutProfile="SPI_X64_PREFIX256_THREAD80_CREATE32_IMAGE56_PID80_PARENT88";
  [StructLayout(LayoutKind.Sequential)] struct Unicode { public ushort length, maximum; public IntPtr buffer; }
  [StructLayout(LayoutKind.Sequential)] struct SpiPrefix {
    public uint next, threads;
    public long spare1, spare2, spare3, creation, user, kernel;
    public Unicode image; public int priority; public IntPtr pid, parent;
    public uint handles, session; public UIntPtr pageDirectory, peakVirtual, virtualSize;
    public uint faults;
    public UIntPtr peakWorking, working, peakPaged, paged, peakNonPaged, nonPaged, pagefile, peakPagefile, privatePages;
    public long readOps, writeOps, otherOps, readBytes, writeBytes, otherBytes;
  }
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)] struct Version {
    public uint size, major, minor, build, platform;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=128)] public string servicePack;
  }
  [StructLayout(LayoutKind.Sequential)] struct SystemInfo {
    public ushort architecture, reserved; public uint pageSize; public IntPtr minimum, maximum; public UIntPtr mask;
    public uint processors, type, granularity; public ushort level, revision;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct BasicInformation {
    public int exitStatus;
    public IntPtr peb;
    public UIntPtr affinity;
    public int priority;
    public UIntPtr pid, parentPid;
  }
  [StructLayout(LayoutKind.Sequential)]
  struct FileTime { public uint low, high; public ulong Value { get { return ((ulong)high << 32) | low; } } }
  [StructLayout(LayoutKind.Sequential)]
  struct MemoryCounters {
    public uint size, faults;
    public UIntPtr peakWorkingSet, workingSet, peakPaged, paged, peakNonPaged, nonPaged, pagefile, peakPagefile;
  }
  sealed class Retained {
    public IntPtr handle;
    public uint pid;
    public ulong birth;
    public Dictionary<string,object> row;
  }
  sealed class ProviderBinding {
    public int selfPid, wrapperPid, selfParent, wrapperParent;
    public ulong selfBirth, wrapperBirth;
    public string selfName, wrapperName, selfCanonicalBirth, wrapperCanonicalBirth;
  }
  static ProviderBinding providerBinding;
  [UnmanagedFunctionPointer(CallingConvention.Winapi)]
  delegate int QueryBasic(IntPtr handle, int kind, out BasicInformation result, uint size, out uint returned);
  [UnmanagedFunctionPointer(CallingConvention.Winapi)] delegate int QuerySystem(int kind, IntPtr buffer, uint bytes, out uint returned);
  [UnmanagedFunctionPointer(CallingConvention.Winapi)] delegate int GetVersion(ref Version version);
  [UnmanagedFunctionPointer(CallingConvention.Winapi)] delegate void QueryPreciseUtc(out FileTime time);
  [DllImport("kernel32.dll")] static extern void GetNativeSystemInfo(out SystemInfo info);
  [DllImport("kernel32.dll", SetLastError=true)] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll", SetLastError=true)] static extern uint GetProcessId(IntPtr handle);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetProcessTimes(IntPtr handle, out FileTime creation, out FileTime exit, out FileTime kernel, out FileTime user);
  [DllImport("kernel32.dll", EntryPoint="QueryFullProcessImageNameW", SetLastError=true, CharSet=CharSet.Unicode)] static extern bool ImageName(IntPtr handle, uint flags, StringBuilder value, ref uint length);
  [DllImport("kernel32.dll", SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
  [DllImport("kernel32.dll", SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle, uint milliseconds);
  [DllImport("kernel32.dll", EntryPoint="GetModuleHandleW", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr GetModuleHandle(string name);
  [DllImport("kernel32.dll", EntryPoint="LoadLibraryW", CharSet=CharSet.Unicode, SetLastError=true)] static extern IntPtr LoadLibrary(string name);
  [DllImport("kernel32.dll", CharSet=CharSet.Ansi, ExactSpelling=true, SetLastError=true)] static extern IntPtr GetProcAddress(IntPtr module, string name);
  [DllImport("psapi.dll", SetLastError=true)] static extern bool GetProcessMemoryInfo(IntPtr handle, ref MemoryCounters counters, uint size);
  [DllImport("iphlpapi.dll", SetLastError=true)] static extern uint GetExtendedTcpTable(IntPtr table, ref uint bytes, bool ordered, uint family, int tableClass, uint reserved);
  static readonly QueryBasic queryBasic;
  static readonly QuerySystem querySystem;
  static readonly GetVersion getVersion;
  static readonly QueryPreciseUtc queryPreciseUtc;
  static readonly IntPtr ntdllModule;
  static VeridiaBrowserProfileCensus() {
    if (IntPtr.Size != 8 || Marshal.SizeOf(typeof(BasicInformation)) != 48 || Marshal.SizeOf(typeof(SpiPrefix)) != SpiHeaderSize ||
        Marshal.OffsetOf(typeof(SpiPrefix),"creation").ToInt32()!=32 || Marshal.OffsetOf(typeof(SpiPrefix),"image").ToInt32()!=56 ||
        Marshal.OffsetOf(typeof(SpiPrefix),"pid").ToInt32()!=80 || Marshal.OffsetOf(typeof(SpiPrefix),"parent").ToInt32()!=88 ||
        Marshal.OffsetOf(typeof(SpiPrefix),"working").ToInt32()!=144)
      throw new InvalidOperationException("NATIVE_LAYOUT_UNSUPPORTED");
    ntdllModule = GetModuleHandle("ntdll.dll");
    if (ntdllModule == IntPtr.Zero) ntdllModule = LoadLibrary("ntdll.dll");
    if (ntdllModule == IntPtr.Zero) throw new InvalidOperationException("NATIVE_NTDLL_UNAVAILABLE");
    IntPtr address = GetProcAddress(ntdllModule, "NtQueryInformationProcess");
    if (address == IntPtr.Zero) throw new InvalidOperationException("NATIVE_BASIC_EXPORT_UNAVAILABLE");
    queryBasic = (QueryBasic)Marshal.GetDelegateForFunctionPointer(address, typeof(QueryBasic));
    address=GetProcAddress(ntdllModule,"NtQuerySystemInformation");
    if(address==IntPtr.Zero) throw new InvalidOperationException("SPI_SYSTEM_EXPORT_UNAVAILABLE");
    querySystem=(QuerySystem)Marshal.GetDelegateForFunctionPointer(address,typeof(QuerySystem));
    address=GetProcAddress(ntdllModule,"RtlGetVersion");
    if(address==IntPtr.Zero) throw new InvalidOperationException("SPI_VERSION_EXPORT_UNAVAILABLE");
    getVersion=(GetVersion)Marshal.GetDelegateForFunctionPointer(address,typeof(GetVersion));
    // Resolve the precise Windows FILETIME API explicitly. Missing capability
    // is a hard failure, never a coarse-clock fallback or invented time slack.
    IntPtr kernel32Module=GetModuleHandle("kernel32.dll");
    address=kernel32Module==IntPtr.Zero ? IntPtr.Zero : GetProcAddress(kernel32Module,"GetSystemTimePreciseAsFileTime");
    if(address==IntPtr.Zero) throw new InvalidOperationException("SPI_PRECISE_UTC_EXPORT_UNAVAILABLE");
    queryPreciseUtc=(QueryPreciseUtc)Marshal.GetDelegateForFunctionPointer(address,typeof(QueryPreciseUtc));
  }
  static void Remaining(Stopwatch watch, int budgetMs) {
    if (watch.Elapsed.TotalMilliseconds >= budgetMs) throw new InvalidOperationException("NATIVE_QUERY_DEADLINE");
  }
  static ulong PreciseUtcBound() {
    FileTime time; queryPreciseUtc(out time);
    ulong value=time.Value;
    if(value==0 || value>Int64.MaxValue) throw new InvalidOperationException("SPI_PRECISE_UTC_BOUND_INVALID");
    try { DateTime.FromFileTimeUtc((long)value); }
    catch(ArgumentOutOfRangeException) { throw new InvalidOperationException("SPI_PRECISE_UTC_BOUND_INVALID"); }
    return value;
  }
  static uint SpiVersion() {
    SystemInfo info; GetNativeSystemInfo(out info);
    Version version=new Version(); version.size=(uint)Marshal.SizeOf(typeof(Version));
    if(info.architecture!=9 || getVersion(ref version)!=0 || version.major!=10 || version.minor!=0 ||
       (version.build!=26100 && version.build!=26200 && version.build!=26300)) throw new InvalidOperationException("SPI_UNAPPROVED_OS_ABI");
    // These are deliberately narrow candidate profiles, not a public ABI promise
    // or a claim that the cloud 26100 profile has already passed acceptance.
    return version.build;
  }
  static void ValidateSpiImage(string name) {
    if(String.IsNullOrWhiteSpace(name) || name.Length>SpiMaxImageChars || name.IndexOf('\0')>=0 ||
       name.IndexOf('/')>=0 || name.IndexOf('\\')>=0) throw new InvalidOperationException("SPI_IMAGE_NAME_INVALID");
    for(int index=0;index<name.Length;index++) {
      if(Char.IsHighSurrogate(name[index])) {
        if(index+1>=name.Length || !Char.IsLowSurrogate(name[index+1])) throw new InvalidOperationException("SPI_IMAGE_UTF16_INVALID");
        index++;
      } else if(Char.IsLowSurrogate(name[index])) throw new InvalidOperationException("SPI_IMAGE_UTF16_INVALID");
    }
  }
  static List<Dictionary<string,object>> ParseSpi(IntPtr buffer,uint returned,ulong utcBirthUpperBound,Stopwatch watch,int budgetMs) {
    if(returned<SpiHeaderSize || returned>SpiCapacity) throw new InvalidOperationException("SPI_RETURN_LENGTH_INVALID");
    long start=buffer.ToInt64(), end=checked(start+returned); int offset=0;
    List<Dictionary<string,object>> rows=new List<Dictionary<string,object>>(); HashSet<int> seen=new HashSet<int>();
    while(true) {
      Remaining(watch,budgetMs);
      if(offset<0 || offset>(long)returned-SpiHeaderSize || (offset&7)!=0) throw new InvalidOperationException("SPI_ENTRY_BOUNDS_INVALID");
      SpiPrefix entry=(SpiPrefix)Marshal.PtrToStructure(IntPtr.Add(buffer,offset),typeof(SpiPrefix));
      long span=entry.next==0 ? returned-offset : entry.next;
      if(span<SpiHeaderSize || span>returned-offset || (entry.next!=0 && (entry.next&7)!=0) ||
         entry.threads>(span-SpiHeaderSize)/SpiThreadSize) throw new InvalidOperationException("SPI_THREAD_OR_NEXT_BOUNDS_INVALID");
      if(rows.Count>=SpiMaxRows) throw new InvalidOperationException("SPI_INVENTORY_LIMIT_EXCEEDED");
      long pid=entry.pid.ToInt64(), parent=entry.parent.ToInt64();
      if(pid<0 || pid>Int32.MaxValue || parent<0 || parent>Int32.MaxValue || !seen.Add((int)pid))
        throw new InvalidOperationException("SPI_PID_INVALID_OR_DUPLICATE");
      string name=null;
      if(entry.image.length==0) {
        if(pid!=0 || parent!=0 || entry.image.maximum!=0 || entry.image.buffer!=IntPtr.Zero)
          throw new InvalidOperationException("SPI_IDLE_SENTINEL_INVALID");
      } else {
        long pointer=entry.image.buffer.ToInt64(), entryStart=checked(start+offset), entryEnd=checked(entryStart+span);
        long dataStart=checked(entryStart+SpiHeaderSize+(long)entry.threads*SpiThreadSize);
        if((entry.image.length&1)!=0 || (entry.image.maximum&1)!=0 || entry.image.length>entry.image.maximum ||
           entry.image.length/2>SpiMaxImageChars || pointer<dataStart || pointer<start || pointer>end ||
           entry.image.maximum>entryEnd-pointer || (pointer&1)!=0) throw new InvalidOperationException("SPI_UNICODE_BOUNDS_INVALID");
        name=Marshal.PtrToStringUni(entry.image.buffer,entry.image.length/2); ValidateSpiImage(name);
        if(pid==0) throw new InvalidOperationException("SPI_IDLE_SENTINEL_INVALID");
      }
      string canonical=null, nativeBirth=null;
      if(pid!=0) {
        if(entry.creation<=0 || (ulong)entry.creation>utcBirthUpperBound) {
          InvalidOperationException failure=new InvalidOperationException("SPI_BIRTH_OUTSIDE_CAPTURE_UTC_BOUND");
          failure.Data["birthGuardFailure"]=new Dictionary<string,object> {
            {"branch",entry.creation<=0 ? "NON_POSITIVE_BIRTH" : "AFTER_PRECISE_UTC_BOUND"},
            {"pid",(int)pid},{"parentPid",(int)parent},{"creationSigned",entry.creation.ToString(CultureInfo.InvariantCulture)},
            {"utcBirthUpperBound",utcBirthUpperBound.ToString(CultureInfo.InvariantCulture)},
            {"clockSource","GET_SYSTEM_TIME_PRECISE_AS_FILE_TIME"} };
          throw failure;
        }
        ulong birth=(ulong)entry.creation;
        canonical=DateTime.FromFileTimeUtc((long)(birth/10*10)).ToString("yyyy-MM-ddTHH:mm:ss.fffffffZ",CultureInfo.InvariantCulture);
        nativeBirth=birth.ToString(CultureInfo.InvariantCulture);
      }
      // Retain the measured native snapshot working set, never an invented zero
      // for an omitted measurement. No extra per-PID memory query is performed.
      ulong workingSet=entry.working.ToUInt64();
      if(workingSet>9007199254740991UL) throw new InvalidOperationException("SPI_WORKING_SET_UNREPRESENTABLE");
      rows.Add(new Dictionary<string,object> { {"pid",(int)pid},{"parentPid",(int)parent},{"name",name},
        {"createdAt",canonical},{"nativeBirthStamp",nativeBirth},
        {"workingSetBytes",(long)workingSet},
        {"nativeIdentityStatus",pid==0 ? "SPI_IDLE_SENTINEL_NO_AUTHORITY" : "SNAPSHOT_ONLY_BIRTH_PARENT_NAME_OBSERVATION"},
        {"parentIdentityProof","SPI_SNAPSHOT_BIRTH_PARENT_NAME_OBSERVATION_ONLY"},
        {"liveAtCaptureEnd",null},{"ownershipAuthority",false} });
      if(entry.next==0) break;
      offset=checked(offset+(int)entry.next);
    }
    if(rows.Count==0) throw new InvalidOperationException("SPI_EMPTY_INVENTORY");
    return rows;
  }
  static List<Dictionary<string,object>> Processes(Stopwatch watch,int budgetMs,out Dictionary<string,object> coverage) {
    uint osBuild=SpiVersion(); Remaining(watch,budgetMs);
    IntPtr buffer=Marshal.AllocHGlobal(SpiCapacity);
    try {
      uint returned; int status=querySystem(5,buffer,SpiCapacity,out returned);
      Remaining(watch,budgetMs);
      if(status!=0) throw new InvalidOperationException("SPI_QUERY_NTSTATUS_FAILED");
      ulong utcBirthUpperBound=PreciseUtcBound(); Remaining(watch,budgetMs);
      // One bounded complete query. Buffer insufficiency, ABI mismatch or UTC
      // rollback fails closed; no resize loop, fallback, truncation or retry.
      List<Dictionary<string,object>> rows=ParseSpi(buffer,returned,utcBirthUpperBound,watch,budgetMs);
      coverage=new Dictionary<string,object> { {"osBuild",osBuild},{"architecture","AMD64"},{"layoutProfile",SpiLayoutProfile},
        {"queryStatus",status},{"returnLength",returned},{"bufferCapacity",SpiCapacity},{"inventoryComplete",true},
        {"snapshotCompletedUtcFileTime",utcBirthUpperBound.ToString(CultureInfo.InvariantCulture)},
        {"clockSource","GET_SYSTEM_TIME_PRECISE_AS_FILE_TIME"} };
      return rows;
    } finally { Marshal.FreeHGlobal(buffer); }
  }

  public static string LastStage;
  static void Stage(string value,Stopwatch clock) {
    LastStage=value;Console.Error.WriteLine("VERIDIA_PROFILE_PROBE_STAGE={0}:{1}",value,clock.ElapsedMilliseconds.ToString(CultureInfo.InvariantCulture));
  }
  public static bool IsApprovedAbi() {
    try {SpiVersion();return true;}
    catch(InvalidOperationException error) {if(error.Message=="SPI_UNAPPROVED_OS_ABI")return false;throw;}
  }
  public static bool ProcessStillExists(int pid,Stopwatch watch) {
    Dictionary<string,object> coverage;var rows=Processes(watch,2000,out coverage);
    return rows.Exists(delegate(Dictionary<string,object> row){return (int)row["pid"]==pid;});
  }
  // A signaled creator-independent handle with the same full birth identity
  // proves this snapshot entry has exited; it never grants reuse/kill authority.
  static bool SameHeldIdentityExited(IntPtr handle,int pid,string birth) {
    FileTime creation,exit,kernel,user;
    return GetProcessId(handle)==(uint)pid &&
      GetProcessTimes(handle,out creation,out exit,out kernel,out user) &&
      creation.Value.ToString(CultureInfo.InvariantCulture)==birth && WaitForSingleObject(handle,0)==0;
  }
  static bool MayAwaitReportedExit(bool exactIdentity,ulong exitFileTime,int exitStatus) {
    return exactIdentity && exitFileTime>0 && exitStatus!=259;
  }
  // A reported exit timestamp is not a close proof. Only an already-exiting,
  // unchanged held identity may be joined, inside the existing query budget.
  static bool WaitForSameHeldExitWithinBudget(IntPtr handle,int pid,string birth,Stopwatch watch,int budgetMs) {
    Remaining(watch,budgetMs);
    if(SameHeldIdentityExited(handle,pid,birth)) {Remaining(watch,budgetMs);return true;}
    FileTime creation=default(FileTime),exit=default(FileTime),kernel=default(FileTime),user=default(FileTime);BasicInformation basic;uint returned;
    bool exact=GetProcessId(handle)==(uint)pid && GetProcessTimes(handle,out creation,out exit,out kernel,out user);
    if(!exact)return false;
    exact=creation.Value.ToString(CultureInfo.InvariantCulture)==birth;
    if(queryBasic(handle,0,out basic,48,out returned)!=0 || returned!=48 || basic.pid.ToUInt64()!=(uint)pid ||
       !MayAwaitReportedExit(exact,exit.Value,basic.exitStatus))return false;
    Remaining(watch,budgetMs);
    double remainingMs=budgetMs-watch.Elapsed.TotalMilliseconds;
    if(remainingMs<1)throw new InvalidOperationException("NATIVE_QUERY_DEADLINE");
    uint waitMs=(uint)Math.Floor(remainingMs);
    Console.Error.WriteLine("VERIDIA_PROFILE_PROBE_EXIT_JOIN={0}:{1}:{2}:START:{3}",pid,birth,waitMs,watch.ElapsedMilliseconds);
    uint waitResult=WaitForSingleObject(handle,waitMs);
    Console.Error.WriteLine("VERIDIA_PROFILE_PROBE_EXIT_JOIN={0}:{1}:{2}:{3}:{4}",pid,birth,waitMs,waitResult,watch.ElapsedMilliseconds);
    Remaining(watch,budgetMs);
    if(waitResult!=0)return false;
    bool closed=SameHeldIdentityExited(handle,pid,birth);Remaining(watch,budgetMs);return closed;
  }
  // Read-only census: never returns ownership authority or terminates a process.
  [UnmanagedFunctionPointer(CallingConvention.Winapi)]
  delegate int QueryInformation(IntPtr handle, int kind, IntPtr buffer, uint bytes, out uint returned);
  static string ReadCommandLine(IntPtr handle) {
    const int capacity=131072;
    IntPtr address=GetProcAddress(ntdllModule,"NtQueryInformationProcess");
    if(address==IntPtr.Zero) throw new InvalidOperationException("PROFILE_OWNERSHIP_UNAVAILABLE");
    QueryInformation query=(QueryInformation)Marshal.GetDelegateForFunctionPointer(address,typeof(QueryInformation));
    IntPtr buffer=Marshal.AllocHGlobal(capacity);
    try {
      uint returned;int status=query(handle,60,buffer,capacity,out returned);
      if(status!=0 || returned<16 || returned>capacity) throw new InvalidOperationException("PROFILE_OWNERSHIP_UNAVAILABLE");
      Unicode value=(Unicode)Marshal.PtrToStructure(buffer,typeof(Unicode));
      long start=buffer.ToInt64(),end=checked(start+returned),pointer=value.buffer.ToInt64();
      if(value.length==0 || (value.length&1)!=0 || (value.maximum&1)!=0 || value.length>value.maximum ||
        pointer<start+16 || pointer>end || value.maximum>end-pointer || (pointer&1)!=0)
        throw new InvalidOperationException("PROFILE_OWNERSHIP_UNAVAILABLE");
      string text=Marshal.PtrToStringUni(value.buffer,value.length/2);
      if(text.IndexOf('\0')>=0) throw new InvalidOperationException("PROFILE_OWNERSHIP_UNAVAILABLE");
      return text;
    } finally {Marshal.FreeHGlobal(buffer);}
  }
  public static object[] ReadProfileRows(string executable,Stopwatch watch) {
    Stage("SPI_CAPTURE_ENTER",watch); Dictionary<string,object> coverage;var snapshot=Processes(watch,2000,out coverage); Stage("SPI_CAPTURE_RETURN",watch);
    var rows=new List<object>();string expectedName=Path.GetFileName(executable);
    foreach(var row in snapshot) {
      Remaining(watch,2000);
      if(!String.Equals((string)row["name"],expectedName,StringComparison.OrdinalIgnoreCase))continue;
      Stage("SPI_HELD_PROCESS_OPEN",watch); IntPtr handle=OpenProcess(0x100400,false,(uint)(int)row["pid"]);
      if(handle==IntPtr.Zero) {
        int openError=Marshal.GetLastWin32Error();bool absent=false;
        // Match the legacy census' disappeared-PID check, but only for a
        // rejected open with a fresh, complete native inventory proving absence.
        // Permission/unknown failures and a reused/present PID remain blocked.
        if(openError==87)absent=!ProcessStillExists((int)row["pid"],watch);
        Console.Error.WriteLine("VERIDIA_PROFILE_PROBE_CENSUS_OPEN={0}:{1}:{2}:{3}",
          row["pid"],row["nativeBirthStamp"],openError,absent?"TRUE":"FALSE");
        Remaining(watch,2000);
        if(absent){Stage("SPI_VERIFIED_ABSENCE_SKIP",watch);continue;}
        throw new InvalidOperationException("LIVE_PROCESS_HANDLE_UNAVAILABLE");
      }
      try {
        if(WaitForSingleObject(handle,0)==0)continue;
        BasicInformation basic;uint returned;
        if(GetProcessId(handle)!=(uint)(int)row["pid"] || queryBasic(handle,0,out basic,48,out returned)!=0 || returned!=48 ||
          basic.pid.ToUInt64()!=(uint)(int)row["pid"] || basic.parentPid.ToUInt64()!=(uint)(int)row["parentPid"])
          throw new InvalidOperationException("LIVE_PROCESS_BIRTH_MISMATCH");
        FileTime creation,exit,kernel,user;
        if(!GetProcessTimes(handle,out creation,out exit,out kernel,out user) ||
          creation.Value.ToString(CultureInfo.InvariantCulture)!=(string)row["nativeBirthStamp"])
          throw new InvalidOperationException("LIVE_PROCESS_BIRTH_MISMATCH");
        try {
        var image=new StringBuilder(32768);uint length=32768;
        Stage("SPI_IMAGE_READ",watch); bool imageRead=ImageName(handle,0,image,ref length);
        int imageError=imageRead?0:Marshal.GetLastWin32Error();
        if(!imageRead || length==0 || length>=32768) {
          FileTime diagnosticCreation=default(FileTime),diagnosticExit=default(FileTime),diagnosticKernel=default(FileTime),diagnosticUser=default(FileTime);
          bool sameIdentity=GetProcessId(handle)==(uint)(int)row["pid"] &&
            GetProcessTimes(handle,out diagnosticCreation,out diagnosticExit,out diagnosticKernel,out diagnosticUser) &&
            diagnosticCreation.Value.ToString(CultureInfo.InvariantCulture)==(string)row["nativeBirthStamp"];
          Console.Error.WriteLine("VERIDIA_PROFILE_PROBE_CENSUS_IMAGE={0}:{1}:{2}:{3}:{4}:{5}:{6}",
            row["pid"],row["nativeBirthStamp"],imageError,imageRead?"TRUE":"FALSE",length,sameIdentity?"TRUE":"FALSE",WaitForSingleObject(handle,0));
          // Observation only: values from the existing held-handle queries.
          // They cannot replace the signaled-handle exit proof or grant ownership.
          Console.Error.WriteLine("VERIDIA_PROFILE_PROBE_CENSUS_IMAGE_STATE={0}:{1}:{2}:{3}:{4}",
            row["pid"],row["nativeBirthStamp"],unchecked((uint)basic.exitStatus),diagnosticExit.Value,sameIdentity?"TRUE":"FALSE");
          throw new InvalidOperationException("PROFILE_OWNERSHIP_UNAVAILABLE");
        }
        Stage("SPI_IMAGE_RETURN",watch); string path=image.ToString();
        if(!String.Equals(path,executable,StringComparison.OrdinalIgnoreCase))continue;
        Stage("SPI_COMMAND_LINE_READ",watch); string command=ReadCommandLine(handle); Stage("SPI_COMMAND_LINE_RETURN",watch);
        if(GetProcessId(handle)!=(uint)(int)row["pid"] || !GetProcessTimes(handle,out creation,out exit,out kernel,out user) ||
          creation.Value.ToString(CultureInfo.InvariantCulture)!=(string)row["nativeBirthStamp"] || WaitForSingleObject(handle,0)!=258)
          throw new InvalidOperationException("LIVE_PROCESS_BIRTH_MISMATCH");
        rows.Add(new System.Collections.Hashtable { {"ProcessId",row["pid"]},{"ParentProcessId",row["parentPid"]},
          {"ExecutablePath",path},{"CommandLine",command},{"CreationDate",DateTime.FromFileTimeUtc((long)creation.Value)},
          {"NativeSnapshotBirthStamp",row["nativeBirthStamp"]} });
        } catch(InvalidOperationException failure) {
          Remaining(watch,2000);
          if((failure.Message!="PROFILE_OWNERSHIP_UNAVAILABLE" && failure.Message!="LIVE_PROCESS_BIRTH_MISMATCH") ||
             !WaitForSameHeldExitWithinBudget(handle,(int)row["pid"],(string)row["nativeBirthStamp"],watch,2000))throw;
          // Exclude only a proved exited, unchanged held process. Live,
          // inaccessible, mismatched and deadline failures remain fail closed.
          Stage("SPI_VERIFIED_EXIT_SKIP",watch);
        }
      } finally {Stage("SPI_HELD_PROCESS_DISPOSE",watch); if(!CloseHandle(handle))throw new InvalidOperationException("NATIVE_PROCESS_HANDLE_CLOSE_FAILED");}
    }
    Remaining(watch,2000);return rows.ToArray();
  }
}
`;
export const WINDOWS_BROWSER_PROFILE_CENSUS_ASSEMBLY_BASE64 = [
  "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",
  "BgAQA/UCBgAXA/UCBgCGBvkABgCTBvkABgDbBrwGBgAJCOkHBgApCOkHBgBHCLwGBgC3CPkABgDHCPkABgDMCPkABgDwCLwGBgAQ",
  "CfkABgA7CfkABgBiCfkABgCNCfkABgCmCfkABgDCCfkABgD5CfkADgAxCvUCBgB1CvkABgCSCn8KBgCnCvkABgDCCq0KBgDjCvkA",
  "BgDpCvkABgACC/kABgASC/kABgAjC/kABgA4C/kABgBLC/kABgBdC1MLBgDVC/kABgDoC/kABgDzC1MLGwAEDAAABgApDPkABgBT",
  "DH8KBgBmDPkABgCCDLwGBgCYDLwGBgCjDLwGBgC2DLwGBgDEDLwGBgDmDLwGBgD4DOkHAAAAAAEAAAAAAAEAAQCBAQAAKgAAAAUA",
  "AQABAAsBEABGAAAACQAOABwACwEQAE4AAAAJABEAHAALAREAWAAAAAkAMgAcAAsBEABgAAAACQA4ABwACwEQAGsAAAAJAEMAHAAL",
  "ARAAfAAAAAkASQAcAAsBEACFAAAACQBLAB0AAwEQAJQAAAAFAFUAHQADARAAnQAAAAUAWQAeAAMBAACtAAAADQBjAB8AAwEAALgA",
  "AAANAGMAIwADAQAAxAAAAA0AYwAnAAMBAADPAAAADQBjACsAAwEAAN8AAAANAGMALwADARAAoAsAAAUAYwAzAFGAIwEKAFGALwEK",
  "AFGAPQEKAFGASwEKAFGAVgEKAFGAZwEmABEAeAGeADEAXQL6ADEAaAL+ADEAdAICATEAfwIGATEAjwIKARYANwMmAAYA1AOGAQYA",
  "2wOGAQYA4wMKAQYA6gOJAQYA7wOJAQYA9wOMAQYA/gOMAQYABQSMAQYADASMAQYAFQSMAQYAGgSMAQYAIQSPAQYAJwQKAAYAMAQK",
  "AQYANAQKAQYAOwSJAQYAQwSJAQYASwSTAQYAWQSTAQYAZQSTAQYAcQSJAQYAeASTAQYAhASTAQYAjASTAQYAlgSTAQYAnASTAQYA",
  "qQSTAQYAsgSTAQYAuwSTAQYAyASTAQYA1QSMAQYA3QSMAQYA5gSMAQYA7wSMAQYA+QSMAQYABAWMAQYADwWJAQYAFAWJAQYAGgWJ",
  "AQYAIAWJAQYAJgWJAQYQLwUmAAYAOwWGAQYASAWGAQYAUQWJAQYAWgUKAQYA2wMKAQYAYgWTAQYAZwWJAQYAcgWJAQYAdwWJAQYA",
  "gwWGAQYAiQWGAQYAkgUKAAYAnQUKAQYAoQWTAQYAJwQKAAYAMASTAQYAqgWTAQYAtAWJAQYAuAWJAQYADwWJAQYAcQSJAQYAzQWT",
  "AQYA3AWTAQYAjASTAQYAlgSTAQYAnASTAQYAqQSTAQYAsgSTAQYAuwSTAQYA5wUKAQYAMASJAQYA7gWeAQYA9AWhAQYA/gUKAAYA",
  "BgYKAAYAEQYKAAYAHAYKAAYAKgaeAQYANAaeAQYAQQYmAAYASgYmAAYAVgYmAAYAaQYmAAYAMAQKAAAAAACAAJEgiAGiAAEAAAAA",
  "AIAAkSCcAakAAgAAAAAAgACRIKgBsAAFAAAAAACAAJEgtQG1AAYAAAAAAIAAkSDfAcYACwAAAAAAgACRIOkB0AAPAAAAAACAAJEg",
  "9QHVABAAAAAAAIAAkSAJAtsAEgAAAAAAgACRIBkC2wATAAAAAACAAJEgJQLgABQAAAAAAIAAkSA0AuYAFgAAAAAAgACRIEkC7wAZ",
  "AFAgAAAAAJEYmwINAR8AvCIAAAAAkQC/AhEBHwDoIgAAAACRAMkCGAEhAEwjAAAAAJEA2QIcASEA6CMAAAAAkQDkAiABIQCcJAAA",
  "AACRACQDJQEiAHApAAAAAJEALQM4AScArCoAAAAAkQBBA08BKgDkKgAAAACWAEcDVgEsAEwrAAAAAJYAVQNaASwAiCsAAAAAkQBo",
  "A2EBLgDXKwAAAACRAH8DaAExAPArAAAAAJEAlANvATQAuC0AAAAAkQC0A3kBOQAgLwAAAACWAMQDfgE6AHw1AAAAAIYIvQWWATwA",
  "kDUAAAAAhhj4BakBPACYNQAAAACGGPgFqQE8AAAAAAADAIYY+AWtATwAAAAAAAMAxgF/BrMBPgAAAAAAAwDGAaEGvwFDAAAAAAAD",
  "AMYBrQbPAUoAAAAAAAMAhhj4Ba0BTQAAAAAAAwDGAX8G2gFPAAAAAAADAMYBoQbjAVMAAAAAAAMAxgGtBvABWQAAAAAAAwCGGPgF",
  "rQFbAAAAAAADAMYBfwb4AV0AAAAAAAMAxgGhBv8BXgAAAAAAAwDGAa0GCgJhAAAAAAADAIYY+AWtAWMAAAAAAAMAxgF/BhMCZQAA",
  "AAAAAwDGAaEGGgJmAAAAAAADAMYBrQYlAmkAAAAAAAMAhhj4Ba0BawAAAAAAAwDGAX8GLgJtAAAAAAADAMYBoQY4AnIAAAAAAAMA",
  "xgGtBvABeQAoKwAAAACGGPgFqQF7ADArAAAAAIYAswudA3sAAgABALcGAAABAOgGAAACAO8GAAADADAEAAABAOcFAAABAOcFAgAC",
  "AAwEAgADAPcGAgAEABoEAgAFABUEAAABAOcFAAACAPwGAAADAAIHAAAEANQDAAABAOcFAAABAOcFAAACAAgHAAABABUHAAABABUH",
  "AAABABoHAAACABUHAAABAOcFAAACACEHAAADAA8FAAABACoHAAACADAHAAADADYHAAAEAD4HAAAFAEUHAAAGAEgFAAABAFAHAAAC",
  "AFYHAAABABUHAAABAOMDAAACAF8HAAADAGgHAAAEAFAHAAAFAFYHAAABAFAHAAACAFYHAgADAHsHAAABAAIHAAACAIQHAAABADAE",
  "AAACAFAHAAABAOcFAAACADAEAAADAO4FAAABAIoHAAACAJgHAAADAJIFAAABAOcFAAACADAEAAADAO4FAAAEAFAHAAAFAFYHAAAB",
  "AOcFAAABAKUHAAACAFAHAAABALAHAAACALcHAAABAOcFAAACAL4HAgADAMMHAAAEAA8FAgAFAF8HAAABAOcFAAACAL4HAgADAMMH",
  "AAAEAA8FAgAFAF8HAAAGAMoHAAAHALAHAgABAMMHAgACAF8HAAADANMHAAABALAHAAACALcHAAABAL4HAAACAOMDAAADADAHAgAE",
  "AF8HAAABAL4HAAACAOMDAAADADAHAgAEAF8HAAAFAMoHAAAGALAHAgABAF8HAAACAMMHAAABALAHAAACALcHAAABANwHAAABANwH",
  "AAACAMoHAAADALAHAAABANwHAAACAMMHAAABALAHAAACALcHAgABAOQHAgABAOQHAAACAMoHAAADALAHAgABAOQHAAACAMMHAAAB",
  "ALAHAAACALcHAAABAOcFAAACAL4HAAADAOMDAAAEADAHAgAFAF8HAAABAOcFAAACAL4HAAADAOMDAAAEADAHAgAFAF8HAAAGAMoH",
  "AAAHALAHAgABAF8HAAACAMMHAAABAPQFUQD4BakBWQD4BUYCYQD4BakBaQD4BUsCcQC+CFACeQDeCFQCiQD4CFsCiQD/CGECcQAI",
  "CWgCkQD4BUsCcQAqCQoBcQAvCWwCiQBECXICKQBrCYQCoQB3CYkCqQCWCZICuQDJCaUCuQDcCWgCuQDnCaoCuQDvCa8CwQD+CbQC",
  "wQAOCrQCcQAdCr0CDAD4BakBFAD4BakBcQA7CtICiQA/CtgCDABOCmgCFAA7Ct8CcQBYCmwCiQBmCuUC0QCeCusCHAD4BakBHAA7",
  "CvcC6QDOCv8C8QD5CgQDAQH5CgQD2QAJCwoDqQD5ChADCQEaC5YBDAA7ChcDiQArC1ADiQA/C1UDIQFoC3wDKQByC70CKQGKC4ID",
  "0QCUC40DuQAvCZEDCQD4BakBHADMC6cDJAD4Ba0BDADhC7oDOQHtC+YDKQGKC+sDLAD4BakBQQH4CyIEDAAPDCcENAAdDD0EuQA6",
  "DEIEiQBBDFACuQBYCpEDIQD4BUYCCQD5Co0DWQH4BakBWQE7CgoDLAA7ChcDNABdDEsEYQFyDKkBLAB6DE8EaQH4BasEeQH4BbIE",
  "iQH4Bb0EmQH4BakBCAAEAA0ACAAIABIACAAMABcACAAQABwACAAUACEADgAYACkALgATANIELgAbANsEgwFDAsQEowFDAsQEwwFD",
  "AsQE4wFDAsQEAwJDAsQEIwJLAs0EbgC5BHoCjQKYAp4CuQIdA1oDiQOXA8UD2gPyAwwEVQQIAAEAAADHBZoBAgAcAAMAWgigCKoI",
  "wQLMAvACrgMcBDEEAAEDAIgBAQBAAQUAnAEBAEABBwCoAQEAQAEJALUBAQBEAQsAZwgBAEABDQDpAQEAQAEPAPUBAQBEAREAgggB",
  "AEQBEwCTCAEAQwEVACUCAQBAARcANAICAEABGQBJAgMABIAAAAAAAAAAAAAAAAAAAAAAKgAAAAQAAAAAAAAAAAAAAAEA8AAAAAAA",
  "BAAAAAAAAAAAAAAAAQD5AAAAAAAEAAAAAAAAAAAAAAABACUKAAAAAAMAAgAEAAIABQACAAYAAgAHAAIACAACAAkAAgAKAAIACwAC",
  "AAwAAgANAAIADgACAA8AAgAQAAIAEQACAAAAAAAAPE1vZHVsZT4AVmVyaWRpYUJyb3dzZXJQcm9maWxlQ2Vuc3VzLmRsbABWZXJp",
  "ZGlhQnJvd3NlclByb2ZpbGVDZW5zdXMAVW5pY29kZQBTcGlQcmVmaXgAVmVyc2lvbgBTeXN0ZW1JbmZvAEJhc2ljSW5mb3JtYXRp",
  "b24ARmlsZVRpbWUATWVtb3J5Q291bnRlcnMAUmV0YWluZWQAUHJvdmlkZXJCaW5kaW5nAFF1ZXJ5QmFzaWMAUXVlcnlTeXN0ZW0A",
  "R2V0VmVyc2lvbgBRdWVyeVByZWNpc2VVdGMAUXVlcnlJbmZvcm1hdGlvbgBtc2NvcmxpYgBTeXN0ZW0AT2JqZWN0AFZhbHVlVHlw",
  "ZQBNdWx0aWNhc3REZWxlZ2F0ZQBTcGlDYXBhY2l0eQBTcGlIZWFkZXJTaXplAFNwaVRocmVhZFNpemUAU3BpTWF4Um93cwBTcGlN",
  "YXhJbWFnZUNoYXJzAFNwaUxheW91dFByb2ZpbGUAcHJvdmlkZXJCaW5kaW5nAEdldE5hdGl2ZVN5c3RlbUluZm8AT3BlblByb2Nl",
  "c3MAR2V0UHJvY2Vzc0lkAEdldFByb2Nlc3NUaW1lcwBTeXN0ZW0uVGV4dABTdHJpbmdCdWlsZGVyAEltYWdlTmFtZQBDbG9zZUhh",
  "bmRsZQBXYWl0Rm9yU2luZ2xlT2JqZWN0AEdldE1vZHVsZUhhbmRsZQBMb2FkTGlicmFyeQBHZXRQcm9jQWRkcmVzcwBHZXRQcm9j",
  "ZXNzTWVtb3J5SW5mbwBHZXRFeHRlbmRlZFRjcFRhYmxlAHF1ZXJ5QmFzaWMAcXVlcnlTeXN0ZW0AZ2V0VmVyc2lvbgBxdWVyeVBy",
  "ZWNpc2VVdGMAbnRkbGxNb2R1bGUALmNjdG9yAFN5c3RlbS5EaWFnbm9zdGljcwBTdG9wd2F0Y2gAUmVtYWluaW5nAFByZWNpc2VV",
  "dGNCb3VuZABTcGlWZXJzaW9uAFZhbGlkYXRlU3BpSW1hZ2UAU3lzdGVtLkNvbGxlY3Rpb25zLkdlbmVyaWMATGlzdGAxAERpY3Rp",
  "b25hcnlgMgBQYXJzZVNwaQBQcm9jZXNzZXMATGFzdFN0YWdlAFN0YWdlAElzQXBwcm92ZWRBYmkAUHJvY2Vzc1N0aWxsRXhpc3Rz",
  "AFNhbWVIZWxkSWRlbnRpdHlFeGl0ZWQATWF5QXdhaXRSZXBvcnRlZEV4aXQAV2FpdEZvclNhbWVIZWxkRXhpdFdpdGhpbkJ1ZGdl",
  "dABSZWFkQ29tbWFuZExpbmUAUmVhZFByb2ZpbGVSb3dzAGxlbmd0aABtYXhpbXVtAGJ1ZmZlcgBuZXh0AHRocmVhZHMAc3BhcmUx",
  "AHNwYXJlMgBzcGFyZTMAY3JlYXRpb24AdXNlcgBrZXJuZWwAaW1hZ2UAcHJpb3JpdHkAcGlkAHBhcmVudABoYW5kbGVzAHNlc3Np",
  "b24AcGFnZURpcmVjdG9yeQBwZWFrVmlydHVhbAB2aXJ0dWFsU2l6ZQBmYXVsdHMAcGVha1dvcmtpbmcAd29ya2luZwBwZWFrUGFn",
  "ZWQAcGFnZWQAcGVha05vblBhZ2VkAG5vblBhZ2VkAHBhZ2VmaWxlAHBlYWtQYWdlZmlsZQBwcml2YXRlUGFnZXMAcmVhZE9wcwB3",
  "cml0ZU9wcwBvdGhlck9wcwByZWFkQnl0ZXMAd3JpdGVCeXRlcwBvdGhlckJ5dGVzAHNpemUAbWFqb3IAbWlub3IAYnVpbGQAcGxh",
  "dGZvcm0Ac2VydmljZVBhY2sAYXJjaGl0ZWN0dXJlAHJlc2VydmVkAHBhZ2VTaXplAG1pbmltdW0AbWFzawBwcm9jZXNzb3JzAHR5",
  "cGUAZ3JhbnVsYXJpdHkAbGV2ZWwAcmV2aXNpb24AZXhpdFN0YXR1cwBwZWIAYWZmaW5pdHkAcGFyZW50UGlkAGxvdwBoaWdoAGdl",
  "dF9WYWx1ZQBWYWx1ZQBwZWFrV29ya2luZ1NldAB3b3JraW5nU2V0AGhhbmRsZQBiaXJ0aAByb3cALmN0b3IAc2VsZlBpZAB3cmFw",
  "cGVyUGlkAHNlbGZQYXJlbnQAd3JhcHBlclBhcmVudABzZWxmQmlydGgAd3JhcHBlckJpcnRoAHNlbGZOYW1lAHdyYXBwZXJOYW1l",
  "AHNlbGZDYW5vbmljYWxCaXJ0aAB3cmFwcGVyQ2Fub25pY2FsQmlydGgASW52b2tlAElBc3luY1Jlc3VsdABBc3luY0NhbGxiYWNr",
  "AEJlZ2luSW52b2tlAEVuZEludm9rZQBpbmZvAFN5c3RlbS5SdW50aW1lLkludGVyb3BTZXJ2aWNlcwBPdXRBdHRyaWJ1dGUAYWNj",
  "ZXNzAGluaGVyaXQAZXhpdABmbGFncwB2YWx1ZQBtaWxsaXNlY29uZHMAbmFtZQBtb2R1bGUAY291bnRlcnMAdGFibGUAYnl0ZXMA",
  "b3JkZXJlZABmYW1pbHkAdGFibGVDbGFzcwB3YXRjaABidWRnZXRNcwByZXR1cm5lZAB1dGNCaXJ0aFVwcGVyQm91bmQAY292ZXJh",
  "Z2UAY2xvY2sAZXhhY3RJZGVudGl0eQBleGl0RmlsZVRpbWUAZXhlY3V0YWJsZQBvYmplY3QAbWV0aG9kAGtpbmQAcmVzdWx0AGNh",
  "bGxiYWNrAF9fcmVzdWx0AHZlcnNpb24AdGltZQBTeXN0ZW0uUnVudGltZS5Db21waWxlclNlcnZpY2VzAENvbXBpbGF0aW9uUmVs",
  "YXhhdGlvbnNBdHRyaWJ1dGUAUnVudGltZUNvbXBhdGliaWxpdHlBdHRyaWJ1dGUARGxsSW1wb3J0QXR0cmlidXRlAGtlcm5lbDMy",
  "LmRsbABRdWVyeUZ1bGxQcm9jZXNzSW1hZ2VOYW1lVwBHZXRNb2R1bGVIYW5kbGVXAExvYWRMaWJyYXJ5VwBwc2FwaS5kbGwAaXBo",
  "bHBhcGkuZGxsAEludFB0cgBnZXRfU2l6ZQBUeXBlAFJ1bnRpbWVUeXBlSGFuZGxlAEdldFR5cGVGcm9tSGFuZGxlAE1hcnNoYWwA",
  "U2l6ZU9mAE9mZnNldE9mAFRvSW50MzIASW52YWxpZE9wZXJhdGlvbkV4Y2VwdGlvbgBaZXJvAG9wX0VxdWFsaXR5AERlbGVnYXRl",
  "AEdldERlbGVnYXRlRm9yRnVuY3Rpb25Qb2ludGVyAFRpbWVTcGFuAGdldF9FbGFwc2VkAGdldF9Ub3RhbE1pbGxpc2Vjb25kcwBE",
  "YXRlVGltZQBGcm9tRmlsZVRpbWVVdGMAQXJndW1lbnRPdXRPZlJhbmdlRXhjZXB0aW9uAFN0cmluZwBJc051bGxPcldoaXRlU3Bh",
  "Y2UAZ2V0X0xlbmd0aABJbmRleE9mAGdldF9DaGFycwBDaGFyAElzSGlnaFN1cnJvZ2F0ZQBJc0xvd1N1cnJvZ2F0ZQBUb0ludDY0",
  "AFN5c3RlbS5Db3JlAEhhc2hTZXRgMQBBZGQAUHRyVG9TdHJ1Y3R1cmUAZ2V0X0NvdW50AG9wX0luZXF1YWxpdHkAUHRyVG9TdHJp",
  "bmdVbmkARXhjZXB0aW9uAFN5c3RlbS5Db2xsZWN0aW9ucwBJRGljdGlvbmFyeQBnZXRfRGF0YQBJbnQzMgBTeXN0ZW0uR2xvYmFs",
  "aXphdGlvbgBDdWx0dXJlSW5mbwBnZXRfSW52YXJpYW50Q3VsdHVyZQBJbnQ2NABJRm9ybWF0UHJvdmlkZXIAVG9TdHJpbmcAVUlu",
  "dDY0AHNldF9JdGVtAFVJbnRQdHIAVG9VSW50NjQAQm9vbGVhbgBBbGxvY0hHbG9iYWwAVUludDMyAEZyZWVIR2xvYmFsAENvbnNv",
  "bGUAU3lzdGVtLklPAFRleHRXcml0ZXIAZ2V0X0Vycm9yAGdldF9FbGFwc2VkTWlsbGlzZWNvbmRzAFdyaXRlTGluZQBnZXRfTWVz",
  "c2FnZQA8PmNfX0Rpc3BsYXlDbGFzczQAPFByb2Nlc3NTdGlsbEV4aXN0cz5iX18zAGdldF9JdGVtAFByZWRpY2F0ZWAxAEV4aXN0",
  "cwBNYXRoAEZsb29yAFBhdGgAR2V0RmlsZU5hbWUARW51bWVyYXRvcgBHZXRFbnVtZXJhdG9yAGdldF9DdXJyZW50AFN0cmluZ0Nv",
  "bXBhcmlzb24ARXF1YWxzAEdldExhc3RXaW4zMkVycm9yAEhhc2h0YWJsZQBNb3ZlTmV4dABJRGlzcG9zYWJsZQBEaXNwb3NlAFRv",
  "QXJyYXkAU3RydWN0TGF5b3V0QXR0cmlidXRlAExheW91dEtpbmQATWFyc2hhbEFzQXR0cmlidXRlAFVubWFuYWdlZFR5cGUAVW5t",
  "YW5hZ2VkRnVuY3Rpb25Qb2ludGVyQXR0cmlidXRlAENhbGxpbmdDb252ZW50aW9uAENvbXBpbGVyR2VuZXJhdGVkQXR0cmlidXRl",
  "AAAAEWMAcgBlAGEAdABpAG8AbgAAC2kAbQBhAGcAZQAAB3AAaQBkAAANcABhAHIAZQBuAHQAAA93AG8AcgBrAGkAbgBnAAAzTgBB",
  "AFQASQBWAEUAXwBMAEEAWQBPAFUAVABfAFUATgBTAFUAUABQAE8AUgBUAEUARAAAE24AdABkAGwAbAAuAGQAbABsAAAxTgBBAFQA",
  "SQBWAEUAXwBOAFQARABMAEwAXwBVAE4AQQBWAEEASQBMAEEAQgBMAEUAADNOAHQAUQB1AGUAcgB5AEkAbgBmAG8AcgBtAGEAdABp",
  "AG8AbgBQAHIAbwBjAGUAcwBzAAA/TgBBAFQASQBWAEUAXwBCAEEAUwBJAEMAXwBFAFgAUABPAFIAVABfAFUATgBBAFYAQQBJAEwA",
  "QQBCAEwARQAAMU4AdABRAHUAZQByAHkAUwB5AHMAdABlAG0ASQBuAGYAbwByAG0AYQB0AGkAbwBuAAA7UwBQAEkAXwBTAFkAUwBU",
  "AEUATQBfAEUAWABQAE8AUgBUAF8AVQBOAEEAVgBBAEkATABBAEIATABFAAAbUgB0AGwARwBlAHQAVgBlAHIAcwBpAG8AbgAAPVMA",
  "UABJAF8AVgBFAFIAUwBJAE8ATgBfAEUAWABQAE8AUgBUAF8AVQBOAEEAVgBBAEkATABBAEIATABFAAAZawBlAHIAbgBlAGwAMwAy",
  "AC4AZABsAGwAAD1HAGUAdABTAHkAcwB0AGUAbQBUAGkAbQBlAFAAcgBlAGMAaQBzAGUAQQBzAEYAaQBsAGUAVABpAG0AZQAARVMA",
  "UABJAF8AUABSAEUAQwBJAFMARQBfAFUAVABDAF8ARQBYAFAATwBSAFQAXwBVAE4AQQBWAEEASQBMAEEAQgBMAEUAACtOAEEAVABJ",
  "AFYARQBfAFEAVQBFAFIAWQBfAEQARQBBAEQATABJAE4ARQAAO1MAUABJAF8AUABSAEUAQwBJAFMARQBfAFUAVABDAF8AQgBPAFUA",
  "TgBEAF8ASQBOAFYAQQBMAEkARAAAK1MAUABJAF8AVQBOAEEAUABQAFIATwBWAEUARABfAE8AUwBfAEEAQgBJAAAtUwBQAEkAXwBJ",
  "AE0AQQBHAEUAXwBOAEEATQBFAF8ASQBOAFYAQQBMAEkARAAAL1MAUABJAF8ASQBNAEEARwBFAF8AVQBUAEYAMQA2AF8ASQBOAFYA",
  "QQBMAEkARAAAM1MAUABJAF8AUgBFAFQAVQBSAE4AXwBMAEUATgBHAFQASABfAEkATgBWAEEATABJAEQAADFTAFAASQBfAEUATgBU",
  "AFIAWQBfAEIATwBVAE4ARABTAF8ASQBOAFYAQQBMAEkARAAAQ1MAUABJAF8AVABIAFIARQBBAEQAXwBPAFIAXwBOAEUAWABUAF8A",
  "QgBPAFUATgBEAFMAXwBJAE4AVgBBAEwASQBEAAA5UwBQAEkAXwBJAE4AVgBFAE4AVABPAFIAWQBfAEwASQBNAEkAVABfAEUAWABD",
  "AEUARQBEAEUARAAAOVMAUABJAF8AUABJAEQAXwBJAE4AVgBBAEwASQBEAF8ATwBSAF8ARABVAFAATABJAEMAQQBUAEUAADNTAFAA",
  "SQBfAEkARABMAEUAXwBTAEUATgBUAEkATgBFAEwAXwBJAE4AVgBBAEwASQBEAAA1UwBQAEkAXwBVAE4ASQBDAE8ARABFAF8AQgBP",
  "AFUATgBEAFMAXwBJAE4AVgBBAEwASQBEAABHUwBQAEkAXwBCAEkAUgBUAEgAXwBPAFUAVABTAEkARABFAF8AQwBBAFAAVABVAFIA",
  "RQBfAFUAVABDAF8AQgBPAFUATgBEAAAjYgBpAHIAdABoAEcAdQBhAHIAZABGAGEAaQBsAHUAcgBlAAANYgByAGEAbgBjAGgAAC9B",
  "AEYAVABFAFIAXwBQAFIARQBDAEkAUwBFAF8AVQBUAEMAXwBCAE8AVQBOAEQAACVOAE8ATgBfAFAATwBTAEkAVABJAFYARQBfAEIA",
  "SQBSAFQASAAAE3AAYQByAGUAbgB0AFAAaQBkAAAdYwByAGUAYQB0AGkAbwBuAFMAaQBnAG4AZQBkAAAldQB0AGMAQgBpAHIAdABo",
  "AFUAcABwAGUAcgBCAG8AdQBuAGQAABdjAGwAbwBjAGsAUwBvAHUAcgBjAGUAAElHAEUAVABfAFMAWQBTAFQARQBNAF8AVABJAE0A",
  "RQBfAFAAUgBFAEMASQBTAEUAXwBBAFMAXwBGAEkATABFAF8AVABJAE0ARQAAOXkAeQB5AHkALQBNAE0ALQBkAGQAVABIAEgAOgBt",
  "AG0AOgBzAHMALgBmAGYAZgBmAGYAZgBmAFoAAT9TAFAASQBfAFcATwBSAEsASQBOAEcAXwBTAEUAVABfAFUATgBSAEUAUABSAEUA",
  "UwBFAE4AVABBAEIATABFAAAJbgBhAG0AZQAAE2MAcgBlAGEAdABlAGQAQQB0AAAhbgBhAHQAaQB2AGUAQgBpAHIAdABoAFMAdABh",
  "AG0AcAAAH3cAbwByAGsAaQBuAGcAUwBlAHQAQgB5AHQAZQBzAAApbgBhAHQAaQB2AGUASQBkAGUAbgB0AGkAdAB5AFMAdABhAHQA",
  "dQBzAABXUwBOAEEAUABTAEgATwBUAF8ATwBOAEwAWQBfAEIASQBSAFQASABfAFAAQQBSAEUATgBUAF8ATgBBAE0ARQBfAE8AQgBT",
  "AEUAUgBWAEEAVABJAE8ATgAAPVMAUABJAF8ASQBEAEwARQBfAFMARQBOAFQASQBOAEUATABfAE4ATwBfAEEAVQBUAEgATwBSAEkA",
  "VABZAAAncABhAHIAZQBuAHQASQBkAGUAbgB0AGkAdAB5AFAAcgBvAG8AZgAAX1MAUABJAF8AUwBOAEEAUABTAEgATwBUAF8AQgBJ",
  "AFIAVABIAF8AUABBAFIARQBOAFQAXwBOAEEATQBFAF8ATwBCAFMARQBSAFYAQQBUAEkATwBOAF8ATwBOAEwAWQAAIWwAaQB2AGUA",
  "QQB0AEMAYQBwAHQAdQByAGUARQBuAGQAACVvAHcAbgBlAHIAcwBoAGkAcABBAHUAdABoAG8AcgBpAHQAeQAAJ1MAUABJAF8ARQBN",
  "AFAAVABZAF8ASQBOAFYARQBOAFQATwBSAFkAADNTAFAASQBfAFEAVQBFAFIAWQBfAE4AVABTAFQAQQBUAFUAUwBfAEYAQQBJAEwA",
  "RQBEAAAPbwBzAEIAdQBpAGwAZAAAGWEAcgBjAGgAaQB0AGUAYwB0AHUAcgBlAAALQQBNAEQANgA0AAAbbABhAHkAbwB1AHQAUABy",
  "AG8AZgBpAGwAZQAAdVMAUABJAF8AWAA2ADQAXwBQAFIARQBGAEkAWAAyADUANgBfAFQASABSAEUAQQBEADgAMABfAEMAUgBFAEEA",
  "VABFADMAMgBfAEkATQBBAEcARQA1ADYAXwBQAEkARAA4ADAAXwBQAEEAUgBFAE4AVAA4ADgAABdxAHUAZQByAHkAUwB0AGEAdAB1",
  "AHMAABlyAGUAdAB1AHIAbgBMAGUAbgBnAHQAaAAAHWIAdQBmAGYAZQByAEMAYQBwAGEAYwBpAHQAeQAAI2kAbgB2AGUAbgB0AG8A",
  "cgB5AEMAbwBtAHAAbABlAHQAZQAAOXMAbgBhAHAAcwBoAG8AdABDAG8AbQBwAGwAZQB0AGUAZABVAHQAYwBGAGkAbABlAFQAaQBt",
  "AGUAAEdWAEUAUgBJAEQASQBBAF8AUABSAE8ARgBJAEwARQBfAFAAUgBPAEIARQBfAFMAVABBAEcARQA9AHsAMAB9ADoAewAxAH0A",
  "AGtWAEUAUgBJAEQASQBBAF8AUABSAE8ARgBJAEwARQBfAFAAUgBPAEIARQBfAEUAWABJAFQAXwBKAE8ASQBOAD0AewAwAH0AOgB7",
  "ADEAfQA6AHsAMgB9ADoAUwBUAEEAUgBUADoAewAzAH0AAGdWAEUAUgBJAEQASQBBAF8AUABSAE8ARgBJAEwARQBfAFAAUgBPAEIA",
  "RQBfAEUAWABJAFQAXwBKAE8ASQBOAD0AewAwAH0AOgB7ADEAfQA6AHsAMgB9ADoAewAzAH0AOgB7ADQAfQAAO1AAUgBPAEYASQBM",
  "AEUAXwBPAFcATgBFAFIAUwBIAEkAUABfAFUATgBBAFYAQQBJAEwAQQBCAEwARQAAI1MAUABJAF8AQwBBAFAAVABVAFIARQBfAEUA",
  "TgBUAEUAUgAAJVMAUABJAF8AQwBBAFAAVABVAFIARQBfAFIARQBUAFUAUgBOAAArUwBQAEkAXwBIAEUATABEAF8AUABSAE8AQwBF",
  "AFMAUwBfAE8AUABFAE4AAGNWAEUAUgBJAEQASQBBAF8AUABSAE8ARgBJAEwARQBfAFAAUgBPAEIARQBfAEMARQBOAFMAVQBTAF8A",
  "TwBQAEUATgA9AHsAMAB9ADoAewAxAH0AOgB7ADIAfQA6AHsAMwB9AAALRgBBAEwAUwBFAAAJVABSAFUARQAAM1MAUABJAF8AVgBF",
  "AFIASQBGAEkARQBEAF8AQQBCAFMARQBOAEMARQBfAFMASwBJAFAAAD9MAEkAVgBFAF8AUABSAE8AQwBFAFMAUwBfAEgAQQBOAEQA",
  "TABFAF8AVQBOAEEAVgBBAEkATABBAEIATABFAAA3TABJAFYARQBfAFAAUgBPAEMARQBTAFMAXwBCAEkAUgBUAEgAXwBNAEkAUwBN",
  "AEEAVABDAEgAAB1TAFAASQBfAEkATQBBAEcARQBfAFIARQBBAEQAAH1WAEUAUgBJAEQASQBBAF8AUABSAE8ARgBJAEwARQBfAFAA",
  "UgBPAEIARQBfAEMARQBOAFMAVQBTAF8ASQBNAEEARwBFAD0AewAwAH0AOgB7ADEAfQA6AHsAMgB9ADoAewAzAH0AOgB7ADQAfQA6",
  "AHsANQB9ADoAewA2AH0AAHlWAEUAUgBJAEQASQBBAF8AUABSAE8ARgBJAEwARQBfAFAAUgBPAEIARQBfAEMARQBOAFMAVQBTAF8A",
  "SQBNAEEARwBFAF8AUwBUAEEAVABFAD0AewAwAH0AOgB7ADEAfQA6AHsAMgB9ADoAewAzAH0AOgB7ADQAfQAAIVMAUABJAF8ASQBN",
  "AEEARwBFAF8AUgBFAFQAVQBSAE4AACtTAFAASQBfAEMATwBNAE0AQQBOAEQAXwBMAEkATgBFAF8AUgBFAEEARAAAL1MAUABJAF8A",
  "QwBPAE0ATQBBAE4ARABfAEwASQBOAEUAXwBSAEUAVABVAFIATgAAE1AAcgBvAGMAZQBzAHMASQBkAAAfUABhAHIAZQBuAHQAUABy",
  "AG8AYwBlAHMAcwBJAGQAAB1FAHgAZQBjAHUAdABhAGIAbABlAFAAYQB0AGgAABdDAG8AbQBtAGEAbgBkAEwAaQBuAGUAABlDAHIA",
  "ZQBhAHQAaQBvAG4ARABhAHQAZQAAMU4AYQB0AGkAdgBlAFMAbgBhAHAAcwBoAG8AdABCAGkAcgB0AGgAUwB0AGEAbQBwAAAtUwBQ",
  "AEkAXwBWAEUAUgBJAEYASQBFAEQAXwBFAFgASQBUAF8AUwBLAEkAUAAAMVMAUABJAF8ASABFAEwARABfAFAAUgBPAEMARQBTAFMA",
  "XwBEAEkAUwBQAE8AUwBFAABFTgBBAFQASQBWAEUAXwBQAFIATwBDAEUAUwBTAF8ASABBAE4ARABMAEUAXwBDAEwATwBTAEUAXwBG",
  "AEEASQBMAEUARAAAAAAAYHi7T6eDJUy4JOgPsMSZ4wAIt3pcVhk04IkCBggEAACAAAQAAQAABFAAAAAEAIAAAAQEAQAAAgYOdFMA",
  "UABJAF8AWAA2ADQAXwBQAFIARQBGAEkAWAAyADUANgBfAFQASABSAEUAQQBEADgAMABfAEMAUgBFAEEAVABFADMAMgBfAEkATQBB",
  "AEcARQA1ADYAXwBQAEkARAA4ADAAXwBQAEEAUgBFAE4AVAA4ADgAAwYSLAYAAQEQERgGAAMYCQIJBAABCRgQAAUCGBARIBARIBAR",
  "IBARIAkABAIYCRIREAkEAAECGAUAAgkYCQQAARgOBQACGBgOCAADAhgQESQJCgAGCRgQCQIJCAkDBhIwAwYSNAMGEjgDBhI8AgYY",
  "AwAAAQYAAgESFQgDAAALAwAACQQAAQEOEgAFFRIZARUSHQIOHBgJCxIVCBYAAxUSGQEVEh0CDhwSFQgQFRIdAg4cBgACAQ4SFQMA",
  "AAIGAAICCBIVBgADAhgIDgYAAwICCwgJAAUCGAgOEhUIBAABDhgHAAIdHA4SFQIGBwIGCQIGCgMGEQwCBhkDIAALAygACwIGCwcG",
  "FRIdAg4cAyAAAQUgAgEcGAsgBQgYCBARHAkQCQ8gBxIhGAgQERwJEAkSJRwKIAMIEBEcEAkSIQggBAgIGAkQCQwgBhIhCBgJEAkS",
  "JRwHIAIIEAkSIQYgAQgQERQKIAMSIRARFBIlHAggAggQERQSIQYgAQEQESAKIAMSIRARIBIlHAggAgEQESASIQkgBQgYCBgJEAkN",
  "IAcSIRgIGAkQCRIlHAQgAQEIBCABAQ4DAAAIBgABEj0RQQUAAQgSPQYAAhgSPQ4DIAAIBQACAhgYBwACEk0YEj0JBwcYGBgYGBgY",
  "BCAAEVEDIAANBAcBEVEFAAERVQoFBwIRIAsGBwIRGBEUBAABAg4EIAEIAwQgAQMIBAABAgMDBwEIAyAACgoVEhkBFRIdAg4cBRUS",
  "ZQEIBQACGBgIBgACHBgSPQUgAQITAAUAAg4YCAQgABJtBhUSHQIOHAcgAgETABMBBAAAEnUFIAEOEn0FIAIBHBwGIAIODhJ9BSAB",
  "ARMAMgcWCgoIFRIZARUSHQIOHBUSZQEIERAKCgoOCgoKCg4OEkkVEh0CDhwLCxUSHQIOHBFVBAABGAgEAAEBGCEHCAkYCQgLFRIZ",
  "ARUSHQIOHBUSHQIOHBUSGQEVEh0CDhwFAAASgJUGIAMBDhwcAwcBCgMgAA4FAAICDg4FBwISSQIJIAECFRIdAg4cBiABEwETAAsV",
  "EoCZARUSHQIOHAogAQIVEoCZARMAFAcDFRIdAg4cFRIZARUSHQIOHBJECwcFESARIBEgESALBAABDQ0GIAIBDh0cGQcPESARIBEg",
  "ESARHAkCDQkJAgsRUR0cHRwPBwsYEkAYCQgRDAoKCg4OBRUSGQEcBAABDg4JIAAVEYClARMACxURgKUBFRIdAg4cBCAAEwAIAAMC",
  "Dg4RgKkDIAACBSAAHRMAVQciFRIdAg4cFRIZARUSHQIOHBUSGQEcDhUSHQIOHBgIAhEcCREgESARIBEgEhEJAggRIBEgESARIAIO",
  "DhKArRJJFRGApQEVEh0CDhwdHAsLHRwdHAsGIAEBEYC5BiABARGAwQMXgIAGIAEBEYDJCAEAAQAAAAAABAEAAAAIAQAIAAAAAAAe",
  "AQABAFQCFldyYXBOb25FeGNlcHRpb25UaHJvd3MBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAEAAAABgAAIAAAAAAAAAA",
  "AAAAAAAAAAEAAQAAADAAAIAAAAAAAAAAAAAAAAAAAAEAAAAAAEgAAABYgAAAlAIAAAAAAAAAAAAAlAI0AAAAVgBTAF8AVgBFAFIA",
  "UwBJAE8ATgBfAEkATgBGAE8AAAAAAL0E7/4AAAEAAAAAAAAAAAAAAAAAAAAAAD8AAAAAAAAABAAAAAIAAAAAAAAAAAAAAAAAAABE",
  "AAAAAQBWAGEAcgBGAGkAbABlAEkAbgBmAG8AAAAAACQABAAAAFQAcgBhAG4AcwBsAGEAdABpAG8AbgAAAAAAAACwBPQBAAABAFMA",
  "dAByAGkAbgBnAEYAaQBsAGUASQBuAGYAbwAAANABAAABADAAMAAwADAAMAA0AGIAMAAAACwAAgABAEYAaQBsAGUARABlAHMAYwBy",
  "AGkAcAB0AGkAbwBuAAAAAAAgAAAAMAAIAAEARgBpAGwAZQBWAGUAcgBzAGkAbwBuAAAAAAAwAC4AMAAuADAALgAwAAAAYAAgAAEA",
  "SQBuAHQAZQByAG4AYQBsAE4AYQBtAGUAAABWAGUAcgBpAGQAaQBhAEIAcgBvAHcAcwBlAHIAUAByAG8AZgBpAGwAZQBDAGUAbgBz",
  "AHUAcwAuAGQAbABsAAAAKAACAAEATABlAGcAYQBsAEMAbwBwAHkAcgBpAGcAaAB0AAAAIAAAAGgAIAABAE8AcgBpAGcAaQBuAGEA",
  "bABGAGkAbABlAG4AYQBtAGUAAABWAGUAcgBpAGQAaQBhAEIAcgBvAHcAcwBlAHIAUAByAG8AZgBpAGwAZQBDAGUAbgBzAHUAcwAu",
  "AGQAbABsAAAANAAIAAEAUAByAG8AZAB1AGMAdABWAGUAcgBzAGkAbwBuAAAAMAAuADAALgAwAC4AMAAAADgACAABAEEAcwBzAGUA",
  "bQBiAGwAeQAgAFYAZQByAHMAaQBvAG4AAAAwAC4AMAAuADAALgAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAAAAAAAAAA"
].join("");
