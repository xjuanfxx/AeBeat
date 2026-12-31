"""Prueba el instalador en carpetas de usar y tirar: python tools/test_setup.py RUTA_DEL_EXE CARPETA_CON_LOS_PAQUETES

El exe tiene que estar compilado con `--features rehearsal`."""
import hashlib, os, shutil, subprocess, sys, tempfile, winreg, zipfile
from pathlib import Path

EXE, PAY = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
T = Path(tempfile.mkdtemp(prefix='aebeat-setup-'))
R, L, P, C = T / 'roaming', T / 'local', T / 'programs', T / 'common'
AE = R / 'Adobe/CEP/extensions/com.xjuanfxx.aebeat'
SHARED = C / 'Adobe/CEP/extensions/com.xjuanfxx.aebeat'
KEY = r'Software\AeBeatRehearsal'
prefs = lambda n: R / 'Maxon' / n / 'plugins/AeBeat'
A, B = prefs('Maxon Cinema 4D 2026_0A1B2C3D'), prefs('Maxon Cinema 4D 2027_AABBCCDD')


def run(what, *apps, **extra):
    env = {**os.environ, 'APPDATA': str(R), 'LOCALAPPDATA': str(L), 'AEBEAT_PROGRAMS': str(P), 'AEBEAT_COMMON': str(C), 'AEBEAT_OUT': str(T / 'out'), **extra}
    subprocess.run([EXE, '--work', what, *apps], env=env, check=True, timeout=60)
    return (T / 'out').read_text()


def tree(d):
    return {f.relative_to(d).as_posix(): hashlib.sha256(f.read_bytes()).hexdigest() for f in d.rglob('*') if f.is_file()} if d.is_dir() else {}


def packed(name, strip=''):
    with zipfile.ZipFile(PAY / name) as z:
        return {n[len(strip):]: hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if not n.endswith('/')}


def registered():
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, KEY) as k:
            return winreg.QueryValueEx(k, 'UninstallString')[0]
    except FileNotFoundError:
        return None


def clean():
    assert not [p for p in T.rglob('.aebeat-*')], 'leftovers'


ZXP, C4D = packed('AeBeat.zxp'), packed('AeBeat-C4D.zip', 'AeBeat/')
try:
    # nada instalado
    out = run('find')
    assert 'years: []' in out and '2026' not in out, out
    (P / 'Maxon Cinema 4D 2026').mkdir(parents=True)
    assert 'unopened: true' in run('find')
    # programas, y carpetas de preferencias que no cuentan
    for y in (2023, 2024, 2027):
        (P / f'Adobe/Adobe After Effects {y}').mkdir(parents=True)
    fake = ['Maxon Cinema 4D 2026_0A1B2C3D_w', 'Maxon Cinema 4D 2027 bak_AABBCCDD', 'Maxon Cinema 4D R23_AABBCCDD', 'Maxon Cinema 4D 2025_AABBCCDD', 'Maxon Cinema 4D 2026_ZZZZZZZZ']
    for n in ['Maxon Cinema 4D 2026_0A1B2C3D', 'Maxon Cinema 4D 2027_AABBCCDD', *fake]:
        (R / 'Maxon' / n).mkdir(parents=True)
    out = run('find')
    assert '[2024, 2027]' in out and '[2026, 2027]' in out, out

    # solo uno
    assert run('install', 'ae').startswith('Ok')
    assert tree(AE) == ZXP and not A.exists() and not B.exists(); clean()
    assert run('install', 'c4d').startswith('Ok')
    assert tree(A) == tree(B) == C4D; clean()
    assert not any(prefs(n).exists() for n in fake)
    assert registered() == f'"{L}\\Programs\\AeBeat\\AeBeat-Setup.exe" --uninstall', registered()

    # actualizar quita lo que sobraba y no toca a los vecinos
    neighbour = A.parent / 'Other/x.py'; neighbour.parent.mkdir(); neighbour.write_text('x')
    (AE / 'old.js').write_text('x'); (A / 'old.py').write_text('x')
    m = AE / 'CSXS/manifest.xml'
    m.write_text(m.read_text(encoding='utf-8').replace('ExtensionBundleVersion="', 'ExtensionBundleVersion="0.1.0" x="'), encoding='utf-8')
    assert 'Some("0.1.0")' in run('find')
    assert run('install', 'ae', 'c4d').startswith('Ok')
    assert tree(AE) == ZXP and tree(A) == C4D and neighbour.exists(); clean()

    # un archivo en uso: se avisa y se queda lo de antes entero
    before = tree(B)
    with open(B / 'aebeat.pyp', 'rb'):
        out = run('install', 'c4d')
        assert out.startswith('Err') and 'Close it and try again' in out, out
        assert tree(B) == before; clean()
    # un corte entre los dos cambios de nombre se recupera
    B.rename(B.parent.parent / '.aebeat-old')
    assert run('install', 'c4d').startswith('Ok') and tree(B) == C4D; clean()

    # la copia de la carpeta comun
    shutil.copytree(AE, SHARED); shutil.rmtree(AE)
    out = run('install', 'ae', 'c4d', AEBEAT_DENY='1')
    assert out.startswith('Err') and 'Nothing was changed' in out and SHARED.exists() and not AE.exists(); clean()
    assert run('install', 'ae').startswith('Ok') and not SHARED.exists() and tree(AE) == ZXP

    # quitar uno deja el otro y la entrada de Windows; quitar los dos, no
    assert run('uninstall', 'ae').startswith('Ok') and not AE.exists() and tree(A) == C4D and registered()
    assert run('uninstall', 'c4d').startswith('Ok') and not A.exists() and not B.exists() and neighbour.exists() and not registered()
    assert run('uninstall', 'ae', 'c4d').startswith('Ok')
    print('installer: ok')
finally:
    shutil.rmtree(T, ignore_errors=True)
    try: winreg.DeleteKey(winreg.HKEY_CURRENT_USER, KEY)
    except FileNotFoundError: pass
