// Loaded with `--import` into a viewer run as a child: what it tells its host
// on its terminal (`tellHost`) reaches its standard output instead, which the
// test reads. The scaffold's own test proves the real path is the terminal.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import tty from 'node:tty';

const TERMINAL = -1;
const openSync = fs.openSync;
fs.openSync = (path, ...rest) => path === '/dev/tty' || path === String.raw`\\.\CONOUT$` ? TERMINAL : openSync(path, ...rest);
const WriteStream = tty.WriteStream;
tty.WriteStream = function (fd) { return fd === TERMINAL ? process.stdout : new WriteStream(fd); };
syncBuiltinESMExports();
