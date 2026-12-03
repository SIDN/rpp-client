#!/usr/bin/env python3
"""Connect to an EPP server over TLS, log in, and print every frame sent and received.

Usage: epp_login.py HOSTNAME USER PASSWORD [--port 700] [--insecure] [--logout]
"""
import argparse
import socket
import ssl
import struct
import sys
from xml.sax.saxutils import escape

LOGIN = """<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<epp xmlns="urn:ietf:params:xml:ns:epp-1.0">
  <command>
    <login>
      <clID>{user}</clID>
      <pw>{password}</pw>
      <options>
        <version>1.0</version>
        <lang>en</lang>
      </options>
      <svcs>
        <objURI>urn:ietf:params:xml:ns:domain-1.0</objURI>
        <objURI>urn:ietf:params:xml:ns:contact-1.0</objURI>
        <objURI>urn:ietf:params:xml:ns:host-1.0</objURI>
      </svcs>
    </login>
    <clTRID>login-1</clTRID>
  </command>
</epp>
"""

LOGOUT = """<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<epp xmlns="urn:ietf:params:xml:ns:epp-1.0">
  <command>
    <logout/>
    <clTRID>logout-1</clTRID>
  </command>
</epp>
"""


def read_exact(sock, n):
    buf = b""
    while len(buf) < n:
        chunk = sock.recv(n - len(buf))
        if not chunk:
            raise ConnectionError("connection closed by server")
        buf += chunk
    return buf


def recv_frame(sock):
    """EPP over TCP (RFC 5734): 4-byte big-endian length that includes itself."""
    (total,) = struct.unpack(">I", read_exact(sock, 4))
    return read_exact(sock, total - 4).decode("utf-8")


def send_frame(sock, xml):
    data = xml.encode("utf-8")
    sock.sendall(struct.pack(">I", len(data) + 4) + data)


def show(direction, xml, redact=None):
    if redact:
        xml = xml.replace(escape(redact), "********")
    print(f"=== {direction} ===\n{xml.strip()}\n")


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("hostname")
    p.add_argument("user")
    p.add_argument("password")
    p.add_argument("--port", type=int, default=700)
    p.add_argument("--insecure", action="store_true", help="do not verify the server certificate")
    p.add_argument("--logout", action="store_true", help="send <logout/> after logging in")
    p.add_argument("--show-password", action="store_true", help="do not redact the password in output")
    args = p.parse_args()

    ctx = ssl.create_default_context()
    if args.insecure:
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

    redact = None if args.show_password else args.password
    with socket.create_connection((args.hostname, args.port), timeout=30) as raw:
        with ctx.wrap_socket(raw, server_hostname=args.hostname) as sock:
            print(f"Connected to {args.hostname}:{args.port} ({sock.version()})\n")
            show("RESPONSE (greeting)", recv_frame(sock))

            login = LOGIN.format(user=escape(args.user), password=escape(args.password))
            show("REQUEST (login)", login, redact)
            send_frame(sock, login)
            show("RESPONSE (login)", recv_frame(sock))

            if args.logout:
                show("REQUEST (logout)", LOGOUT)
                send_frame(sock, LOGOUT)
                show("RESPONSE (logout)", recv_frame(sock))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ssl.SSLError, ConnectionError) as e:
        sys.exit(f"error: {e}")
