package app.oitodoze.app812;

import android.os.Build;
import android.system.ErrnoException;
import android.system.Os;
import android.system.OsConstants;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Field;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CharsetDecoder;
import java.nio.charset.CoderResult;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A real shell for the terminal screen. BusyBox ships as jniLibs/arm64-v8a/libbusybox.so: with legacy
 * packaging it is extracted to nativeLibraryDir, the one place an app on a modern targetSdk may exec from.
 * files/bin holds a symlink per applet pointing there (BusyBox dispatches on argv[0]).
 *
 * There is no pty: the shell reads command lines from its stdin pipe, while the programs it runs read
 * their stdin from a FIFO ($VOID_IN) that we hold open O_RDWR, so closing our end is a real EOF (Ctrl+D)
 * and typed input never mixes with commands. stdout/stderr are decoded as UTF-8 and coalesced into
 * "data" events every ~30 ms, with backpressure so huge outputs cannot exhaust memory.
 * Ctrl+C signals every descendant of the shell (found through /proc), never the shell itself.
 */
@CapacitorPlugin(name = "Shell")
public class ShellPlugin extends Plugin {
    private static final int MAX_PENDING = 256 * 1024;   // chars buffered per stream before the reader waits
    private static final int MAX_EVENT = 16 * 1024;      // chars per "data" event
    private static final long FLUSH_MS = 30;

    private final Map<String, Session> sessions = new ConcurrentHashMap<>();
    private final ExecutorService io = Executors.newCachedThreadPool();
    private final ScheduledExecutorService ticker = Executors.newSingleThreadScheduledExecutor();
    private final AtomicInteger seq = new AtomicInteger();
    private volatile List<String> applets = null;

    /* ───────── paths & setup ───────── */

    private File home() { return new File(getContext().getFilesDir(), "home"); }
    private File bin() { return new File(getContext().getFilesDir(), "bin"); }
    private File busybox() { return new File(getContext().getApplicationInfo().nativeLibraryDir, "libbusybox.so"); }
    private String shellPath() {
        File sh = new File(bin(), "sh");
        return sh.exists() ? sh.getAbsolutePath() : "/system/bin/sh";
    }

    /** creates home + bin and (re)links the applets; the lib dir changes on every app update, so links are checked against it */
    private synchronized List<String> setup() throws Exception {
        File home = home(), bin = bin();
        if (!home.isDirectory() && !home.mkdirs()) throw new IOException("não deu para criar " + home);
        if (!bin.isDirectory() && !bin.mkdirs()) throw new IOException("não deu para criar " + bin);
        File bb = busybox();
        String target = bb.getAbsolutePath();
        File stamp = new File(bin, ".target"), list = new File(bin, ".applets"), link = new File(bin, "busybox");
        if (applets != null && link.exists()) return applets;
        if (!bb.isFile()) throw new FileNotFoundException("BusyBox não encontrado em " + bb.getParent());
        if (target.equals(readText(stamp).trim()) && link.exists() && list.isFile()) {
            applets = lines(readText(list));
            if (!applets.isEmpty()) return applets;
        }
        File[] old = bin.listFiles();
        if (old != null) for (File f : old) f.delete();
        Os.symlink(target, link.getAbsolutePath());
        // `libbusybox.so --list` answers "applet not found": it must be asked through a link named busybox
        Result r = exec(new String[] { link.getAbsolutePath(), "--list" }, bin, null, 15000);
        List<String> names = new ArrayList<>();
        for (String n : lines(r.out)) {
            if (n.isEmpty() || n.contains("/") || n.startsWith(".") || n.equals("busybox")
                || n.equals("ping") || n.equals("ping6")) continue; // Android's own ping resolves names and needs no raw socket
            try {
                Os.symlink(target, new File(bin, n).getAbsolutePath());
                names.add(n);
            } catch (ErrnoException ignored) { }
        }
        if (names.isEmpty()) {
            // the static BusyBox did not start here (seccomp/SELinux): fall back to Android's own toybox, always present
            File l = new File(bin, "busybox");
            if (l.exists()) l.delete();
            for (File t : new File[] { new File("/system/bin/toybox"), new File("/system/bin/toolbox") }) {
                if (!t.canExecute()) continue;
                try {
                    Result tr = exec(new String[] { t.getAbsolutePath() }, bin, null, 8000);
                    for (String n : (tr.out + " " + tr.err).trim().split("\\s+")) if (n.matches("[a-zA-Z][a-zA-Z0-9._-]*") && new File("/system/bin", n).exists() && !names.contains(n)) names.add(n);
                } catch (Exception ignored) { }
                if (!names.isEmpty()) break;
            }
            if (names.isEmpty()) for (String n : new String[] { "ls", "cat", "cp", "mv", "rm", "mkdir", "echo", "pwd", "grep", "ps", "id", "date", "df", "du", "head", "tail", "sort", "wc", "uname", "env", "ping", "netstat", "ifconfig", "chmod", "touch", "sleep" }) if (new File("/system/bin", n).exists()) names.add(n);
            if (names.isEmpty()) throw new IOException("Nenhum shell disponível: " + (r.err + r.out).trim());
            Collections.sort(names);
            applets = names; // not cached on disk, so a later update retries BusyBox
            return names;
        }
        Collections.sort(names);
        writeText(list, String.join("\n", names));
        writeText(stamp, target);
        applets = names;
        return names;
    }

    private void env(ProcessBuilder pb, int cols, int rows) {
        Map<String, String> e = pb.environment();
        String home = home().getAbsolutePath();
        e.put("HOME", home);
        e.put("PWD", home);
        e.put("PREFIX", getContext().getFilesDir().getAbsolutePath());
        e.put("TMPDIR", getContext().getCacheDir().getAbsolutePath());
        e.put("PATH", bin().getAbsolutePath() + ":/system/bin:/system/xbin");
        e.put("SHELL", shellPath());
        e.put("TERM", "dumb");
        e.put("LANG", "C.UTF-8");
        e.put("PS1", "");
        e.put("PS2", "");
        e.put("COLUMNS", String.valueOf(cols));
        e.put("LINES", String.valueOf(rows));
    }

    /* ───────── sessions ───────── */

    private final class Session {
        final String id, tag;
        final Process proc;
        final int pid;
        final OutputStream stdin;
        final File fifo; // null when mkfifo failed: programs then read the shell's own stdin
        final ExecutorService writer = Executors.newSingleThreadExecutor();
        final StringBuilder out = new StringBuilder(), err = new StringBuilder();
        final AtomicBoolean flushQueued = new AtomicBoolean();
        final CountDownLatch pumps = new CountDownLatch(2);
        FileDescriptor in; // our end of the FIFO, only touched on `writer`
        volatile boolean ended;

        Session(String id, String tag, Process proc, File fifo) {
            this.id = id; this.tag = tag; this.proc = proc; this.fifo = fifo;
            this.pid = pidOf(proc);
            this.stdin = proc.getOutputStream();
        }

        void begin() {
            io.execute(() -> pump(proc.getInputStream(), out));
            io.execute(() -> pump(proc.getErrorStream(), err));
            io.execute(this::await);
        }

        private void pump(InputStream is, StringBuilder sb) {
            CharsetDecoder dec = StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPLACE).onUnmappableCharacter(CodingErrorAction.REPLACE);
            byte[] raw = new byte[8192];
            ByteBuffer bb = ByteBuffer.allocate(8192 + 16);
            CharBuffer cb = CharBuffer.allocate(8192 + 16);
            try {
                int n;
                while ((n = is.read(raw)) != -1) {
                    if (n == 0) continue;
                    bb.put(raw, 0, n);
                    bb.flip();
                    while (true) {
                        CoderResult cr = dec.decode(bb, cb, false);
                        cb.flip();
                        append(sb, cb);
                        cb.clear();
                        if (!cr.isOverflow()) break;
                    }
                    bb.compact(); // keeps a multi-byte sequence split across reads
                }
                bb.flip();
                dec.decode(bb, cb, true);
                dec.flush(cb);
                cb.flip();
                append(sb, cb);
            } catch (IOException ignored) {
            } finally {
                pumps.countDown();
            }
        }

        private void append(StringBuilder sb, CharSequence cs) {
            if (cs.length() == 0) return;
            synchronized (this) {
                while (sb.length() > MAX_PENDING && !ended) {
                    try { wait(100); } catch (InterruptedException e) { return; }
                }
                sb.append(cs);
            }
            scheduleFlush();
        }

        void scheduleFlush() {
            if (flushQueued.compareAndSet(false, true)) {
                try { ticker.schedule(this::flush, FLUSH_MS, TimeUnit.MILLISECONDS); } catch (Exception e) { flushQueued.set(false); }
            }
        }

        private String take(StringBuilder sb) {
            if (sb.length() == 0) return null;
            int n = Math.min(sb.length(), MAX_EVENT);
            if (n < sb.length() && Character.isHighSurrogate(sb.charAt(n - 1))) n--;
            String s = sb.substring(0, n);
            sb.delete(0, n);
            return s;
        }

        /** one event per stream per tick; returns whether more is waiting */
        boolean flushOnce() {
            String o, e;
            boolean more;
            synchronized (this) {
                o = take(out);
                e = take(err);
                more = out.length() > 0 || err.length() > 0;
                notifyAll();
            }
            if (o != null) emit("out", o);
            if (e != null) emit("err", e);
            return more;
        }

        void flush() {
            flushQueued.set(false);
            if (flushOnce()) scheduleFlush();
        }

        private void emit(String stream, String text) {
            JSObject o = new JSObject();
            o.put("id", id);
            o.put("stream", stream);
            o.put("text", text);
            notifyListeners("data", o);
        }

        private void await() {
            int code = -1;
            try { code = proc.waitFor(); } catch (InterruptedException ignored) { }
            // background jobs may keep the pipes open: don't wait for them forever
            try { pumps.await(1500, TimeUnit.MILLISECONDS); } catch (InterruptedException ignored) { }
            synchronized (this) { ended = true; notifyAll(); }
            for (int i = 0; i < 64 && flushOnce(); i++) { }
            sessions.remove(id, this);
            post(() -> {
                closeIn();
                if (fifo != null) fifo.delete();
            });
            writer.shutdown();
            try { stdin.close(); } catch (IOException ignored) { }
            JSObject o = new JSObject();
            o.put("id", id);
            o.put("code", code);
            notifyListeners("exit", o);
        }

        void post(Runnable r) {
            try { writer.execute(r); } catch (Exception ignored) { /* session already over */ }
        }

        void openIn() throws ErrnoException {
            // O_RDWR: opening never blocks and the pipe lives while we hold it; O_NONBLOCK: a full pipe can't wedge us
            if (fifo != null && in == null) in = Os.open(fifo.getAbsolutePath(), OsConstants.O_RDWR | OsConstants.O_NONBLOCK, 0);
        }

        void closeIn() {
            if (in == null) return;
            try { Os.close(in); } catch (ErrnoException ignored) { }
            in = null;
        }

        /** command channel; resetInput drops anything typed ahead into the FIFO before a new command starts */
        void writeShell(final byte[] data, final boolean resetInput) {
            post(() -> {
                try {
                    if (resetInput) { closeIn(); openIn(); }
                    stdin.write(data);
                    stdin.flush();
                } catch (Exception ignored) { /* the exit event reports a dead shell */ }
            });
        }

        void writeInput(final byte[] data) {
            post(() -> {
                try {
                    if (fifo == null) { stdin.write(data); stdin.flush(); return; }
                    openIn();
                    int off = 0;
                    long deadline = System.currentTimeMillis() + 3000;
                    while (off < data.length) {
                        try {
                            off += Os.write(in, data, off, data.length - off);
                        } catch (ErrnoException e) {
                            if (e.errno != OsConstants.EAGAIN || System.currentTimeMillis() > deadline) break; // nobody reads: drop
                            Thread.sleep(20);
                        }
                    }
                } catch (Exception ignored) { }
            });
        }

        int signal(int sig) {
            if (pid <= 0) return -1;
            int n = 0;
            for (int p : descendants(pid)) {
                try { android.os.Process.sendSignal(p, sig); n++; } catch (Exception ignored) { }
            }
            return n;
        }

        void kill() {
            signal(OsConstants.SIGKILL);
            proc.destroyForcibly();
        }
    }

    private Session session(PluginCall call) {
        Session s = sessions.get(call.getString("id", ""));
        if (s == null) call.reject("Sessão encerrada", "NO_SESSION");
        return s;
    }

    /* ───────── plugin methods ───────── */

    @PluginMethod
    public void start(final PluginCall call) {
        final int cols = Math.max(20, call.getInt("cols", 80));
        final int rows = Math.max(5, call.getInt("rows", 24));
        final String tag = call.getString("tag");
        String want = call.getString("id", "");
        final String id = want != null && want.matches("[A-Za-z0-9_-]{1,40}") ? want : "t" + seq.incrementAndGet();
        io.execute(() -> {
            String warning = null;
            try {
                try { setup(); } catch (Exception e) { warning = e.getMessage(); } // falls back to /system/bin/sh
                if (!home().isDirectory()) home().mkdirs();
                if (tag != null) for (Session s : sessions.values()) if (tag.equals(s.tag)) s.kill();
                Session dup = sessions.get(id);
                if (dup != null) dup.kill();
                File fifo = new File(getContext().getCacheDir(), "shell-" + id + ".in");
                fifo.delete();
                try { Os.mkfifo(fifo.getAbsolutePath(), 0600); } catch (ErrnoException e) { fifo = null; }
                ProcessBuilder pb = new ProcessBuilder(shellPath()).directory(home());
                env(pb, cols, rows);
                if (fifo != null) pb.environment().put("VOID_IN", fifo.getAbsolutePath());
                Process p = pb.start();
                Session s = new Session(id, tag, p, fifo);
                sessions.put(id, s);
                s.begin();
                JSObject r = new JSObject();
                r.put("id", id);
                r.put("pid", s.pid);
                r.put("shell", shellPath());
                r.put("home", home().getAbsolutePath());
                r.put("bin", bin().getAbsolutePath());
                r.put("fifo", fifo != null);
                if (warning != null) r.put("warning", warning);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Não deu para abrir o shell: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void write(PluginCall call) {
        Session s = session(call);
        if (s == null) return;
        s.writeShell(call.getString("data", "").getBytes(StandardCharsets.UTF_8), call.getBoolean("resetInput", false));
        call.resolve();
    }

    @PluginMethod
    public void input(PluginCall call) {
        Session s = session(call);
        if (s == null) return;
        s.writeInput(call.getString("data", "").getBytes(StandardCharsets.UTF_8));
        call.resolve();
    }

    /** Ctrl+D: close our end of the FIFO so the running program reads EOF */
    @PluginMethod
    public void eof(PluginCall call) {
        Session s = session(call);
        if (s == null) return;
        s.post(s::closeIn);
        call.resolve();
    }

    @PluginMethod
    public void signal(final PluginCall call) {
        final Session s = session(call);
        if (s == null) return;
        final String name = call.getString("sig", "INT");
        io.execute(() -> {
            int sig;
            switch (name) {
                case "TERM": sig = OsConstants.SIGTERM; break;
                case "KILL": sig = OsConstants.SIGKILL; break;
                case "QUIT": sig = OsConstants.SIGQUIT; break;
                case "HUP": sig = OsConstants.SIGHUP; break;
                default: sig = OsConstants.SIGINT;
            }
            JSObject r = new JSObject();
            r.put("count", s.signal(sig));
            call.resolve(r);
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        final Session s = sessions.get(call.getString("id", ""));
        if (s != null) io.execute(s::kill);
        call.resolve();
    }

    /** one-shot `sh -c cmd` (tab completion, queries): never touches the interactive session */
    @PluginMethod
    public void run(final PluginCall call) {
        final String cmd = call.getString("cmd");
        final String cwd = call.getString("cwd");
        final int timeout = Math.max(500, Math.min(120000, call.getInt("timeout", 8000)));
        if (cmd == null) { call.reject("cmd ausente"); return; }
        io.execute(() -> {
            try {
                try { setup(); } catch (Exception ignored) { }
                File dir = cwd != null && new File(cwd).isDirectory() ? new File(cwd) : home();
                if (!dir.isDirectory()) dir.mkdirs();
                Result r = exec(new String[] { shellPath(), "-c", cmd }, dir, this::envDefault, timeout);
                JSObject o = new JSObject();
                o.put("code", r.code);
                o.put("out", r.out);
                o.put("err", r.err);
                o.put("timedOut", r.timedOut);
                call.resolve(o);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    private void envDefault(ProcessBuilder pb) { env(pb, 80, 24); }

    @PluginMethod
    public void info(final PluginCall call) {
        io.execute(() -> {
            JSObject r = new JSObject();
            List<String> list = Collections.emptyList();
            try { list = setup(); } catch (Exception e) { r.put("error", String.valueOf(e.getMessage())); }
            JSArray a = new JSArray();
            for (String n : list) a.put(n);
            r.put("applets", a);
            r.put("arch", String.valueOf(System.getProperty("os.arch")));
            r.put("abi", Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "");
            r.put("sdk", Build.VERSION.SDK_INT);
            r.put("bin", bin().getAbsolutePath());
            r.put("home", home().getAbsolutePath());
            r.put("prefix", getContext().getFilesDir().getAbsolutePath());
            r.put("busybox", busybox().getAbsolutePath());
            r.put("shell", shellPath());
            call.resolve(r);
        });
    }

    /** base64 → file (wget/curl -o of the JS network commands save next to the shell's cwd) */
    @PluginMethod
    public void writeFile(final PluginCall call) {
        final String path = call.getString("path");
        final String data = call.getString("data", "");
        final boolean append = call.getBoolean("append", false);
        if (path == null || !path.startsWith("/")) { call.reject("Caminho inválido"); return; }
        io.execute(() -> {
            try {
                File f = new File(path);
                File d = f.getParentFile();
                if (d != null && !d.isDirectory()) d.mkdirs();
                byte[] b = Base64.decode(data, Base64.DEFAULT);
                try (FileOutputStream o = new FileOutputStream(f, append)) { o.write(b); }
                JSObject r = new JSObject();
                r.put("size", f.length());
                r.put("path", f.getAbsolutePath());
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage(), e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        for (Session s : sessions.values()) {
            try { s.kill(); } catch (Exception ignored) { }
        }
    }

    /* ───────── helpers ───────── */

    private interface EnvFn { void apply(ProcessBuilder pb); }

    private static final class Result {
        int code = -1;
        String out = "", err = "";
        boolean timedOut;
    }

    private Result exec(String[] cmd, File dir, EnvFn envFn, int timeoutMs) throws Exception {
        ProcessBuilder pb = new ProcessBuilder(cmd).directory(dir);
        if (envFn != null) envFn.apply(pb);
        final Process p = pb.start();
        try { p.getOutputStream().close(); } catch (IOException ignored) { }
        final ByteArrayOutputStream o = new ByteArrayOutputStream(), e = new ByteArrayOutputStream();
        Future<?> fo = io.submit(() -> copy(p.getInputStream(), o, 2 << 20));
        Future<?> fe = io.submit(() -> copy(p.getErrorStream(), e, 256 << 10));
        Result r = new Result();
        if (p.waitFor(timeoutMs, TimeUnit.MILLISECONDS)) {
            r.code = p.exitValue();
        } else {
            r.timedOut = true;
            int pid = pidOf(p);
            if (pid > 0) for (int k : descendants(pid)) { try { android.os.Process.sendSignal(k, OsConstants.SIGKILL); } catch (Exception ignored) { } }
            p.destroyForcibly();
        }
        try { fo.get(1500, TimeUnit.MILLISECONDS); } catch (Exception ignored) { }
        try { fe.get(500, TimeUnit.MILLISECONDS); } catch (Exception ignored) { }
        r.out = o.toString("UTF-8");
        r.err = e.toString("UTF-8");
        return r;
    }

    /** copies up to `limit` bytes, then keeps draining so the child never blocks on a full pipe */
    private static void copy(InputStream in, ByteArrayOutputStream out, int limit) {
        byte[] b = new byte[8192];
        int n, total = 0;
        try {
            while ((n = in.read(b)) != -1) {
                if (total < limit) out.write(b, 0, Math.min(n, limit - total));
                total += n;
            }
        } catch (IOException ignored) { }
    }

    private static int pidOf(Process p) {
        try { // API 33+
            Object v = Process.class.getMethod("pid").invoke(p);
            if (v instanceof Number && ((Number) v).intValue() > 0) return ((Number) v).intValue();
        } catch (Throwable ignored) { }
        try { // Android's UNIXProcess prints "Process[pid=123, hasExited=false]"
            Matcher m = Pattern.compile("pid=(\\d+)").matcher(String.valueOf(p));
            if (m.find()) return Integer.parseInt(m.group(1));
        } catch (Throwable ignored) { }
        try {
            Field f = p.getClass().getDeclaredField("pid");
            f.setAccessible(true);
            return f.getInt(p);
        } catch (Throwable ignored) { }
        return -1;
    }

    /** every process below `root` (children first level first), read from /proc/<pid>/stat */
    private static List<Integer> descendants(int root) {
        Map<Integer, List<Integer>> kids = new HashMap<>();
        File[] all = new File("/proc").listFiles();
        if (all != null) {
            for (File f : all) {
                String name = f.getName();
                if (name.isEmpty() || !Character.isDigit(name.charAt(0))) continue;
                try {
                    String st = readText(new File(f, "stat"));
                    int close = st.lastIndexOf(')');
                    if (close < 0) continue;
                    String[] parts = st.substring(close + 2).split(" ");
                    int ppid = Integer.parseInt(parts[1]);
                    List<Integer> l = kids.get(ppid);
                    if (l == null) { l = new ArrayList<>(); kids.put(ppid, l); }
                    l.add(Integer.parseInt(name));
                } catch (Exception ignored) { }
            }
        }
        List<Integer> out = new ArrayList<>();
        Deque<Integer> q = new ArrayDeque<>();
        q.add(root);
        while (!q.isEmpty()) {
            List<Integer> c = kids.get(q.poll());
            if (c == null) continue;
            for (Integer k : c) {
                if (k == root || out.contains(k)) continue;
                out.add(k);
                q.add(k);
            }
        }
        return out;
    }

    private static String readText(File f) {
        if (!f.exists()) return "";
        try (FileInputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) != -1) b.write(buf, 0, n);
            return b.toString("UTF-8");
        } catch (IOException e) {
            return "";
        }
    }

    private static void writeText(File f, String s) throws IOException {
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(s.getBytes(StandardCharsets.UTF_8)); }
    }

    private static List<String> lines(String s) {
        List<String> l = new ArrayList<>();
        for (String x : s.split("\n")) { x = x.trim(); if (!x.isEmpty()) l.add(x); }
        return l;
    }
}
