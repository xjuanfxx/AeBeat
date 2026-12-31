/* Lado de After Effects (ExtendScript, ES3). El panel llama a $.global.AeBeat.song(), .add({...}) y .remove().
   Cada tipo de marca va en su propia capa vacia. Solo se tocan capas con la etiqueta de AeBeat en su comentario. */
$.global.AeBeat = (function () {
    var LABEL = { red: 1, yellow: 2, sky: 3, pink: 4, lavender: 5, peach: 6, teal: 7, green: 9 };

    function text(s) {
        var o = '"', i, c; s = String(s);
        for (i = 0; i < s.length; i++) {
            c = s.charCodeAt(i);
            o += c < 32 || c > 126 || c === 34 || c === 92 ? '\\u' + ('000' + c.toString(16)).slice(-4) : s.charAt(i);
        }
        return o + '"';
    }
    function json(o) {
        var p = [], k, v;
        for (k in o) if (o.hasOwnProperty(k)) { v = o[k]; p.push(text(k) + ':' + (typeof v === 'number' && isFinite(v) || typeof v === 'boolean' ? String(v) : text(v))); }
        return '{' + p.join(',') + '}';
    }
    function Stop(message) { this.stop = message; }
    function safe(f) {
        return function (a) {
            try { return json(f(a)); }
            catch (e) { return json({ error: e instanceof Stop ? e.stop : 'After Effects says: ' + (e && e.message ? e.message : e) }); }
        };
    }

    function isSong(l) {
        return l instanceof AVLayer && l.hasAudio && l.source instanceof FootageItem && l.source.mainSource instanceof FileSource;
    }
    function check(l) {
        if (l.source.footageMissing) throw new Stop('The file of "' + l.name + '" is missing. Relink it and try again.');
        if (l.timeRemapEnabled) throw new Stop('"' + l.name + '" uses time remapping. Turn it off or use a normal copy of the song.');
        if (l.stretch <= 0) throw new Stop('"' + l.name + '" plays backwards, so its hits can\'t be placed.');
    }
    function openComp(why) {
        var c = app.project ? app.project.activeItem : null;
        // con algo elegido en el panel Project, la composicion abierta no es la activa: se le devuelve el foco
        if (!(c instanceof CompItem) && app.activeViewer && app.activeViewer.type === ViewerType.VIEWER_COMPOSITION) { app.activeViewer.setActive(); c = app.project.activeItem; }
        if (!(c instanceof CompItem)) throw new Stop(why);
        return c;
    }
    function findSong() {
        var c = openComp('Open the composition that has your song and try again.'), s, i, found = [];
        s = c.selectedLayers;
        for (i = 0; i < s.length; i++) if (isSong(s[i])) found.push(s[i]);
        if (!found.length) {
            if (s.length === 1 && s[0].hasAudio) throw new Stop('"' + s[0].name + '" is a composition. Open it and select the song inside.');
            for (i = 1; i <= c.numLayers; i++) if (isSong(c.layer(i))) found.push(c.layer(i));
            if (!found.length) throw new Stop('This composition has no song. Add one to the timeline and try again.');
        }
        if (found.length > 1) throw new Stop('There are several layers with audio. Select only the song.');
        check(found[0]);
        return { comp: c, layer: found[0] };
    }

    function byId(comp, layer) {
        var i, c = null, l;
        for (i = 1; i <= app.project.numItems; i++) if (app.project.item(i).id === comp) { c = app.project.item(i); break; }
        if (!(c instanceof CompItem)) throw new Stop('The composition of this song is not in the project anymore. Analyze it again.');
        for (i = 1; i <= c.numLayers; i++) { l = c.layer(i); if (l.id === layer) { if (!isSong(l)) break; check(l); return { comp: c, layer: l }; } }
        throw new Stop('The song is not in "' + c.name + '" anymore. Analyze it again.');
    }

    function add(a) {
        var s = byId(a.comp, a.layer), c = s.comp, song = s.layer, fd = c.frameDuration, picked = c.selectedLayers, added = 0, skipped = 0, i, j, k, lane, tag, l, m, p, locked, t, frame, last, v, own = {};
        var from = Math.max(0, song.inPoint), to = Math.min(c.duration, song.outPoint);
        app.beginUndoGroup('AeBeat: add markers');
        try {
            for (i = 1; i <= c.numLayers; i++) if (c.layer(i).comment.indexOf('AeBeat:') === 0) own[c.layer(i).comment] = c.layer(i);
            for (i = 0; i < a.lanes.length; i++) {
                lane = a.lanes[i]; tag = 'AeBeat:' + lane.k + ':' + song.id; l = own[tag];
                if (!lane.on) { if (l) { l.locked = false; l.remove(); } continue; }
                if (!l) {
                    if (!lane.marks.length) continue;
                    l = c.layers.addShape(); l.name = lane.name; l.comment = tag; l.guideLayer = true;
                    l.startTime = 0; l.inPoint = 0; l.outPoint = c.duration; l.moveBefore(song);
                }
                locked = l.locked; l.locked = false; l.label = LABEL[lane.ink] || 0;
                m = l.property('ADBE Marker');
                for (j = m.numKeys; j > 0; j--) m.removeKey(j);
                last = -1;
                for (j = 0; j < lane.marks.length; j++) {
                    p = lane.marks[j]; t = song.startTime + p[0] * song.stretch / 100;
                    frame = Math.round(t / fd);
                    if (t < from - fd / 2 || t > to || frame * fd >= c.duration) { skipped++; continue; }
                    if (frame === last) continue;
                    last = frame; v = new MarkerValue(''); v.label = LABEL[lane.ink] || 0;
                    if (p[1] > 0) v.duration = Math.max(fd, Math.round(p[1] * song.stretch / 100 / fd) * fd);
                    m.setValueAtTime(frame * fd, v); added++;
                }
                l.locked = locked;
            }
            // deja la seleccion como estaba
            for (i = 1; i <= c.numLayers; i++) if (c.layer(i).selected) c.layer(i).selected = false;
            for (k = 0; k < picked.length; k++) try { picked[k].selected = true; } catch (e) { }
        } finally { app.endUndoGroup(); }
        return { added: added, skipped: skipped, comp: c.name };
    }

    /* quita de la composicion abierta las capas de AeBeat, de cualquier cancion */
    function remove() {
        var c = openComp('Open the composition that has the markers and try again.'), mine = [], removed = 0, i;
        for (i = 1; i <= c.numLayers; i++) if (c.layer(i).comment.indexOf('AeBeat:') === 0) mine.push(c.layer(i));
        if (mine.length) {
            app.beginUndoGroup('AeBeat: remove markers');
            try { for (i = 0; i < mine.length; i++) { removed += mine[i].property('ADBE Marker').numKeys; mine[i].locked = false; mine[i].remove(); } }
            finally { app.endUndoGroup(); }
        }
        return { removed: removed, comp: c.name };
    }

    return {
        song: safe(function () { var s = findSong(); return { path: s.layer.source.mainSource.file.fsName, name: s.layer.name, comp: s.comp.id, layer: s.layer.id }; }),
        add: safe(add),
        remove: safe(remove)
    };
})();
