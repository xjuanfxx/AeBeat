"""El plugin de Cinema 4D con un c4d de mentira. python -m unittest discover tests"""
import http.client, importlib.util, json, os, sys, threading, time, types, unittest
from importlib.machinery import SourceFileLoader
from unittest import mock
PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "cinema4d", "aebeat.pyp")


class Item(dict):
    """BaseList2D minimo: parametros, contenedor y lista enlazada."""
    def __init__(self, kind=0, name="", **k): super().__init__(k); self.kind, self.name, self.data, self.tracks, self.bit, self.id = kind, name, {}, [], False, os.urandom(8)
    def __missing__(self, k): return None
    __hash__, __eq__, __bool__ = object.__hash__, object.__eq__, lambda s: True
    def GetType(self): return self.kind
    def GetCTracks(self): return self.tracks
    def GetDown(self): return None
    def GetNext(self): return self.list[self.list.index(self) + 1] if self.list.index(self) + 1 < len(self.list) else None
    def GetBit(self, _): return self.bit
    def FindUniqueID(self, _): return self.id
    def GetDataInstance(self): return self
    def GetContainer(self, i): return self.data.get(i, Box())
    def SetContainer(self, i, v): self.data[i] = v
    def Remove(self): self.list.remove(self)


class Box(dict):
    def GetString(self, i): return self.get(i, "")
    SetString = dict.__setitem__


class Time:
    def __init__(self, n=0, d=1): self.v = n / d
    def Get(self): return self.v
    def GetFrame(self, fps): return round(self.v * fps)


class Doc(Item):
    def __init__(self): super().__init__(); self.objects, self.markers, self.undo = [], [], []
    def GetFirstObject(self): return self.objects[0] if self.objects else None
    def GetDocumentPath(self): return ""
    def GetDocumentName(self): return "scene"
    def GetFps(self): return 30
    def GetMinTime(self): return Time()
    def GetMaxTime(self): return Time(20)
    def StartUndo(self): self.undo.append("start")
    def EndUndo(self): self.undo.append("end")
    def AddUndo(self, kind, _): self.undo.append(kind)


def load():
    c = types.ModuleType("c4d")
    for i, n in enumerate("CTsound CID_SOUND_NAME CID_SOUND_START BIT_ACTIVE MAXON_CREATOR_ID TLMARKER_COLOR TLMARKER_LENGTH UNDOTYPE_DELETEOBJ UNDOTYPE_NEWOBJ UNDOTYPE_CHANGE_SMALL FILESELECTTYPE_ANYTHING FILESELECT_LOAD".split()): setattr(c, n, 100 + i)
    c.gui, c.plugins = types.SimpleNamespace(GeDialog=object), types.SimpleNamespace(CommandData=object); c.BaseTime, c.BaseContainer, c.Vector, c.EventAdd = Time, Box, lambda *v: v, lambda: None
    c.doc = Doc(); c.storage = types.SimpleNamespace(LoadDialog=lambda *a: None)

    def marker(doc, _, t, name): m = Item(name=name, time=t); m.list = doc.markers; doc.markers.append(m); return m
    c.documents = types.SimpleNamespace(GetActiveDocument=lambda: c.doc, GetFirstMarker=lambda d: d.markers[0] if d.markers else None, AddMarker=marker)
    loader = SourceFileLoader("aebeat_c4d", PATH)
    with mock.patch.dict(sys.modules, c4d=c), mock.patch.object(sys, "dont_write_bytecode", True):
        m = importlib.util.module_from_spec(importlib.util.spec_from_loader("aebeat_c4d", loader)); loader.exec_module(m)
    return m, c


def sound(c, path=PATH, start=0.0):
    o, t = Item(name="song"), Item(c.CTsound); t[c.CID_SOUND_NAME], t[c.CID_SOUND_START] = path, Time(start); o.tracks, o.list = [t], c.doc.objects; c.doc.objects.append(o); return o, t


class Scene(unittest.TestCase):
    def setUp(self): self.m, self.c = load()
    def lane(self, k, marks, on=True): return {"k": k, "on": on, "color": "#ff8000", "marks": marks}
    def add(self, *lanes): s = self.m.song(None); return self.m.add({**s, "lanes": list(lanes)})
    def stops(self, text, f, *a):
        with self.assertRaisesRegex(self.m.Stop, text): f(*a)

    def test_markers_fall_on_the_nearest_frame(self):
        sound(self.c, start=1.0); r = self.add(self.lane("g", [[.03, 0], [.031, 0], [.61, 0], [40, 0]]), self.lane("x", [[2, 1.27]]))
        self.assertEqual(r, {"added": 4, "skipped": 1, "comp": "scene"}); self.assertEqual([x["time"].GetFrame(30) for x in self.c.doc.markers], [31, 48, 1230, 90])
        self.assertEqual(self.c.doc.markers[3][self.c.TLMARKER_LENGTH].GetFrame(30), 38); self.assertEqual(self.c.doc.markers[0][self.c.TLMARKER_COLOR], (1, 128 / 255, 0)); self.assertEqual((self.c.doc.undo[0], self.c.doc.undo[-1], self.c.doc.undo.count("start")), ("start", "end", 1))

    def test_adding_again_replaces_only_its_own(self):
        _, t = sound(self.c); self.c.documents.AddMarker(self.c.doc, None, Time(5), "mine"); self.add(self.lane("g", [[1, 0], [2, 0]]))
        t.id = os.urandom(8)  # Cinema 4D da otra identidad al reabrir la escena
        self.add(self.lane("g", [[3, 0]]), self.lane("s", [[4, 0]], False)); self.assertEqual([m.name for m in self.c.doc.markers], ["mine", "Hit"])

    def test_removes_only_its_own(self):
        sound(self.c); d = self.c.doc; self.c.documents.AddMarker(d, None, Time(5), "mine"); self.assertEqual(self.m.remove(None), {"removed": 0, "comp": "scene"}); self.assertEqual(d.undo, [])
        self.add(self.lane("g", [[1, 0], [2, 0]]), self.lane("x", [[3, 1]])); d.undo.clear(); self.assertEqual(self.m.remove(None)["removed"], 3)
        self.assertEqual([m.name for m in d.markers], ["mine"]); self.assertEqual((d.undo[0], d.undo[-1], len(d.undo)), ("start", "end", 5))

    def test_explains_what_is_wrong(self):
        self.stops("Choose a song", self.m.song, None); o, t = sound(self.c, "/missing/a.wav"); self.stops("missing", self.m.song, None); t[self.c.CID_SOUND_NAME] = PATH; s = self.m.song(None)
        sound(self.c); self.stops("several", self.m.song, None); o.bit = True; self.assertEqual(self.m.song(None), s)
        self.c.doc.objects.clear(); self.stops("not in the scene", self.m.add, {**s, "lanes": []}); self.c.doc = Doc(); self.stops("another scene", self.m.add, {**s, "lanes": []})

    def test_bad_data_never_touches_the_scene(self):
        sound(self.c)
        for bad in (self.lane("z", []), self.lane("g", [[float("nan"), 0]]), self.lane("g", [[-1, 0]]), self.lane("g", [[0, 0]] * 20001), self.lane("g", [["x", 0]]), {"k": "g"}):
            with self.subTest(str(bad)[:40]), self.assertRaises((ValueError, KeyError)): self.add(bad)
        self.assertEqual((self.c.doc.markers, self.c.doc.undo), ([], []))


class Local(unittest.TestCase):
    def setUp(self):
        self.m, self.c = load(); self.b = self.m.Bridge(); self.alive = True; self.addCleanup(self.b.close); self.addCleanup(setattr, self, "alive", False)
        def main():
            while self.alive: self.b.work(); time.sleep(.005)
        threading.Thread(target=main, daemon=True).start()

    def ask(self, method, path, body=None, **h):
        q = http.client.HTTPConnection("127.0.0.1", self.b.server.server_port, timeout=5); self.addCleanup(q.close); q.request(method, path, body, {k.replace("_", "-"): v for k, v in h.items()}); r = q.getresponse(); return r.status, r.read()

    def test_serves_only_the_panel_and_only_with_the_key(self):
        k = "/" + self.b.key; self.assertEqual(self.ask("GET", k + "/index.html?host=c4d")[0], 200)
        for p in ("/index.html", "/x/index.html", k, k + "/", k + "/audio", k + "/../aebeat.pyp", k + "/js/../../cinema4d/aebeat.pyp", k + "/js/%2e%2e/index.html", k + "/CSXS/manifest.xml", "/%C3%B1/index.html"):
            with self.subTest(p): self.assertEqual(self.ask("GET", p)[0], 404)
        self.assertEqual(self.ask("GET", k + "/index.html", Host="evil.com")[0], 404)

    def test_other_pages_cannot_give_orders(self):
        u, o, j = f"/{self.b.key}/song", "http://" + self.b.host, "application/json"; ok = dict(Origin=o, Content_Type=j)
        s, r = self.ask("POST", u, "{}", **ok); self.assertEqual(s, 200); self.assertIn("Choose a song", json.loads(r)["error"])
        for h in ({}, dict(Origin="https://evil.com", Content_Type=j), dict(Origin="null", Content_Type=j), dict(Origin=o, Content_Type="text/plain")):
            with self.subTest(h): self.assertEqual(self.ask("POST", u, "{}", **h)[0], 404)
        self.assertEqual(self.ask("POST", u, "{{", **ok)[0], 400); self.assertEqual(self.ask("POST", u, "{}", Content_Length="99999999", **ok)[0], 413); self.assertEqual(self.ask("POST", f"/{self.b.key}/exec", "{}", **ok)[0], 404)

    def test_opens_only_known_links(self):
        u, h = f"/{self.b.key}/link", dict(Origin="http://" + self.b.host, Content_Type="application/json")
        with mock.patch.object(self.m.webbrowser, "open") as w:
            for bad in ("file:///c:/", "https://evil.com", None): self.assertIn("error", json.loads(self.ask("POST", u, json.dumps({"id": bad}), **h)[1]))
            w.assert_not_called(); self.ask("POST", u, '{"id":"repo"}', **h); w.assert_called_once_with("https://github.com/xjuanfxx/AeBeat")


if __name__ == "__main__":
    unittest.main()
