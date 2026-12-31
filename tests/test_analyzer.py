"""Audios rotos, extremos y maliciosos. python -m unittest discover tests"""
import http.server, json, os, struct, subprocess, sys, tempfile, threading, time, unittest, wave
import numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "analyzer")
sys.path.insert(0, ROOT)
import analyzer as A
R = np.random.default_rng(1)


class Files(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.d = self.tmp.name; self.addCleanup(self.tmp.cleanup)

    def path(self, n): return os.path.join(self.d, n)

    def wav(self, n, x, sr=44100, ch=1):
        with wave.open(self.path(n), "wb") as f:
            f.setnchannels(ch); f.setsampwidth(2); f.setframerate(sr); f.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
        return self.path(n)

    def raw(self, n, b):
        with open(self.path(n), "wb") as f: f.write(b)
        return self.path(n)

    def rejects(self, p):
        with self.assertRaises(A.AudioError): A.load(p)

    def works(self, p):
        d = A.panel_data(A.load(p), "x"); json.dumps(d, allow_nan=False)
        self.assertTrue(30 <= d["bpm"] <= 400); return d

    def test_empty_short_and_silent(self):
        for n, x in (("a.wav", np.zeros(0)), ("b.wav", np.ones(1)), ("c.wav", R.normal(size=20000)), ("d.wav", np.zeros(441000))):
            with self.subTest(n): self.rejects(self.wav(n, x))

    def test_strange_audio(self):
        for n, x in (("noise.wav", R.normal(size=60000) * .3), ("dc.wav", np.ones(441000)), ("click.wav", np.r_[np.zeros(200000), 1, np.zeros(200000)])):
            with self.subTest(n): self.works(self.wav(n, x))
        self.works(self.wav("stereo.wav", R.normal(size=160000) * .3, 8000, 2))

    def test_nan_and_infinity(self):
        x = (R.normal(size=200000) * .3).astype("<f4"); x[::7] = np.nan; x[1::9] = np.inf; d = x.tobytes()
        self.works(self.raw("nan.wav", b"RIFF" + struct.pack("<I", 36 + len(d)) + b"WAVEfmt " + struct.pack("<IHHIIHH", 16, 3, 1, 44100, 176400, 4, 32) + b"data" + struct.pack("<I", len(d)) + d))

    def test_broken_files(self):
        self.rejects(self.raw("random.wav", R.bytes(50000))); self.rejects(self.raw("empty.mp3", b""))
        self.rejects(self.path("missing.wav")); self.rejects(self.d)
        with open(self.wav("ok.wav", R.normal(size=90000)), "rb") as f: self.rejects(self.raw("cut.wav", f.read()[:30]))

    def test_name_cannot_run_commands(self):
        for n in ("a & echo hi ; $(touch hacked) `touch hacked` ' ñ 音.wav", "-version.wav", "%PATH%.wav"):
            with self.subTest(n): self.works(self.wav(n, R.normal(size=60000) * .3))
        self.assertFalse(os.path.exists(self.path("hacked")) or os.path.exists("hacked"))

    def test_never_opens_the_network_or_other_files(self):
        hits = []

        class H(http.server.BaseHTTPRequestHandler):
            def do_GET(s): hits.append(s.path); s.send_response(404); s.end_headers()
            def log_message(s, *a): pass
        srv = http.server.HTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
        self.addCleanup(srv.server_close); self.addCleanup(srv.shutdown)
        u = f"http://127.0.0.1:{srv.server_port}"; ok = self.wav("other.wav", R.normal(size=90000) * .3)
        self.rejects(u + "/a.wav"); self.rejects("concat:" + ok + "|" + ok)
        self.rejects(self.raw("hls.wav", f"#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n{u}/x.ts\n#EXT-X-ENDLIST\n".encode()))
        self.rejects(self.raw("list.m3u8", f"#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n{u}/y.ts\n#EXT-X-ENDLIST\n".encode()))
        self.rejects(self.raw("concat.wav", b"ffconcat version 1.0\nfile 'other.wav'\n"))
        self.assertEqual(hits, [])

    def test_long_file_stops_quickly(self):
        p = self.path("long.flac")
        subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "anoisesrc=d=7200:a=0.2:r=8000", p], check=True)
        t = time.time(); self.rejects(p); self.assertLess(time.time() - t, 30)

    def test_command_line_reports_errors_as_json(self):
        q = subprocess.run([sys.executable, os.path.join(ROOT, "analyzer.py"), self.path("no.wav"), self.path("o.json")], capture_output=True, text=True)
        self.assertEqual(q.returncode, 1); self.assertIn("error", json.loads(q.stdout)); self.assertEqual(q.stderr, "")


class Rhythm(unittest.TestCase):
    def test_finds_the_beat(self):
        x = np.zeros(20 * A.SR); t = np.arange(int(.16 * A.SR)) / A.SR; true = np.arange(0, 19, 60 / 130)
        for s in true:
            i = int(s * A.SR); x[i:i + len(t)] += np.sin(2 * np.pi * np.cumsum(50 + 170 * np.exp(-t * 45)) / A.SR) * np.exp(-t * 26)
        d = A.panel_data(x.astype(np.float32), "x"); hits = [m["t"] for m in d["marks"] if m["k"] == "g" and m["n"] <= 3]
        self.assertAlmostEqual(d["bpm"], 130, delta=.3)
        self.assertGreater(sum(any(abs(a - b) < .04 for b in hits) for a in true) / len(true), .95)


if __name__ == "__main__":
    unittest.main()
