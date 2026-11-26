using System.Diagnostics;
using System.Net.Sockets;
using System.Text;

internal static class Program
{
    private static Process? server;
    private static readonly string Root = AppContext.BaseDirectory;
    private static readonly string LogPath = Path.Combine(Root, "portable-server.log");

    [STAThread]
    private static async Task<int> Main()
    {
        Console.Title = "Game AI Việt Hóa Portable PRO 1.3.8";
        Console.OutputEncoding = Encoding.UTF8;
        var script = Path.Combine(Root, "server.ps1");
        if (!File.Exists(script) || !Directory.Exists(Path.Combine(Root, "www")))
        {
            Console.WriteLine("Không tìm thấy server.ps1 hoặc thư mục www.");
            Console.WriteLine("Hãy giải nén đầy đủ ZIP, không chạy EXE riêng lẻ.");
            Console.ReadKey();
            return 2;
        }

        try { File.WriteAllText(LogPath, "Game AI Viet Hoa Portable PRO 1.3.8\r\n", Encoding.UTF8); } catch { }
        var psi = new ProcessStartInfo
        {
            FileName = "powershell.exe",
            Arguments = "-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File \"" + script + "\"",
            WorkingDirectory = Root,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true
        };
        server = new Process { StartInfo = psi, EnableRaisingEvents = true };
        server.OutputDataReceived += (_, e) => AppendLog(e.Data);
        server.ErrorDataReceived += (_, e) => AppendLog(e.Data);
        Console.CancelKeyPress += (_, e) => { e.Cancel = true; StopServer(); };

        try
        {
            if (!server.Start()) throw new Exception("Không thể khởi động máy chủ cục bộ.");
            server.BeginOutputReadLine();
            server.BeginErrorReadLine();
            Console.WriteLine("Đang khởi động Game AI Việt Hóa...");
            var ready = false;
            for (var i = 0; i < 40; i++)
            {
                if (server.HasExited) break;
                try
                {
                    using var client = new TcpClient();
                    var connect = client.ConnectAsync("127.0.0.1", 8765);
                    if (await Task.WhenAny(connect, Task.Delay(500)) == connect && client.Connected)
                    {
                        using var stream = client.GetStream();
                        var probe = Encoding.ASCII.GetBytes("GET / HTTP/1.1\r\nHost: 127.0.0.1:8765\r\nConnection: close\r\n\r\n");
                        await stream.WriteAsync(probe);
                        var buffer = new byte[256];
                        var read = stream.ReadAsync(buffer.AsMemory(0, buffer.Length)).AsTask();
                        if (await Task.WhenAny(read, Task.Delay(1500)) == read && read.Result > 0)
                        {
                            var header = Encoding.ASCII.GetString(buffer, 0, read.Result);
                            if (header.Contains("200 OK", StringComparison.Ordinal)) { ready = true; break; }
                        }
                    }
                }
                catch { }
                await Task.Delay(250);
            }
            if (!ready)
            {
                Console.WriteLine("Không thể mở máy chủ local. Xem portable-server.log để biết chi tiết.");
                Console.WriteLine("Nhấn phím bất kỳ để thoát.");
                Console.ReadKey();
                StopServer();
                return 3;
            }
            Console.WriteLine("Ứng dụng đã sẵn sàng: http://127.0.0.1:8765/ (trình duyệt được máy chủ mở tự động)");
            Console.WriteLine("Giữ cửa sổ này mở khi sử dụng. Nhấn Ctrl+C để dừng ứng dụng.");
            while (!server.HasExited) await Task.Delay(500);
            return server.ExitCode;
        }
        catch (Exception ex)
        {
            AppendLog(ex.ToString());
            Console.WriteLine("Lỗi khởi động: " + ex.Message);
            Console.WriteLine("Nhật ký: " + LogPath);
            Console.ReadKey();
            StopServer();
            return 1;
        }
    }

    private static void AppendLog(string? line)
    {
        if (string.IsNullOrWhiteSpace(line)) return;
        try { File.AppendAllText(LogPath, line + Environment.NewLine, Encoding.UTF8); } catch { }
    }

    private static void StopServer()
    {
        try { if (server is { HasExited: false }) server.Kill(true); } catch { }
    }
}
