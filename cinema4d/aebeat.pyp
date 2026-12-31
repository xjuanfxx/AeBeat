"""AeBeat para Cinema 4D. Muestra el mismo panel que en After Effects y crea los marcadores de la escena.

El panel es una pagina que solo sirve este plugin, en 127.0.0.1 y detras de una clave nueva en cada apertura.
Cinema 4D solo se puede tocar desde su hilo principal: el servidor deja los encargos en una cola y el dialogo los atiende."""
import json, math, os, queue, secrets, shutil, threading, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import c4d

PLUGIN_ID = 1077563  # registrado en Maxon para AeBeat
HERE = os.path.dirname(os.path.abspath(__file__))
PANEL = next((p for p in (os.path.join(HERE, "panel"), os.path.join(HERE, "..", "extension")) if os.path.isfile(os.path.join(p, "index.html"))), None)
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".ttf": "font/ttf", ".otf": "font/otf"}
LINKS = {"author": "https://xjuanfx.com/socials", "repo": "https://github.com/xjuanfxx/AeBeat", "releases": "https://github.com/xjuanfxx/AeBeat/releases/latest"}
NAMES = {"g": "Hit", "s": "Snare", "x": "Impact", "b": "Beat"}
MAX_AUDIO, MAX_BODY, MAX_MARKS = 500 * 1024 * 1024, 8 * 1024 * 1024, 20000
OWNER, KIND = 1, 2  # datos que AeBeat guarda en la escena: de que cancion es cada marcador suyo


class Stop(Exception):
    """Un problema que el usuario puede resolver: su texto se muestra tal cual."""


# ---- la escena ----
def children(o):
    while o:
        yield o
        yield from children(o.GetDown())
        o = o.GetNext()


def sounds(items):
    return [(o, t) for o in items for t in o.GetCTracks() if t.GetType() == c4d.CTsound and t[c4d.CID_SOUND_NAME]]


def sound_path(doc, track):
    name = str(track[c4d.CID_SOUND_NAME])
    folder = doc.GetDocumentPath()
    for p in [name] + ([os.path.join(folder, name), os.path.join(folder, "tex", os.path.basename(name))] if folder else []):
        if os.path.isabs(p) and os.path.isfile(p):
            return p
    raise Stop(f'The file "{os.path.basename(name)}" is missing. Relink it in the sound track and try again.')


def find_sound(doc):
    every = sounds(children(doc.GetFirstObject()))
    if len(every) > 1:
        picked = [(o, t) for o, t in every if o.GetBit(c4d.BIT_ACTIVE) or t.GetBit(c4d.BIT_ACTIVE)]
        if len(picked) != 1:
            raise Stop("This scene has several sounds. Select only the object that has your song.")
        return picked[0]
    return every[0] if every else None


def add_sound(doc, path):
    """Pone la cancion en la escena: un nulo con una pista de sonido desde el cuadro 0."""
    null = c4d.BaseObject(c4d.Onull)
    null.SetName(os.path.splitext(os.path.basename(path))[0])
    track = c4d.CTrack(null, c4d.DescID(c4d.DescLevel(c4d.CTsound, c4d.CTsound, 0)))
    doc.StartUndo()
    doc.InsertObject(null)
    doc.AddUndo(c4d.UNDOTYPE_NEWOBJ, null)
    null.InsertTrackSorted(track)
    track[c4d.CID_SOUND_NAME] = path
    track[c4d.CID_SOUND_ONOFF] = True
    doc.EndUndo()
    c4d.EventAdd()
    return null, track


def song(_):
    doc = c4d.documents.GetActiveDocument()
    found = find_sound(doc)
    if not found:
        path = c4d.storage.LoadDialog(c4d.FILESELECTTYPE_ANYTHING, "Choose your song", c4d.FILESELECT_LOAD)
        if not path:
            raise Stop("Choose a song, or add one to the scene as a sound track.")
        found = add_sound(doc, path)
    owner, track = found
    path = sound_path(doc, track)
    if os.path.getsize(path) > MAX_AUDIO:
        raise Stop("The file is larger than 500 MB. Use a WAV or MP3 with only the song.")
    Bridge.audio = path
    return {"name": os.path.basename(path), "comp": key(doc), "layer": key(track)}


def key(item):
    """Identifica un elemento mientras viva la escena, aunque cambie de nombre."""
    return bytes(item.FindUniqueID(c4d.MAXON_CREATOR_ID) or b"").hex() or str(item.GetGUID())


def owner_of(item):
    return item.GetDataInstance().GetContainer(PLUGIN_ID).GetString(OWNER)


def mark_as(item, owner, kind=""):
    tag = c4d.BaseContainer()
    tag.SetString(OWNER, owner)
    tag.SetString(KIND, kind)
    item.GetDataInstance().SetContainer(PLUGIN_ID, tag)


def markers(doc):
    m = c4d.documents.GetFirstMarker(doc)
    while m:
        yield m
        m = m.GetNext()


def clean(a):
    """Los datos llegan de la pagina: se comprueban antes de tocar la escena."""
    lanes = []
    for lane in a["lanes"]:
        k = lane["k"]
        color = [int(lane["color"][i:i + 2], 16) / 255 for i in (1, 3, 5)]
        marks = [(float(t), float(n)) for t, n in lane["marks"]] if lane["on"] else []
        if k not in NAMES or len(marks) > MAX_MARKS or not all(math.isfinite(v) and 0 <= v <= 3600 for m in marks for v in m):
            raise ValueError("bad markers")
        lanes.append((k, c4d.Vector(*color), marks))
    return lanes


def add(a):
    lanes, doc = clean(a), c4d.documents.GetActiveDocument()
    if key(doc) != a["comp"]:
        raise Stop("You switched to another scene. Go back to the one with your song, or analyze this one.")
    track = next((t for _, t in sounds(children(doc.GetFirstObject())) if key(t) == a["layer"]), None)
    if not track:
        raise Stop("The song is not in the scene anymore. Analyze it again.")
    start = track[c4d.CID_SOUND_START]
    start, fps = start.Get() if start else 0.0, doc.GetFps()
    first, last = doc.GetMinTime().GetFrame(fps), doc.GetMaxTime().GetFrame(fps)
    added = outside = 0
    doc.StartUndo()
    try:
        # la identidad que da Cinema 4D cambia al reabrir la escena: la cancion lleva una propia, que se guarda con ella
        owner = owner_of(track)
        if not owner:
            owner = secrets.token_hex(8)
            doc.AddUndo(c4d.UNDOTYPE_CHANGE_SMALL, track)
            mark_as(track, owner)
        for m in list(markers(doc)):
            if owner_of(m) == owner:
                doc.AddUndo(c4d.UNDOTYPE_DELETEOBJ, m)
                m.Remove()
        for k, color, marks in lanes:
            used = set()
            for t, length in marks:
                frame = round((start + t) * fps)
                if frame in used:
                    continue
                used.add(frame)
                m = c4d.documents.AddMarker(doc, None, c4d.BaseTime(frame, fps), NAMES[k])
                if not m:
                    raise Stop("Cinema 4D couldn't create the markers.")
                m[c4d.TLMARKER_COLOR] = color
                if length > 0:
                    m[c4d.TLMARKER_LENGTH] = c4d.BaseTime(max(1, round(length * fps)), fps)
                mark_as(m, owner, k)
                doc.AddUndo(c4d.UNDOTYPE_NEWOBJ, m)
                added += 1
                outside += not first <= frame <= last
    finally:
        doc.EndUndo()
        c4d.EventAdd()
    return {"added": added, "skipped": outside, "comp": doc.GetDocumentName()}


def remove(_):
    """Quita de la escena abierta los marcadores de AeBeat, de cualquier cancion."""
    doc = c4d.documents.GetActiveDocument()
    mine = [m for m in markers(doc) if owner_of(m)]
    if mine:
        doc.StartUndo()
        for m in mine:
            doc.AddUndo(c4d.UNDOTYPE_DELETEOBJ, m)
            m.Remove()
        doc.EndUndo()
        c4d.EventAdd()
    return {"removed": len(mine), "comp": doc.GetDocumentName()}


def link(a):
    webbrowser.open(LINKS[a["id"]])
    return {}


# ---- la pagina ----
class Bridge:
    """Servidor local. Responde solo a quien trae la clave y pide por la direccion exacta."""
    audio = None
    jobs = {"song": song, "add": add, "remove": remove, "link": link}

    def __init__(self):
        self.key, self.queue = secrets.token_urlsafe(32), queue.Queue()
        self.files = {}
        for folder, _, names in os.walk(PANEL):
            for n in names:
                p = os.path.join(folder, n)
                if os.path.splitext(n)[1] in TYPES:
                    self.files[os.path.relpath(p, PANEL).replace(os.sep, "/")] = p
        for port in (47831, 47832, 47833, 0):  # el mismo puerto conserva los ajustes guardados
            try:
                self.server = Server(("127.0.0.1", port), handler(self))
                break
            except OSError:
                if not port:
                    raise
        self.host = f"127.0.0.1:{self.server.server_port}"
        self.url = f"http://{self.host}/{self.key}/index.html?host=c4d"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def ask(self, name, arg):
        done, box = threading.Event(), {}
        self.queue.put((name, arg, done, box))
        return box if done.wait(900) else {"error": "Cinema 4D is busy. Try again."}

    def work(self):
        """En el hilo principal: atiende lo que haya en la cola."""
        while True:
            try:
                name, arg, done, box = self.queue.get_nowait()
            except queue.Empty:
                return
            try:
                box.update(self.jobs[name](arg))
            except Stop as e:
                box["error"] = str(e)
            except Exception as e:
                box["error"] = f"Cinema 4D says: {e}"
            done.set()

    def close(self):
        threading.Thread(target=lambda: (self.server.shutdown(), self.server.server_close()), daemon=True).start()
        while not self.queue.empty():
            _, _, done, box = self.queue.get_nowait()
            box["error"] = "The panel was closed."
            done.set()


class Server(ThreadingHTTPServer):
    daemon_threads, allow_reuse_address = True, False

    def handle_error(self, *_):
        pass  # el panel se cerro a media descarga


def handler(bridge):
    class Handler(BaseHTTPRequestHandler):
        server_version, sys_version, timeout = "AeBeat", "", 60

        def log_message(self, *_):
            pass

        def reply(self, status, kind="text/plain", length=0):
            self.send_response(status)
            for k, v in (("Content-Type", kind), ("Content-Length", str(length)), ("Cache-Control", "no-store"), ("Referrer-Policy", "no-referrer"),
                         ("X-Content-Type-Options", "nosniff"), ("Cross-Origin-Resource-Policy", "same-origin")):
                self.send_header(k, v)
            self.end_headers()

        def route(self):
            """Lo pedido despues de la clave, o None si no viene de este panel."""
            parts = self.path.split("?")[0].split("/", 2)
            ok = self.headers.get("Host") == bridge.host and len(parts) == 3 and secrets.compare_digest(parts[1].encode(), bridge.key.encode())
            return parts[2] if ok else None

        def send_file(self, path, kind):
            try:
                f = open(path, "rb")
            except OSError:
                return self.reply(404)
            with f:
                self.reply(200, kind, os.fstat(f.fileno()).st_size)
                shutil.copyfileobj(f, self.wfile)

        def do_GET(self):
            r = self.route()
            if r == "audio" and bridge.audio:
                self.send_file(bridge.audio, "application/octet-stream")
            elif r in bridge.files:
                self.send_file(bridge.files[r], TYPES[os.path.splitext(r)[1]])
            else:
                self.reply(404)

        def do_POST(self):
            r, size = self.route(), self.headers.get("Content-Length", "")
            if r not in bridge.jobs or self.headers.get("Origin") != "http://" + bridge.host or self.headers.get("Content-Type") != "application/json":
                self.close_connection = True
                return self.reply(404)
            if not size.isdigit() or int(size) > MAX_BODY:
                self.close_connection = True
                return self.reply(413)
            try:
                arg = json.loads(self.rfile.read(int(size)))
            except (ValueError, RecursionError):
                return self.reply(400)
            data = json.dumps(bridge.ask(r, arg)).encode()
            self.reply(200, "application/json", len(data))
            self.wfile.write(data)
    return Handler


# ---- Cinema 4D ----
class Dialog(c4d.gui.GeDialog):
    bridge = None

    def CreateLayout(self):
        self.SetTitle("AeBeat")
        self.bridge = self.bridge or Bridge()
        view = self.AddCustomGui(1000, c4d.CUSTOMGUI_HTMLVIEWER, "", c4d.BFH_SCALEFIT | c4d.BFV_SCALEFIT, 700, 460, c4d.BaseContainer())
        if view:
            view.SetUrl(self.bridge.url, c4d.URL_ENCODING_ESCAPED)
        return True

    def InitValues(self):
        self.SetTimer(40)
        return True

    def Timer(self, msg):
        if self.bridge:
            self.bridge.work()

    def DestroyWindow(self):
        if self.bridge:
            self.bridge.close()
            self.bridge = None


class Command(c4d.plugins.CommandData):
    dialog = None

    def Execute(self, doc):
        self.dialog = self.dialog or Dialog()
        if self.dialog.IsOpen():
            self.dialog.Close()
            return True
        return self.dialog.Open(c4d.DLG_TYPE_ASYNC, PLUGIN_ID, defaultw=700, defaulth=460)

    def RestoreLayout(self, sec_ref):
        self.dialog = self.dialog or Dialog()
        return self.dialog.Restore(PLUGIN_ID, sec_ref)


if __name__ == "__main__" and PANEL:
    icon = c4d.bitmaps.BaseBitmap()
    icon.InitWith(os.path.join(HERE, "icon.png"))
    c4d.plugins.RegisterCommandPlugin(PLUGIN_ID, "AeBeat", 0, icon, "Marks the hits, snares and beats of your song", Command())
