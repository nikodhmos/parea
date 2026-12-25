package gr.parea.app;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.security.SecureRandom;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/** The two ways the phone talks to the server: sending a position, and an open line for alerts. */
final class Wire {
    private Wire() { }

    /** The link was cancelled: sharing was switched off, or the person was removed. */
    static final class Gone extends IOException { }

    interface Ear { void heard(String text); }

    /** The HTTP status, or -1 when there was no connection, and what the server said. */
    static final class Answer {
        final int code;
        final String text;
        Answer(int code, String text) { this.code = code; this.text = text; }
    }

    static int post(String link, String json) { return send(link, json).code; }

    static Answer send(String link, String json) {
        HttpURLConnection c = null;
        try {
            byte[] body = json.getBytes("UTF-8");
            c = (HttpURLConnection) new URL(link).openConnection();
            c.setConnectTimeout(12000);
            c.setReadTimeout(12000);
            c.setInstanceFollowRedirects(false);
            c.setRequestMethod("POST");
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("X-Sent", String.valueOf(System.currentTimeMillis()));   // lets the server see if this clock is wrong
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(body.length);
            OutputStream out = c.getOutputStream();
            out.write(body);
            out.close();
            int code = c.getResponseCode();
            InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream said = new ByteArrayOutputStream();
            if (in != null) {
                byte[] part = new byte[1024];
                for (int n; (n = in.read(part)) > 0; ) if (said.size() < 65536) said.write(part, 0, n);   // to the end, so the connection can be reused
                in.close();
            }
            return new Answer(code, said.toString("UTF-8"));
        } catch (Exception e) {
            if (c != null) c.disconnect();
            return new Answer(-1, "");
        }
    }

    /** One WebSocket connection. Reads until it breaks; {@link #poke} asks if it is still alive. */
    static final class Line {
        private final SecureRandom random = new SecureRandom();
        private volatile Socket socket;
        private volatile OutputStream out;
        private InputStream in;
        private volatile long heardAt, askedAt;

        void open(String link, Ear ear) throws IOException {
            URL u = new URL(link);
            boolean secure = "https".equals(u.getProtocol());
            int port = u.getPort() > 0 ? u.getPort() : secure ? 443 : 80;
            Socket plain = new Socket();
            socket = plain;
            plain.connect(new InetSocketAddress(u.getHost(), port), 15000);
            plain.setSoTimeout(20000);
            if (secure) {
                SSLSocketFactory f = (SSLSocketFactory) SSLSocketFactory.getDefault();
                SSLSocket s = (SSLSocket) f.createSocket(plain, u.getHost(), port, true);
                socket = s;
                s.startHandshake();
                if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(u.getHost(), s.getSession())) throw new IOException("wrong certificate");
            }
            Socket s = socket;
            s.setTcpNoDelay(true);
            s.setKeepAlive(true);
            byte[] key = new byte[16];
            random.nextBytes(key);
            in = new BufferedInputStream(s.getInputStream());
            OutputStream o = s.getOutputStream();
            o.write(("GET " + u.getPath() + " HTTP/1.1\r\nHost: " + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "")
                    + "\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nX-Parea: 3\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: "
                    + base64(key) + "\r\n\r\n").getBytes("US-ASCII"));
            o.flush();
            String status = headerLine();
            while (headerLine().length() > 0) { /* skip the rest of the header */ }
            if (status.contains(" 404") || status.contains(" 410")) throw new Gone();
            if (!status.contains(" 101")) throw new IOException(status);
            heardAt = System.currentTimeMillis();
            askedAt = 0;
            out = o;
            s.setSoTimeout(0);

            ByteArrayOutputStream message = new ByteArrayOutputStream();
            while (true) {
                int first = next(), op = first & 15, second = next();
                long size = second & 127;
                if (size == 126) size = (next() << 8) | next();
                else if (size == 127) { size = 0; for (int i = 0; i < 8; i++) size = (size << 8) | next(); }
                if (size < 0 || size > 65536) throw new IOException("too long");
                byte[] part = new byte[(int) size];
                for (int at = 0; at < part.length; ) {
                    int n = in.read(part, at, part.length - at);
                    if (n < 0) throw new EOFException();
                    at += n;
                }
                heardAt = System.currentTimeMillis();
                if (op == 8) {
                    int code = part.length > 1 ? ((part[0] & 255) << 8) | (part[1] & 255) : 0;
                    if (code == 4001) throw new Gone();
                    throw new IOException("closed " + code);
                }
                if (op == 9) { write(10, part); continue; }
                if (op == 10) continue;
                message.write(part, 0, part.length);
                if ((first & 128) == 0) continue;
                String text = message.toString("UTF-8");
                message.reset();
                if (!"pong".equals(text)) ear.heard(text);
            }
        }

        /** Every few minutes: ask "still there?". The server also takes it as the moment to hand over what we missed. */
        void poke(boolean deaf) {
            if (out == null) return;
            giveUp();
            askedAt = System.currentTimeMillis();
            say(deaf ? "{\"_type\":\"alive\",\"deaf\":true}" : "{\"_type\":\"alive\"}");
        }

        /** Hang up if the last question was never answered. */
        void giveUp() { if (askedAt > 0 && heardAt < askedAt) close(); }

        /** Say something on the open line. False if it could not be handed over. */
        boolean say(String text) {
            try { write(1, text.getBytes("UTF-8")); return true; } catch (IOException e) { close(); return false; }
        }

        boolean isOpen() { return out != null; }

        void close() {
            out = null;
            Socket s = socket;
            if (s != null) try { s.close(); } catch (IOException e) { /* already closed */ }
        }

        private synchronized void write(int op, byte[] body) throws IOException {
            OutputStream o = out;
            if (o == null || body.length > 65535) throw new IOException("closed");
            int head = body.length < 126 ? 2 : 4;
            byte[] mask = new byte[4], frame = new byte[head + 4 + body.length];
            random.nextBytes(mask);
            frame[0] = (byte) (128 | op);
            frame[1] = (byte) (128 | (head == 2 ? body.length : 126));
            if (head == 4) { frame[2] = (byte) (body.length >> 8); frame[3] = (byte) body.length; }
            System.arraycopy(mask, 0, frame, head, 4);
            for (int i = 0; i < body.length; i++) frame[head + 4 + i] = (byte) (body[i] ^ mask[i & 3]);
            o.write(frame);
            o.flush();
        }

        private int next() throws IOException {
            int b = in.read();
            if (b < 0) throw new EOFException();
            return b;
        }

        private String headerLine() throws IOException {
            StringBuilder s = new StringBuilder();
            for (int c; (c = next()) != '\n'; ) {
                if (c != '\r') s.append((char) c);
                if (s.length() > 8192) throw new IOException("header");
            }
            return s.toString();
        }
    }

    static String base64(byte[] b) {
        String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < b.length; i += 3) {
            int v = (b[i] & 255) << 16 | (i + 1 < b.length ? (b[i + 1] & 255) << 8 : 0) | (i + 2 < b.length ? b[i + 2] & 255 : 0);
            s.append(abc.charAt(v >> 18)).append(abc.charAt(v >> 12 & 63))
                    .append(i + 1 < b.length ? abc.charAt(v >> 6 & 63) : '=').append(i + 2 < b.length ? abc.charAt(v & 63) : '=');
        }
        return s.toString();
    }
}
