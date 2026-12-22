import { StringDecoder } from 'node:string_decoder';
import { Transform } from 'node:stream';

const sensitiveQueryValue =
  /([?&](?:token|verification[-_]token|reset[-_]token|access_token|refresh_token|id_token|client_secret|secret|code|state)=)[^&#\s"'<>]*/gi;

export function redactSensitiveOutput(output) {
  return output
    .replace(sensitiveQueryValue, '$1[REDACTED]')
    .replace(/(\/api\/auth\/reset-password\/)[^/?#\s"'<>]+/gi, '$1[REDACTED]');
}

class RedactingOutput extends Transform {
  decoder = new StringDecoder('utf8');

  pending = '';

  _transform(chunk, encoding, callback) {
    this.pending += this.decoder.write(chunk);
    let lineEnd = this.pending.indexOf('\n');
    while (lineEnd !== -1) {
      this.push(redactSensitiveOutput(this.pending.slice(0, lineEnd + 1)));
      this.pending = this.pending.slice(lineEnd + 1);
      lineEnd = this.pending.indexOf('\n');
    }
    callback();
  }

  _flush(callback) {
    this.pending += this.decoder.end();
    if (this.pending) this.push(redactSensitiveOutput(this.pending));
    callback();
  }
}

export function pipeRedactedOutput(source, destination) {
  source.pipe(new RedactingOutput()).pipe(destination, { end: false });
}
