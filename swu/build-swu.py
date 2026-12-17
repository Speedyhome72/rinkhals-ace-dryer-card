"""Baut update.swu fuer die Rinkhals-App 20-ace-dryer-card (USB-Installation).

Aufbau wie bei Rinkhals.apps (build/tools.sh):
  update.swu = Zip (ungepackt, ZipCrypto-Passwort je Druckermodell) mit
    update_swu/setup.tar.gz       (tar.gz mit update.sh + App-Ordner)
    update_swu/setup.tar.gz.md5

Aufruf:  python build-swu.py [MODELL]     MODELL: KS1 (Standard, auch S1 Max), K3, K2P, K3V2, K3M
"""
import gzip, hashlib, io, os, struct, sys, tarfile, time, zlib

PASSWORDS = {
    "K2P": "U2FsdGVkX19deTfqpXHZnB5GeyQ/dtlbHjkUnwgCi+w=",
    "K3": "U2FsdGVkX19deTfqpXHZnB5GeyQ/dtlbHjkUnwgCi+w=",
    "K3V2": "U2FsdGVkX19deTfqpXHZnB5GeyQ/dtlbHjkUnwgCi+w=",
    "KS1": "U2FsdGVkX1+lG6cHmshPLI/LaQr9cZCjA8HZt6Y8qmbB7riY",
    "KS1M": "U2FsdGVkX1+lG6cHmshPLI/LaQr9cZCjA8HZt6Y8qmbB7riY",
    "K3M": "4DKXtEGStWHpPgZm8Xna9qluzAI8VJzpOsEIgd8brTLiXs8fLSu3vRx8o7fMf4h6",
}
APP = "20-ace-dryer-card"
HERE = os.path.dirname(os.path.abspath(__file__))
APP_DIR = os.path.join(HERE, "..", APP)


def lf(data: bytes) -> bytes:
    return data.replace(b"\r\n", b"\n")


def build_tar_gz() -> bytes:
    buf = io.BytesIO()
    now = int(time.time())
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        def add(name, data=None, mode=0o644):
            ti = tarfile.TarInfo(name)
            ti.mtime, ti.uid, ti.gid, ti.uname, ti.gname = now, 0, 0, "root", "root"
            if data is None:
                ti.type, ti.mode = tarfile.DIRTYPE, 0o755
                tar.addfile(ti)
            else:
                ti.size, ti.mode = len(data), mode
                tar.addfile(ti, io.BytesIO(data))

        add("./update.sh", lf(open(os.path.join(HERE, "update.sh"), "rb").read()), 0o755)
        add("./" + APP)
        for root, dirs, files in os.walk(APP_DIR):
            dirs.sort()
            rel = os.path.relpath(root, APP_DIR).replace("\\", "/")
            prefix = "./" + APP + ("" if rel == "." else "/" + rel)
            if rel != ".":
                add(prefix)
            for f in sorted(files):
                data = open(os.path.join(root, f), "rb").read()
                if f.endswith((".sh", ".json", ".js", ".html")):
                    data = lf(data)
                add(prefix + "/" + f, data, 0o755 if f.endswith(".sh") else 0o644)
    return gzip.compress(buf.getvalue(), mtime=now)


# ---- ZipCrypto (klassische PKWARE-Verschluesselung), Methode "stored" ----
CRC = [0] * 256
for i in range(256):
    c = i
    for _ in range(8):
        c = (c >> 1) ^ 0xEDB88320 if c & 1 else c >> 1
    CRC[i] = c


class Keys:
    def __init__(self, pw: bytes):
        self.k = [0x12345678, 0x23456789, 0x34567890]
        for b in pw:
            self.update(b)

    def update(self, b):
        k0, k1, k2 = self.k
        k0 = CRC[(k0 ^ b) & 0xFF] ^ (k0 >> 8)
        k1 = ((k1 + (k0 & 0xFF)) * 134775813 + 1) & 0xFFFFFFFF
        k2 = CRC[(k2 ^ (k1 >> 24)) & 0xFF] ^ (k2 >> 8)
        self.k = [k0, k1, k2]

    def encrypt(self, data: bytes) -> bytes:
        out = bytearray()
        for p in data:
            t = (self.k[2] | 2) & 0xFFFF
            out.append(p ^ (((t * (t ^ 1)) >> 8) & 0xFF))
            self.update(p)
        return bytes(out)


def dos_time(t):
    lt = time.localtime(t)
    return ((lt.tm_hour << 11) | (lt.tm_min << 5) | (lt.tm_sec // 2),
            ((lt.tm_year - 1980) << 9) | (lt.tm_mon << 5) | lt.tm_mday)


def build_zip(entries, password: bytes) -> bytes:
    """entries: Liste (name, data|None fuer Ordner)."""
    out, central = io.BytesIO(), []
    dtime, ddate = dos_time(time.time())
    for name, data in entries:
        nb = name.encode()
        offset = out.tell()
        if data is None:
            flags, crc, payload, usize = 0, 0, b"", 0
            ext_attr = (0o40755 << 16) | 0x10
        else:
            crc = zlib.crc32(data) & 0xFFFFFFFF
            header = bytearray(os.urandom(11)) + bytes([crc >> 24])
            payload = Keys(password).encrypt(bytes(header) + data)
            flags, usize = 1, len(data)
            ext_attr = 0o100644 << 16
        out.write(struct.pack("<IHHHHHIIIHH", 0x04034B50, 20, flags, 0, dtime, ddate,
                              crc, len(payload), usize, len(nb), 0) + nb + payload)
        central.append(struct.pack("<IHHHHHHIIIHHHHHII", 0x02014B50, 0x031E, 20, flags, 0,
                                   dtime, ddate, crc, len(payload), usize, len(nb), 0, 0, 0, 0,
                                   ext_attr, offset) + nb)
    cd_start = out.tell()
    for c in central:
        out.write(c)
    cd_size = out.tell() - cd_start
    out.write(struct.pack("<IHHHHIIH", 0x06054B50, 0, 0, len(central), len(central),
                          cd_size, cd_start, 0))
    return out.getvalue()


def main():
    model = (sys.argv[1] if len(sys.argv) > 1 else "KS1").upper()
    if model not in PASSWORDS:
        sys.exit(f"Unbekanntes Modell {model}, erlaubt: {', '.join(PASSWORDS)}")
    tgz = build_tar_gz()
    md5 = (hashlib.md5(tgz).hexdigest() + "\n").encode()
    swu = build_zip([("update_swu/", None),
                     ("update_swu/setup.tar.gz", tgz),
                     ("update_swu/setup.tar.gz.md5", md5)], PASSWORDS[model].encode())
    out = os.path.join(HERE, f"{APP}-{model}.swu")
    open(out, "wb").write(swu)
    print(f"{out} ({len(swu)} Bytes)")


if __name__ == "__main__":
    main()
