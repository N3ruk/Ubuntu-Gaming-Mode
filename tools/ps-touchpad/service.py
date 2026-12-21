import fcntl
import os
from pathlib import Path
import time

held = {}
while True:
    seen = set()
    for entry in Path('/sys/class/input').glob('event*'):
        dev = entry / 'device'
        try:
            if [(dev / key).read_text().strip() for key in ('name', 'id/vendor', 'id/product')] != ['Wireless Controller Touchpad', '054c', '09cc']:
                continue
            identity = dev.resolve(strict=True)
            seen.add(identity)
            if identity not in held:
                fd = os.open('/dev/input/' + entry.name, os.O_RDONLY | os.O_NONBLOCK)
                try:
                    name = bytearray(128)
                    fcntl.ioctl(fd, 0x80804506, name, True)
                    if name.split(b'\0')[0] != b'Wireless Controller Touchpad':
                        raise OSError('Unexpected input device')
                    fcntl.ioctl(fd, 0x40044590, 1)
                except OSError:
                    os.close(fd)
                    continue
                held[identity] = fd
                print('Sony touchpad isolated: ' + entry.name, flush=True)
            try:
                os.read(held[identity], 4096)
            except BlockingIOError:
                pass
            except OSError:
                os.close(held.pop(identity))
        except OSError:
            continue
    for identity in held.keys() - seen:
        os.close(held.pop(identity))
    time.sleep(0.5)
