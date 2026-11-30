using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace AlpacaMusic {
    // PotPlayer's InternalSimpleCmd.h: scalar commands use WM_USER. The current
    // filename is returned to our HWND via WM_COPYDATA as a UTF-8 string.
    public sealed class PlayerWindow : NativeWindow {
        const int GetFile = 0x6020;
        const uint PlayerMessage = 0x0400;
        const uint CopyData = 0x004A;
        delegate bool EnumWindow(IntPtr window, IntPtr parameter);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindow callback, IntPtr parameter);
        [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder name, int capacity);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out int pid);
        [DllImport("user32.dll", EntryPoint="SendMessageTimeoutW", SetLastError=true)]
        private static extern IntPtr SendBounded(IntPtr window, uint msg, IntPtr command, IntPtr argument, uint flags, uint ms, out IntPtr result);

        [StructLayout(LayoutKind.Sequential)]
        private struct Payload { internal IntPtr Type; internal int Length; internal IntPtr Data; }
        private IntPtr expectedPlayer;
        private string fileName;

        public static IntPtr[] Find(int pid) {
            var found = new List<IntPtr>();
            EnumWindow visit = delegate(IntPtr window, IntPtr ignored) {
                int owner;
                GetWindowThreadProcessId(window, out owner);
                if (owner == pid) {
                    var name = new StringBuilder(128);
                    GetClassName(window, name, name.Capacity);
                    if (name.ToString() == "PotPlayer64" || name.ToString() == "PotPlayer")
                        found.Add(window);
                }
                return true;
            };
            if (!EnumWindows(visit, IntPtr.Zero)) throw new InvalidOperationException("Could not enumerate player windows.");
            return found.ToArray();
        }

        public static int Command(IntPtr window, int pid, int command, IntPtr argument) {
            int owner;
            GetWindowThreadProcessId(window, out owner);
            if (owner != pid) throw new InvalidOperationException("Player window changed.");
            IntPtr result;
            // SMTO_ABORTIFHUNG | SMTO_ERRORONEXIT. Allow the synchronous
            // WM_COPYDATA reply to re-enter WndProc while awaiting the result.
            if (SendBounded(window, PlayerMessage, new IntPtr(command), argument, 0x22, 350, out result) == IntPtr.Zero)
                throw new TimeoutException("Player did not answer.");
            return result.ToInt32();
        }

        public static string CurrentFile(IntPtr window, int pid) {
            var receiver = new PlayerWindow();
            receiver.expectedPlayer = window;
            receiver.CreateHandle(new CreateParams { Parent = new IntPtr(-3) });
            try {
                Command(window, pid, GetFile, receiver.Handle);
                // Also handle players that deliver the reply after the request returns.
                var elapsed = Stopwatch.StartNew();
                while (receiver.fileName == null && elapsed.ElapsedMilliseconds < 150) {
                    Application.DoEvents();
                    if (receiver.fileName == null) Thread.Sleep(5);
                }
                return receiver.fileName;
            } finally { receiver.DestroyHandle(); }
        }

        protected override void WndProc(ref Message msg) {
            if (msg.Msg == CopyData && (msg.WParam == expectedPlayer || msg.WParam == IntPtr.Zero) && msg.LParam != IntPtr.Zero) {
                var data = (Payload)Marshal.PtrToStructure(msg.LParam, typeof(Payload));
                if (data.Type == new IntPtr(GetFile) && data.Length > 0 && data.Length <= 131072 && data.Data != IntPtr.Zero) {
                    var bytes = new byte[data.Length];
                    Marshal.Copy(data.Data, bytes, 0, data.Length);
                    fileName = Encoding.UTF8.GetString(bytes).TrimEnd('\0');
                    msg.Result = new IntPtr(1);
                    return;
                }
            }
            base.WndProc(ref msg);
        }
    }
}
