"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res2) => function __init() {
  return fn && (res2 = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res2;
};
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "node_modules/ws/lib/stream.js"(exports2, module2) {
    "use strict";
    var { Duplex } = require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk, encoding, callback);
          });
          return;
        }
        ws.send(chunk, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module2.exports = createWebSocketStream2;
  }
});

// node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "node_modules/ws/lib/constants.js"(exports2, module2) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module2.exports = {
      BINARY_TYPES,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: Symbol("kIsForOnEventAttribute"),
      kListener: Symbol("kListener"),
      kStatusCode: Symbol("status-code"),
      kWebSocket: Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "node_modules/ws/lib/buffer-util.js"(exports2, module2) {
    "use strict";
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (data instanceof ArrayBuffer) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module2.exports = {
      concat,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = require("bufferutil");
        module2.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module2.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "node_modules/ws/lib/limiter.js"(exports2, module2) {
    "use strict";
    var kDone = Symbol("kDone");
    var kRun = Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module2.exports = Limiter;
  }
});

// node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "node_modules/ws/lib/permessage-deflate.js"(exports2, module2) {
    "use strict";
    var zlib = require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = Symbol("permessage-deflate");
    var kTotalLength = Symbol("total-length");
    var kCallback = Symbol("callback");
    var kBuffers = Symbol("buffers");
    var kError = Symbol("error");
    var zlibLimiter;
    var PerMessageDeflate = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       * @param {Boolean} [isServer=false] Create the instance in either server or
       *     client mode
       * @param {Number} [maxPayload=0] The maximum allowed message length
       */
      constructor(options, isServer, maxPayload) {
        this._maxPayload = maxPayload | 0;
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._isServer = !!isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && !params.client_max_window_bits) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        const params = response[0];
        if (this._options.clientNoContextTakeover === false && params.client_no_context_takeover) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/reponse
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                const num = +value;
                if (!Number.isInteger(num) || num < 8 || num > 15) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = num;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              const num = +value;
              if (!Number.isInteger(num) || num < 8 || num > 15) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = num;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          const err = this._inflate[kError];
          if (err) {
            this._inflate.close();
            this._inflate = null;
            callback(err);
            return;
          }
          const data2 = bufferUtil.concat(
            this._inflate[kBuffers],
            this._inflate[kTotalLength]
          );
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module2.exports = PerMessageDeflate;
    function deflateOnData(chunk) {
      this[kBuffers].push(chunk);
      this[kTotalLength] += chunk.length;
    }
    function inflateOnData(chunk) {
      this[kTotalLength] += chunk.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk);
        return;
      }
      this[kError] = new RangeError("Max payload size exceeded");
      this[kError].code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      this[kError][kStatusCode] = 1009;
      this.removeListener("data", inflateOnData);
      this.reset();
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "node_modules/ws/lib/validation.js"(exports2, module2) {
    "use strict";
    var { isUtf8 } = require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module2.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module2.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = require("utf-8-validate");
        module2.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "node_modules/ws/lib/receiver.js"(exports2, module2) {
    "use strict";
    var { Writable } = require("stream");
    var PerMessageDeflate = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk, encoding, cb) {
        if (this._opcode === 8 && this._state == GET_INFO) return cb();
        this._bufferedBytes += chunk.length;
        this._buffers.push(chunk);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        if (n === this._buffers[0].length) return this._buffers.shift();
        if (n < this._buffers[0].length) {
          const buf = this._buffers[0];
          this._buffers[0] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + n,
            buf.length - n
          );
          return new FastBuffer(buf.buffer, buf.byteOffset, n);
        }
        const dst = Buffer.allocUnsafe(n);
        do {
          const buf = this._buffers[0];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(this._buffers.shift(), offset);
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[0] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this._loop = false;
              return;
          }
        } while (this._loop);
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        const buf = this.consume(2);
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module2.exports = Receiver2;
  }
});

// node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "node_modules/ws/lib/sender.js"(exports2, module2) {
    "use strict";
    var { Duplex } = require("stream");
    var { randomFillSync } = require("crypto");
    var PerMessageDeflate = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) return [target, data];
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else {
            buf.set(data, 2);
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {Buffer[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module2.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "node_modules/ws/lib/event-target.js"(exports2, module2) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = Symbol("kCode");
    var kData = Symbol("kData");
    var kError = Symbol("kError");
    var kMessage = Symbol("kMessage");
    var kReason = Symbol("kReason");
    var kTarget = Symbol("kTarget");
    var kType = Symbol("kType");
    var kWasClean = Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module2.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "node_modules/ws/lib/extension.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension) => {
        let configurations = extensions[extension];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module2.exports = { format, parse };
  }
});

// node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "node_modules/ws/lib/websocket.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var https = require("https");
    var http2 = require("http");
    var net = require("net");
    var tls = require("tls");
    var { randomBytes: randomBytes2, createHash: createHash2 } = require("crypto");
    var { Duplex, Readable } = require("stream");
    var { URL: URL2 } = require("url");
    var PerMessageDeflate = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var closeTimeout = 30 * 1e3;
    var kAborted = Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            protocols = [];
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              protocols = [];
            } else {
              protocols = [protocols];
            }
          }
          initAsClient(this, address, protocols, options);
        } else {
          this._autoPong = options.autoPong;
          this._isServer = true;
        }
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate.extensionName]) {
          this._extensions[PerMessageDeflate.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._readyState = _WebSocket.CLOSING;
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module2.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        protocolVersion: protocolVersions[1],
        maxPayload: 100 * 1024 * 1024,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      websocket._autoPong = opts.autoPong;
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch (e) {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:") {
        parsedUrl.protocol = "ws:";
      } else if (parsedUrl.protocol === "https:") {
        parsedUrl.protocol = "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes2(16).toString("base64");
      const request = isSecure ? https.request : http2.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate(
          opts.perMessageDeflate !== true ? opts.perMessageDeflate : {},
          false,
          opts.maxPayload
        );
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        opts.auth = `${parsedUrl.username}:${parsedUrl.password}`;
      }
      if (isIpcUrl) {
        const parts = opts.path.split(":");
        opts.socketPath = parts[0];
        opts.path = parts[1];
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        req = websocket._req = request(opts);
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("response", (res2) => {
        const location = res2.headers.location;
        const statusCode = res2.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res2)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res2.statusCode}`
          );
        }
      });
      req.on("upgrade", (res2, socket, head) => {
        websocket.emit("upgrade", res2);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res2.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash2("sha1").update(key + GUID).digest("base64");
        if (res2.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res2.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res2.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeMessage = reason;
      websocket._closeCode = code;
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong) websocket.pong(data, !this._isServer, NOOP);
      websocket.emit("ping", data);
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      let chunk;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && (chunk = websocket._socket.read()) !== null) {
        websocket._receiver.write(chunk);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk) {
      if (!this[kWebSocket]._receiver.write(chunk)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "node_modules/ws/lib/subprotocol.js"(exports2, module2) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module2.exports = { parse };
  }
});

// node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "node_modules/ws/lib/websocket-server.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events");
    var http2 = require("http");
    var { Duplex } = require("stream");
    var { createHash: createHash2 } = require("crypto");
    var extension = require_extension();
    var PerMessageDeflate = require_permessage_deflate();
    var subprotocol = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxPayload: 100 * 1024 * 1024,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http2.createServer((req, res2) => {
            const body = http2.STATUS_CODES[426];
            res2.writeHead(426, {
              "Content-Length": body.length,
              "Content-Type": "text/plain"
            });
            res2.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server2 = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server2.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = +req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message);
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== 8 && version !== 13) {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate(
            this.options.perMessageDeflate,
            true,
            this.options.maxPayload
          );
          try {
            const offers = extension.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate.extensionName]);
              extensions[PerMessageDeflate.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === 8 ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash2("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate.extensionName]) {
          const params = extensions[PerMessageDeflate.extensionName].params;
          const value = extension.format({
            [PerMessageDeflate.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module2.exports = WebSocketServer2;
    function addListeners(server2, map) {
      for (const event of Object.keys(map)) server2.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server2.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server2) {
      server2._state = CLOSED;
      server2.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http2.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http2.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server2, req, socket, code, message) {
      if (server2.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server2.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message);
      }
    }
  }
});

// node_modules/postgres-array/index.js
var require_postgres_array = __commonJS({
  "node_modules/postgres-array/index.js"(exports2) {
    "use strict";
    exports2.parse = function(source, transform) {
      return new ArrayParser(source, transform).parse();
    };
    var ArrayParser = class _ArrayParser {
      constructor(source, transform) {
        this.source = source;
        this.transform = transform || identity;
        this.position = 0;
        this.entries = [];
        this.recorded = [];
        this.dimension = 0;
      }
      isEof() {
        return this.position >= this.source.length;
      }
      nextCharacter() {
        var character = this.source[this.position++];
        if (character === "\\") {
          return {
            value: this.source[this.position++],
            escaped: true
          };
        }
        return {
          value: character,
          escaped: false
        };
      }
      record(character) {
        this.recorded.push(character);
      }
      newEntry(includeEmpty) {
        var entry;
        if (this.recorded.length > 0 || includeEmpty) {
          entry = this.recorded.join("");
          if (entry === "NULL" && !includeEmpty) {
            entry = null;
          }
          if (entry !== null) entry = this.transform(entry);
          this.entries.push(entry);
          this.recorded = [];
        }
      }
      consumeDimensions() {
        if (this.source[0] === "[") {
          while (!this.isEof()) {
            var char = this.nextCharacter();
            if (char.value === "=") break;
          }
        }
      }
      parse(nested) {
        var character, parser, quote;
        this.consumeDimensions();
        while (!this.isEof()) {
          character = this.nextCharacter();
          if (character.value === "{" && !quote) {
            this.dimension++;
            if (this.dimension > 1) {
              parser = new _ArrayParser(this.source.substr(this.position - 1), this.transform);
              this.entries.push(parser.parse(true));
              this.position += parser.position - 2;
            }
          } else if (character.value === "}" && !quote) {
            this.dimension--;
            if (!this.dimension) {
              this.newEntry();
              if (nested) return this.entries;
            }
          } else if (character.value === '"' && !character.escaped) {
            if (quote) this.newEntry(true);
            quote = !quote;
          } else if (character.value === "," && !quote) {
            this.newEntry();
          } else {
            this.record(character.value);
          }
        }
        if (this.dimension !== 0) {
          throw new Error("array dimension not balanced");
        }
        return this.entries;
      }
    };
    function identity(value) {
      return value;
    }
  }
});

// node_modules/pg-types/lib/arrayParser.js
var require_arrayParser = __commonJS({
  "node_modules/pg-types/lib/arrayParser.js"(exports2, module2) {
    var array = require_postgres_array();
    module2.exports = {
      create: function(source, transform) {
        return {
          parse: function() {
            return array.parse(source, transform);
          }
        };
      }
    };
  }
});

// node_modules/postgres-date/index.js
var require_postgres_date = __commonJS({
  "node_modules/postgres-date/index.js"(exports2, module2) {
    "use strict";
    var DATE_TIME = /(\d{1,})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})(\.\d{1,})?.*?( BC)?$/;
    var DATE = /^(\d{1,})-(\d{2})-(\d{2})( BC)?$/;
    var TIME_ZONE = /([Z+-])(\d{2})?:?(\d{2})?:?(\d{2})?/;
    var INFINITY = /^-?infinity$/;
    module2.exports = function parseDate(isoDate) {
      if (INFINITY.test(isoDate)) {
        return Number(isoDate.replace("i", "I"));
      }
      var matches = DATE_TIME.exec(isoDate);
      if (!matches) {
        return getDate(isoDate) || null;
      }
      var isBC = !!matches[8];
      var year = parseInt(matches[1], 10);
      if (isBC) {
        year = bcYearToNegativeYear(year);
      }
      var month = parseInt(matches[2], 10) - 1;
      var day = matches[3];
      var hour = parseInt(matches[4], 10);
      var minute = parseInt(matches[5], 10);
      var second = parseInt(matches[6], 10);
      var ms2 = matches[7];
      ms2 = ms2 ? 1e3 * parseFloat(ms2) : 0;
      var date;
      var offset = timeZoneOffset(isoDate);
      if (offset != null) {
        date = new Date(Date.UTC(year, month, day, hour, minute, second, ms2));
        if (is0To99(year)) {
          date.setUTCFullYear(year);
        }
        if (offset !== 0) {
          date.setTime(date.getTime() - offset);
        }
      } else {
        date = new Date(year, month, day, hour, minute, second, ms2);
        if (is0To99(year)) {
          date.setFullYear(year);
        }
      }
      return date;
    };
    function getDate(isoDate) {
      var matches = DATE.exec(isoDate);
      if (!matches) {
        return;
      }
      var year = parseInt(matches[1], 10);
      var isBC = !!matches[4];
      if (isBC) {
        year = bcYearToNegativeYear(year);
      }
      var month = parseInt(matches[2], 10) - 1;
      var day = matches[3];
      var date = new Date(year, month, day);
      if (is0To99(year)) {
        date.setFullYear(year);
      }
      return date;
    }
    function timeZoneOffset(isoDate) {
      if (isoDate.endsWith("+00")) {
        return 0;
      }
      var zone = TIME_ZONE.exec(isoDate.split(" ")[1]);
      if (!zone) return;
      var type = zone[1];
      if (type === "Z") {
        return 0;
      }
      var sign = type === "-" ? -1 : 1;
      var offset = parseInt(zone[2], 10) * 3600 + parseInt(zone[3] || 0, 10) * 60 + parseInt(zone[4] || 0, 10);
      return offset * sign * 1e3;
    }
    function bcYearToNegativeYear(year) {
      return -(year - 1);
    }
    function is0To99(num) {
      return num >= 0 && num < 100;
    }
  }
});

// node_modules/xtend/mutable.js
var require_mutable = __commonJS({
  "node_modules/xtend/mutable.js"(exports2, module2) {
    module2.exports = extend;
    var hasOwnProperty = Object.prototype.hasOwnProperty;
    function extend(target) {
      for (var i = 1; i < arguments.length; i++) {
        var source = arguments[i];
        for (var key in source) {
          if (hasOwnProperty.call(source, key)) {
            target[key] = source[key];
          }
        }
      }
      return target;
    }
  }
});

// node_modules/postgres-interval/index.js
var require_postgres_interval = __commonJS({
  "node_modules/postgres-interval/index.js"(exports2, module2) {
    "use strict";
    var extend = require_mutable();
    module2.exports = PostgresInterval;
    function PostgresInterval(raw) {
      if (!(this instanceof PostgresInterval)) {
        return new PostgresInterval(raw);
      }
      extend(this, parse(raw));
    }
    var properties = ["seconds", "minutes", "hours", "days", "months", "years"];
    PostgresInterval.prototype.toPostgres = function() {
      var filtered = properties.filter(this.hasOwnProperty, this);
      if (this.milliseconds && filtered.indexOf("seconds") < 0) {
        filtered.push("seconds");
      }
      if (filtered.length === 0) return "0";
      return filtered.map(function(property) {
        var value = this[property] || 0;
        if (property === "seconds" && this.milliseconds) {
          value = (value + this.milliseconds / 1e3).toFixed(6).replace(/\.?0+$/, "");
        }
        return value + " " + property;
      }, this).join(" ");
    };
    var propertiesISOEquivalent = {
      years: "Y",
      months: "M",
      days: "D",
      hours: "H",
      minutes: "M",
      seconds: "S"
    };
    var dateProperties = ["years", "months", "days"];
    var timeProperties = ["hours", "minutes", "seconds"];
    PostgresInterval.prototype.toISOString = PostgresInterval.prototype.toISO = function() {
      var datePart = dateProperties.map(buildProperty, this).join("");
      var timePart = timeProperties.map(buildProperty, this).join("");
      return "P" + datePart + "T" + timePart;
      function buildProperty(property) {
        var value = this[property] || 0;
        if (property === "seconds" && this.milliseconds) {
          value = (value + this.milliseconds / 1e3).toFixed(6).replace(/0+$/, "");
        }
        return value + propertiesISOEquivalent[property];
      }
    };
    var NUMBER = "([+-]?\\d+)";
    var YEAR2 = NUMBER + "\\s+years?";
    var MONTH = NUMBER + "\\s+mons?";
    var DAY = NUMBER + "\\s+days?";
    var TIME = "([+-])?([\\d]*):(\\d\\d):(\\d\\d)\\.?(\\d{1,6})?";
    var INTERVAL = new RegExp([YEAR2, MONTH, DAY, TIME].map(function(regexString) {
      return "(" + regexString + ")?";
    }).join("\\s*"));
    var positions = {
      years: 2,
      months: 4,
      days: 6,
      hours: 9,
      minutes: 10,
      seconds: 11,
      milliseconds: 12
    };
    var negatives = ["hours", "minutes", "seconds", "milliseconds"];
    function parseMilliseconds(fraction) {
      var microseconds = fraction + "000000".slice(fraction.length);
      return parseInt(microseconds, 10) / 1e3;
    }
    function parse(interval) {
      if (!interval) return {};
      var matches = INTERVAL.exec(interval);
      var isNegative = matches[8] === "-";
      return Object.keys(positions).reduce(function(parsed, property) {
        var position = positions[property];
        var value = matches[position];
        if (!value) return parsed;
        value = property === "milliseconds" ? parseMilliseconds(value) : parseInt(value, 10);
        if (!value) return parsed;
        if (isNegative && ~negatives.indexOf(property)) {
          value *= -1;
        }
        parsed[property] = value;
        return parsed;
      }, {});
    }
  }
});

// node_modules/postgres-bytea/index.js
var require_postgres_bytea = __commonJS({
  "node_modules/postgres-bytea/index.js"(exports2, module2) {
    "use strict";
    var bufferFrom = Buffer.from || Buffer;
    module2.exports = function parseBytea(input) {
      if (/^\\x/.test(input)) {
        return bufferFrom(input.substr(2), "hex");
      }
      var output = "";
      var i = 0;
      while (i < input.length) {
        if (input[i] !== "\\") {
          output += input[i];
          ++i;
        } else {
          if (/[0-7]{3}/.test(input.substr(i + 1, 3))) {
            output += String.fromCharCode(parseInt(input.substr(i + 1, 3), 8));
            i += 4;
          } else {
            var backslashes = 1;
            while (i + backslashes < input.length && input[i + backslashes] === "\\") {
              backslashes++;
            }
            for (var k = 0; k < Math.floor(backslashes / 2); ++k) {
              output += "\\";
            }
            i += Math.floor(backslashes / 2) * 2;
          }
        }
      }
      return bufferFrom(output, "binary");
    };
  }
});

// node_modules/pg-types/lib/textParsers.js
var require_textParsers = __commonJS({
  "node_modules/pg-types/lib/textParsers.js"(exports2, module2) {
    var array = require_postgres_array();
    var arrayParser = require_arrayParser();
    var parseDate = require_postgres_date();
    var parseInterval = require_postgres_interval();
    var parseByteA = require_postgres_bytea();
    function allowNull(fn) {
      return function nullAllowed(value) {
        if (value === null) return value;
        return fn(value);
      };
    }
    function parseBool(value) {
      if (value === null) return value;
      return value === "TRUE" || value === "t" || value === "true" || value === "y" || value === "yes" || value === "on" || value === "1";
    }
    function parseBoolArray(value) {
      if (!value) return null;
      return array.parse(value, parseBool);
    }
    function parseBaseTenInt(string) {
      return parseInt(string, 10);
    }
    function parseIntegerArray(value) {
      if (!value) return null;
      return array.parse(value, allowNull(parseBaseTenInt));
    }
    function parseBigIntegerArray(value) {
      if (!value) return null;
      return array.parse(value, allowNull(function(entry) {
        return parseBigInteger(entry).trim();
      }));
    }
    var parsePointArray = function(value) {
      if (!value) {
        return null;
      }
      var p = arrayParser.create(value, function(entry) {
        if (entry !== null) {
          entry = parsePoint(entry);
        }
        return entry;
      });
      return p.parse();
    };
    var parseFloatArray = function(value) {
      if (!value) {
        return null;
      }
      var p = arrayParser.create(value, function(entry) {
        if (entry !== null) {
          entry = parseFloat(entry);
        }
        return entry;
      });
      return p.parse();
    };
    var parseStringArray = function(value) {
      if (!value) {
        return null;
      }
      var p = arrayParser.create(value);
      return p.parse();
    };
    var parseDateArray = function(value) {
      if (!value) {
        return null;
      }
      var p = arrayParser.create(value, function(entry) {
        if (entry !== null) {
          entry = parseDate(entry);
        }
        return entry;
      });
      return p.parse();
    };
    var parseIntervalArray = function(value) {
      if (!value) {
        return null;
      }
      var p = arrayParser.create(value, function(entry) {
        if (entry !== null) {
          entry = parseInterval(entry);
        }
        return entry;
      });
      return p.parse();
    };
    var parseByteAArray = function(value) {
      if (!value) {
        return null;
      }
      return array.parse(value, allowNull(parseByteA));
    };
    var parseInteger = function(value) {
      return parseInt(value, 10);
    };
    var parseBigInteger = function(value) {
      var valStr = String(value);
      if (/^\d+$/.test(valStr)) {
        return valStr;
      }
      return value;
    };
    var parseJsonArray = function(value) {
      if (!value) {
        return null;
      }
      return array.parse(value, allowNull(JSON.parse));
    };
    var parsePoint = function(value) {
      if (value[0] !== "(") {
        return null;
      }
      value = value.substring(1, value.length - 1).split(",");
      return {
        x: parseFloat(value[0]),
        y: parseFloat(value[1])
      };
    };
    var parseCircle = function(value) {
      if (value[0] !== "<" && value[1] !== "(") {
        return null;
      }
      var point = "(";
      var radius = "";
      var pointParsed = false;
      for (var i = 2; i < value.length - 1; i++) {
        if (!pointParsed) {
          point += value[i];
        }
        if (value[i] === ")") {
          pointParsed = true;
          continue;
        } else if (!pointParsed) {
          continue;
        }
        if (value[i] === ",") {
          continue;
        }
        radius += value[i];
      }
      var result = parsePoint(point);
      result.radius = parseFloat(radius);
      return result;
    };
    var init = function(register) {
      register(20, parseBigInteger);
      register(21, parseInteger);
      register(23, parseInteger);
      register(26, parseInteger);
      register(700, parseFloat);
      register(701, parseFloat);
      register(16, parseBool);
      register(1082, parseDate);
      register(1114, parseDate);
      register(1184, parseDate);
      register(600, parsePoint);
      register(651, parseStringArray);
      register(718, parseCircle);
      register(1e3, parseBoolArray);
      register(1001, parseByteAArray);
      register(1005, parseIntegerArray);
      register(1007, parseIntegerArray);
      register(1028, parseIntegerArray);
      register(1016, parseBigIntegerArray);
      register(1017, parsePointArray);
      register(1021, parseFloatArray);
      register(1022, parseFloatArray);
      register(1231, parseFloatArray);
      register(1014, parseStringArray);
      register(1015, parseStringArray);
      register(1008, parseStringArray);
      register(1009, parseStringArray);
      register(1040, parseStringArray);
      register(1041, parseStringArray);
      register(1115, parseDateArray);
      register(1182, parseDateArray);
      register(1185, parseDateArray);
      register(1186, parseInterval);
      register(1187, parseIntervalArray);
      register(17, parseByteA);
      register(114, JSON.parse.bind(JSON));
      register(3802, JSON.parse.bind(JSON));
      register(199, parseJsonArray);
      register(3807, parseJsonArray);
      register(3907, parseStringArray);
      register(2951, parseStringArray);
      register(791, parseStringArray);
      register(1183, parseStringArray);
      register(1270, parseStringArray);
    };
    module2.exports = {
      init
    };
  }
});

// node_modules/pg-int8/index.js
var require_pg_int8 = __commonJS({
  "node_modules/pg-int8/index.js"(exports2, module2) {
    "use strict";
    var BASE = 1e6;
    function readInt8(buffer) {
      var high = buffer.readInt32BE(0);
      var low = buffer.readUInt32BE(4);
      var sign = "";
      if (high < 0) {
        high = ~high + (low === 0);
        low = ~low + 1 >>> 0;
        sign = "-";
      }
      var result = "";
      var carry;
      var t;
      var digits;
      var pad;
      var l;
      var i;
      {
        carry = high % BASE;
        high = high / BASE >>> 0;
        t = 4294967296 * carry + low;
        low = t / BASE >>> 0;
        digits = "" + (t - BASE * low);
        if (low === 0 && high === 0) {
          return sign + digits + result;
        }
        pad = "";
        l = 6 - digits.length;
        for (i = 0; i < l; i++) {
          pad += "0";
        }
        result = pad + digits + result;
      }
      {
        carry = high % BASE;
        high = high / BASE >>> 0;
        t = 4294967296 * carry + low;
        low = t / BASE >>> 0;
        digits = "" + (t - BASE * low);
        if (low === 0 && high === 0) {
          return sign + digits + result;
        }
        pad = "";
        l = 6 - digits.length;
        for (i = 0; i < l; i++) {
          pad += "0";
        }
        result = pad + digits + result;
      }
      {
        carry = high % BASE;
        high = high / BASE >>> 0;
        t = 4294967296 * carry + low;
        low = t / BASE >>> 0;
        digits = "" + (t - BASE * low);
        if (low === 0 && high === 0) {
          return sign + digits + result;
        }
        pad = "";
        l = 6 - digits.length;
        for (i = 0; i < l; i++) {
          pad += "0";
        }
        result = pad + digits + result;
      }
      {
        carry = high % BASE;
        t = 4294967296 * carry + low;
        digits = "" + t % BASE;
        return sign + digits + result;
      }
    }
    module2.exports = readInt8;
  }
});

// node_modules/pg-types/lib/binaryParsers.js
var require_binaryParsers = __commonJS({
  "node_modules/pg-types/lib/binaryParsers.js"(exports2, module2) {
    var parseInt64 = require_pg_int8();
    var parseBits = function(data, bits, offset, invert, callback) {
      offset = offset || 0;
      invert = invert || false;
      callback = callback || function(lastValue, newValue, bits2) {
        return lastValue * Math.pow(2, bits2) + newValue;
      };
      var offsetBytes = offset >> 3;
      var inv = function(value) {
        if (invert) {
          return ~value & 255;
        }
        return value;
      };
      var mask = 255;
      var firstBits = 8 - offset % 8;
      if (bits < firstBits) {
        mask = 255 << 8 - bits & 255;
        firstBits = bits;
      }
      if (offset) {
        mask = mask >> offset % 8;
      }
      var result = 0;
      if (offset % 8 + bits >= 8) {
        result = callback(0, inv(data[offsetBytes]) & mask, firstBits);
      }
      var bytes = bits + offset >> 3;
      for (var i = offsetBytes + 1; i < bytes; i++) {
        result = callback(result, inv(data[i]), 8);
      }
      var lastBits = (bits + offset) % 8;
      if (lastBits > 0) {
        result = callback(result, inv(data[bytes]) >> 8 - lastBits, lastBits);
      }
      return result;
    };
    var parseFloatFromBits = function(data, precisionBits, exponentBits) {
      var bias = Math.pow(2, exponentBits - 1) - 1;
      var sign = parseBits(data, 1);
      var exponent = parseBits(data, exponentBits, 1);
      if (exponent === 0) {
        return 0;
      }
      var precisionBitsCounter = 1;
      var parsePrecisionBits = function(lastValue, newValue, bits) {
        if (lastValue === 0) {
          lastValue = 1;
        }
        for (var i = 1; i <= bits; i++) {
          precisionBitsCounter /= 2;
          if ((newValue & 1 << bits - i) > 0) {
            lastValue += precisionBitsCounter;
          }
        }
        return lastValue;
      };
      var mantissa = parseBits(data, precisionBits, exponentBits + 1, false, parsePrecisionBits);
      if (exponent == Math.pow(2, exponentBits + 1) - 1) {
        if (mantissa === 0) {
          return sign === 0 ? Infinity : -Infinity;
        }
        return NaN;
      }
      return (sign === 0 ? 1 : -1) * Math.pow(2, exponent - bias) * mantissa;
    };
    var parseInt16 = function(value) {
      if (parseBits(value, 1) == 1) {
        return -1 * (parseBits(value, 15, 1, true) + 1);
      }
      return parseBits(value, 15, 1);
    };
    var parseInt32 = function(value) {
      if (parseBits(value, 1) == 1) {
        return -1 * (parseBits(value, 31, 1, true) + 1);
      }
      return parseBits(value, 31, 1);
    };
    var parseFloat32 = function(value) {
      return parseFloatFromBits(value, 23, 8);
    };
    var parseFloat64 = function(value) {
      return parseFloatFromBits(value, 52, 11);
    };
    var parseNumeric = function(value) {
      var sign = parseBits(value, 16, 32);
      if (sign == 49152) {
        return NaN;
      }
      var weight2 = Math.pow(1e4, parseBits(value, 16, 16));
      var result = 0;
      var digits = [];
      var ndigits = parseBits(value, 16);
      for (var i = 0; i < ndigits; i++) {
        result += parseBits(value, 16, 64 + 16 * i) * weight2;
        weight2 /= 1e4;
      }
      var scale = Math.pow(10, parseBits(value, 16, 48));
      return (sign === 0 ? 1 : -1) * Math.round(result * scale) / scale;
    };
    var parseDate = function(isUTC, value) {
      var sign = parseBits(value, 1);
      var rawValue = parseBits(value, 63, 1);
      var result = new Date((sign === 0 ? 1 : -1) * rawValue / 1e3 + 9466848e5);
      if (!isUTC) {
        result.setTime(result.getTime() + result.getTimezoneOffset() * 6e4);
      }
      result.usec = rawValue % 1e3;
      result.getMicroSeconds = function() {
        return this.usec;
      };
      result.setMicroSeconds = function(value2) {
        this.usec = value2;
      };
      result.getUTCMicroSeconds = function() {
        return this.usec;
      };
      return result;
    };
    var parseArray = function(value) {
      var dim = parseBits(value, 32);
      var flags = parseBits(value, 32, 32);
      var elementType = parseBits(value, 32, 64);
      var offset = 96;
      var dims = [];
      for (var i = 0; i < dim; i++) {
        dims[i] = parseBits(value, 32, offset);
        offset += 32;
        offset += 32;
      }
      var parseElement = function(elementType2) {
        var length = parseBits(value, 32, offset);
        offset += 32;
        if (length == 4294967295) {
          return null;
        }
        var result;
        if (elementType2 == 23 || elementType2 == 20) {
          result = parseBits(value, length * 8, offset);
          offset += length * 8;
          return result;
        } else if (elementType2 == 25) {
          result = value.toString(this.encoding, offset >> 3, (offset += length << 3) >> 3);
          return result;
        } else {
          console.log("ERROR: ElementType not implemented: " + elementType2);
        }
      };
      var parse = function(dimension, elementType2) {
        var array = [];
        var i2;
        if (dimension.length > 1) {
          var count = dimension.shift();
          for (i2 = 0; i2 < count; i2++) {
            array[i2] = parse(dimension, elementType2);
          }
          dimension.unshift(count);
        } else {
          for (i2 = 0; i2 < dimension[0]; i2++) {
            array[i2] = parseElement(elementType2);
          }
        }
        return array;
      };
      return parse(dims, elementType);
    };
    var parseText = function(value) {
      return value.toString("utf8");
    };
    var parseBool = function(value) {
      if (value === null) return null;
      return parseBits(value, 8) > 0;
    };
    var init = function(register) {
      register(20, parseInt64);
      register(21, parseInt16);
      register(23, parseInt32);
      register(26, parseInt32);
      register(1700, parseNumeric);
      register(700, parseFloat32);
      register(701, parseFloat64);
      register(16, parseBool);
      register(1114, parseDate.bind(null, false));
      register(1184, parseDate.bind(null, true));
      register(1e3, parseArray);
      register(1007, parseArray);
      register(1016, parseArray);
      register(1008, parseArray);
      register(1009, parseArray);
      register(25, parseText);
    };
    module2.exports = {
      init
    };
  }
});

// node_modules/pg-types/lib/builtins.js
var require_builtins = __commonJS({
  "node_modules/pg-types/lib/builtins.js"(exports2, module2) {
    module2.exports = {
      BOOL: 16,
      BYTEA: 17,
      CHAR: 18,
      INT8: 20,
      INT2: 21,
      INT4: 23,
      REGPROC: 24,
      TEXT: 25,
      OID: 26,
      TID: 27,
      XID: 28,
      CID: 29,
      JSON: 114,
      XML: 142,
      PG_NODE_TREE: 194,
      SMGR: 210,
      PATH: 602,
      POLYGON: 604,
      CIDR: 650,
      FLOAT4: 700,
      FLOAT8: 701,
      ABSTIME: 702,
      RELTIME: 703,
      TINTERVAL: 704,
      CIRCLE: 718,
      MACADDR8: 774,
      MONEY: 790,
      MACADDR: 829,
      INET: 869,
      ACLITEM: 1033,
      BPCHAR: 1042,
      VARCHAR: 1043,
      DATE: 1082,
      TIME: 1083,
      TIMESTAMP: 1114,
      TIMESTAMPTZ: 1184,
      INTERVAL: 1186,
      TIMETZ: 1266,
      BIT: 1560,
      VARBIT: 1562,
      NUMERIC: 1700,
      REFCURSOR: 1790,
      REGPROCEDURE: 2202,
      REGOPER: 2203,
      REGOPERATOR: 2204,
      REGCLASS: 2205,
      REGTYPE: 2206,
      UUID: 2950,
      TXID_SNAPSHOT: 2970,
      PG_LSN: 3220,
      PG_NDISTINCT: 3361,
      PG_DEPENDENCIES: 3402,
      TSVECTOR: 3614,
      TSQUERY: 3615,
      GTSVECTOR: 3642,
      REGCONFIG: 3734,
      REGDICTIONARY: 3769,
      JSONB: 3802,
      REGNAMESPACE: 4089,
      REGROLE: 4096
    };
  }
});

// node_modules/pg-types/index.js
var require_pg_types = __commonJS({
  "node_modules/pg-types/index.js"(exports2) {
    var textParsers = require_textParsers();
    var binaryParsers = require_binaryParsers();
    var arrayParser = require_arrayParser();
    var builtinTypes = require_builtins();
    exports2.getTypeParser = getTypeParser;
    exports2.setTypeParser = setTypeParser;
    exports2.arrayParser = arrayParser;
    exports2.builtins = builtinTypes;
    var typeParsers = {
      text: {},
      binary: {}
    };
    function noParse(val) {
      return String(val);
    }
    function getTypeParser(oid, format) {
      format = format || "text";
      if (!typeParsers[format]) {
        return noParse;
      }
      return typeParsers[format][oid] || noParse;
    }
    function setTypeParser(oid, format, parseFn) {
      if (typeof format == "function") {
        parseFn = format;
        format = "text";
      }
      typeParsers[format][oid] = parseFn;
    }
    textParsers.init(function(oid, converter) {
      typeParsers.text[oid] = converter;
    });
    binaryParsers.init(function(oid, converter) {
      typeParsers.binary[oid] = converter;
    });
  }
});

// node_modules/pg/lib/defaults.js
var require_defaults = __commonJS({
  "node_modules/pg/lib/defaults.js"(exports2, module2) {
    "use strict";
    var user;
    try {
      user = process.platform === "win32" ? process.env.USERNAME : process.env.USER;
    } catch {
    }
    module2.exports = {
      // database host. defaults to localhost
      host: "localhost",
      // database user's name
      user,
      // name of database to connect
      database: void 0,
      // database user's password
      password: null,
      // a Postgres connection string to be used instead of setting individual connection items
      // NOTE:  Setting this value will cause it to override any other value (such as database or user) defined
      // in the defaults object.
      connectionString: void 0,
      // database port
      port: 5432,
      // number of rows to return at a time from a prepared statement's
      // portal. 0 will return all rows at once
      rows: 0,
      // binary result mode
      binary: false,
      // Connection pool options - see https://github.com/brianc/node-pg-pool
      // number of connections to use in connection pool
      // 0 will disable connection pooling
      max: 10,
      // max milliseconds a client can go unused before it is removed
      // from the pool and destroyed
      idleTimeoutMillis: 3e4,
      client_encoding: "",
      ssl: false,
      // SSL negotiation style: 'postgres' (traditional SSLRequest) or 'direct'
      sslnegotiation: void 0,
      application_name: void 0,
      fallback_application_name: void 0,
      options: void 0,
      parseInputDatesAsUTC: false,
      // max milliseconds any query using this connection will execute for before timing out in error.
      // false=unlimited
      statement_timeout: false,
      // Abort any statement that waits longer than the specified duration in milliseconds while attempting to acquire a lock.
      // false=unlimited
      lock_timeout: false,
      // Terminate any session with an open transaction that has been idle for longer than the specified duration in milliseconds
      // false=unlimited
      idle_in_transaction_session_timeout: false,
      // max milliseconds to wait for query to complete (client side)
      query_timeout: false,
      connect_timeout: 0,
      keepalives: 1,
      keepalives_idle: 0
    };
    var pgTypes = require_pg_types();
    var parseBigInteger = pgTypes.getTypeParser(20, "text");
    var parseBigIntegerArray = pgTypes.getTypeParser(1016, "text");
    module2.exports.__defineSetter__("parseInt8", function(val) {
      pgTypes.setTypeParser(20, "text", val ? pgTypes.getTypeParser(23, "text") : parseBigInteger);
      pgTypes.setTypeParser(1016, "text", val ? pgTypes.getTypeParser(1007, "text") : parseBigIntegerArray);
    });
  }
});

// node_modules/pg/lib/utils.js
var require_utils = __commonJS({
  "node_modules/pg/lib/utils.js"(exports2, module2) {
    "use strict";
    var defaults2 = require_defaults();
    var nodeUtils = require("util");
    var { isDate } = require("util/types");
    var invalidDateDeprecationNotice = nodeUtils.deprecate(
      () => {
      },
      "Sending an invalid date to Postgres is deprecated and will throw an error in the next major version of pg. Ensure any Date object passed as a query parameter is valid.",
      "PG_INVALID_DATE"
    );
    function escapeElement(elementRepresentation) {
      const escaped = elementRepresentation.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      return '"' + escaped + '"';
    }
    function arrayString(val) {
      let result = "{";
      for (let i = 0; i < val.length; i++) {
        if (i > 0) {
          result += ",";
        }
        let item = val[i];
        if (item == null) {
          result += "NULL";
        } else if (Array.isArray(item)) {
          result += arrayString(item);
        } else if (ArrayBuffer.isView(item)) {
          if (!(item instanceof Buffer)) {
            item = Buffer.from(item.buffer, item.byteOffset, item.byteLength);
          }
          result += "\\\\x" + item.toString("hex");
        } else {
          result += escapeElement(prepareValue(item));
        }
      }
      result += "}";
      return result;
    }
    var prepareValue = function(val, seen) {
      if (val == null) {
        return null;
      }
      if (typeof val === "object") {
        if (val instanceof Buffer) {
          return val;
        }
        if (ArrayBuffer.isView(val)) {
          return Buffer.from(val.buffer, val.byteOffset, val.byteLength);
        }
        if (isDate(val)) {
          if (isNaN(val.getTime())) {
            invalidDateDeprecationNotice();
          }
          if (defaults2.parseInputDatesAsUTC) {
            return dateToStringUTC(val);
          } else {
            return dateToString(val);
          }
        }
        if (Array.isArray(val)) {
          return arrayString(val);
        }
        return prepareObject(val, seen);
      }
      return val.toString();
    };
    function prepareObject(val, seen) {
      if (val && typeof val.toPostgres === "function") {
        seen = seen || [];
        if (seen.indexOf(val) !== -1) {
          throw new Error('circular reference detected while preparing "' + val + '" for query');
        }
        seen.push(val);
        return prepareValue(val.toPostgres(prepareValue), seen);
      }
      return JSON.stringify(val);
    }
    function dateToString(date) {
      let offset = -date.getTimezoneOffset();
      let year = date.getFullYear();
      const isBCYear = year < 1;
      if (isBCYear) year = Math.abs(year) + 1;
      let ret = String(year).padStart(4, "0") + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0") + "T" + String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0") + ":" + String(date.getSeconds()).padStart(2, "0") + "." + String(date.getMilliseconds()).padStart(3, "0");
      if (offset < 0) {
        ret += "-";
        offset *= -1;
      } else {
        ret += "+";
      }
      ret += String(Math.floor(offset / 60)).padStart(2, "0") + ":" + String(offset % 60).padStart(2, "0");
      if (isBCYear) ret += " BC";
      return ret;
    }
    function dateToStringUTC(date) {
      let year = date.getUTCFullYear();
      const isBCYear = year < 1;
      if (isBCYear) year = Math.abs(year) + 1;
      let ret = String(year).padStart(4, "0") + "-" + String(date.getUTCMonth() + 1).padStart(2, "0") + "-" + String(date.getUTCDate()).padStart(2, "0") + "T" + String(date.getUTCHours()).padStart(2, "0") + ":" + String(date.getUTCMinutes()).padStart(2, "0") + ":" + String(date.getUTCSeconds()).padStart(2, "0") + "." + String(date.getUTCMilliseconds()).padStart(3, "0");
      ret += "+00:00";
      if (isBCYear) ret += " BC";
      return ret;
    }
    function normalizeQueryConfig(config, values, callback) {
      config = typeof config === "string" ? { text: config } : cloneQueryConfig(config);
      if (values) {
        if (typeof values === "function") {
          config.callback = values;
        } else {
          config.values = values;
        }
      }
      if (callback) {
        config.callback = callback;
      }
      return config;
    }
    function cloneQueryConfig(config) {
      if (config == null) {
        return config;
      }
      return Object.defineProperties(Object.create(Object.getPrototypeOf(config)), Object.getOwnPropertyDescriptors(config));
    }
    var escapeIdentifier2 = function(str) {
      return '"' + str.replace(/"/g, '""') + '"';
    };
    var escapeLiteral2 = function(str) {
      let hasBackslash = false;
      let escaped = "'";
      if (str == null) {
        return "''";
      }
      if (typeof str !== "string") {
        return "''";
      }
      for (let i = 0; i < str.length; i++) {
        const c = str[i];
        if (c === "'") {
          escaped += c + c;
        } else if (c === "\\") {
          escaped += c + c;
          hasBackslash = true;
        } else {
          escaped += c;
        }
      }
      escaped += "'";
      if (hasBackslash === true) {
        escaped = " E" + escaped;
      }
      return escaped;
    };
    module2.exports = {
      prepareValue: function prepareValueWrapper(value) {
        return prepareValue(value);
      },
      normalizeQueryConfig,
      escapeIdentifier: escapeIdentifier2,
      escapeLiteral: escapeLiteral2
    };
  }
});

// node_modules/pg/lib/crypto/utils.js
var require_utils2 = __commonJS({
  "node_modules/pg/lib/crypto/utils.js"(exports2, module2) {
    var nodeCrypto = require("crypto");
    module2.exports = {
      postgresMd5PasswordHash,
      randomBytes: randomBytes2,
      deriveKey,
      sha256,
      hashByName,
      hmacSha256,
      md5
    };
    var webCrypto = nodeCrypto.webcrypto || globalThis.crypto;
    var subtleCrypto = webCrypto.subtle;
    var textEncoder = new TextEncoder();
    function randomBytes2(length) {
      return webCrypto.getRandomValues(Buffer.alloc(length));
    }
    async function md5(string) {
      try {
        return nodeCrypto.createHash("md5").update(string, "utf-8").digest("hex");
      } catch (e) {
        const data = typeof string === "string" ? textEncoder.encode(string) : string;
        const hash3 = await subtleCrypto.digest("MD5", data);
        return Array.from(new Uint8Array(hash3)).map((b) => b.toString(16).padStart(2, "0")).join("");
      }
    }
    async function postgresMd5PasswordHash(user, password, salt) {
      const inner = await md5(password + user);
      const outer = await md5(Buffer.concat([Buffer.from(inner), salt]));
      return "md5" + outer;
    }
    async function sha256(text) {
      return await subtleCrypto.digest("SHA-256", text);
    }
    async function hashByName(hashName, text) {
      return await subtleCrypto.digest(hashName, text);
    }
    async function hmacSha256(keyBuffer, msg) {
      const key = await subtleCrypto.importKey("raw", keyBuffer, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      return await subtleCrypto.sign("HMAC", key, textEncoder.encode(msg));
    }
    async function deriveKey(password, salt, iterations) {
      const key = await subtleCrypto.importKey("raw", textEncoder.encode(password), "PBKDF2", false, ["deriveBits"]);
      const params = { name: "PBKDF2", hash: "SHA-256", salt, iterations };
      return await subtleCrypto.deriveBits(params, key, 32 * 8, ["deriveBits"]);
    }
  }
});

// node_modules/pg/lib/crypto/cert-signatures.js
var require_cert_signatures = __commonJS({
  "node_modules/pg/lib/crypto/cert-signatures.js"(exports2, module2) {
    function x509Error(msg, cert) {
      return new Error("SASL channel binding: " + msg + " when parsing public certificate " + cert.toString("base64"));
    }
    function readASN1Length(data, index) {
      let length = data[index++];
      if (length < 128) return { length, index };
      const lengthBytes = length & 127;
      if (lengthBytes > 4) throw x509Error("bad length", data);
      length = 0;
      for (let i = 0; i < lengthBytes; i++) {
        length = length << 8 | data[index++];
      }
      return { length, index };
    }
    function readASN1OID(data, index) {
      if (data[index++] !== 6) throw x509Error("non-OID data", data);
      const { length: OIDLength, index: indexAfterOIDLength } = readASN1Length(data, index);
      index = indexAfterOIDLength;
      const lastIndex = index + OIDLength;
      const byte1 = data[index++];
      let oid = (byte1 / 40 >> 0) + "." + byte1 % 40;
      while (index < lastIndex) {
        let value = 0;
        while (index < lastIndex) {
          const nextByte = data[index++];
          value = value << 7 | nextByte & 127;
          if (nextByte < 128) break;
        }
        oid += "." + value;
      }
      return { oid, index };
    }
    function expectASN1Seq(data, index) {
      if (data[index++] !== 48) throw x509Error("non-sequence data", data);
      return readASN1Length(data, index);
    }
    function signatureAlgorithmHashFromCertificate(data, index) {
      if (index === void 0) index = 0;
      index = expectASN1Seq(data, index).index;
      const { length: certInfoLength, index: indexAfterCertInfoLength } = expectASN1Seq(data, index);
      index = indexAfterCertInfoLength + certInfoLength;
      index = expectASN1Seq(data, index).index;
      const { oid, index: indexAfterOID } = readASN1OID(data, index);
      switch (oid) {
        // RSA
        case "1.2.840.113549.1.1.4":
          return "MD5";
        case "1.2.840.113549.1.1.5":
          return "SHA-1";
        case "1.2.840.113549.1.1.11":
          return "SHA-256";
        case "1.2.840.113549.1.1.12":
          return "SHA-384";
        case "1.2.840.113549.1.1.13":
          return "SHA-512";
        case "1.2.840.113549.1.1.14":
          return "SHA-224";
        case "1.2.840.113549.1.1.15":
          return "SHA512-224";
        case "1.2.840.113549.1.1.16":
          return "SHA512-256";
        // ECDSA
        case "1.2.840.10045.4.1":
          return "SHA-1";
        case "1.2.840.10045.4.3.1":
          return "SHA-224";
        case "1.2.840.10045.4.3.2":
          return "SHA-256";
        case "1.2.840.10045.4.3.3":
          return "SHA-384";
        case "1.2.840.10045.4.3.4":
          return "SHA-512";
        // RSASSA-PSS: hash is indicated separately
        case "1.2.840.113549.1.1.10": {
          index = indexAfterOID;
          index = expectASN1Seq(data, index).index;
          if (data[index++] !== 160) throw x509Error("non-tag data", data);
          index = readASN1Length(data, index).index;
          index = expectASN1Seq(data, index).index;
          const { oid: hashOID } = readASN1OID(data, index);
          switch (hashOID) {
            // standalone hash OIDs
            case "1.2.840.113549.2.5":
              return "MD5";
            case "1.3.14.3.2.26":
              return "SHA-1";
            case "2.16.840.1.101.3.4.2.1":
              return "SHA-256";
            case "2.16.840.1.101.3.4.2.2":
              return "SHA-384";
            case "2.16.840.1.101.3.4.2.3":
              return "SHA-512";
          }
          throw x509Error("unknown hash OID " + hashOID, data);
        }
        // Ed25519 -- see https://github.com/openssl/openssl/issues/15477
        case "1.3.101.110":
        case "1.3.101.112":
          return "SHA-512";
        // Ed448 -- still not in pg 17.2 (if supported, digest would be SHAKE256 x 64 bytes)
        case "1.3.101.111":
        case "1.3.101.113":
          throw x509Error("Ed448 certificate channel binding is not currently supported by Postgres");
      }
      throw x509Error("unknown OID " + oid, data);
    }
    module2.exports = { signatureAlgorithmHashFromCertificate };
  }
});

// node_modules/pg/lib/crypto/sasl.js
var require_sasl = __commonJS({
  "node_modules/pg/lib/crypto/sasl.js"(exports2, module2) {
    "use strict";
    var crypto = require_utils2();
    var { signatureAlgorithmHashFromCertificate } = require_cert_signatures();
    function saslprep(password) {
      const nonAsciiSpace = /[\u00A0\u1680\u2000-\u200B\u202F\u205F\u3000]/g;
      const mappedToNothing = /[\u00AD\u034F\u1806\u180B\u180C\u180D\u200C\u200D\u2060\uFE00-\uFE0F\uFEFF]/g;
      return password.replace(nonAsciiSpace, " ").replace(mappedToNothing, "").normalize("NFKC");
    }
    var DEFAULT_MAX_SCRAM_ITERATIONS = 1e5;
    function startSession(mechanisms, stream, scramMaxIterations = DEFAULT_MAX_SCRAM_ITERATIONS) {
      const candidates = ["SCRAM-SHA-256"];
      if (stream) candidates.unshift("SCRAM-SHA-256-PLUS");
      const mechanism = candidates.find((candidate) => mechanisms.includes(candidate));
      if (!mechanism) {
        throw new Error("SASL: Only mechanism(s) " + candidates.join(" and ") + " are supported");
      }
      if (mechanism === "SCRAM-SHA-256-PLUS" && typeof stream.getPeerCertificate !== "function") {
        throw new Error("SASL: Mechanism SCRAM-SHA-256-PLUS requires a certificate");
      }
      const clientNonce = crypto.randomBytes(18).toString("base64");
      const gs2Header = mechanism === "SCRAM-SHA-256-PLUS" ? "p=tls-server-end-point" : stream ? "y" : "n";
      return {
        mechanism,
        clientNonce,
        response: gs2Header + ",,n=*,r=" + clientNonce,
        message: "SASLInitialResponse",
        scramMaxIterations
      };
    }
    async function continueSession(session, password, serverData, stream) {
      if (session.message !== "SASLInitialResponse") {
        throw new Error("SASL: Last message was not SASLInitialResponse");
      }
      if (typeof password !== "string") {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string");
      }
      if (password === "") {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a non-empty string");
      }
      if (typeof serverData !== "string") {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: serverData must be a string");
      }
      const sv = parseServerFirstMessage(serverData);
      if (!sv.nonce.startsWith(session.clientNonce)) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce does not start with client nonce");
      } else if (sv.nonce.length === session.clientNonce.length) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: server nonce is too short");
      }
      const scramMaxIterations = typeof session.scramMaxIterations === "number" ? session.scramMaxIterations : DEFAULT_MAX_SCRAM_ITERATIONS;
      if (scramMaxIterations !== 0 && sv.iteration > scramMaxIterations) {
        throw new Error(
          "SASL: SCRAM-SERVER-FIRST-MESSAGE: iteration count " + sv.iteration + " exceeds scramMaxIterations of " + scramMaxIterations
        );
      }
      const clientFirstMessageBare = "n=*,r=" + session.clientNonce;
      const serverFirstMessage = "r=" + sv.nonce + ",s=" + sv.salt + ",i=" + sv.iteration;
      let channelBinding = stream ? "eSws" : "biws";
      if (session.mechanism === "SCRAM-SHA-256-PLUS") {
        const peerCert = stream.getPeerCertificate().raw;
        let hashName = signatureAlgorithmHashFromCertificate(peerCert);
        if (hashName === "MD5" || hashName === "SHA-1") hashName = "SHA-256";
        const certHash = await crypto.hashByName(hashName, peerCert);
        const bindingData = Buffer.concat([Buffer.from("p=tls-server-end-point,,"), Buffer.from(certHash)]);
        channelBinding = bindingData.toString("base64");
      }
      const clientFinalMessageWithoutProof = "c=" + channelBinding + ",r=" + sv.nonce;
      const authMessage = clientFirstMessageBare + "," + serverFirstMessage + "," + clientFinalMessageWithoutProof;
      const saltBytes = Buffer.from(sv.salt, "base64");
      const saltedPassword = await crypto.deriveKey(saslprep(password), saltBytes, sv.iteration);
      const clientKey = await crypto.hmacSha256(saltedPassword, "Client Key");
      const storedKey = await crypto.sha256(clientKey);
      const clientSignature = await crypto.hmacSha256(storedKey, authMessage);
      const clientProof = xorBuffers(Buffer.from(clientKey), Buffer.from(clientSignature)).toString("base64");
      const serverKey = await crypto.hmacSha256(saltedPassword, "Server Key");
      const serverSignatureBytes = await crypto.hmacSha256(serverKey, authMessage);
      session.message = "SASLResponse";
      session.serverSignature = Buffer.from(serverSignatureBytes).toString("base64");
      session.response = clientFinalMessageWithoutProof + ",p=" + clientProof;
    }
    function finalizeSession(session, serverData) {
      if (session.message !== "SASLResponse") {
        throw new Error("SASL: Last message was not SASLResponse");
      }
      if (typeof serverData !== "string") {
        throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: serverData must be a string");
      }
      const { serverSignature } = parseServerFinalMessage(serverData);
      if (serverSignature !== session.serverSignature) {
        throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature does not match");
      }
    }
    function isPrintableChars(text) {
      if (typeof text !== "string") {
        throw new TypeError("SASL: text must be a string");
      }
      return text.split("").map((_, i) => text.charCodeAt(i)).every((c) => c >= 33 && c <= 43 || c >= 45 && c <= 126);
    }
    function isBase64(text) {
      return /^(?:[a-zA-Z0-9+/]{4})*(?:[a-zA-Z0-9+/]{2}==|[a-zA-Z0-9+/]{3}=)?$/.test(text);
    }
    function parseAttributePairs(text) {
      if (typeof text !== "string") {
        throw new TypeError("SASL: attribute pairs text must be a string");
      }
      return new Map(
        text.split(",").map((attrValue) => {
          if (!/^.=/.test(attrValue)) {
            throw new Error("SASL: Invalid attribute pair entry");
          }
          const name = attrValue[0];
          const value = attrValue.substring(2);
          return [name, value];
        })
      );
    }
    function parseServerFirstMessage(data) {
      const attrPairs = parseAttributePairs(data);
      const nonce = attrPairs.get("r");
      if (!nonce) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce missing");
      } else if (!isPrintableChars(nonce)) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: nonce must only contain printable characters");
      }
      const salt = attrPairs.get("s");
      if (!salt) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt missing");
      } else if (!isBase64(salt)) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: salt must be base64");
      }
      const iterationText = attrPairs.get("i");
      if (!iterationText) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: iteration missing");
      } else if (!/^[1-9][0-9]*$/.test(iterationText)) {
        throw new Error("SASL: SCRAM-SERVER-FIRST-MESSAGE: invalid iteration count");
      }
      const iteration = parseInt(iterationText, 10);
      return {
        nonce,
        salt,
        iteration
      };
    }
    function parseServerFinalMessage(serverData) {
      const attrPairs = parseAttributePairs(serverData);
      const error = attrPairs.get("e");
      const serverSignature = attrPairs.get("v");
      if (error) {
        throw new Error(`SASL: SCRAM-SERVER-FINAL-MESSAGE: server returned error: "${error}"`);
      }
      if (!serverSignature) {
        throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature is missing");
      } else if (!isBase64(serverSignature)) {
        throw new Error("SASL: SCRAM-SERVER-FINAL-MESSAGE: server signature must be base64");
      }
      return {
        serverSignature
      };
    }
    function xorBuffers(a, b) {
      if (!Buffer.isBuffer(a)) {
        throw new TypeError("first argument must be a Buffer");
      }
      if (!Buffer.isBuffer(b)) {
        throw new TypeError("second argument must be a Buffer");
      }
      if (a.length !== b.length) {
        throw new Error("Buffer lengths must match");
      }
      if (a.length === 0) {
        throw new Error("Buffers cannot be empty");
      }
      return Buffer.from(a.map((_, i) => a[i] ^ b[i]));
    }
    module2.exports = {
      startSession,
      continueSession,
      finalizeSession,
      DEFAULT_MAX_SCRAM_ITERATIONS
    };
  }
});

// node_modules/pg/lib/type-overrides.js
var require_type_overrides = __commonJS({
  "node_modules/pg/lib/type-overrides.js"(exports2, module2) {
    "use strict";
    var types2 = require_pg_types();
    function TypeOverrides2(userTypes) {
      this._types = userTypes || types2;
      this.text = {};
      this.binary = {};
    }
    TypeOverrides2.prototype.getOverrides = function(format) {
      switch (format) {
        case "text":
          return this.text;
        case "binary":
          return this.binary;
        default:
          return {};
      }
    };
    TypeOverrides2.prototype.setTypeParser = function(oid, format, parseFn) {
      if (typeof format === "function") {
        parseFn = format;
        format = "text";
      }
      this.getOverrides(format)[oid] = parseFn;
    };
    TypeOverrides2.prototype.getTypeParser = function(oid, format) {
      format = format || "text";
      return this.getOverrides(format)[oid] || this._types.getTypeParser(oid, format);
    };
    module2.exports = TypeOverrides2;
  }
});

// node_modules/pg-connection-string/index.js
var require_pg_connection_string = __commonJS({
  "node_modules/pg-connection-string/index.js"(exports2, module2) {
    "use strict";
    function parse(str, options = {}) {
      if (str.charAt(0) === "/") {
        const config2 = str.split(" ");
        return { host: config2[0], database: config2[1] };
      }
      const config = /* @__PURE__ */ Object.create(null);
      let result;
      let dummyHost = false;
      if (/ |%[^a-f0-9]|%[a-f0-9][^a-f0-9]/i.test(str)) {
        str = encodeURI(str).replace(/%25(\d\d)/g, "%$1");
      }
      try {
        try {
          result = new URL(str, "postgres://base");
        } catch (e) {
          result = new URL(str.replace("@/", "@___DUMMY___/"), "postgres://base");
          dummyHost = true;
        }
      } catch (err) {
        err.input && (err.input = "*****REDACTED*****");
        throw err;
      }
      for (const entry of result.searchParams.entries()) {
        config[entry[0]] = entry[1];
      }
      config.user = config.user || decodeURIComponent(result.username);
      config.password = config.password || decodeURIComponent(result.password);
      if (result.protocol == "socket:") {
        config.host = decodeURI(result.pathname);
        config.database = result.searchParams.get("db");
        config.client_encoding = result.searchParams.get("encoding");
        return config;
      }
      const hostname = (dummyHost ? "" : result.hostname).replace(/^\[(.+)\]$/, "$1");
      if (!config.host) {
        config.host = decodeURIComponent(hostname);
      } else if (hostname && /^%2f/i.test(hostname)) {
        result.pathname = hostname + result.pathname;
      }
      if (!config.port) {
        config.port = result.port;
      }
      const pathname = result.pathname.slice(1) || null;
      config.database = pathname ? decodeURI(pathname) : null;
      if (config.ssl === "true" || config.ssl === "1") {
        config.ssl = true;
      }
      if (config.ssl === "0") {
        config.ssl = false;
      }
      if (config.sslcert || config.sslkey || config.sslrootcert || config.sslmode) {
        config.ssl = {};
      }
      if (config.sslnegotiation === "direct" && config.ssl === void 0) {
        config.ssl = true;
      }
      const fs = config.sslcert || config.sslkey || config.sslrootcert ? require("fs") : null;
      if (config.sslcert) {
        config.ssl.cert = fs.readFileSync(config.sslcert).toString();
      }
      if (config.sslkey) {
        config.ssl.key = fs.readFileSync(config.sslkey).toString();
      }
      if (config.sslrootcert) {
        config.ssl.ca = fs.readFileSync(config.sslrootcert).toString();
      }
      if (options.useLibpqCompat && config.uselibpqcompat) {
        throw new Error("Both useLibpqCompat and uselibpqcompat are set. Please use only one of them.");
      }
      if (config.uselibpqcompat === "true" || options.useLibpqCompat) {
        switch (config.sslmode) {
          case "disable": {
            config.ssl = false;
            break;
          }
          case "prefer": {
            config.ssl.rejectUnauthorized = false;
            break;
          }
          case "require": {
            if (config.sslrootcert) {
              config.ssl.checkServerIdentity = function() {
              };
            } else {
              config.ssl.rejectUnauthorized = false;
            }
            break;
          }
          case "verify-ca": {
            if (!config.ssl.ca) {
              throw new Error(
                "SECURITY WARNING: Using sslmode=verify-ca requires specifying a CA with sslrootcert. If a public CA is used, verify-ca allows connections to a server that somebody else may have registered with the CA, making you vulnerable to Man-in-the-Middle attacks. Either specify a custom CA certificate with sslrootcert parameter or use sslmode=verify-full for proper security."
              );
            }
            config.ssl.checkServerIdentity = function() {
            };
            break;
          }
          case "verify-full": {
            break;
          }
        }
      } else {
        switch (config.sslmode) {
          case "disable": {
            config.ssl = false;
            break;
          }
          case "prefer":
          case "require":
          case "verify-ca":
          case "verify-full": {
            if (config.sslmode !== "verify-full") {
              deprecatedSslModeWarning(config.sslmode);
            }
            break;
          }
          case "no-verify": {
            config.ssl.rejectUnauthorized = false;
            break;
          }
        }
      }
      return config;
    }
    function toConnectionOptions(sslConfig) {
      const connectionOptions = Object.entries(sslConfig).reduce((c, [key, value]) => {
        if (value !== void 0 && value !== null) {
          c[key] = value;
        }
        return c;
      }, /* @__PURE__ */ Object.create(null));
      return connectionOptions;
    }
    function toClientConfig(config) {
      const poolConfig = Object.entries(config).reduce((c, [key, value]) => {
        if (key === "ssl") {
          const sslConfig = value;
          if (typeof sslConfig === "boolean") {
            c[key] = sslConfig;
          }
          if (typeof sslConfig === "object") {
            c[key] = toConnectionOptions(sslConfig);
          }
        } else if (value !== void 0 && value !== null) {
          if (key === "port") {
            if (value !== "") {
              const v = parseInt(value, 10);
              if (isNaN(v)) {
                throw new Error(`Invalid ${key}: ${value}`);
              }
              c[key] = v;
            }
          } else {
            c[key] = value;
          }
        }
        return c;
      }, /* @__PURE__ */ Object.create(null));
      return poolConfig;
    }
    function parseIntoClientConfig(str) {
      return toClientConfig(parse(str));
    }
    function deprecatedSslModeWarning(sslmode) {
      if (!deprecatedSslModeWarning.warned && typeof process !== "undefined" && process.emitWarning) {
        deprecatedSslModeWarning.warned = true;
        process.emitWarning(`SECURITY WARNING: The SSL modes 'prefer', 'require', and 'verify-ca' are treated as aliases for 'verify-full'.
In the next major version (pg-connection-string v3.0.0 and pg v9.0.0), these modes will adopt standard libpq semantics, which have weaker security guarantees.

To prepare for this change:
- If you want the current behavior, explicitly use 'sslmode=verify-full'
- If you want libpq compatibility now, use 'uselibpqcompat=true&sslmode=${sslmode}'

See https://www.postgresql.org/docs/current/libpq-ssl.html for libpq SSL mode definitions.`);
      }
    }
    module2.exports = parse;
    parse.parse = parse;
    parse.toClientConfig = toClientConfig;
    parse.parseIntoClientConfig = parseIntoClientConfig;
  }
});

// node_modules/pg/lib/connection-parameters.js
var require_connection_parameters = __commonJS({
  "node_modules/pg/lib/connection-parameters.js"(exports2, module2) {
    "use strict";
    var dns = require("dns");
    var defaults2 = require_defaults();
    var parse = require_pg_connection_string().parse;
    var val = function(key, config, envVar) {
      if (config[key]) {
        return config[key];
      }
      if (envVar === void 0) {
        envVar = process.env["PG" + key.toUpperCase()];
      } else if (envVar === false) {
      } else {
        envVar = process.env[envVar];
      }
      return envVar || defaults2[key];
    };
    var readSSLConfigFromEnvironment = function() {
      switch (process.env.PGSSLMODE) {
        case "disable":
          return false;
        case "prefer":
        case "require":
        case "verify-ca":
        case "verify-full":
          return true;
        case "no-verify":
          return { rejectUnauthorized: false };
      }
      return defaults2.ssl;
    };
    var quoteParamValue = function(value) {
      return "'" + ("" + value).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
    };
    var add = function(params, config, paramName) {
      const value = config[paramName];
      if (value !== void 0 && value !== null) {
        params.push(paramName + "=" + quoteParamValue(value));
      }
    };
    var ConnectionParameters = class {
      constructor(config) {
        config = typeof config === "string" ? parse(config) : config || {};
        if (config.connectionString) {
          config = Object.assign({}, config, parse(config.connectionString));
        }
        this.user = val("user", config);
        this.database = val("database", config);
        if (this.database === void 0) {
          this.database = this.user;
        }
        this.port = parseInt(val("port", config), 10);
        this.host = val("host", config);
        Object.defineProperty(this, "password", {
          configurable: true,
          enumerable: false,
          writable: true,
          value: val("password", config)
        });
        this.binary = val("binary", config);
        this.options = val("options", config);
        this.ssl = typeof config.ssl === "undefined" ? readSSLConfigFromEnvironment() : config.ssl;
        if (typeof this.ssl === "string") {
          if (this.ssl === "true") {
            this.ssl = true;
          }
        }
        if (this.ssl === "no-verify") {
          this.ssl = { rejectUnauthorized: false };
        }
        if (this.ssl && this.ssl.key) {
          Object.defineProperty(this.ssl, "key", {
            enumerable: false
          });
        }
        this.sslnegotiation = val("sslnegotiation", config, "PGSSLNEGOTIATION");
        if (this.sslnegotiation !== void 0 && this.sslnegotiation !== "postgres" && this.sslnegotiation !== "direct") {
          throw new Error(
            `Invalid sslnegotiation value: "${this.sslnegotiation}". Valid values are "postgres" and "direct".`
          );
        }
        if (this.sslnegotiation === "direct" && !this.ssl) {
          throw new Error("sslnegotiation=direct requires SSL to be enabled");
        }
        this.client_encoding = val("client_encoding", config);
        this.replication = val("replication", config);
        this.isDomainSocket = !(this.host || "").indexOf("/");
        this.application_name = val("application_name", config, "PGAPPNAME");
        this.fallback_application_name = val("fallback_application_name", config, false);
        this.statement_timeout = val("statement_timeout", config, false);
        this.lock_timeout = val("lock_timeout", config, false);
        this.idle_in_transaction_session_timeout = val("idle_in_transaction_session_timeout", config, false);
        this.query_timeout = val("query_timeout", config, false);
        if (config.connectionTimeoutMillis === void 0) {
          this.connect_timeout = process.env.PGCONNECT_TIMEOUT || 0;
        } else {
          this.connect_timeout = Math.floor(config.connectionTimeoutMillis / 1e3);
        }
        if (config.keepAlive === false) {
          this.keepalives = 0;
        } else if (config.keepAlive === true) {
          this.keepalives = 1;
        }
        if (typeof config.keepAliveInitialDelayMillis === "number") {
          this.keepalives_idle = Math.floor(config.keepAliveInitialDelayMillis / 1e3);
        }
      }
      getLibpqConnectionString(cb) {
        const params = [];
        add(params, this, "user");
        add(params, this, "password");
        add(params, this, "port");
        add(params, this, "application_name");
        add(params, this, "fallback_application_name");
        add(params, this, "connect_timeout");
        add(params, this, "options");
        const ssl = typeof this.ssl === "object" ? this.ssl : this.ssl ? { sslmode: this.ssl } : {};
        add(params, ssl, "sslmode");
        add(params, ssl, "sslca");
        add(params, ssl, "sslkey");
        add(params, ssl, "sslcert");
        add(params, ssl, "sslrootcert");
        add(params, this, "sslnegotiation");
        if (this.database) {
          params.push("dbname=" + quoteParamValue(this.database));
        }
        if (this.replication) {
          params.push("replication=" + quoteParamValue(this.replication));
        }
        if (this.host) {
          params.push("host=" + quoteParamValue(this.host));
        }
        if (this.isDomainSocket) {
          return cb(null, params.join(" "));
        }
        if (this.client_encoding) {
          params.push("client_encoding=" + quoteParamValue(this.client_encoding));
        }
        dns.lookup(this.host, function(err, address) {
          if (err) return cb(err, null);
          params.push("hostaddr=" + quoteParamValue(address));
          return cb(null, params.join(" "));
        });
      }
    };
    module2.exports = ConnectionParameters;
  }
});

// node_modules/pg/lib/result.js
var require_result = __commonJS({
  "node_modules/pg/lib/result.js"(exports2, module2) {
    "use strict";
    var types2 = require_pg_types();
    var matchRegexp = /^([A-Za-z]+)(?: (\d+))?(?: (\d+))?/;
    var Result2 = class {
      constructor(rowMode, types3) {
        this.command = null;
        this.rowCount = null;
        this.oid = null;
        this.rows = [];
        this.fields = [];
        this._parsers = void 0;
        this._types = types3;
        this.RowCtor = null;
        this.rowAsArray = rowMode === "array";
        if (this.rowAsArray) {
          this.parseRow = this._parseRowAsArray;
        }
        this._prebuiltEmptyResultObject = null;
      }
      // adds a command complete message
      addCommandComplete(msg) {
        let match;
        if (msg.text) {
          match = matchRegexp.exec(msg.text);
        } else {
          match = matchRegexp.exec(msg.command);
        }
        if (match) {
          this.command = match[1];
          if (match[3]) {
            this.oid = parseInt(match[2], 10);
            this.rowCount = parseInt(match[3], 10);
          } else if (match[2]) {
            this.rowCount = parseInt(match[2], 10);
          }
        }
      }
      _parseRowAsArray(rowData) {
        const row = new Array(rowData.length);
        for (let i = 0, len = rowData.length; i < len; i++) {
          const rawValue = rowData[i];
          if (rawValue !== null) {
            row[i] = this._parsers[i](rawValue);
          } else {
            row[i] = null;
          }
        }
        return row;
      }
      parseRow(rowData) {
        const row = { ...this._prebuiltEmptyResultObject };
        for (let i = 0, len = rowData.length; i < len; i++) {
          const rawValue = rowData[i];
          const field = this.fields[i].name;
          if (rawValue !== null) {
            const v = this.fields[i].format === "binary" ? Buffer.from(rawValue) : rawValue;
            row[field] = this._parsers[i](v);
          } else {
            row[field] = null;
          }
        }
        return row;
      }
      addRow(row) {
        this.rows.push(row);
      }
      addFields(fieldDescriptions) {
        this.fields = fieldDescriptions;
        if (this.fields.length) {
          this._parsers = new Array(fieldDescriptions.length);
        }
        const row = /* @__PURE__ */ Object.create(null);
        for (let i = 0; i < fieldDescriptions.length; i++) {
          const desc = fieldDescriptions[i];
          row[desc.name] = null;
          if (this._types) {
            this._parsers[i] = this._types.getTypeParser(desc.dataTypeID, desc.format || "text");
          } else {
            this._parsers[i] = types2.getTypeParser(desc.dataTypeID, desc.format || "text");
          }
        }
        this._prebuiltEmptyResultObject = { ...row };
      }
    };
    module2.exports = Result2;
  }
});

// node_modules/pg/lib/query.js
var require_query = __commonJS({
  "node_modules/pg/lib/query.js"(exports2, module2) {
    "use strict";
    var { EventEmitter } = require("events");
    var Result2 = require_result();
    var utils = require_utils();
    var Query2 = class extends EventEmitter {
      constructor(config, values, callback) {
        super();
        config = utils.normalizeQueryConfig(config, values, callback);
        this.text = config.text;
        this.values = config.values;
        this.rows = config.rows;
        this.types = config.types;
        this.name = config.name;
        this.queryMode = config.queryMode;
        this.binary = config.binary;
        this.portal = config.portal || "";
        this.callback = config.callback;
        this._rowMode = config.rowMode;
        if (process.domain && config.callback) {
          this.callback = process.domain.bind(config.callback);
        }
        this._result = new Result2(this._rowMode, this.types);
        this._results = this._result;
        this._canceledDueToError = false;
      }
      requiresPreparation() {
        if (this.queryMode === "extended") {
          return true;
        }
        if (this.name) {
          return true;
        }
        if (this.rows) {
          return true;
        }
        if (!this.text) {
          return false;
        }
        if (!this.values) {
          return false;
        }
        return this.values.length > 0;
      }
      _checkForMultirow() {
        if (this._result.command) {
          if (!Array.isArray(this._results)) {
            this._results = [this._result];
          }
          this._result = new Result2(this._rowMode, this._result._types);
          this._results.push(this._result);
        }
      }
      // associates row metadata from the supplied
      // message with this query object
      // metadata used when parsing row results
      handleRowDescription(msg) {
        this._checkForMultirow();
        this._result.addFields(msg.fields);
        this._accumulateRows = this.callback || !this.listeners("row").length;
      }
      handleDataRow(msg) {
        let row;
        if (this._canceledDueToError) {
          return;
        }
        try {
          row = this._result.parseRow(msg.fields);
        } catch (err) {
          this._canceledDueToError = err;
          return;
        }
        this.emit("row", row, this._result);
        if (this._accumulateRows) {
          this._result.addRow(row);
        }
      }
      handleCommandComplete(msg, connection) {
        this._checkForMultirow();
        this._result.addCommandComplete(msg);
        if (this.rows) {
          connection.sync();
        }
      }
      // if a named prepared statement is created with empty query text
      // the backend will send an emptyQuery message but *not* a command complete message
      // since we pipeline sync immediately after execute we don't need to do anything here
      // unless we have rows specified, in which case we did not pipeline the initial sync call
      handleEmptyQuery(connection) {
        if (this.rows) {
          connection.sync();
        }
      }
      handleError(err, connection) {
        if (this._canceledDueToError) {
          err = this._canceledDueToError;
          this._canceledDueToError = false;
        }
        if (this.callback) {
          return this.callback(err);
        }
        this.emit("error", err);
      }
      handleReadyForQuery(con) {
        if (this._canceledDueToError) {
          return this.handleError(this._canceledDueToError, con);
        }
        if (this.callback) {
          try {
            this.callback(null, this._results);
          } catch (err) {
            process.nextTick(() => {
              throw err;
            });
          }
        }
        this.emit("end", this._results);
      }
      submit(connection) {
        if (typeof this.text !== "string" && typeof this.name !== "string") {
          return new Error("A query must have either text or a name. Supplying neither is unsupported.");
        }
        const previous = connection.parsedStatements[this.name] || connection.submittedNamedStatements[this.name];
        if (this.text && previous && this.text !== previous) {
          return new Error(`Prepared statements must be unique - '${this.name}' was used for a different statement`);
        }
        if (this.values && !Array.isArray(this.values)) {
          return new Error("Query values must be an array");
        }
        if (this.requiresPreparation()) {
          connection.stream.cork && connection.stream.cork();
          try {
            this.prepare(connection);
          } finally {
            connection.stream.uncork && connection.stream.uncork();
          }
        } else {
          connection.query(this.text);
        }
        return null;
      }
      hasBeenParsed(connection) {
        return this.name && (connection.parsedStatements[this.name] !== void 0 || connection.submittedNamedStatements[this.name] !== void 0);
      }
      handlePortalSuspended(connection) {
        this._getRows(connection, this.rows);
      }
      _getRows(connection, rows) {
        connection.execute({
          portal: this.portal,
          rows
        });
        if (!rows) {
          connection.sync();
        } else {
          connection.flush();
        }
      }
      // http://developer.postgresql.org/pgdocs/postgres/protocol-flow.html#PROTOCOL-FLOW-EXT-QUERY
      prepare(connection) {
        if (!this.hasBeenParsed(connection)) {
          connection.parse({
            text: this.text,
            name: this.name,
            types: this.types
          });
          if (this.name) {
            connection.submittedNamedStatements[this.name] = this.text;
          }
        }
        try {
          connection.bind({
            portal: this.portal,
            statement: this.name,
            values: this.values,
            binary: this.binary,
            valueMapper: utils.prepareValue
          });
        } catch (err) {
          connection.close({ type: "S", name: this.name });
          connection.sync();
          this.handleError(err, connection);
          return;
        }
        connection.describe({
          type: "P",
          name: this.portal || ""
        });
        this._getRows(connection, this.rows);
      }
      handleCopyInResponse(connection) {
        connection.sendCopyFail("No source stream defined");
      }
      handleCopyData(msg, connection) {
      }
    };
    module2.exports = Query2;
  }
});

// node_modules/pg-protocol/dist/messages.js
var require_messages = __commonJS({
  "node_modules/pg-protocol/dist/messages.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.NoticeMessage = exports2.DataRowMessage = exports2.CommandCompleteMessage = exports2.ReadyForQueryMessage = exports2.NotificationResponseMessage = exports2.BackendKeyDataMessage = exports2.AuthenticationMD5Password = exports2.ParameterStatusMessage = exports2.ParameterDescriptionMessage = exports2.RowDescriptionMessage = exports2.Field = exports2.CopyResponse = exports2.CopyDataMessage = exports2.DatabaseError = exports2.copyDone = exports2.emptyQuery = exports2.replicationStart = exports2.portalSuspended = exports2.noData = exports2.closeComplete = exports2.bindComplete = exports2.parseComplete = void 0;
    exports2.parseComplete = {
      name: "parseComplete",
      length: 5
    };
    exports2.bindComplete = {
      name: "bindComplete",
      length: 5
    };
    exports2.closeComplete = {
      name: "closeComplete",
      length: 5
    };
    exports2.noData = {
      name: "noData",
      length: 5
    };
    exports2.portalSuspended = {
      name: "portalSuspended",
      length: 5
    };
    exports2.replicationStart = {
      name: "replicationStart",
      length: 4
    };
    exports2.emptyQuery = {
      name: "emptyQuery",
      length: 4
    };
    exports2.copyDone = {
      name: "copyDone",
      length: 4
    };
    var DatabaseError2 = class extends Error {
      constructor(message, length, name) {
        super(message);
        this.length = length;
        this.name = name;
      }
    };
    exports2.DatabaseError = DatabaseError2;
    var CopyDataMessage = class {
      constructor(length, chunk) {
        this.length = length;
        this.chunk = chunk;
        this.name = "copyData";
      }
    };
    exports2.CopyDataMessage = CopyDataMessage;
    var CopyResponse = class {
      constructor(length, name, binary, columnCount) {
        this.length = length;
        this.name = name;
        this.binary = binary;
        this.columnTypes = new Array(columnCount);
      }
    };
    exports2.CopyResponse = CopyResponse;
    var Field = class {
      constructor(name, tableID, columnID, dataTypeID, dataTypeSize, dataTypeModifier, format) {
        this.name = name;
        this.tableID = tableID;
        this.columnID = columnID;
        this.dataTypeID = dataTypeID;
        this.dataTypeSize = dataTypeSize;
        this.dataTypeModifier = dataTypeModifier;
        this.format = format;
      }
    };
    exports2.Field = Field;
    var RowDescriptionMessage = class {
      constructor(length, fieldCount) {
        this.length = length;
        this.fieldCount = fieldCount;
        this.name = "rowDescription";
        this.fields = new Array(this.fieldCount);
      }
    };
    exports2.RowDescriptionMessage = RowDescriptionMessage;
    var ParameterDescriptionMessage = class {
      constructor(length, parameterCount) {
        this.length = length;
        this.parameterCount = parameterCount;
        this.name = "parameterDescription";
        this.dataTypeIDs = new Array(this.parameterCount);
      }
    };
    exports2.ParameterDescriptionMessage = ParameterDescriptionMessage;
    var ParameterStatusMessage = class {
      constructor(length, parameterName, parameterValue) {
        this.length = length;
        this.parameterName = parameterName;
        this.parameterValue = parameterValue;
        this.name = "parameterStatus";
      }
    };
    exports2.ParameterStatusMessage = ParameterStatusMessage;
    var AuthenticationMD5Password = class {
      constructor(length, salt) {
        this.length = length;
        this.salt = salt;
        this.name = "authenticationMD5Password";
      }
    };
    exports2.AuthenticationMD5Password = AuthenticationMD5Password;
    var BackendKeyDataMessage = class {
      constructor(length, processID, secretKey) {
        this.length = length;
        this.processID = processID;
        this.secretKey = secretKey;
        this.name = "backendKeyData";
      }
    };
    exports2.BackendKeyDataMessage = BackendKeyDataMessage;
    var NotificationResponseMessage = class {
      constructor(length, processId, channel, payload) {
        this.length = length;
        this.processId = processId;
        this.channel = channel;
        this.payload = payload;
        this.name = "notification";
      }
    };
    exports2.NotificationResponseMessage = NotificationResponseMessage;
    var ReadyForQueryMessage = class {
      constructor(length, status) {
        this.length = length;
        this.status = status;
        this.name = "readyForQuery";
      }
    };
    exports2.ReadyForQueryMessage = ReadyForQueryMessage;
    var CommandCompleteMessage = class {
      constructor(length, text) {
        this.length = length;
        this.text = text;
        this.name = "commandComplete";
      }
    };
    exports2.CommandCompleteMessage = CommandCompleteMessage;
    var DataRowMessage = class {
      constructor(length, fields) {
        this.length = length;
        this.fields = fields;
        this.name = "dataRow";
        this.fieldCount = fields.length;
      }
    };
    exports2.DataRowMessage = DataRowMessage;
    var NoticeMessage = class {
      constructor(length, message) {
        this.length = length;
        this.message = message;
        this.name = "notice";
      }
    };
    exports2.NoticeMessage = NoticeMessage;
  }
});

// node_modules/pg-protocol/dist/buffer-writer.js
var require_buffer_writer = __commonJS({
  "node_modules/pg-protocol/dist/buffer-writer.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.Writer = void 0;
    var Writer = class {
      constructor(size = 256) {
        this.size = size;
        this.offset = 5;
        this.headerPosition = 0;
        this.buffer = Buffer.allocUnsafe(size);
      }
      ensure(size) {
        const remaining = this.buffer.length - this.offset;
        if (remaining < size) {
          const oldBuffer = this.buffer;
          const newSize = oldBuffer.length + (oldBuffer.length >> 1) + size;
          this.buffer = Buffer.allocUnsafe(newSize);
          oldBuffer.copy(this.buffer, 0, 0, this.offset);
        }
      }
      addInt32(num) {
        this.ensure(4);
        this.buffer[this.offset++] = num >>> 24 & 255;
        this.buffer[this.offset++] = num >>> 16 & 255;
        this.buffer[this.offset++] = num >>> 8 & 255;
        this.buffer[this.offset++] = num >>> 0 & 255;
        return this;
      }
      addInt16(num) {
        this.ensure(2);
        this.buffer[this.offset++] = num >>> 8 & 255;
        this.buffer[this.offset++] = num >>> 0 & 255;
        return this;
      }
      addCString(string) {
        if (!string) {
          this.ensure(1);
        } else {
          const len = Buffer.byteLength(string);
          this.ensure(len + 1);
          this.buffer.write(string, this.offset, "utf-8");
          this.offset += len;
        }
        this.buffer[this.offset++] = 0;
        return this;
      }
      addString(string = "") {
        const len = Buffer.byteLength(string);
        this.ensure(len);
        this.buffer.write(string, this.offset);
        this.offset += len;
        return this;
      }
      // Write an Int32 byte-length prefix immediately followed by the string's UTF-8
      // bytes. Postgres' Bind wire format prefixes every parameter with its length,
      // and doing it in one method computes Buffer.byteLength ONCE — the previous
      // `addInt32(Buffer.byteLength(s)).addString(s)` pairing scanned the string
      // three times (byteLength for the prefix, byteLength again inside addString,
      // then the encode), which is costly for large text parameters.
      addInt32PrefixedString(string) {
        const len = Buffer.byteLength(string);
        this.ensure(4 + len);
        const buffer = this.buffer;
        let offset = this.offset;
        buffer[offset++] = len >>> 24 & 255;
        buffer[offset++] = len >>> 16 & 255;
        buffer[offset++] = len >>> 8 & 255;
        buffer[offset++] = len >>> 0 & 255;
        buffer.write(string, offset, "utf-8");
        this.offset = offset + len;
        return this;
      }
      add(otherBuffer) {
        this.ensure(otherBuffer.length);
        otherBuffer.copy(this.buffer, this.offset);
        this.offset += otherBuffer.length;
        return this;
      }
      /**
       * Appends an uninitialized block of {@link size} bytes to the buffer and returns its offset.
       */
      reserveUnsafe(size) {
        const offset = this.offset;
        this.ensure(size);
        this.offset += size;
        return offset;
      }
      join(code) {
        if (code) {
          this.buffer[this.headerPosition] = code;
          const length = this.offset - (this.headerPosition + 1);
          this.buffer.writeInt32BE(length, this.headerPosition + 1);
        }
        return this.buffer.slice(code ? 0 : 5, this.offset);
      }
      flush(code) {
        const result = this.join(code);
        this.offset = 5;
        this.headerPosition = 0;
        this.buffer = Buffer.allocUnsafe(this.size);
        return result;
      }
      clear() {
        this.offset = 5;
        this.headerPosition = 0;
      }
    };
    exports2.Writer = Writer;
  }
});

// node_modules/pg-protocol/dist/serializer.js
var require_serializer = __commonJS({
  "node_modules/pg-protocol/dist/serializer.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.serialize = void 0;
    var buffer_writer_1 = require_buffer_writer();
    var writer = new buffer_writer_1.Writer();
    var startup = (opts) => {
      writer.addInt16(3).addInt16(0);
      for (const key of Object.keys(opts)) {
        writer.addCString(key).addCString(opts[key]);
      }
      writer.addCString("client_encoding").addCString("UTF8");
      const bodyBuffer = writer.addCString("").flush();
      const length = bodyBuffer.length + 4;
      return new buffer_writer_1.Writer().addInt32(length).add(bodyBuffer).flush();
    };
    var requestSsl = () => {
      const response = Buffer.allocUnsafe(8);
      response.writeInt32BE(8, 0);
      response.writeInt32BE(80877103, 4);
      return response;
    };
    var password = (password2) => {
      return writer.addCString(password2).flush(
        112
        /* code.startup */
      );
    };
    var sendSASLInitialResponseMessage = function(mechanism, initialResponse) {
      writer.addCString(mechanism).addInt32PrefixedString(initialResponse);
      return writer.flush(
        112
        /* code.startup */
      );
    };
    var sendSCRAMClientFinalMessage = function(additionalData) {
      return writer.addString(additionalData).flush(
        112
        /* code.startup */
      );
    };
    var query = (text) => {
      return writer.addCString(text).flush(
        81
        /* code.query */
      );
    };
    var emptyArray = [];
    var parse = (query2) => {
      const name = query2.name || "";
      if (name.length > 63) {
        console.error("Warning! Postgres only supports 63 characters for query names.");
        console.error("You supplied %s (%s)", name, name.length);
        console.error("This can cause conflicts and silent errors executing queries");
      }
      const types2 = query2.types || emptyArray;
      const len = types2.length;
      const buffer = writer.addCString(name).addCString(query2.text).addInt16(len);
      for (let i = 0; i < len; i++) {
        buffer.addInt32(types2[i]);
      }
      return writer.flush(
        80
        /* code.parse */
      );
    };
    var writeValues = function(values, valueMapper, formatsOffset) {
      const len = values.length;
      for (let i = 0; i < len; i++) {
        const mappedVal = valueMapper ? valueMapper(values[i], i) : values[i];
        let formatByte = 0;
        if (mappedVal == null) {
          writer.addInt32(-1);
        } else if (mappedVal instanceof Buffer) {
          formatByte = 1;
          writer.addInt32(mappedVal.length);
          writer.add(mappedVal);
        } else {
          writer.addInt32PrefixedString(mappedVal);
        }
        const buf = writer.buffer;
        buf[formatsOffset++] = 0;
        buf[formatsOffset++] = formatByte;
      }
    };
    var bind = (config = {}) => {
      const portal = config.portal || "";
      const statement = config.statement || "";
      const binary = config.binary || false;
      const values = config.values || emptyArray;
      const len = values.length;
      writer.addCString(portal).addCString(statement);
      writer.addInt16(len);
      const formatsOffset = writer.reserveUnsafe(len * 2);
      writer.addInt16(len);
      try {
        writeValues(values, config.valueMapper, formatsOffset);
      } catch (err) {
        writer.clear();
        throw err;
      }
      writer.addInt16(1);
      writer.addInt16(
        binary ? 1 : 0
        /* ParamType.STRING */
      );
      return writer.flush(
        66
        /* code.bind */
      );
    };
    var emptyExecute = Buffer.from([69, 0, 0, 0, 9, 0, 0, 0, 0, 0]);
    var execute = (config) => {
      if (!config || !config.portal && !config.rows) {
        return emptyExecute;
      }
      const portal = config.portal || "";
      const rows = config.rows || 0;
      const portalLength = Buffer.byteLength(portal);
      const len = 4 + portalLength + 1 + 4;
      const buff = Buffer.allocUnsafe(1 + len);
      buff[0] = 69;
      buff.writeInt32BE(len, 1);
      buff.write(portal, 5, "utf-8");
      buff[portalLength + 5] = 0;
      buff.writeUInt32BE(rows, buff.length - 4);
      return buff;
    };
    var cancel = (processID, secretKey) => {
      const buffer = Buffer.allocUnsafe(16);
      buffer.writeInt32BE(16, 0);
      buffer.writeInt16BE(1234, 4);
      buffer.writeInt16BE(5678, 6);
      buffer.writeInt32BE(processID, 8);
      buffer.writeInt32BE(secretKey, 12);
      return buffer;
    };
    var cstringMessage = (code, string) => {
      const stringLen = Buffer.byteLength(string);
      const len = 4 + stringLen + 1;
      const buffer = Buffer.allocUnsafe(1 + len);
      buffer[0] = code;
      buffer.writeInt32BE(len, 1);
      buffer.write(string, 5, "utf-8");
      buffer[len] = 0;
      return buffer;
    };
    var emptyDescribePortal = writer.addCString("P").flush(
      68
      /* code.describe */
    );
    var emptyDescribeStatement = writer.addCString("S").flush(
      68
      /* code.describe */
    );
    var describe = (msg) => {
      return msg.name ? cstringMessage(68, `${msg.type}${msg.name || ""}`) : msg.type === "P" ? emptyDescribePortal : emptyDescribeStatement;
    };
    var close = (msg) => {
      const text = `${msg.type}${msg.name || ""}`;
      return cstringMessage(67, text);
    };
    var copyData = (chunk) => {
      return writer.add(chunk).flush(
        100
        /* code.copyFromChunk */
      );
    };
    var copyFail = (message) => {
      return cstringMessage(102, message);
    };
    var codeOnlyBuffer = (code) => Buffer.from([code, 0, 0, 0, 4]);
    var flushBuffer = codeOnlyBuffer(
      72
      /* code.flush */
    );
    var syncBuffer = codeOnlyBuffer(
      83
      /* code.sync */
    );
    var endBuffer = codeOnlyBuffer(
      88
      /* code.end */
    );
    var copyDoneBuffer = codeOnlyBuffer(
      99
      /* code.copyDone */
    );
    var serialize = {
      startup,
      password,
      requestSsl,
      sendSASLInitialResponseMessage,
      sendSCRAMClientFinalMessage,
      query,
      parse,
      bind,
      execute,
      describe,
      close,
      flush: () => flushBuffer,
      sync: () => syncBuffer,
      end: () => endBuffer,
      copyData,
      copyDone: () => copyDoneBuffer,
      copyFail,
      cancel
    };
    exports2.serialize = serialize;
  }
});

// node_modules/pg-protocol/dist/buffer-reader.js
var require_buffer_reader = __commonJS({
  "node_modules/pg-protocol/dist/buffer-reader.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.BufferReader = void 0;
    var BufferReader = class {
      constructor(offset = 0) {
        this.offset = offset;
        this.buffer = Buffer.allocUnsafe(0);
        this.encoding = "utf-8";
      }
      setBuffer(offset, buffer) {
        this.offset = offset;
        this.buffer = buffer;
      }
      int16() {
        const result = this.buffer.readInt16BE(this.offset);
        this.offset += 2;
        return result;
      }
      byte() {
        const result = this.buffer[this.offset];
        this.offset++;
        return result;
      }
      int32() {
        const result = this.buffer.readInt32BE(this.offset);
        this.offset += 4;
        return result;
      }
      uint32() {
        const result = this.buffer.readUInt32BE(this.offset);
        this.offset += 4;
        return result;
      }
      string(length) {
        const result = this.buffer.toString(this.encoding, this.offset, this.offset + length);
        this.offset += length;
        return result;
      }
      cstring() {
        const start = this.offset;
        let end = start;
        while (this.buffer[end++]) {
        }
        this.offset = end;
        return this.buffer.toString(this.encoding, start, end - 1);
      }
      bytes(length) {
        const result = this.buffer.slice(this.offset, this.offset + length);
        this.offset += length;
        return result;
      }
    };
    exports2.BufferReader = BufferReader;
  }
});

// node_modules/pg-protocol/dist/parser.js
var require_parser = __commonJS({
  "node_modules/pg-protocol/dist/parser.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.Parser = void 0;
    var messages_1 = require_messages();
    var buffer_reader_1 = require_buffer_reader();
    var CODE_LENGTH = 1;
    var LEN_LENGTH = 4;
    var HEADER_LENGTH = CODE_LENGTH + LEN_LENGTH;
    var LATEINIT_LENGTH = -1;
    var emptyBuffer = Buffer.allocUnsafe(0);
    var Parser = class {
      constructor(opts) {
        this.buffer = emptyBuffer;
        this.bufferLength = 0;
        this.bufferOffset = 0;
        this.reader = new buffer_reader_1.BufferReader();
        if ((opts === null || opts === void 0 ? void 0 : opts.mode) === "binary") {
          throw new Error("Binary mode not supported yet");
        }
        this.mode = (opts === null || opts === void 0 ? void 0 : opts.mode) || "text";
      }
      parse(buffer, callback) {
        this.mergeBuffer(buffer);
        const bufferFullLength = this.bufferOffset + this.bufferLength;
        let offset = this.bufferOffset;
        while (offset + HEADER_LENGTH <= bufferFullLength) {
          const code = this.buffer[offset];
          const length = this.buffer.readUInt32BE(offset + CODE_LENGTH);
          const fullMessageLength = CODE_LENGTH + length;
          if (fullMessageLength + offset <= bufferFullLength) {
            const message = this.handlePacket(offset + HEADER_LENGTH, code, length, this.buffer);
            callback(message);
            offset += fullMessageLength;
          } else {
            break;
          }
        }
        if (offset === bufferFullLength) {
          this.buffer = emptyBuffer;
          this.bufferLength = 0;
          this.bufferOffset = 0;
        } else {
          this.bufferLength = bufferFullLength - offset;
          this.bufferOffset = offset;
        }
      }
      mergeBuffer(buffer) {
        if (this.bufferLength > 0) {
          const newLength = this.bufferLength + buffer.byteLength;
          const newFullLength = newLength + this.bufferOffset;
          if (newFullLength > this.buffer.byteLength) {
            let newBuffer;
            if (newLength <= this.buffer.byteLength && this.bufferOffset >= this.bufferLength) {
              newBuffer = this.buffer;
            } else {
              let newBufferLength = this.buffer.byteLength * 2;
              while (newLength >= newBufferLength) {
                newBufferLength *= 2;
              }
              newBuffer = Buffer.allocUnsafe(newBufferLength);
            }
            this.buffer.copy(newBuffer, 0, this.bufferOffset, this.bufferOffset + this.bufferLength);
            this.buffer = newBuffer;
            this.bufferOffset = 0;
          }
          buffer.copy(this.buffer, this.bufferOffset + this.bufferLength);
          this.bufferLength = newLength;
        } else {
          this.buffer = buffer;
          this.bufferOffset = 0;
          this.bufferLength = buffer.byteLength;
        }
      }
      handlePacket(offset, code, length, bytes) {
        const { reader } = this;
        reader.setBuffer(offset, bytes);
        let message;
        switch (code) {
          case 50:
            message = messages_1.bindComplete;
            break;
          case 49:
            message = messages_1.parseComplete;
            break;
          case 51:
            message = messages_1.closeComplete;
            break;
          case 110:
            message = messages_1.noData;
            break;
          case 115:
            message = messages_1.portalSuspended;
            break;
          case 99:
            message = messages_1.copyDone;
            break;
          case 87:
            message = messages_1.replicationStart;
            break;
          case 73:
            message = messages_1.emptyQuery;
            break;
          case 68:
            message = parseDataRowMessage(reader);
            break;
          case 67:
            message = parseCommandCompleteMessage(reader);
            break;
          case 90:
            message = parseReadyForQueryMessage(reader);
            break;
          case 65:
            message = parseNotificationMessage(reader);
            break;
          case 82:
            message = parseAuthenticationResponse(reader, length);
            break;
          case 83:
            message = parseParameterStatusMessage(reader);
            break;
          case 75:
            message = parseBackendKeyData(reader);
            break;
          case 69:
            message = parseErrorMessage(reader, "error");
            break;
          case 78:
            message = parseErrorMessage(reader, "notice");
            break;
          case 84:
            message = parseRowDescriptionMessage(reader);
            break;
          case 116:
            message = parseParameterDescriptionMessage(reader);
            break;
          case 71:
            message = parseCopyInMessage(reader);
            break;
          case 72:
            message = parseCopyOutMessage(reader);
            break;
          case 100:
            message = parseCopyData(reader, length);
            break;
          default:
            return new messages_1.DatabaseError("received invalid response: " + code.toString(16), length, "error");
        }
        reader.setBuffer(0, emptyBuffer);
        message.length = length;
        return message;
      }
    };
    exports2.Parser = Parser;
    var parseReadyForQueryMessage = (reader) => {
      const status = reader.string(1);
      return new messages_1.ReadyForQueryMessage(LATEINIT_LENGTH, status);
    };
    var parseCommandCompleteMessage = (reader) => {
      const text = reader.cstring();
      return new messages_1.CommandCompleteMessage(LATEINIT_LENGTH, text);
    };
    var parseCopyData = (reader, length) => {
      const chunk = reader.bytes(length - 4);
      return new messages_1.CopyDataMessage(LATEINIT_LENGTH, chunk);
    };
    var parseCopyInMessage = (reader) => parseCopyMessage(reader, "copyInResponse");
    var parseCopyOutMessage = (reader) => parseCopyMessage(reader, "copyOutResponse");
    var parseCopyMessage = (reader, messageName) => {
      const isBinary = reader.byte() !== 0;
      const columnCount = reader.int16();
      const message = new messages_1.CopyResponse(LATEINIT_LENGTH, messageName, isBinary, columnCount);
      for (let i = 0; i < columnCount; i++) {
        message.columnTypes[i] = reader.int16();
      }
      return message;
    };
    var parseNotificationMessage = (reader) => {
      const processId = reader.int32();
      const channel = reader.cstring();
      const payload = reader.cstring();
      return new messages_1.NotificationResponseMessage(LATEINIT_LENGTH, processId, channel, payload);
    };
    var parseRowDescriptionMessage = (reader) => {
      const fieldCount = reader.int16();
      const message = new messages_1.RowDescriptionMessage(LATEINIT_LENGTH, fieldCount);
      for (let i = 0; i < fieldCount; i++) {
        message.fields[i] = parseField(reader);
      }
      return message;
    };
    var parseField = (reader) => {
      const name = reader.cstring();
      const tableID = reader.uint32();
      const columnID = reader.int16();
      const dataTypeID = reader.uint32();
      const dataTypeSize = reader.int16();
      const dataTypeModifier = reader.int32();
      const mode = reader.int16() === 0 ? "text" : "binary";
      return new messages_1.Field(name, tableID, columnID, dataTypeID, dataTypeSize, dataTypeModifier, mode);
    };
    var parseParameterDescriptionMessage = (reader) => {
      const parameterCount = reader.int16();
      const message = new messages_1.ParameterDescriptionMessage(LATEINIT_LENGTH, parameterCount);
      for (let i = 0; i < parameterCount; i++) {
        message.dataTypeIDs[i] = reader.uint32();
      }
      return message;
    };
    var parseDataRowMessage = (reader) => {
      const fieldCount = reader.int16();
      const fields = new Array(fieldCount);
      for (let i = 0; i < fieldCount; i++) {
        const len = reader.int32();
        fields[i] = len === -1 ? null : reader.string(len);
      }
      return new messages_1.DataRowMessage(LATEINIT_LENGTH, fields);
    };
    var parseParameterStatusMessage = (reader) => {
      const name = reader.cstring();
      const value = reader.cstring();
      return new messages_1.ParameterStatusMessage(LATEINIT_LENGTH, name, value);
    };
    var parseBackendKeyData = (reader) => {
      const processID = reader.int32();
      const secretKey = reader.int32();
      return new messages_1.BackendKeyDataMessage(LATEINIT_LENGTH, processID, secretKey);
    };
    var parseAuthenticationResponse = (reader, length) => {
      const code = reader.int32();
      const message = {
        name: "authenticationOk",
        length
      };
      switch (code) {
        case 0:
          break;
        case 3:
          if (message.length === 8) {
            message.name = "authenticationCleartextPassword";
          }
          break;
        case 5:
          if (message.length === 12) {
            message.name = "authenticationMD5Password";
            const salt = reader.bytes(4);
            return new messages_1.AuthenticationMD5Password(LATEINIT_LENGTH, salt);
          }
          break;
        case 10:
          {
            message.name = "authenticationSASL";
            message.mechanisms = [];
            let mechanism;
            do {
              mechanism = reader.cstring();
              if (mechanism) {
                message.mechanisms.push(mechanism);
              }
            } while (mechanism);
          }
          break;
        case 11:
          message.name = "authenticationSASLContinue";
          message.data = reader.string(length - 8);
          break;
        case 12:
          message.name = "authenticationSASLFinal";
          message.data = reader.string(length - 8);
          break;
        default:
          throw new Error("Unknown authenticationOk message type " + code);
      }
      return message;
    };
    var parseErrorMessage = (reader, name) => {
      const fields = {};
      let fieldType = reader.string(1);
      while (fieldType !== "\0") {
        fields[fieldType] = reader.cstring();
        fieldType = reader.string(1);
      }
      const messageValue = fields.M;
      const message = name === "notice" ? new messages_1.NoticeMessage(LATEINIT_LENGTH, messageValue) : new messages_1.DatabaseError(messageValue, LATEINIT_LENGTH, name);
      message.severity = fields.S;
      message.code = fields.C;
      message.detail = fields.D;
      message.hint = fields.H;
      message.position = fields.P;
      message.internalPosition = fields.p;
      message.internalQuery = fields.q;
      message.where = fields.W;
      message.schema = fields.s;
      message.table = fields.t;
      message.column = fields.c;
      message.dataType = fields.d;
      message.constraint = fields.n;
      message.file = fields.F;
      message.line = fields.L;
      message.routine = fields.R;
      return message;
    };
  }
});

// node_modules/pg-protocol/dist/index.js
var require_dist = __commonJS({
  "node_modules/pg-protocol/dist/index.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.DatabaseError = exports2.serialize = void 0;
    exports2.parse = parse;
    var messages_1 = require_messages();
    Object.defineProperty(exports2, "DatabaseError", { enumerable: true, get: function() {
      return messages_1.DatabaseError;
    } });
    var serializer_1 = require_serializer();
    Object.defineProperty(exports2, "serialize", { enumerable: true, get: function() {
      return serializer_1.serialize;
    } });
    var parser_1 = require_parser();
    function parse(stream, callback) {
      const parser = new parser_1.Parser();
      stream.on("data", (buffer) => parser.parse(buffer, callback));
      return new Promise((resolve) => stream.on("end", () => resolve()));
    }
  }
});

// node_modules/pg-cloudflare/dist/empty.js
var require_empty = __commonJS({
  "node_modules/pg-cloudflare/dist/empty.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.default = {};
  }
});

// node_modules/pg/lib/stream.js
var require_stream2 = __commonJS({
  "node_modules/pg/lib/stream.js"(exports2, module2) {
    var { getStream, getSecureStream } = getStreamFuncs();
    module2.exports = {
      /**
       * Get a socket stream compatible with the current runtime environment.
       * @returns {Duplex}
       */
      getStream,
      /**
       * Get a TLS secured socket, compatible with the current environment,
       * using the socket and other settings given in `options`.
       * @returns {Duplex}
       */
      getSecureStream
    };
    function getNodejsStreamFuncs() {
      function getStream2(ssl) {
        const net = require("net");
        return new net.Socket();
      }
      function getSecureStream2(options) {
        const tls = require("tls");
        return tls.connect(options);
      }
      return {
        getStream: getStream2,
        getSecureStream: getSecureStream2
      };
    }
    function getCloudflareStreamFuncs() {
      function getStream2(ssl) {
        const { CloudflareSocket } = require_empty();
        return new CloudflareSocket(ssl);
      }
      function getSecureStream2(options) {
        options.socket.startTls(options);
        return options.socket;
      }
      return {
        getStream: getStream2,
        getSecureStream: getSecureStream2
      };
    }
    function isCloudflareRuntime() {
      if (typeof navigator === "object" && navigator !== null && typeof navigator.userAgent === "string") {
        return navigator.userAgent === "Cloudflare-Workers";
      }
      if (typeof Response === "function") {
        const resp = new Response(null, { cf: { thing: true } });
        if (typeof resp.cf === "object" && resp.cf !== null && resp.cf.thing) {
          return true;
        }
      }
      return false;
    }
    function getStreamFuncs() {
      if (isCloudflareRuntime()) {
        return getCloudflareStreamFuncs();
      }
      return getNodejsStreamFuncs();
    }
  }
});

// node_modules/pg/lib/connection.js
var require_connection = __commonJS({
  "node_modules/pg/lib/connection.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events").EventEmitter;
    var { parse, serialize } = require_dist();
    var stream = require_stream2();
    var { getStream } = stream;
    var flushBuffer = serialize.flush();
    var syncBuffer = serialize.sync();
    var endBuffer = serialize.end();
    var Connection2 = class extends EventEmitter {
      constructor(config) {
        super();
        config = config || {};
        this.stream = config.stream || getStream(config.ssl);
        if (typeof this.stream === "function") {
          this.stream = this.stream(config);
        }
        this._keepAlive = config.keepAlive;
        this._keepAliveInitialDelayMillis = config.keepAliveInitialDelayMillis;
        this.parsedStatements = {};
        this.submittedNamedStatements = {};
        this.ssl = config.ssl || false;
        this.sslNegotiation = config.sslNegotiation || "postgres";
        this._ending = false;
        this._emitMessage = false;
        const self = this;
        this.on("newListener", function(eventName) {
          if (eventName === "message") {
            self._emitMessage = true;
          }
        });
      }
      connect(port, host) {
        const self = this;
        this._connecting = true;
        this.stream.setNoDelay(true);
        this.stream.connect(port, host);
        this.stream.once("connect", function() {
          if (self._keepAlive) {
            self.stream.setKeepAlive(true, self._keepAliveInitialDelayMillis);
          }
          self.emit("connect");
        });
        const reportStreamError = function(error) {
          if (self._ending && (error.code === "ECONNRESET" || error.code === "EPIPE")) {
            return;
          }
          self.emit("error", error);
        };
        this.stream.on("error", reportStreamError);
        this.stream.on("close", function() {
          self.emit("end");
        });
        if (!this.ssl) {
          return this.attachListeners(this.stream);
        }
        if (this.sslNegotiation === "direct") {
          return this.stream.once("connect", function() {
            self.upgradeToSSL(host, reportStreamError);
          });
        }
        this.stream.once("data", function(buffer) {
          const responseCode = buffer.toString("utf8");
          switch (responseCode) {
            case "S":
              break;
            case "N":
              self.stream.end();
              return self.emit("error", new Error("The server does not support SSL connections"));
            default:
              self.stream.end();
              return self.emit("error", new Error("There was an error establishing an SSL connection"));
          }
          self.upgradeToSSL(host, reportStreamError);
        });
      }
      upgradeToSSL(host, reportStreamError) {
        const self = this;
        const options = {
          socket: self.stream,
          // tls.connect checks the server identity against `servername`, falling
          // back to `host` and then to 'localhost'. `servername` must stay unset
          // for IP addresses (see below), so `host` is needed to keep certificate
          // validation working when connecting to an IP address.
          host
        };
        if (self.ssl !== true) {
          Object.assign(options, self.ssl);
          if ("key" in self.ssl) {
            options.key = self.ssl.key;
          }
        }
        if (self.sslNegotiation === "direct") {
          options.ALPNProtocols = ["postgresql"];
        }
        const net = require("net");
        if (net.isIP && net.isIP(host) === 0) {
          options.servername = host;
        }
        try {
          self.stream = stream.getSecureStream(options);
        } catch (err) {
          return self.emit("error", err);
        }
        self.attachListeners(self.stream);
        self.stream.on("error", reportStreamError);
        self.emit("sslconnect");
      }
      attachListeners(stream2) {
        parse(stream2, (msg) => {
          const eventName = msg.name === "error" ? "errorMessage" : msg.name;
          if (this._emitMessage) {
            this.emit("message", msg);
          }
          this.emit(eventName, msg);
        });
      }
      requestSsl() {
        this.stream.write(serialize.requestSsl());
      }
      startup(config) {
        this.stream.write(serialize.startup(config));
      }
      cancel(processID, secretKey) {
        this._send(serialize.cancel(processID, secretKey));
      }
      password(password) {
        this._send(serialize.password(password));
      }
      sendSASLInitialResponseMessage(mechanism, initialResponse) {
        this._send(serialize.sendSASLInitialResponseMessage(mechanism, initialResponse));
      }
      sendSCRAMClientFinalMessage(additionalData) {
        this._send(serialize.sendSCRAMClientFinalMessage(additionalData));
      }
      _send(buffer) {
        if (!this.stream.writable) {
          return false;
        }
        return this.stream.write(buffer);
      }
      query(text) {
        this._send(serialize.query(text));
      }
      // send parse message
      parse(query) {
        this._send(serialize.parse(query));
      }
      // send bind message
      bind(config) {
        this._send(serialize.bind(config));
      }
      // send execute message
      execute(config) {
        this._send(serialize.execute(config));
      }
      flush() {
        if (this.stream.writable) {
          this.stream.write(flushBuffer);
        }
      }
      sync() {
        this._send(syncBuffer);
      }
      ref() {
        this.stream.ref();
      }
      unref() {
        this.stream.unref();
      }
      end() {
        this._ending = true;
        if (!this._connecting || !this.stream.writable) {
          this.stream.end();
          return;
        }
        return this.stream.write(endBuffer, () => {
          this.stream.end();
        });
      }
      close(msg) {
        this._send(serialize.close(msg));
      }
      describe(msg) {
        this._send(serialize.describe(msg));
      }
      sendCopyFromChunk(chunk) {
        this._send(serialize.copyData(chunk));
      }
      endCopyFrom() {
        this._send(serialize.copyDone());
      }
      sendCopyFail(msg) {
        this._send(serialize.copyFail(msg));
      }
    };
    module2.exports = Connection2;
  }
});

// node_modules/split2/index.js
var require_split2 = __commonJS({
  "node_modules/split2/index.js"(exports2, module2) {
    "use strict";
    var { Transform } = require("stream");
    var { StringDecoder } = require("string_decoder");
    var kLast = Symbol("last");
    var kDecoder = Symbol("decoder");
    function transform(chunk, enc, cb) {
      let list;
      if (this.overflow) {
        const buf = this[kDecoder].write(chunk);
        list = buf.split(this.matcher);
        if (list.length === 1) return cb();
        list.shift();
        this.overflow = false;
      } else {
        this[kLast] += this[kDecoder].write(chunk);
        list = this[kLast].split(this.matcher);
      }
      this[kLast] = list.pop();
      for (let i = 0; i < list.length; i++) {
        try {
          push(this, this.mapper(list[i]));
        } catch (error) {
          return cb(error);
        }
      }
      this.overflow = this[kLast].length > this.maxLength;
      if (this.overflow && !this.skipOverflow) {
        cb(new Error("maximum buffer reached"));
        return;
      }
      cb();
    }
    function flush(cb) {
      this[kLast] += this[kDecoder].end();
      if (this[kLast]) {
        try {
          push(this, this.mapper(this[kLast]));
        } catch (error) {
          return cb(error);
        }
      }
      cb();
    }
    function push(self, val) {
      if (val !== void 0) {
        self.push(val);
      }
    }
    function noop(incoming) {
      return incoming;
    }
    function split(matcher, mapper, options) {
      matcher = matcher || /\r?\n/;
      mapper = mapper || noop;
      options = options || {};
      switch (arguments.length) {
        case 1:
          if (typeof matcher === "function") {
            mapper = matcher;
            matcher = /\r?\n/;
          } else if (typeof matcher === "object" && !(matcher instanceof RegExp) && !matcher[Symbol.split]) {
            options = matcher;
            matcher = /\r?\n/;
          }
          break;
        case 2:
          if (typeof matcher === "function") {
            options = mapper;
            mapper = matcher;
            matcher = /\r?\n/;
          } else if (typeof mapper === "object") {
            options = mapper;
            mapper = noop;
          }
      }
      options = Object.assign({}, options);
      options.autoDestroy = true;
      options.transform = transform;
      options.flush = flush;
      options.readableObjectMode = true;
      const stream = new Transform(options);
      stream[kLast] = "";
      stream[kDecoder] = new StringDecoder("utf8");
      stream.matcher = matcher;
      stream.mapper = mapper;
      stream.maxLength = options.maxLength;
      stream.skipOverflow = options.skipOverflow || false;
      stream.overflow = false;
      stream._destroy = function(err, cb) {
        this._writableState.errorEmitted = false;
        cb(err);
      };
      return stream;
    }
    module2.exports = split;
  }
});

// node_modules/pgpass/lib/helper.js
var require_helper = __commonJS({
  "node_modules/pgpass/lib/helper.js"(exports2, module2) {
    "use strict";
    var path = require("path");
    var Stream = require("stream").Stream;
    var split = require_split2();
    var util = require("util");
    var defaultPort = 5432;
    var isWin = process.platform === "win32";
    var warnStream = process.stderr;
    var S_IRWXG = 56;
    var S_IRWXO = 7;
    var S_IFMT = 61440;
    var S_IFREG = 32768;
    function isRegFile(mode) {
      return (mode & S_IFMT) == S_IFREG;
    }
    var fieldNames = ["host", "port", "database", "user", "password"];
    var nrOfFields = fieldNames.length;
    var passKey = fieldNames[nrOfFields - 1];
    function warn() {
      var isWritable = warnStream instanceof Stream && true === warnStream.writable;
      if (isWritable) {
        var args = Array.prototype.slice.call(arguments).concat("\n");
        warnStream.write(util.format.apply(util, args));
      }
    }
    Object.defineProperty(module2.exports, "isWin", {
      get: function() {
        return isWin;
      },
      set: function(val) {
        isWin = val;
      }
    });
    module2.exports.warnTo = function(stream) {
      var old = warnStream;
      warnStream = stream;
      return old;
    };
    module2.exports.getFileName = function(rawEnv) {
      var env2 = rawEnv || process.env;
      var file = env2.PGPASSFILE || (isWin ? path.join(env2.APPDATA || "./", "postgresql", "pgpass.conf") : path.join(env2.HOME || "./", ".pgpass"));
      return file;
    };
    module2.exports.usePgPass = function(stats, fname) {
      if (Object.prototype.hasOwnProperty.call(process.env, "PGPASSWORD")) {
        return false;
      }
      if (isWin) {
        return true;
      }
      fname = fname || "<unkn>";
      if (!isRegFile(stats.mode)) {
        warn('WARNING: password file "%s" is not a plain file', fname);
        return false;
      }
      if (stats.mode & (S_IRWXG | S_IRWXO)) {
        warn('WARNING: password file "%s" has group or world access; permissions should be u=rw (0600) or less', fname);
        return false;
      }
      return true;
    };
    var matcher = module2.exports.match = function(connInfo, entry) {
      return fieldNames.slice(0, -1).reduce(function(prev, field, idx) {
        if (idx == 1) {
          if (Number(connInfo[field] || defaultPort) === Number(entry[field])) {
            return prev && true;
          }
        }
        return prev && (entry[field] === "*" || entry[field] === connInfo[field]);
      }, true);
    };
    module2.exports.getPassword = function(connInfo, stream, cb) {
      var pass;
      var lineStream = stream.pipe(split());
      function onLine(line) {
        var entry = parseLine(line);
        if (entry && isValidEntry(entry) && matcher(connInfo, entry)) {
          pass = entry[passKey];
          lineStream.end();
        }
      }
      var onEnd = function() {
        stream.destroy();
        cb(pass);
      };
      var onErr = function(err) {
        stream.destroy();
        warn("WARNING: error on reading file: %s", err);
        cb(void 0);
      };
      stream.on("error", onErr);
      lineStream.on("data", onLine).on("end", onEnd).on("error", onErr);
    };
    var parseLine = module2.exports.parseLine = function(line) {
      if (line.length < 11 || line.match(/^\s+#/)) {
        return null;
      }
      var curChar = "";
      var prevChar = "";
      var fieldIdx = 0;
      var startIdx = 0;
      var endIdx = 0;
      var obj = {};
      var isLastField = false;
      var addToObj = function(idx, i0, i1) {
        var field = line.substring(i0, i1);
        if (!Object.hasOwnProperty.call(process.env, "PGPASS_NO_DEESCAPE")) {
          field = field.replace(/\\([:\\])/g, "$1");
        }
        obj[fieldNames[idx]] = field;
      };
      for (var i = 0; i < line.length - 1; i += 1) {
        curChar = line.charAt(i + 1);
        prevChar = line.charAt(i);
        isLastField = fieldIdx == nrOfFields - 1;
        if (isLastField) {
          addToObj(fieldIdx, startIdx);
          break;
        }
        if (i >= 0 && curChar == ":" && prevChar !== "\\") {
          addToObj(fieldIdx, startIdx, i + 1);
          startIdx = i + 2;
          fieldIdx += 1;
        }
      }
      obj = Object.keys(obj).length === nrOfFields ? obj : null;
      return obj;
    };
    var isValidEntry = module2.exports.isValidEntry = function(entry) {
      var rules = {
        // host
        0: function(x) {
          return x.length > 0;
        },
        // port
        1: function(x) {
          if (x === "*") {
            return true;
          }
          x = Number(x);
          return isFinite(x) && x > 0 && x < 9007199254740992 && Math.floor(x) === x;
        },
        // database
        2: function(x) {
          return x.length > 0;
        },
        // username
        3: function(x) {
          return x.length > 0;
        },
        // password
        4: function(x) {
          return x.length > 0;
        }
      };
      for (var idx = 0; idx < fieldNames.length; idx += 1) {
        var rule = rules[idx];
        var value = entry[fieldNames[idx]] || "";
        var res2 = rule(value);
        if (!res2) {
          return false;
        }
      }
      return true;
    };
  }
});

// node_modules/pgpass/lib/index.js
var require_lib = __commonJS({
  "node_modules/pgpass/lib/index.js"(exports2, module2) {
    "use strict";
    var path = require("path");
    var fs = require("fs");
    var helper = require_helper();
    module2.exports = function(connInfo, cb) {
      var file = helper.getFileName();
      fs.stat(file, function(err, stat) {
        if (err || !helper.usePgPass(stat, file)) {
          return cb(void 0);
        }
        var st = fs.createReadStream(file);
        helper.getPassword(connInfo, st, cb);
      });
    };
    module2.exports.warnTo = helper.warnTo;
  }
});

// node_modules/pg/lib/client.js
var require_client = __commonJS({
  "node_modules/pg/lib/client.js"(exports2, module2) {
    var EventEmitter = require("events").EventEmitter;
    var utils = require_utils();
    var nodeUtils = require("util");
    var sasl = require_sasl();
    var TypeOverrides2 = require_type_overrides();
    var ConnectionParameters = require_connection_parameters();
    var Query2 = require_query();
    var defaults2 = require_defaults();
    var Connection2 = require_connection();
    var crypto = require_utils2();
    var activeQueryDeprecationNotice = nodeUtils.deprecate(
      () => {
      },
      "Client.activeQuery is deprecated and will be removed in pg@9.0"
    );
    var queryQueueDeprecationNotice = nodeUtils.deprecate(
      () => {
      },
      "Client.queryQueue is deprecated and will be removed in pg@9.0."
    );
    var pgPassDeprecationNotice = nodeUtils.deprecate(
      () => {
      },
      "pgpass support is deprecated and will be removed in pg@9.0. You can provide an async function as the password property to the Client/Pool constructor that returns a password instead. Within this function you can call the pgpass module in your own code."
    );
    var byoPromiseDeprecationNotice = nodeUtils.deprecate(
      () => {
      },
      "Passing a custom Promise implementation to the Client/Pool constructor is deprecated and will be removed in pg@9.0."
    );
    var queryQueueLengthDeprecationNotice = nodeUtils.deprecate(
      () => {
      },
      "Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0. Use async/await or an external async flow control mechanism instead."
    );
    function coerceNumberOrDefault(value, defaultValue) {
      if (typeof value === "number") {
        return Number.isFinite(value) ? value : defaultValue;
      }
      if (typeof value === "string" && value.trim() !== "") {
        const n = Number(value);
        return Number.isFinite(n) ? n : defaultValue;
      }
      return defaultValue;
    }
    var Client2 = class extends EventEmitter {
      constructor(config) {
        super();
        this.connectionParameters = new ConnectionParameters(config);
        this.user = this.connectionParameters.user;
        this.database = this.connectionParameters.database;
        this.port = this.connectionParameters.port;
        this.host = this.connectionParameters.host;
        Object.defineProperty(this, "password", {
          configurable: true,
          enumerable: false,
          writable: true,
          value: this.connectionParameters.password
        });
        this.replication = this.connectionParameters.replication;
        const c = config || {};
        if (c.Promise) {
          byoPromiseDeprecationNotice();
        }
        this._Promise = c.Promise || global.Promise;
        this._types = new TypeOverrides2(c.types);
        this._ending = false;
        this._ended = false;
        this._connecting = false;
        this._connected = false;
        this._connectionError = false;
        this._queryable = true;
        this._activeQuery = null;
        this._txStatus = null;
        this.enableChannelBinding = Boolean(c.enableChannelBinding);
        this.scramMaxIterations = coerceNumberOrDefault(c.scramMaxIterations, sasl.DEFAULT_MAX_SCRAM_ITERATIONS);
        this.connection = c.connection || new Connection2({
          stream: c.stream,
          ssl: this.connectionParameters.ssl,
          sslNegotiation: this.connectionParameters.sslnegotiation,
          keepAlive: c.keepAlive || false,
          keepAliveInitialDelayMillis: c.keepAliveInitialDelayMillis || 0,
          encoding: this.connectionParameters.client_encoding || "utf8"
        });
        this._queryQueue = [];
        this._sentQueryQueue = [];
        this.pipeline = Boolean(c.pipeline);
        this.binary = c.binary || defaults2.binary;
        this.processID = null;
        this.secretKey = null;
        this.ssl = this.connectionParameters.ssl || false;
        this.sslNegotiation = this.connectionParameters.sslnegotiation || "postgres";
        if (this.ssl && this.ssl.key) {
          Object.defineProperty(this.ssl, "key", {
            enumerable: false
          });
        }
        this._connectionTimeoutMillis = c.connectionTimeoutMillis || 0;
      }
      get activeQuery() {
        activeQueryDeprecationNotice();
        return this._activeQuery;
      }
      set activeQuery(val) {
        activeQueryDeprecationNotice();
        this._activeQuery = val;
      }
      _getActiveQuery() {
        return this._activeQuery;
      }
      _errorAllQueries(err) {
        const enqueueError = (query) => {
          process.nextTick(() => {
            query.handleError(err, this.connection);
          });
        };
        const activeQuery = this._getActiveQuery();
        if (activeQuery) {
          enqueueError(activeQuery);
          this._activeQuery = null;
        }
        this._sentQueryQueue.forEach(enqueueError);
        this._sentQueryQueue.length = 0;
        this._queryQueue.forEach(enqueueError);
        this._queryQueue.length = 0;
      }
      _connect(callback) {
        const self = this;
        const con = this.connection;
        this._connectionCallback = callback;
        if (this._connecting || this._connected) {
          const err = new Error("Client has already been connected. You cannot reuse a client.");
          process.nextTick(() => {
            callback(err);
          });
          return;
        }
        this._connecting = true;
        if (this._connectionTimeoutMillis > 0) {
          this.connectionTimeoutHandle = setTimeout(() => {
            con._ending = true;
            con.stream.destroy(new Error("timeout expired"));
          }, this._connectionTimeoutMillis);
          if (this.connectionTimeoutHandle.unref) {
            this.connectionTimeoutHandle.unref();
          }
        }
        if (this.host && this.host.indexOf("/") === 0) {
          con.connect(this.host + "/.s.PGSQL." + this.port);
        } else {
          con.connect(this.port, this.host);
        }
        con.on("connect", function() {
          if (self.ssl) {
            if (self.sslNegotiation !== "direct") {
              con.requestSsl();
            }
          } else {
            con.startup(self.getStartupConf());
          }
        });
        con.on("sslconnect", function() {
          con.startup(self.getStartupConf());
        });
        this._attachListeners(con);
        con.once("end", () => {
          const error = this._ending ? new Error("Connection terminated") : new Error("Connection terminated unexpectedly");
          clearTimeout(this.connectionTimeoutHandle);
          this._errorAllQueries(error);
          this._ended = true;
          if (!this._ending) {
            if (this._connecting && !this._connectionError) {
              if (this._connectionCallback) {
                this._connectionCallback(error);
              } else {
                this._handleErrorEvent(error);
              }
            } else if (!this._connectionError) {
              this._handleErrorEvent(error);
            }
          }
          process.nextTick(() => {
            this.emit("end");
          });
        });
      }
      connect(callback) {
        if (callback) {
          this._connect(callback);
          return;
        }
        return new this._Promise((resolve, reject) => {
          this._connect((error) => {
            if (error) {
              reject(error);
            } else {
              resolve(this);
            }
          });
        });
      }
      _attachListeners(con) {
        con.on("authenticationCleartextPassword", this._handleAuthCleartextPassword.bind(this));
        con.on("authenticationMD5Password", this._handleAuthMD5Password.bind(this));
        con.on("authenticationSASL", this._handleAuthSASL.bind(this));
        con.on("authenticationSASLContinue", this._handleAuthSASLContinue.bind(this));
        con.on("authenticationSASLFinal", this._handleAuthSASLFinal.bind(this));
        con.on("backendKeyData", this._handleBackendKeyData.bind(this));
        con.on("error", this._handleErrorEvent.bind(this));
        con.on("errorMessage", this._handleErrorMessage.bind(this));
        con.on("readyForQuery", this._handleReadyForQuery.bind(this));
        con.on("notice", this._handleNotice.bind(this));
        con.on("rowDescription", this._handleRowDescription.bind(this));
        con.on("dataRow", this._handleDataRow.bind(this));
        con.on("portalSuspended", this._handlePortalSuspended.bind(this));
        con.on("emptyQuery", this._handleEmptyQuery.bind(this));
        con.on("commandComplete", this._handleCommandComplete.bind(this));
        con.on("parseComplete", this._handleParseComplete.bind(this));
        con.on("copyInResponse", this._handleCopyInResponse.bind(this));
        con.on("copyData", this._handleCopyData.bind(this));
        con.on("notification", this._handleNotification.bind(this));
      }
      _getPassword(cb) {
        const con = this.connection;
        if (typeof this.password === "function") {
          this._Promise.resolve().then(() => this.password(this.connectionParameters)).then((pass) => {
            if (pass !== void 0) {
              if (typeof pass !== "string") {
                con.emit("error", new TypeError("Password must be a string"));
                return;
              }
              this.connectionParameters.password = this.password = pass;
            } else {
              this.connectionParameters.password = this.password = null;
            }
            cb();
          }).catch((err) => {
            con.emit("error", err);
          });
        } else if (this.password !== null) {
          cb();
        } else {
          try {
            const pgPass = require_lib();
            pgPass(this.connectionParameters, (pass) => {
              if (void 0 !== pass) {
                pgPassDeprecationNotice();
                this.connectionParameters.password = this.password = pass;
              }
              cb();
            });
          } catch (e) {
            this.emit("error", e);
          }
        }
      }
      _handleAuthCleartextPassword(msg) {
        this._getPassword(() => {
          this.connection.password(this.password);
        });
      }
      _handleAuthMD5Password(msg) {
        this._getPassword(async () => {
          try {
            const hashedPassword = await crypto.postgresMd5PasswordHash(this.user, this.password, msg.salt);
            this.connection.password(hashedPassword);
          } catch (e) {
            this.emit("error", e);
          }
        });
      }
      _handleAuthSASL(msg) {
        this._getPassword(() => {
          try {
            this.saslSession = sasl.startSession(
              msg.mechanisms,
              this.enableChannelBinding && this.connection.stream,
              this.scramMaxIterations
            );
            this.connection.sendSASLInitialResponseMessage(this.saslSession.mechanism, this.saslSession.response);
          } catch (err) {
            this.connection.emit("error", err);
          }
        });
      }
      async _handleAuthSASLContinue(msg) {
        try {
          await sasl.continueSession(
            this.saslSession,
            this.password,
            msg.data,
            this.enableChannelBinding && this.connection.stream
          );
          this.connection.sendSCRAMClientFinalMessage(this.saslSession.response);
        } catch (err) {
          this.connection.emit("error", err);
        }
      }
      _handleAuthSASLFinal(msg) {
        try {
          sasl.finalizeSession(this.saslSession, msg.data);
          this.saslSession = null;
        } catch (err) {
          this.connection.emit("error", err);
        }
      }
      _handleBackendKeyData(msg) {
        this.processID = msg.processID;
        this.secretKey = msg.secretKey;
      }
      _handleReadyForQuery(msg) {
        if (this._connecting) {
          this._connecting = false;
          this._connected = true;
          clearTimeout(this.connectionTimeoutHandle);
          if (this._connectionCallback) {
            this._connectionCallback(null, this);
            this._connectionCallback = null;
          }
          this.emit("connect");
        }
        const activeQuery = this._getActiveQuery();
        this._activeQuery = null;
        this._txStatus = msg?.status ?? null;
        this.readyForQuery = true;
        if (activeQuery) {
          activeQuery.handleReadyForQuery(this.connection);
        }
        this._pulseQueryQueue();
      }
      // if we receive an error event or error message
      // during the connection process we handle it here
      _handleErrorWhileConnecting(err) {
        if (this._connectionError) {
          return;
        }
        this._connectionError = true;
        clearTimeout(this.connectionTimeoutHandle);
        if (this._connectionCallback) {
          return this._connectionCallback(err);
        }
        this.emit("error", err);
      }
      // if we're connected and we receive an error event from the connection
      // this means the socket is dead - do a hard abort of all queries and emit
      // the socket error on the client as well
      _handleErrorEvent(err) {
        if (this._connecting) {
          return this._handleErrorWhileConnecting(err);
        }
        this._queryable = false;
        this._errorAllQueries(err);
        this.emit("error", err);
      }
      // handle error messages from the postgres backend
      _handleErrorMessage(msg) {
        if (this._connecting) {
          return this._handleErrorWhileConnecting(msg);
        }
        const activeQuery = this._getActiveQuery();
        if (!activeQuery) {
          this._handleErrorEvent(msg);
          return;
        }
        this._activeQuery = null;
        if (activeQuery.name) {
          delete this.connection.submittedNamedStatements[activeQuery.name];
        }
        activeQuery.handleError(msg, this.connection);
      }
      _handleRowDescription(msg) {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected rowDescription message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        activeQuery.handleRowDescription(msg);
      }
      _handleDataRow(msg) {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected dataRow message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        activeQuery.handleDataRow(msg);
      }
      _handlePortalSuspended(msg) {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected portalSuspended message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        activeQuery.handlePortalSuspended(this.connection);
      }
      _handleEmptyQuery(msg) {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected emptyQuery message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        activeQuery.handleEmptyQuery(this.connection);
      }
      _handleCommandComplete(msg) {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected commandComplete message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        activeQuery.handleCommandComplete(msg, this.connection);
      }
      _handleParseComplete() {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected parseComplete message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        if (activeQuery.name) {
          this.connection.parsedStatements[activeQuery.name] = activeQuery.text;
          delete this.connection.submittedNamedStatements[activeQuery.name];
        }
      }
      _handleCopyInResponse(msg) {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected copyInResponse message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        activeQuery.handleCopyInResponse(this.connection);
      }
      _handleCopyData(msg) {
        const activeQuery = this._getActiveQuery();
        if (activeQuery == null) {
          const error = new Error("Received unexpected copyData message from backend.");
          this._handleErrorEvent(error);
          return;
        }
        activeQuery.handleCopyData(msg, this.connection);
      }
      _handleNotification(msg) {
        this.emit("notification", msg);
      }
      _handleNotice(msg) {
        this.emit("notice", msg);
      }
      getStartupConf() {
        const params = this.connectionParameters;
        const data = {
          user: params.user,
          database: params.database
        };
        const appName = params.application_name || params.fallback_application_name;
        if (appName) {
          data.application_name = appName;
        }
        if (params.replication) {
          data.replication = "" + params.replication;
        }
        if (params.statement_timeout) {
          data.statement_timeout = String(parseInt(params.statement_timeout, 10));
        }
        if (params.lock_timeout) {
          data.lock_timeout = String(parseInt(params.lock_timeout, 10));
        }
        if (params.idle_in_transaction_session_timeout) {
          data.idle_in_transaction_session_timeout = String(parseInt(params.idle_in_transaction_session_timeout, 10));
        }
        if (params.options) {
          data.options = params.options;
        }
        return data;
      }
      cancel(client, query) {
        if (client.activeQuery === query) {
          const con = this.connection;
          if (this.host && this.host.indexOf("/") === 0) {
            con.connect(this.host + "/.s.PGSQL." + this.port);
          } else {
            con.connect(this.port, this.host);
          }
          con.on("connect", function() {
            con.cancel(client.processID, client.secretKey);
          });
        } else if (client._queryQueue.indexOf(query) !== -1) {
          client._queryQueue.splice(client._queryQueue.indexOf(query), 1);
        } else if (client._sentQueryQueue.indexOf(query) !== -1) {
          query.callback = () => {
          };
        }
      }
      setTypeParser(oid, format, parseFn) {
        return this._types.setTypeParser(oid, format, parseFn);
      }
      getTypeParser(oid, format) {
        return this._types.getTypeParser(oid, format);
      }
      // escapeIdentifier and escapeLiteral moved to utility functions & exported
      // on PG
      // re-exported here for backwards compatibility
      escapeIdentifier(str) {
        return utils.escapeIdentifier(str);
      }
      escapeLiteral(str) {
        return utils.escapeLiteral(str);
      }
      _pulseQueryQueue() {
        if (this.pipeline) {
          this._pulsePipelinedQueryQueue();
          return;
        }
        if (this.readyForQuery === true) {
          this._activeQuery = this._queryQueue.shift();
          const activeQuery = this._getActiveQuery();
          if (activeQuery) {
            this.readyForQuery = false;
            this.hasExecuted = true;
            const queryError = activeQuery.submit(this.connection);
            if (queryError) {
              process.nextTick(() => {
                activeQuery.handleError(queryError, this.connection);
                this.readyForQuery = true;
                this._pulseQueryQueue();
              });
            }
          } else if (this.hasExecuted) {
            this._activeQuery = null;
            this.emit("drain");
          }
        }
      }
      _pulsePipelinedQueryQueue() {
        if (!this._connected || !this._queryable) {
          return;
        }
        while (this._queryQueue.length > 0) {
          const query = this._queryQueue.shift();
          this.hasExecuted = true;
          const queryError = query.submit(this.connection);
          if (queryError) {
            process.nextTick(() => {
              query.handleError(queryError, this.connection);
            });
            continue;
          }
          this._sentQueryQueue.push(query);
        }
        if (this.readyForQuery && !this._activeQuery && this._sentQueryQueue.length > 0) {
          this._activeQuery = this._sentQueryQueue.shift();
          this.readyForQuery = false;
        }
        if (!this._activeQuery && this._sentQueryQueue.length === 0 && this._queryQueue.length === 0 && this.hasExecuted) {
          this.emit("drain");
        }
      }
      query(config, values, callback) {
        let query;
        let result;
        if (config == null) {
          throw new TypeError("Client was passed a null or undefined query");
        }
        if (typeof config.submit === "function") {
          result = query = config;
          if (!query.callback) {
            if (typeof values === "function") {
              query.callback = values;
            } else if (callback) {
              query.callback = callback;
            }
          }
        } else {
          query = new Query2(config, values, callback);
          if (!query.callback) {
            result = new this._Promise((resolve, reject) => {
              query.callback = (err, res2) => err ? reject(err) : resolve(res2);
            }).catch((err) => {
              Error.captureStackTrace(err);
              throw err;
            });
          } else if (typeof query.callback !== "function") {
            throw new TypeError("callback is not a function");
          }
        }
        const readTimeout = config.query_timeout || this.connectionParameters.query_timeout;
        if (readTimeout) {
          const queryCallback = query.callback || (() => {
          });
          const readTimeoutTimer = setTimeout(() => {
            const error = new Error("Query read timeout");
            process.nextTick(() => {
              query.handleError(error, this.connection);
            });
            queryCallback(error);
            query.callback = () => {
            };
            const index = this._queryQueue.indexOf(query);
            if (index > -1) {
              this._queryQueue.splice(index, 1);
            } else if (this.pipeline) {
              this.connection.stream.destroy();
              return;
            }
            this._pulseQueryQueue();
          }, readTimeout);
          query.callback = (err, res2) => {
            clearTimeout(readTimeoutTimer);
            queryCallback(err, res2);
          };
        }
        if (this.binary && !query.binary) {
          query.binary = true;
        }
        if (query._result && !query._result._types) {
          query._result._types = this._types;
        }
        if (this.pipeline) {
          const portalQuery = typeof config.submit === "function" && !(query instanceof Query2) ? "Custom query classes such as pg-cursor and pg-query-stream are" : query.rows ? "The `rows` option is" : null;
          if (portalQuery) {
            process.nextTick(() => {
              query.handleError(new Error(`${portalQuery} not supported in pipeline mode`), this.connection);
            });
            return result;
          }
        }
        if (!this._queryable) {
          process.nextTick(() => {
            query.handleError(new Error("Client has encountered a connection error and is not queryable"), this.connection);
          });
          return result;
        }
        if (this._ending) {
          process.nextTick(() => {
            query.handleError(new Error("Client was closed and is not queryable"), this.connection);
          });
          return result;
        }
        if (this._queryQueue.length > 0 && !this.pipeline) {
          queryQueueLengthDeprecationNotice();
        }
        this._queryQueue.push(query);
        this._pulseQueryQueue();
        return result;
      }
      ref() {
        this.connection.ref();
      }
      unref() {
        this.connection.unref();
      }
      getTransactionStatus() {
        return this._txStatus;
      }
      end(cb) {
        this._ending = true;
        if (!this.connection._connecting || this._ended) {
          if (cb) {
            cb();
            return;
          } else {
            return this._Promise.resolve();
          }
        }
        if (!this._queryable) {
          this.connection.stream.destroy();
        } else if (this.pipeline && (this._getActiveQuery() || this._sentQueryQueue.length > 0 || this._queryQueue.length > 0)) {
          this.once("drain", () => this.connection.end());
        } else if (this._getActiveQuery()) {
          this.connection.stream.destroy();
        } else {
          this.connection.end();
        }
        if (cb) {
          this.connection.once("end", cb);
        } else {
          return new this._Promise((resolve) => {
            this.connection.once("end", resolve);
          });
        }
      }
      get queryQueue() {
        queryQueueDeprecationNotice();
        return this._queryQueue;
      }
    };
    Client2.Query = Query2;
    module2.exports = Client2;
  }
});

// node_modules/pg-pool/index.js
var require_pg_pool = __commonJS({
  "node_modules/pg-pool/index.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events").EventEmitter;
    var NOOP = function() {
    };
    var removeWhere = (list, predicate) => {
      const i = list.findIndex(predicate);
      return i === -1 ? void 0 : list.splice(i, 1)[0];
    };
    var IdleItem = class {
      constructor(client, idleListener, timeoutId) {
        this.client = client;
        this.idleListener = idleListener;
        this.timeoutId = timeoutId;
      }
    };
    var PendingItem = class {
      constructor(callback) {
        this.callback = callback;
      }
    };
    function throwOnDoubleRelease() {
      throw new Error("Release called on client which has already been released to the pool.");
    }
    function promisify(Promise2, callback) {
      if (callback) {
        return { callback, result: void 0 };
      }
      let rej;
      let res2;
      const cb = function(err, client) {
        err ? rej(err) : res2(client);
      };
      const result = new Promise2(function(resolve, reject) {
        res2 = resolve;
        rej = reject;
      }).catch((err) => {
        Error.captureStackTrace(err);
        throw err;
      });
      return { callback: cb, result };
    }
    function makeIdleListener(pool, client) {
      return function idleListener(err) {
        err.client = client;
        client.removeListener("error", idleListener);
        client.on("error", () => {
          pool.log("additional client error after disconnection due to error", err);
        });
        pool._remove(client);
        pool.emit("error", err, client);
      };
    }
    var Pool2 = class extends EventEmitter {
      constructor(options, Client2) {
        super();
        this.options = Object.assign({}, options);
        if (options != null && "password" in options) {
          Object.defineProperty(this.options, "password", {
            configurable: true,
            enumerable: false,
            writable: true,
            value: options.password
          });
        }
        if (options != null && options.ssl && options.ssl.key) {
          Object.defineProperty(this.options.ssl, "key", {
            enumerable: false
          });
        }
        this.options.max = this.options.max || this.options.poolSize || 10;
        this.options.min = this.options.min || 0;
        this.options.maxUses = this.options.maxUses || Infinity;
        this.options.allowExitOnIdle = this.options.allowExitOnIdle || false;
        this.options.maxLifetimeSeconds = this.options.maxLifetimeSeconds || 0;
        this.log = this.options.log || function() {
        };
        this.Client = this.options.Client || Client2 || require_lib2().Client;
        this.Promise = this.options.Promise || global.Promise;
        if (typeof this.options.idleTimeoutMillis === "undefined") {
          this.options.idleTimeoutMillis = 1e4;
        }
        this._clients = [];
        this._idle = [];
        this._expired = /* @__PURE__ */ new WeakSet();
        this._pendingQueue = [];
        this._endCallback = void 0;
        this.ending = false;
        this.ended = false;
      }
      _promiseTry(f) {
        const Promise2 = this.Promise;
        if (typeof Promise2.try === "function") {
          return Promise2.try(f);
        }
        return new Promise2((resolve) => resolve(f()));
      }
      _isFull() {
        return this._clients.length >= this.options.max;
      }
      _isAboveMin() {
        return this._clients.length > this.options.min;
      }
      _pulseQueue() {
        this.log("pulse queue");
        if (this.ended) {
          this.log("pulse queue ended");
          return;
        }
        if (this.ending) {
          this.log("pulse queue on ending");
          if (this._idle.length) {
            this._idle.slice().map((item) => {
              this._remove(item.client);
            });
          }
          if (!this._clients.length) {
            this.ended = true;
            this._endCallback();
          }
          return;
        }
        if (!this._pendingQueue.length) {
          this.log("no queued requests");
          return;
        }
        if (!this._idle.length && this._isFull()) {
          return;
        }
        const pendingItem = this._pendingQueue.shift();
        if (this._idle.length) {
          const idleItem = this._idle.pop();
          clearTimeout(idleItem.timeoutId);
          const client = idleItem.client;
          client.ref && client.ref();
          const idleListener = idleItem.idleListener;
          return this._acquireClient(client, pendingItem, idleListener, false);
        }
        if (!this._isFull()) {
          return this.newClient(pendingItem);
        }
        throw new Error("unexpected condition");
      }
      _remove(client, callback) {
        const removed = removeWhere(this._idle, (item) => item.client === client);
        if (removed !== void 0) {
          clearTimeout(removed.timeoutId);
        }
        this._clients = this._clients.filter((c) => c !== client);
        const context = this;
        client.end(() => {
          context.emit("remove", client);
          if (typeof callback === "function") {
            callback();
          }
        });
      }
      connect(cb) {
        if (this.ending) {
          const err = new Error("Cannot use a pool after calling end on the pool");
          return cb ? cb(err) : this.Promise.reject(err);
        }
        const response = promisify(this.Promise, cb);
        const result = response.result;
        if (this._isFull() || this._idle.length) {
          if (this._idle.length) {
            process.nextTick(() => this._pulseQueue());
          }
          if (!this.options.connectionTimeoutMillis) {
            this._pendingQueue.push(new PendingItem(response.callback));
            return result;
          }
          const queueCallback = (err, res2, done) => {
            clearTimeout(tid);
            response.callback(err, res2, done);
          };
          const pendingItem = new PendingItem(queueCallback);
          const tid = setTimeout(() => {
            removeWhere(this._pendingQueue, (i) => i.callback === queueCallback);
            pendingItem.timedOut = true;
            response.callback(new Error("timeout exceeded when trying to connect"));
          }, this.options.connectionTimeoutMillis);
          if (tid.unref) {
            tid.unref();
          }
          this._pendingQueue.push(pendingItem);
          return result;
        }
        this.newClient(new PendingItem(response.callback));
        return result;
      }
      newClient(pendingItem) {
        const client = new this.Client(this.options);
        this._clients.push(client);
        const idleListener = makeIdleListener(this, client);
        this.log("checking client timeout");
        let tid;
        let timeoutHit = false;
        if (this.options.connectionTimeoutMillis) {
          tid = setTimeout(() => {
            if (client.connection) {
              this.log("ending client due to timeout");
              timeoutHit = true;
              client.connection.stream.destroy();
            } else if (!client.isConnected()) {
              this.log("ending client due to timeout");
              timeoutHit = true;
              client.end();
            }
          }, this.options.connectionTimeoutMillis);
        }
        this.log("connecting new client");
        client.connect((err) => {
          if (tid) {
            clearTimeout(tid);
          }
          client.on("error", idleListener);
          if (err) {
            this.log("client failed to connect", err);
            this._clients = this._clients.filter((c) => c !== client);
            if (timeoutHit) {
              err = new Error("Connection terminated due to connection timeout", { cause: err });
            }
            this._pulseQueue();
            if (!pendingItem.timedOut) {
              pendingItem.callback(err, void 0, NOOP);
            }
          } else {
            this.log("new client connected");
            if (this.options.onConnect) {
              this._promiseTry(() => this.options.onConnect(client)).then(
                () => {
                  this._afterConnect(client, pendingItem, idleListener);
                },
                (hookErr) => {
                  this._clients = this._clients.filter((c) => c !== client);
                  client.end(() => {
                    this._pulseQueue();
                    if (!pendingItem.timedOut) {
                      pendingItem.callback(hookErr, void 0, NOOP);
                    }
                  });
                }
              );
              return;
            }
            return this._afterConnect(client, pendingItem, idleListener);
          }
        });
      }
      _afterConnect(client, pendingItem, idleListener) {
        if (this.options.maxLifetimeSeconds !== 0) {
          const maxLifetimeTimeout = setTimeout(() => {
            this.log("ending client due to expired lifetime");
            this._expired.add(client);
            const idleIndex = this._idle.findIndex((idleItem) => idleItem.client === client);
            if (idleIndex !== -1) {
              this._acquireClient(
                client,
                new PendingItem((err, client2, clientRelease) => clientRelease()),
                idleListener,
                false
              );
            }
          }, this.options.maxLifetimeSeconds * 1e3);
          maxLifetimeTimeout.unref();
          client.once("end", () => clearTimeout(maxLifetimeTimeout));
        }
        return this._acquireClient(client, pendingItem, idleListener, true);
      }
      // acquire a client for a pending work item
      _acquireClient(client, pendingItem, idleListener, isNew) {
        if (isNew) {
          this.emit("connect", client);
        }
        this.emit("acquire", client);
        client.release = this._releaseOnce(client, idleListener);
        client.removeListener("error", idleListener);
        if (!pendingItem.timedOut) {
          if (isNew && this.options.verify) {
            this.options.verify(client, (err) => {
              if (err) {
                client.release(err);
                return pendingItem.callback(err, void 0, NOOP);
              }
              pendingItem.callback(void 0, client, client.release);
            });
          } else {
            pendingItem.callback(void 0, client, client.release);
          }
        } else {
          if (isNew && this.options.verify) {
            this.options.verify(client, client.release);
          } else {
            client.release();
          }
        }
      }
      // returns a function that wraps _release and throws if called more than once
      _releaseOnce(client, idleListener) {
        let released = false;
        return (err) => {
          if (released) {
            throwOnDoubleRelease();
          }
          released = true;
          this._release(client, idleListener, err);
        };
      }
      // release a client back to the poll, include an error
      // to remove it from the pool
      _release(client, idleListener, err) {
        client.on("error", idleListener);
        client._poolUseCount = (client._poolUseCount || 0) + 1;
        this.emit("release", err, client);
        if (err || this.ending || !client._queryable || client._ending || client._poolUseCount >= this.options.maxUses) {
          if (client._poolUseCount >= this.options.maxUses) {
            this.log("remove expended client");
          }
          return this._remove(client, this._pulseQueue.bind(this));
        }
        const isExpired = this._expired.has(client);
        if (isExpired) {
          this.log("remove expired client");
          this._expired.delete(client);
          return this._remove(client, this._pulseQueue.bind(this));
        }
        let tid;
        if (this.options.idleTimeoutMillis && this._isAboveMin()) {
          tid = setTimeout(() => {
            if (this._isAboveMin()) {
              this.log("remove idle client");
              this._remove(client, this._pulseQueue.bind(this));
            }
          }, this.options.idleTimeoutMillis);
          if (this.options.allowExitOnIdle) {
            tid.unref();
          }
        }
        if (this.options.allowExitOnIdle) {
          client.unref();
        }
        this._idle.push(new IdleItem(client, idleListener, tid));
        this._pulseQueue();
      }
      query(text, values, cb) {
        if (typeof text === "function") {
          const response2 = promisify(this.Promise, text);
          setImmediate(function() {
            return response2.callback(new Error("Passing a function as the first parameter to pool.query is not supported"));
          });
          return response2.result;
        }
        if (typeof values === "function") {
          cb = values;
          values = void 0;
        }
        const response = promisify(this.Promise, cb);
        cb = response.callback;
        this.connect((err, client) => {
          if (err) {
            return cb(err);
          }
          let clientReleased = false;
          const onError = (err2) => {
            if (clientReleased) {
              return;
            }
            clientReleased = true;
            client.release(err2);
            cb(err2);
          };
          client.once("error", onError);
          this.log("dispatching query");
          try {
            client.query(text, values, (err2, res2) => {
              this.log("query dispatched");
              client.removeListener("error", onError);
              if (clientReleased) {
                return;
              }
              clientReleased = true;
              client.release(err2);
              if (err2) {
                return cb(err2);
              }
              return cb(void 0, res2);
            });
          } catch (err2) {
            client.release(err2);
            return cb(err2);
          }
        });
        return response.result;
      }
      end(cb) {
        this.log("ending");
        if (this.ending) {
          const err = new Error("Called end on pool more than once");
          return cb ? cb(err) : this.Promise.reject(err);
        }
        this.ending = true;
        const promised = promisify(this.Promise, cb);
        this._endCallback = promised.callback;
        this._pulseQueue();
        return promised.result;
      }
      get waitingCount() {
        return this._pendingQueue.length;
      }
      get idleCount() {
        return this._idle.length;
      }
      get expiredCount() {
        return this._clients.reduce((acc, client) => acc + (this._expired.has(client) ? 1 : 0), 0);
      }
      get totalCount() {
        return this._clients.length;
      }
    };
    module2.exports = Pool2;
  }
});

// node_modules/pg/lib/native/query.js
var require_query2 = __commonJS({
  "node_modules/pg/lib/native/query.js"(exports2, module2) {
    "use strict";
    var EventEmitter = require("events").EventEmitter;
    var util = require("util");
    var utils = require_utils();
    var NativeQuery = module2.exports = function(config, values, callback) {
      EventEmitter.call(this);
      config = utils.normalizeQueryConfig(config, values, callback);
      this.text = config.text;
      this.values = config.values;
      this.name = config.name;
      this.queryMode = config.queryMode;
      this.callback = config.callback;
      this.state = "new";
      this._arrayMode = config.rowMode === "array";
      this._emitRowEvents = false;
      this.on(
        "newListener",
        function(event) {
          if (event === "row") this._emitRowEvents = true;
        }.bind(this)
      );
    };
    util.inherits(NativeQuery, EventEmitter);
    var errorFieldMap = {
      sqlState: "code",
      statementPosition: "position",
      messagePrimary: "message",
      messageDetail: "detail",
      messageHint: "hint",
      context: "where",
      schemaName: "schema",
      tableName: "table",
      columnName: "column",
      dataTypeName: "dataType",
      constraintName: "constraint",
      sourceFile: "file",
      sourceLine: "line",
      sourceFunction: "routine"
    };
    NativeQuery.prototype.handleError = function(err) {
      const fields = this.native && this.native.pq.resultErrorFields();
      if (fields) {
        for (const key in fields) {
          const normalizedFieldName = errorFieldMap[key] || key;
          err[normalizedFieldName] = fields[key];
        }
      }
      if (this.callback) {
        this.callback(err);
      } else {
        this.emit("error", err);
      }
      this.state = "error";
    };
    NativeQuery.prototype.then = function(onSuccess, onFailure) {
      return this._getPromise().then(onSuccess, onFailure);
    };
    NativeQuery.prototype.catch = function(callback) {
      return this._getPromise().catch(callback);
    };
    NativeQuery.prototype._getPromise = function() {
      if (this._promise) return this._promise;
      this._promise = new Promise(
        function(resolve, reject) {
          this._once("end", resolve);
          this._once("error", reject);
        }.bind(this)
      );
      return this._promise;
    };
    NativeQuery.prototype.submit = function(client) {
      this.state = "running";
      const self = this;
      this.native = client.native;
      client.native.arrayMode = this._arrayMode;
      let after = function(err, rows, results) {
        client.native.arrayMode = false;
        setImmediate(function() {
          self.emit("_done");
        });
        if (err) {
          return self.handleError(err);
        }
        if (self._emitRowEvents) {
          if (results.length > 1) {
            rows.forEach((rowOfRows, i) => {
              rowOfRows.forEach((row) => {
                self.emit("row", row, results[i]);
              });
            });
          } else {
            rows.forEach(function(row) {
              self.emit("row", row, results);
            });
          }
        }
        self.state = "end";
        self.emit("end", results);
        if (self.callback) {
          self.callback(null, results);
        }
      };
      if (process.domain) {
        after = process.domain.bind(after);
      }
      if (this.name) {
        if (this.name.length > 63) {
          console.error("Warning! Postgres only supports 63 characters for query names.");
          console.error("You supplied %s (%s)", this.name, this.name.length);
          console.error("This can cause conflicts and silent errors executing queries");
        }
        const values = (this.values || []).map(utils.prepareValue);
        if (client.namedQueries[this.name] !== void 0) {
          if (this.text && client.namedQueries[this.name] !== this.text) {
            const err = new Error(`Prepared statements must be unique - '${this.name}' was used for a different statement`);
            return after(err);
          }
          return client.native.execute(this.name, values, after);
        }
        return client.native.prepare(this.name, this.text, values.length, function(err) {
          if (err) return after(err);
          client.namedQueries[self.name] = self.text;
          return self.native.execute(self.name, values, after);
        });
      } else if (this.values) {
        if (!Array.isArray(this.values)) {
          const err = new Error("Query values must be an array");
          return after(err);
        }
        const vals = this.values.map(utils.prepareValue);
        client.native.query(this.text, vals, after);
      } else if (this.queryMode === "extended") {
        client.native.query(this.text, [], after);
      } else {
        client.native.query(this.text, after);
      }
    };
  }
});

// node_modules/pg/lib/native/client.js
var require_client2 = __commonJS({
  "node_modules/pg/lib/native/client.js"(exports2, module2) {
    var nodeUtils = require("util");
    var Native;
    try {
      Native = require("pg-native");
    } catch (e) {
      throw e;
    }
    var TypeOverrides2 = require_type_overrides();
    var EventEmitter = require("events").EventEmitter;
    var util = require("util");
    var ConnectionParameters = require_connection_parameters();
    var NativeQuery = require_query2();
    var queryQueueLengthDeprecationNotice = nodeUtils.deprecate(
      () => {
      },
      "Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0. Use async/await or an external async flow control mechanism instead."
    );
    var Client2 = module2.exports = function(config) {
      EventEmitter.call(this);
      config = config || {};
      this._Promise = config.Promise || global.Promise;
      this._types = new TypeOverrides2(config.types);
      this.native = new Native({
        types: this._types
      });
      this._queryQueue = [];
      this._ending = false;
      this._connecting = false;
      this._connected = false;
      this._queryable = true;
      this.pipeline = Boolean(config.pipeline);
      this._pipelineInFlight = false;
      const cp = this.connectionParameters = new ConnectionParameters(config);
      if (config.nativeConnectionString) cp.nativeConnectionString = config.nativeConnectionString;
      this.user = cp.user;
      Object.defineProperty(this, "password", {
        configurable: true,
        enumerable: false,
        writable: true,
        value: cp.password
      });
      this.database = cp.database;
      this.host = cp.host;
      this.port = cp.port;
      this.namedQueries = {};
    };
    Client2.Query = NativeQuery;
    util.inherits(Client2, EventEmitter);
    Client2.prototype._errorAllQueries = function(err) {
      const enqueueError = (query) => {
        process.nextTick(() => {
          query.native = this.native;
          query.handleError(err);
        });
      };
      if (this._hasActiveQuery()) {
        enqueueError(this._activeQuery);
        this._activeQuery = null;
      }
      this._queryQueue.forEach(enqueueError);
      this._queryQueue.length = 0;
    };
    Client2.prototype._connect = function(cb) {
      const self = this;
      if (this._connecting) {
        process.nextTick(() => cb(new Error("Client has already been connected. You cannot reuse a client.")));
        return;
      }
      this._connecting = true;
      this.connectionParameters.getLibpqConnectionString(function(err, conString) {
        if (self.connectionParameters.nativeConnectionString) conString = self.connectionParameters.nativeConnectionString;
        if (err) return cb(err);
        self.native.connect(conString, function(err2) {
          if (err2) {
            self.native.end();
            return cb(err2);
          }
          self._connected = true;
          self.native.on("error", function(err3) {
            self._queryable = false;
            self._errorAllQueries(err3);
            self.emit("error", err3);
          });
          self.native.on("notification", function(msg) {
            self.emit("notification", {
              channel: msg.relname,
              payload: msg.extra
            });
          });
          self.emit("connect");
          self._pulseQueryQueue(true);
          cb(null, this);
        });
      });
    };
    Client2.prototype.connect = function(callback) {
      if (callback) {
        this._connect(callback);
        return;
      }
      return new this._Promise((resolve, reject) => {
        this._connect((error) => {
          if (error) {
            reject(error);
          } else {
            resolve(this);
          }
        });
      });
    };
    Client2.prototype.query = function(config, values, callback) {
      let query;
      let result;
      let readTimeout;
      let readTimeoutTimer;
      let queryCallback;
      if (config === null || config === void 0) {
        throw new TypeError("Client was passed a null or undefined query");
      } else if (typeof config.submit === "function") {
        readTimeout = config.query_timeout || this.connectionParameters.query_timeout;
        result = query = config;
        if (typeof values === "function") {
          config.callback = values;
        }
      } else {
        readTimeout = config.query_timeout || this.connectionParameters.query_timeout;
        query = new NativeQuery(config, values, callback);
        if (!query.callback) {
          let resolveOut, rejectOut;
          result = new this._Promise((resolve, reject) => {
            resolveOut = resolve;
            rejectOut = reject;
          }).catch((err) => {
            Error.captureStackTrace(err);
            throw err;
          });
          query.callback = (err, res2) => err ? rejectOut(err) : resolveOut(res2);
        }
      }
      if (readTimeout) {
        queryCallback = query.callback || (() => {
        });
        readTimeoutTimer = setTimeout(() => {
          const error = new Error("Query read timeout");
          process.nextTick(() => {
            query.handleError(error, this.connection);
          });
          queryCallback(error);
          query.callback = () => {
          };
          const index = this._queryQueue.indexOf(query);
          if (index > -1) {
            this._queryQueue.splice(index, 1);
          }
          this._pulseQueryQueue();
        }, readTimeout);
        query.callback = (err, res2) => {
          clearTimeout(readTimeoutTimer);
          queryCallback(err, res2);
        };
      }
      if (!this._queryable) {
        query.native = this.native;
        process.nextTick(() => {
          query.handleError(new Error("Client has encountered a connection error and is not queryable"));
        });
        return result;
      }
      if (this._ending) {
        query.native = this.native;
        process.nextTick(() => {
          query.handleError(new Error("Client was closed and is not queryable"));
        });
        return result;
      }
      if (this._queryQueue.length > 0 && !this.pipeline) {
        queryQueueLengthDeprecationNotice();
      }
      this._queryQueue.push(query);
      this._pulseQueryQueue();
      return result;
    };
    Client2.prototype.end = function(cb) {
      const self = this;
      this._ending = true;
      if (this._connecting && !this._connected) {
        this.once("connect", () => {
          this.end(() => {
          });
        });
      }
      let result;
      if (!cb) {
        result = new this._Promise(function(resolve, reject) {
          cb = (err) => err ? reject(err) : resolve();
        });
      }
      const doEnd = function() {
        self.native.end(function() {
          self._connected = false;
          self._errorAllQueries(new Error("Connection terminated"));
          process.nextTick(() => {
            self.emit("end");
            if (cb) cb();
          });
        });
      };
      if (this.pipeline && (this._pipelineInFlight || this._queryQueue.length > 0)) {
        this.once("drain", doEnd);
      } else {
        doEnd();
      }
      return result;
    };
    Client2.prototype._hasActiveQuery = function() {
      return this._activeQuery && this._activeQuery.state !== "error" && this._activeQuery.state !== "end";
    };
    Client2.prototype._pulseQueryQueue = function(initialConnection) {
      if (!this._connected) {
        return;
      }
      if (this.pipeline && !initialConnection) {
        return this._pulsePipelinedQueryQueue();
      }
      if (this._hasActiveQuery()) {
        return;
      }
      const query = this._queryQueue.shift();
      if (!query) {
        if (!initialConnection) {
          this.emit("drain");
        }
        return;
      }
      this._activeQuery = query;
      query.submit(this);
      const self = this;
      query.once("_done", function() {
        self._pulseQueryQueue();
      });
    };
    Client2.prototype._pulsePipelinedQueryQueue = function() {
      if (!this._connected || this._pipelineInFlight) {
        return;
      }
      if (this._queryQueue.length === 0) {
        if (this.hasExecuted) {
          this.emit("drain");
        }
        return;
      }
      this._pipelineInFlight = true;
      const self = this;
      const queries = [];
      const nativeQueries = [];
      const utils = require_utils();
      while (this._queryQueue.length > 0) {
        const query = this._queryQueue.shift();
        this.hasExecuted = true;
        nativeQueries.push(query);
        const values = query.values ? query.values.map(utils.prepareValue) : null;
        const pipelineEntry = { text: query.text, name: query.name, arrayMode: query._arrayMode };
        if (values) {
          pipelineEntry.values = values;
        }
        if (query.name && this.namedQueries[query.name]) {
          pipelineEntry._alreadyPrepared = true;
        }
        queries.push(pipelineEntry);
      }
      this.native.pipeline(queries, function(err, results) {
        self._pipelineInFlight = false;
        if (err) {
          self._connected = false;
          self._queryable = false;
          for (let i = 0; i < nativeQueries.length; i++) {
            const q = nativeQueries[i];
            q.native = self.native;
            q.handleError(err);
          }
          self._errorAllQueries(err);
          self.emit("error", err);
          self.emit("end");
          return;
        }
        for (let i = 0; i < nativeQueries.length; i++) {
          const q = nativeQueries[i];
          const r = results[i];
          q.native = self.native;
          if (r.err) {
            q.handleError(r.err);
          } else {
            if (q.name) {
              self.namedQueries[q.name] = q.text;
            }
            q.state = "end";
            q.emit("end", r.result);
            if (q.callback) {
              q.callback(null, r.result);
            }
          }
          setImmediate(function() {
            q.emit("_done");
          });
        }
        self._pulsePipelinedQueryQueue();
      });
    };
    Client2.prototype.cancel = function(query) {
      if (this._activeQuery === query) {
        this.native.cancel(function() {
        });
      } else if (this._queryQueue.indexOf(query) !== -1) {
        this._queryQueue.splice(this._queryQueue.indexOf(query), 1);
      }
    };
    Client2.prototype.ref = function() {
    };
    Client2.prototype.unref = function() {
    };
    Client2.prototype.setTypeParser = function(oid, format, parseFn) {
      return this._types.setTypeParser(oid, format, parseFn);
    };
    Client2.prototype.getTypeParser = function(oid, format) {
      return this._types.getTypeParser(oid, format);
    };
    Client2.prototype.isConnected = function() {
      return this._connected;
    };
    Client2.prototype.getTransactionStatus = function() {
      return this.native.getTransactionStatus();
    };
  }
});

// node_modules/pg/lib/native/index.js
var require_native = __commonJS({
  "node_modules/pg/lib/native/index.js"(exports2, module2) {
    "use strict";
    module2.exports = require_client2();
  }
});

// node_modules/pg/lib/index.js
var require_lib2 = __commonJS({
  "node_modules/pg/lib/index.js"(exports2, module2) {
    "use strict";
    var Client2 = require_client();
    var defaults2 = require_defaults();
    var Connection2 = require_connection();
    var Result2 = require_result();
    var utils = require_utils();
    var Pool2 = require_pg_pool();
    var TypeOverrides2 = require_type_overrides();
    var { DatabaseError: DatabaseError2 } = require_dist();
    var { escapeIdentifier: escapeIdentifier2, escapeLiteral: escapeLiteral2 } = require_utils();
    var poolFactory = (Client3) => {
      return class BoundPool extends Pool2 {
        constructor(options) {
          super(options, Client3);
        }
      };
    };
    var PG = function(clientConstructor2) {
      this.defaults = defaults2;
      this.Client = clientConstructor2;
      this.Query = this.Client.Query;
      this.Pool = poolFactory(this.Client);
      this._pools = [];
      this.Connection = Connection2;
      this.types = require_pg_types();
      this.DatabaseError = DatabaseError2;
      this.TypeOverrides = TypeOverrides2;
      this.escapeIdentifier = escapeIdentifier2;
      this.escapeLiteral = escapeLiteral2;
      this.Result = Result2;
      this.utils = utils;
    };
    var clientConstructor = Client2;
    var forceNative = false;
    try {
      forceNative = !!process.env.NODE_PG_FORCE_NATIVE;
    } catch {
    }
    if (forceNative) {
      clientConstructor = require_native();
    }
    module2.exports = new PG(clientConstructor);
    Object.defineProperty(module2.exports, "native", {
      configurable: true,
      enumerable: false,
      get() {
        let native = null;
        try {
          native = new PG(require_native());
        } catch (err) {
          if (err.code !== "MODULE_NOT_FOUND") {
            throw err;
          }
        }
        Object.defineProperty(module2.exports, "native", {
          value: native
        });
        return native;
      }
    });
  }
});

// node_modules/pg/esm/index.mjs
var esm_exports = {};
__export(esm_exports, {
  Client: () => Client,
  Connection: () => Connection,
  DatabaseError: () => DatabaseError,
  Pool: () => Pool,
  Query: () => Query,
  Result: () => Result,
  TypeOverrides: () => TypeOverrides,
  default: () => esm_default,
  defaults: () => defaults,
  escapeIdentifier: () => escapeIdentifier,
  escapeLiteral: () => escapeLiteral,
  types: () => types
});
var import_lib, Client, Pool, Connection, types, Query, DatabaseError, escapeIdentifier, escapeLiteral, Result, TypeOverrides, defaults, esm_default;
var init_esm = __esm({
  "node_modules/pg/esm/index.mjs"() {
    import_lib = __toESM(require_lib2(), 1);
    Client = import_lib.default.Client;
    Pool = import_lib.default.Pool;
    Connection = import_lib.default.Connection;
    types = import_lib.default.types;
    Query = import_lib.default.Query;
    DatabaseError = import_lib.default.DatabaseError;
    escapeIdentifier = import_lib.default.escapeIdentifier;
    escapeLiteral = import_lib.default.escapeLiteral;
    Result = import_lib.default.Result;
    TypeOverrides = import_lib.default.TypeOverrides;
    defaults = import_lib.default.defaults;
    esm_default = import_lib.default;
  }
});

// server/main.ts
var import_node_fs2 = require("node:fs");
var import_node_http = require("node:http");
var import_node_path = require("node:path");

// node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// src/sim/pathfinding.ts
var DX = [1, -1, 0, 0, 1, 1, -1, -1];
var DY = [0, 0, 1, -1, 1, -1, 1, -1];
var LEN = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
var MinHeap = class {
  ids = [];
  f = [];
  get size() {
    return this.ids.length;
  }
  push(id, f) {
    const ids = this.ids, fs = this.f;
    let i = ids.length;
    ids.push(id);
    fs.push(f);
    while (i > 0) {
      const p = i - 1 >> 1;
      if (fs[p] <= f) break;
      ids[i] = ids[p];
      fs[i] = fs[p];
      i = p;
    }
    ids[i] = id;
    fs[i] = f;
  }
  pop() {
    const ids = this.ids, fs = this.f;
    const top = ids[0];
    const lid = ids.pop(), lf = fs.pop();
    if (ids.length) {
      let i = 0;
      const n = ids.length;
      while (true) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && fs[c + 1] < fs[c]) c++;
        if (fs[c] >= lf) break;
        ids[i] = ids[c];
        fs[i] = fs[c];
        i = c;
      }
      ids[i] = lid;
      fs[i] = lf;
    }
    return top;
  }
};
function octile(dx, dy) {
  dx = Math.abs(dx);
  dy = Math.abs(dy);
  return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
}
var pathStats = { expanded: 0 };
var gBuf = new Float32Array(0);
var parentBuf = new Int32Array(0);
var markBuf = new Uint32Array(0);
var gen = 0;
function buffers(n) {
  if (gBuf.length < n) {
    gBuf = new Float32Array(n);
    parentBuf = new Int32Array(n);
    markBuf = new Uint32Array(n);
    gen = 0;
  }
  gen++;
  if (gen >= 2147483647) {
    markBuf.fill(0);
    gen = 1;
  }
}
function findPath(world, sx, sy, tx, ty, maxNodes = 6e4, ally = 0) {
  if (sx === tx && sy === ty) return [];
  const W = world.size;
  buffers(W * W);
  const g = gBuf, parent = parentBuf, mark = markBuf, OPEN = gen * 2, CLOSED = gen * 2 + 1;
  const open = new MinHeap();
  const start = sy * W + sx;
  g[start] = 0;
  mark[start] = OPEN;
  parent[start] = -1;
  open.push(start, octile(tx - sx, ty - sy));
  let best = start, bestH = octile(tx - sx, ty - sy);
  let expanded = 0;
  const goal = ty * W + tx;
  while (open.size && expanded < maxNodes) {
    const cur = open.pop();
    if (mark[cur] === CLOSED) continue;
    mark[cur] = CLOSED;
    expanded++;
    if (cur === goal) {
      best = cur;
      break;
    }
    const cx = cur % W, cy = (cur - cx) / W;
    const cg = g[cur];
    for (let d = 0; d < 8; d++) {
      const dx = DX[d], dy = DY[d];
      const nx = cx + dx, ny = cy + dy;
      const nid = ny * W + nx;
      if (mark[nid] === CLOSED && nx >= 0 && ny >= 0 && nx < W && ny < W) continue;
      if (!world.canStep(cx, cy, nx, ny, ally)) continue;
      if (d >= 4 && (!world.canStep(cx, cy, cx + dx, cy, ally) || !world.canStep(cx, cy, cx, cy + dy, ally))) continue;
      const ng = cg + LEN[d] * world.walkCost(nx, ny, ally);
      if (mark[nid] === OPEN && g[nid] <= ng) continue;
      g[nid] = ng;
      mark[nid] = OPEN;
      parent[nid] = cur;
      const h = octile(tx - nx, ty - ny);
      if (h < bestH) {
        bestH = h;
        best = nid;
      }
      open.push(nid, ng + h * 1.05);
    }
  }
  pathStats.expanded += expanded;
  const out = [];
  let n = best;
  while (n !== start && n >= 0) {
    const x = n % W;
    out.push(x, (n - x) / W);
    n = parent[n];
  }
  const path = [];
  for (let i = out.length - 2; i >= 0; i -= 2) path.push(out[i], out[i + 1]);
  return path;
}
function freeTilesAround(world, tx, ty, count, maxR = 12, ally = 0) {
  const res2 = [];
  for (let r = 0; r <= maxR && res2.length < count; r++) {
    const ring = [];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx, y = ty + dy;
        if (world.walkCost(x, y, ally) > 0) ring.push([x, y, dx * dx + dy * dy]);
      }
    }
    ring.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of ring) {
      if (res2.length < count) res2.push([x, y]);
    }
  }
  return res2;
}
function reachableTilesAround(world, tx, ty, count, maxR = 12, ally = 0) {
  let sx = tx, sy = ty;
  if (world.walkCost(tx, ty, ally) === 0) {
    const f = freeTilesAround(world, tx, ty, 1, maxR, ally)[0];
    if (!f) return [];
    [sx, sy] = f;
  }
  const W = world.size;
  const seen = /* @__PURE__ */ new Set([sy * W + sx]);
  const queue = [sx, sy];
  const out = [];
  for (let qi = 0; qi < queue.length && out.length < count; qi += 2) {
    const x = queue[qi], y = queue[qi + 1];
    out.push([x, y]);
    for (let d = 0; d < 8; d++) {
      const nx = x + DX[d], ny = y + DY[d];
      if (Math.max(Math.abs(nx - sx), Math.abs(ny - sy)) > maxR) continue;
      const k = ny * W + nx;
      if (seen.has(k) || !world.canStep(x, y, nx, ny, ally)) continue;
      if (d >= 4 && (!world.canStep(x, y, nx, y, ally) || !world.canStep(x, y, x, ny, ally))) continue;
      seen.add(k);
      queue.push(nx, ny);
    }
  }
  return out;
}

// src/sim/rng.ts
function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = h << 13 | h >>> 19;
  }
  h = Math.imul(h ^ h >>> 16, 2246822507);
  h = Math.imul(h ^ h >>> 13, 3266489909);
  return (h ^= h >>> 16) >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
var Rng = class {
  constructor(state) {
    this.state = state;
    this.state >>>= 0;
  }
  next() {
    this.state = this.state + 1831565813 >>> 0;
    let t = this.state;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  }
};
function hash2(x, y, seed) {
  let h = (seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// src/sim/terrain.ts
var T = {
  DEEP: 0,
  SHALLOW: 1,
  SAND: 2,
  GRASS: 3,
  MEADOW: 4,
  DRY: 5,
  DIRT: 6,
  FOREST: 7,
  ROCK: 8,
  SNOW: 9,
  FORD: 10,
  /** Mroźna północ: śnieżna równina (przechodnia) i lód na jeziorach i rzekach. */
  SNOWFIELD: 11,
  ICE: 12,
  /** Trakt między krainami (wielkie mapy): szybszy marsz. */
  ROAD: 13,
  /** Nawia, kraina nieumarłych: martwa, popielata ziemia. */
  ASH: 14,
  /** Pole zgnilizny w Nawii: grząskie, truje żywych, leczy umarłych. */
  ROT: 15
};
var TERRAIN = [
  { name: "G\u0142\u0119boka woda", cost: 0, priority: 0 },
  { name: "P\u0142ycizna", cost: 0, priority: 1 },
  { name: "Piasek", cost: 1.2, priority: 2 },
  { name: "Trawa", cost: 1, priority: 5 },
  { name: "\u0141\u0105ka", cost: 1, priority: 6 },
  { name: "Step", cost: 1, priority: 4 },
  { name: "Ziemia", cost: 1, priority: 3 },
  { name: "Runo le\u015Bne", cost: 1.3, priority: 7 },
  { name: "Ska\u0142y", cost: 0, priority: 8 },
  { name: "\u015Anieg", cost: 0, priority: 9 },
  { name: "Br\xF3d", cost: 2.2, priority: 1 },
  { name: "\u015Anie\u017Cna r\xF3wnina", cost: 1.25, priority: 7 },
  { name: "L\xF3d", cost: 1.4, priority: 1 },
  { name: "Trakt", cost: 0.7, priority: 3 },
  { name: "Martwa ziemia", cost: 1.4, priority: 4 },
  { name: "Pole zgnilizny", cost: 1.7, priority: 5 }
];
function isWaterLevel(t) {
  return t === T.DEEP || t === T.SHALLOW || t === T.FORD || t === T.ICE;
}
var O = { NONE: 0, OAK: 1, PINE: 2, BUSH: 3, STONE: 4, GOLD: 5, IRON: 6, SPRUCE: 7, DEAD: 8, FISH: 9 };
var isTree = (o) => o === O.OAK || o === O.PINE || o === O.SPRUCE || o === O.DEAD;
function objectBlocks(o) {
  return o !== O.NONE && o !== O.BUSH;
}

// src/sim/rules.ts
var RES_LIST = ["food", "wood", "stone", "gold", "iron"];
var RES_NAMES = { food: "\u017Bywno\u015B\u0107", wood: "Drewno", stone: "Kamie\u0144", gold: "Z\u0142oto", iron: "\u017Belazo" };
var RES_GENITIVE = { food: "\u017Cywno\u015Bci", wood: "drewna", stone: "kamienia", gold: "z\u0142ota", iron: "\u017Celaza" };
var FACTION_LIST = ["europa", "azja", "arabia", "natura", "krasnoludy", "wikingowie"];
var FACTIONS = {
  europa: { name: "Europejczycy", adj: "europejska", bonus: "Rycerze; budynki o 25% wytrzymalsze" },
  azja: { name: "Azjaci", adj: "azjatycka", bonus: "Ninja; ch\u0142opi zbieraj\u0105 o 20% szybciej" },
  arabia: { name: "Arabowie", adj: "arabska", bonus: "Czarownicy; szkolenie o 20% szybsze" },
  natura: { name: "Kr\xF3lestwo Natury", adj: "le\u015Bna", bonus: "Drzewce; jednostki lecz\u0105 si\u0119 przy drzewach, drewno o 25% szybciej" },
  krasnoludy: { name: "Krasnoludy", adj: "krasnoludzka", bonus: "Topornicy; kamie\u0144, z\u0142oto i \u017Celazo wydobywaj\u0105 o 25% szybciej" },
  wikingowie: { name: "Wikingowie", adj: "wiki\u0144ska", bonus: "Berserkerzy i drakkary; statki o 20% szybsze, wojsko po desancie wpada w sza\u0142" }
};
var FACTION_MUL = {
  europa: { bldHp: 1.25, gather: 1, train: 1, wood: 1, mine: 1, forestHeal: false },
  azja: { bldHp: 1, gather: 1.2, train: 1, wood: 1, mine: 1, forestHeal: false },
  arabia: { bldHp: 1, gather: 1, train: 1.2, wood: 1, mine: 1, forestHeal: false },
  natura: { bldHp: 1, gather: 1, train: 1, wood: 1.25, mine: 1, forestHeal: true },
  krasnoludy: { bldHp: 1, gather: 1, train: 1, wood: 1, mine: 1.25, forestHeal: false },
  wikingowie: { bldHp: 1, gather: 1, train: 1, wood: 1, mine: 1, forestHeal: false, ship: 1.2, raid: true }
};
var FACTION_UNIQUE = { europa: "knight", azja: "ninja", arabia: "sorcerer", natura: "treant", krasnoludy: "axeman", wikingowie: "berserker" };
var UNITS = {
  peasant: { name: "Ch\u0142op", hp: 40, atk: 3, armor: 0, range: 0.95, cooldown: 1.3, speed: 2.2, sight: 5, cost: { food: 50 }, time: 10, gatherer: true, info: "Zbiera surowce i buduje" },
  swordsman: { name: "Miecznik", hp: 95, atk: 9, armor: 2, range: 0.95, cooldown: 1.25, speed: 1.9, sight: 6, cost: { food: 60, iron: 25 }, time: 14, info: "Solidna piechota" },
  crossbowman: { name: "Kusznik", hp: 55, atk: 9, armor: 0, range: 5.5, cooldown: 2, speed: 2, sight: 7, cost: { wood: 40, iron: 20 }, time: 13, ranged: true, info: "Strzela z daleka, s\u0142aby wr\u0119cz" },
  horseman: { name: "Je\u017Adziec", epoch: 1, hp: 125, atk: 8, armor: 1, range: 1, cooldown: 1, speed: 3.4, sight: 8, cost: { food: 80, gold: 30, iron: 20 }, time: 18, mounted: true, radius: 0.7, info: "Szybki, gro\u017Any dla strzelc\xF3w" },
  knight: { tech: "kolczuga", name: "Rycerz", epoch: 2, hp: 210, atk: 14, armor: 4, range: 1, cooldown: 1.15, speed: 2.9, sight: 7, cost: { food: 100, gold: 75, iron: 50 }, time: 24, mounted: true, radius: 0.7, faction: "europa", info: "Ci\u0119\u017Cka jazda Europejczyk\xF3w" },
  ninja: { name: "Ninja", epoch: 2, hp: 75, atk: 15, armor: 0, range: 0.95, cooldown: 0.8, speed: 3, sight: 8, cost: { food: 70, gold: 50 }, time: 15, faction: "azja", info: "Szybki zab\xF3jca Azjat\xF3w" },
  sorcerer: { name: "Czarownik", epoch: 2, hp: 50, atk: 13, armor: 0, range: 6, cooldown: 2.6, speed: 1.8, sight: 8, cost: { food: 50, gold: 75 }, time: 20, ranged: true, splash: 1.3, faction: "arabia", info: "Czar rani wszystkich w pobli\u017Cu celu" },
  treant: { name: "Drzewiec", epoch: 2, hp: 600, atk: 22, armor: 3, range: 1.1, cooldown: 1.7, speed: 1.55, sight: 7, cost: { food: 110, wood: 170, gold: 70 }, time: 30, faction: "natura", radius: 0.85, siege: 2.5, info: "\u017Bywe drzewo Kr\xF3lestwa Natury: wolny, pot\u0119\u017Cny, kruszy budynki" },
  axeman: { name: "Topornik", epoch: 2, hp: 165, atk: 12, armor: 3, range: 0.95, cooldown: 1.3, speed: 1.7, sight: 6, cost: { food: 70, gold: 20, iron: 45 }, time: 18, faction: "krasnoludy", radius: 0.6, siege: 1.5, info: "Kr\u0119py krasnolud z dwur\u0119cznym toporem: twardy i r\u0105bie budynki" },
  hwarrior: { name: "Wojownik", epoch: 1, hp: 420, atk: 18, armor: 4, range: 1, cooldown: 1.1, speed: 2.2, sight: 8, cost: { food: 200, gold: 150, iron: 50 }, time: 35, radius: 0.6, hero: ["okrzyk", "wir", "szarza"], info: "Bohater walcz\u0105cy w pierwszym szeregu" },
  hmage: { name: "Mag", epoch: 1, hp: 260, atk: 14, armor: 1, range: 6, cooldown: 2.2, speed: 2, sight: 9, cost: { food: 200, gold: 200 }, time: 35, ranged: true, splash: 1.2, hero: ["kula", "leczenie", "burza"], info: "Bohater w\u0142adaj\u0105cy ogniem, lodem i leczeniem" },
  hhunter: { name: "\u0141owca", epoch: 1, hp: 300, atk: 15, armor: 2, range: 7, cooldown: 1.4, speed: 2.5, sight: 10, cost: { food: 200, gold: 150, wood: 50 }, time: 35, ranged: true, hero: ["salwa", "celny", "wilki"], info: "Bohater-\u0142ucznik, przywo\u0142uje wilki" },
  woj: { name: "W\xF3j", hp: 110, atk: 10, armor: 2, range: 0.95, cooldown: 1.2, speed: 1.9, sight: 7, cost: { food: 70, wood: 20 }, time: 16, nation: true, info: "S\u0142owia\u0144ski wojownik z toporkiem i okr\u0105g\u0142\u0105 tarcz\u0105 (\u015Bwi\u0105tynia Dawnych bog\xF3w)" },
  kniaz: { name: "Knia\u017A", hp: 420, atk: 16, armor: 4, range: 1, cooldown: 1.2, speed: 1.9, sight: 8, cost: {}, time: 0, nation: true, radius: 0.6, info: "W\xF3dz s\u0142owia\u0144skiego plemienia" },
  beduin: { name: "Je\u017Adziec pustyni", hp: 105, atk: 8, armor: 1, range: 5, cooldown: 1.9, speed: 3.2, sight: 8, cost: { food: 60, gold: 40 }, time: 0, nation: true, ranged: true, mounted: true, radius: 0.65, info: "Konny \u0142ucznik z oazy, szybki i nieuchwytny" },
  szejk: { name: "Szejk", hp: 420, atk: 15, armor: 3, range: 1, cooldown: 1.2, speed: 3, sight: 8, cost: {}, time: 0, nation: true, mounted: true, radius: 0.7, info: "W\xF3dz pustynnego plemienia" },
  mnich: { name: "Mnich", hp: 70, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 1.6, sight: 6, cost: { food: 50, gold: 60 }, time: 20, nation: true, civil: true, heals: 4, info: "Leczy rannych w pobli\u017Cu (\u015Bwi\u0105tynia po chrzcie)" },
  karawana: { name: "Karawana", hp: 320, atk: 0, armor: 2, range: 1, cooldown: 2, speed: 1.35, sight: 5, cost: {}, time: 0, nation: true, civil: true, radius: 0.75, info: "W\xF3z kupiecki z bursztynem, sol\u0105 i srebrem" },
  smok: { name: "Smok", hp: 3e3, atk: 38, armor: 4, range: 3.5, cooldown: 2.4, speed: 2.2, sight: 9, cost: {}, time: 0, beast: true, ranged: true, splash: 1.6, radius: 1.3, siege: 2, flier: true, boss: true, info: "Legendarny smok: zieje ogniem i pali osady" },
  king: { name: "Kr\xF3l", hp: 400, atk: 16, armor: 4, range: 1, cooldown: 1.2, speed: 2, sight: 9, cost: {}, time: 0, info: "Gdy zginie przy kr\xF3lob\xF3jstwie, przegrywasz" },
  skeleton: { name: "Szkielet", hp: 45, atk: 6, armor: 0, range: 0.95, cooldown: 1.2, speed: 2.1, sight: 7, cost: {}, time: 0, horde: true },
  skwarrior: { name: "Ko\u015Bciany wojownik", hp: 115, atk: 11, armor: 2, range: 0.95, cooldown: 1.2, speed: 1.8, sight: 7, cost: {}, time: 0, horde: true },
  skrogue: { name: "Ko\u015Bciany kusznik", hp: 50, atk: 7, armor: 0, range: 5, cooldown: 2.1, speed: 2, sight: 7, cost: {}, time: 0, ranged: true, horde: true },
  skmage: { name: "Nekromanta", hp: 70, atk: 11, armor: 0, range: 6, cooldown: 2.8, speed: 1.7, sight: 8, cost: {}, time: 0, ranged: true, splash: 1.2, horde: true },
  skgiant: { name: "Ko\u015Bciany olbrzym", hp: 900, atk: 30, armor: 5, range: 1.3, cooldown: 1.6, speed: 1.5, sight: 8, cost: {}, time: 0, horde: true, radius: 0.9, siege: 1.5 },
  cow: { name: "Krowa", hp: 70, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 0.8, sight: 3, cost: { food: 60 }, time: 25, radius: 0.7, animal: { grow: 90, meat: 200, trickle: ["food", 4] }, info: "Doros\u0142a daje mleko (+1 \u017Cywno\u015Bci co 4 s); ch\u0142op mo\u017Ce j\u0105 ubi\u0107 (200 \u017Cywno\u015Bci)" },
  pig: { name: "\u015Awinia", hp: 50, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 0.9, sight: 3, cost: { food: 40 }, time: 20, radius: 0.6, animal: { grow: 60, meat: 150 }, info: "Szybko ro\u015Bnie; ch\u0142op mo\u017Ce j\u0105 ubi\u0107 (150 \u017Cywno\u015Bci)" },
  sheep: { name: "Owca", hp: 50, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 0.8, sight: 3, cost: { food: 50 }, time: 25, radius: 0.6, animal: { grow: 70, meat: 100, trickle: ["gold", 8] }, info: "Doros\u0142a daje we\u0142n\u0119 na sprzeda\u017C (+1 z\u0142ota co 8 s); ub\xF3j: 100 \u017Cywno\u015Bci" },
  wolf: { name: "Wilk", hp: 90, atk: 9, armor: 0, range: 0.95, cooldown: 0.9, speed: 3, sight: 6, cost: {}, time: 0, beast: true, radius: 0.6 },
  bear: { name: "Nied\u017Awied\u017A", hp: 280, atk: 18, armor: 2, range: 1, cooldown: 1.3, speed: 2.2, sight: 6, cost: {}, time: 0, beast: true, radius: 0.8 },
  golem: { name: "Golem kamienny", hp: 1200, atk: 34, armor: 6, range: 1.2, cooldown: 1.8, speed: 1.3, sight: 6, cost: {}, time: 0, beast: true, radius: 0.95, siege: 2, info: "Stra\u017Cnik ska\u0142 i g\xF3r: twardy jak granit, rozbija mury" },
  snowwolf: { name: "Wilk \u015Bnie\u017Cny", hp: 140, atk: 13, armor: 1, range: 0.95, cooldown: 0.9, speed: 3.1, sight: 7, cost: {}, time: 0, beast: true, radius: 0.62, info: "Poluje watah\u0105 na mro\u017Anej p\xF3\u0142nocy; noc\u0105 schodzi na po\u0142udnie" },
  renifer: { name: "Renifer", hp: 80, atk: 0, armor: 0, range: 0, cooldown: 1, speed: 1.3, sight: 5, cost: {}, time: 0, radius: 0.65, animal: { grow: 0, meat: 260 }, info: "Dzikie stado z p\xF3\u0142nocy: ch\u0142opi mog\u0105 na nie polowa\u0107 (260 \u017Cywno\u015Bci)" },
  golembl: { name: "Golem b\u0142otny", hp: 950, atk: 24, armor: 3, range: 1.2, cooldown: 1.7, speed: 1.2, sight: 6, cost: {}, time: 0, beast: true, radius: 0.95, slowHit: 3, regen: 6, info: "Wy\u0142azi z bagnistych brzeg\xF3w: jego cios oblepia b\u0142otem i spowalnia, przy wodzie si\u0119 zrasta" },
  lisciec: { name: "Li\u015Bciec", hp: 2200, atk: 40, armor: 4, range: 1.4, cooldown: 2, speed: 1.15, sight: 7, cost: {}, time: 0, beast: true, radius: 1.1, splash: 1.1, siege: 2, regen: 5, info: "Ogromny ent, pan puszczy: w lesie si\u0119 leczy, a m\u015Bci si\u0119 na tych, kt\xF3rzy wycinaj\u0105 jego drzewa" },
  grambuar: { name: "Grambuar", hp: 3200, atk: 52, armor: 5, range: 1.4, cooldown: 1.9, speed: 1.7, sight: 9, cost: {}, time: 0, beast: true, radius: 1.1, splash: 1.3, siege: 3, boss: true, info: "Ogromny maruder: w\u0142\xF3czy si\u0119 po krainie, \u0142upi spichlerze i karawany, a \u0142up nosi przy sobie" },
  czarodziej: { name: "Czarodziej", epoch: 1, hp: 65, atk: 7, armor: 0, range: 6, cooldown: 2.2, speed: 1.8, sight: 8, cost: { food: 70, gold: 155 }, time: 28, ranged: true, caster: true, info: "Ucze\u0144 wie\u017Cy mag\xF3w: s\u0142aby w walce, ale sam rzuca czary zbadane w wie\u017Cy (kula ognia, burza lodowa, leczenie, petryfikacja), gdy tylko jest okazja" },
  eenhedver: { name: "Eenhedver", hp: 7e3, atk: 58, armor: 6, range: 4, cooldown: 2.6, speed: 2.6, sight: 10, cost: {}, time: 0, beast: true, ranged: true, splash: 2.2, radius: 1.5, siege: 3, flier: true, boss: true, regen: 12, info: "Czarny Smok z mro\u017Anej p\xF3\u0142nocy: \u015Bpi na skarbie w swojej jamie i co jaki\u015B czas wylatuje pali\u0107 osady" },
  // ---------- wersja 0.22: nowe jednostki ----------
  spearman: { name: "W\u0142\xF3cznik", hp: 82, atk: 6, armor: 1, range: 1.2, cooldown: 1.2, speed: 1.9, sight: 6, cost: { food: 45, wood: 20 }, time: 12, vsMounted: 2.5, info: "Tani; d\u0142uga w\u0142\xF3cznia: dwa i p\xF3\u0142 raza mocniej w je\u017Ad\u017Ac\xF3w" },
  archer: { name: "\u0141ucznik", hp: 45, atk: 7, armor: 0, range: 6.5, cooldown: 1.5, speed: 2.1, sight: 8, cost: { food: 30, wood: 30 }, time: 11, ranged: true, proj: 2, info: "Strzela dalej i szybciej ni\u017C kusznik, ale s\u0142abiej; nie potrzebuje \u017Celaza" },
  horsearcher: { tech: "sztuka_jazdy", name: "Konny \u0142ucznik", epoch: 1, hp: 105, atk: 8, armor: 1, range: 6, cooldown: 1.7, speed: 3.3, sight: 8, cost: { food: 60, wood: 35, gold: 45 }, time: 18, ranged: true, mounted: true, radius: 0.65, proj: 2, info: "Szybki strzelec w siodle: n\u0119ka i ucieka" },
  kaplan: { name: "Kap\u0142an", epoch: 1, hp: 60, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 1.8, sight: 7, cost: { food: 40, gold: 80 }, time: 20, civil: true, heals: 5, info: "Leczy rannych w pobli\u017Cu; nie walczy" },
  taran: { name: "Taran", epoch: 2, hp: 650, atk: 30, armor: 6, range: 0.95, cooldown: 2.4, speed: 1.3, sight: 5, cost: { wood: 220, iron: 60 }, time: 30, siege: 4, siegeOnly: true, radius: 0.8, info: "Kruszy bramy, mury i budynki; nie atakuje ludzi, odporny na strza\u0142y" },
  katapulta: { tech: "inzynieria", name: "Katapulta", epoch: 3, hp: 260, atk: 30, armor: 2, range: 9, cooldown: 4.5, speed: 1.1, sight: 9, cost: { wood: 300, gold: 120, iron: 80 }, time: 36, ranged: true, splash: 1.4, siege: 3, radius: 0.8, proj: 3, minRange: 3, info: "Miota g\u0142azy z daleka: burzy budynki i rani skupiska wojska" },
  pielgrzym: { name: "Pielgrzym", hp: 45, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 1.7, sight: 5, cost: {}, time: 0, nation: true, civil: true, info: "W\u0119druje do \u015Bwi\u0105tyni z darami; bezbronny" },
  // ---------- wersja 0.26: Nawia ----------
  waz: { name: "W\u0105\u017C b\u0142otny", hp: 85, atk: 10, armor: 1, range: 1.15, cooldown: 1.4, speed: 2.4, sight: 6, cost: {}, time: 0, horde: true, slowHit: 1.5, radius: 0.55, info: "Czai si\u0119 w polach zgnilizny Nawii: jadowite uk\u0105szenie spowalnia, w mazi szybko si\u0119 leczy" },
  licz: { name: "Licz, w\u0142adca Nawii", hp: 2200, atk: 28, armor: 4, range: 6, cooldown: 2.4, speed: 1.6, sight: 9, cost: {}, time: 0, horde: true, ranged: true, splash: 1.6, boss: true, regen: 6, radius: 0.7, info: "Nieumar\u0142y czarnoksi\u0119\u017Cnik z nekropolii: ciska zaraz\u0105 i podnosi poleg\u0142ych jako szkielety" },
  // ---------- wersja 0.27: flota ----------
  lodz: { name: "\u0141\xF3d\u017A rybacka", hp: 110, atk: 0, armor: 0, range: 1, cooldown: 2, speed: 2.4, sight: 7, cost: { wood: 60 }, time: 15, ship: true, fisher: true, civil: true, carry: 25, radius: 0.8, info: "\u0141owi ryby z \u0142awic (niewyczerpana \u017Cywno\u015B\u0107 blisko brzegu) i oddaje je w przystani" },
  kog: { name: "Koga", hp: 450, atk: 0, armor: 2, range: 1, cooldown: 2, speed: 2.3, sight: 7, cost: { wood: 140, gold: 30 }, time: 22, ship: true, civil: true, capacity: 10, radius: 1, info: "Transportowiec: zabiera 10 jednostek i wysadza je na innym brzegu" },
  galera: { name: "Galera", epoch: 1, hp: 520, atk: 13, armor: 3, range: 6.5, cooldown: 1.8, speed: 2.7, sight: 9, cost: { wood: 160, gold: 60 }, time: 26, ship: true, ranged: true, proj: 2, radius: 1, info: "Okr\u0119t wojenny z \u0142ucznikami: walczy z innymi statkami i ostrzeliwuje brzeg" },
  okret: { name: "Okr\u0119t z katapult\u0105", epoch: 2, hp: 620, atk: 34, armor: 3, range: 10, cooldown: 4.6, speed: 2, sight: 10, cost: { wood: 260, gold: 120, iron: 60 }, time: 34, ship: true, ranged: true, splash: 1.4, siege: 2.5, proj: 3, minRange: 3, radius: 1.1, info: "Ci\u0119\u017Cki okr\u0119t: z daleka burzy budowle na brzegu i rani skupiska wojska" },
  // ---------- wersja 0.29: morale ----------
  chorazy: { name: "Chor\u0105\u017Cy", epoch: 1, hp: 95, atk: 0, armor: 2, range: 1, cooldown: 2, speed: 2, sight: 8, cost: { food: 60, gold: 50 }, time: 18, civil: true, banner: true, info: "Niesie chor\u0105giew: wojsko w promieniu 7 kafelk\xF3w traci morale o po\u0142ow\u0119 wolniej, szybciej si\u0119 zbiera i bije o 5% mocniej; sam nie walczy" },
  // ---------- wersja 0.36: Wikingowie ----------
  berserker: { name: "Berserker", epoch: 2, hp: 140, atk: 12, armor: 1, range: 0.95, cooldown: 1, speed: 2.1, sight: 6, cost: { food: 70, gold: 30, iron: 30 }, time: 18, faction: "wikingowie", radius: 0.6, info: "Wojownik w nied\u017Awiedziej sk\xF3rze: im bardziej ranny, tym mocniej bije (do +50%), nie zna strachu" },
  drakkar: { name: "Drakkar", hp: 320, atk: 5, armor: 1, range: 5, cooldown: 2, speed: 3, sight: 8, cost: { wood: 130, gold: 20 }, time: 20, ship: true, capacity: 8, faction: "wikingowie", radius: 1, info: "D\u0142uga \u0142\xF3d\u017A wiking\xF3w: zabiera 8 jednostek, szybka, za\u0142oga miota toporki; wojsko po desancie wpada w sza\u0142" }
};
var UNIT_TYPE_LIST = Object.keys(UNITS);
var BUILDINGS = {
  house: { name: "Dom", size: 2, hp: 350, armor: 1, cost: { wood: 60 }, buildTime: 18, pop: 10, info: "+10 do limitu ludno\u015Bci" },
  storehouse: { name: "Magazyn", size: 2, hp: 500, armor: 1, cost: { wood: 80 }, buildTime: 20, pop: 0, dropoff: true, research: ["narzedzia", "taczki", "pila", "pila2", "g_kamien", "g_zloto", "g_zelazo", "kolowrot"], info: "Ch\u0142opi oddaj\u0105 tu surowce; badania: narz\u0119dzia, taczki, pi\u0142y, g\xF3rnictwo" },
  farm: { name: "Farma", size: 3, hp: 200, armor: 0, cost: { wood: 60 }, buildTime: 14, pop: 0, walkable: true, research: ["plodozmian", "nawadnianie"], info: "Niewyczerpana \u017Cywno\u015B\u0107 dla jednego ch\u0142opa; badania: p\u0142odozmian, nawadnianie" },
  barracks: { name: "Koszary", size: 3, hp: 1e3, armor: 2, cost: { wood: 150, stone: 50 }, buildTime: 35, pop: 0, trains: ["swordsman", "spearman", "archer", "crossbowman", "ninja", "sorcerer", "treant", "axeman", "berserker", "chorazy"], research: ["musztra", "gwardia", "f_cienie", "f_alchemia", "f_korzenie", "f_kowadlo", "f_odyn"], info: "Szkoli piechot\u0119 i kusznik\xF3w" },
  stable: { epoch: 1, name: "Stajnia", size: 3, hp: 900, armor: 2, cost: { wood: 175, stone: 60 }, buildTime: 40, pop: 0, trains: ["horseman", "horsearcher", "knight"], research: ["podkowy", "sztuka_jazdy", "hodowla_koni", "ciezkajazda", "f_kopia"], info: "Szkoli jazd\u0119" },
  forge: { epoch: 1, name: "Ku\u017Ania", size: 2, hp: 700, armor: 2, cost: { wood: 120, stone: 80 }, buildTime: 30, pop: 0, research: ["ostrza1", "ostrza2", "pancerz1", "kolczuga", "pancerz2", "belty", "plonace"], info: "Badania: lepsza bro\u0144 i zbroje, p\u0142on\u0105ce strza\u0142y" },
  pen: { name: "Zagroda", size: 3, hp: 400, armor: 1, cost: { wood: 100 }, buildTime: 20, pop: 0, walkable: true, trains: ["cow", "pig", "sheep"], research: ["hodowla"], info: "Hodowla kr\xF3w, \u015Bwi\u0144 i owiec (do 6 zwierz\u0105t); PPM ch\u0142opami na doros\u0142e zwierz\u0119: ub\xF3j" },
  townhall: { epoch: 2, name: "Zamek", size: 3, hp: 1800, armor: 3, cost: { wood: 300, stone: 250 }, buildTime: 60, pop: 20, dropoff: true, trains: ["peasant", "hwarrior", "hmage", "hhunter"], research: ["epoka1", "epoka2", "epoka3", "epoka4", "feudalizm", "architektura", "murarstwo", "medycyna", "d_rycerska", "d_piechota", "d_strzelcy", "d_gospodarna", "d_obronna", "d_wojenna", "f_cechy", "f_tarasy", "f_karawany", "f_zywica", "f_sztolnie", "f_kadluby"], info: "Szkoli ch\u0142op\xF3w i bohater\xF3w, przyjmuje surowce, +20 ludno\u015Bci; tu przechodzi si\u0119 do kolejnej epoki" },
  dwor: { name: "Dw\xF3r kniazia", size: 3, hp: 900, armor: 2, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Siedziba kniazia: zburzysz j\u0105, a plemi\u0119 z\u0142o\u017Cy ho\u0142d" },
  gontyna: { name: "Gontyna", size: 2, hp: 500, armor: 1, cost: {}, buildTime: 1, pop: 0, nation: true, info: "\u015Awi\u0105tynia z pos\u0105giem czterolicego boga" },
  chata: { name: "Chata", size: 2, hp: 300, armor: 0, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Kryta strzech\u0105 chata z bali" },
  namiot: { name: "Namiot", size: 2, hp: 220, armor: 0, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Namiot z wielb\u0142\u0105dziej we\u0142ny" },
  namiot_szejka: { name: "Namiot szejka", size: 3, hp: 800, armor: 1, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Siedziba szejka: zburzysz j\u0105, a plemi\u0119 z\u0142o\u017Cy ho\u0142d" },
  studnia: { name: "Studnia w oazie", size: 2, hp: 400, armor: 2, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Serce oazy" },
  klasztor: { name: "Klasztor", size: 3, hp: 1e3, armor: 3, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Mnisi lecz\u0105 tu rannych i spisuj\u0105 dzieje krainy" },
  market: { epoch: 1, name: "Targ", size: 3, hp: 700, armor: 1, cost: { wood: 150, gold: 50 }, buildTime: 35, pop: 0, info: "Kupno i sprzeda\u017C surowc\xF3w za z\u0142oto (ceny rosn\u0105 z popytem) oraz przedmioty dla bohatera" },
  wall: { name: "Mur", size: 1, hp: 500, armor: 6, cost: { stone: 5 }, buildTime: 3, pop: 0, wall: true, info: "Przeci\u0105gnij, \u017Ceby postawi\u0107 lini\u0119 muru" },
  wieza: { epoch: 1, name: "Wie\u017Ca mag\xF3w", size: 2, hp: 800, armor: 3, cost: { wood: 100, stone: 200, gold: 100 }, buildTime: 40, pop: 0, trains: ["czarodziej"], research: ["cz_ogien", "cz_lod", "cz_leczenie", "cz_kamien", "runy"], info: "Szkoli czarodziej\xF3w i bada ich czary; zaklina bro\u0144 oddzia\u0142\xF3w runami; sprzedaje mikstury i zwoje bohaterom" },
  swiatynia: { epoch: 1, name: "\u015Awi\u0105tynia", size: 2, hp: 700, armor: 2, cost: { wood: 120, stone: 120, gold: 60 }, buildTime: 35, pop: 0, trains: ["kaplan", "woj", "mnich"], research: ["kacina", "druzyna", "bialykon", "dziesiecina", "relikwie", "skryptorium"], info: "Leczy pobliskie jednostki; modlitwy to czyny Wiary; tu wybierasz wiar\u0119 i szkolisz jej wojownik\xF3w" },
  gate: { epoch: 1, name: "Brama", size: 1, hp: 800, armor: 6, cost: { stone: 25, wood: 15 }, buildTime: 10, pop: 0, gate: true, info: "Przepuszcza tylko twoje i sojusznicze wojska; mo\u017Cna j\u0105 postawi\u0107 na murze" },
  warsztat: { epoch: 2, short: "Warsztat", name: "Warsztat obl\u0119\u017Cniczy", size: 3, hp: 900, armor: 2, cost: { wood: 250, stone: 80, iron: 40 }, buildTime: 40, pop: 0, trains: ["taran", "katapulta"], research: ["inzynieria", "okute_tarany"], info: "Buduje tarany (epoka Ksi\u0119stwo) i katapulty (epoka Kr\xF3lestwo)" },
  nekropolia: { name: "Nekropolia", size: 4, hp: 4500, armor: 5, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Serce Nawii: p\xF3ki stoi, umarli wstaj\u0105, a pochody szkielet\xF3w wychodz\u0105 na osady. Zburz j\u0105, a kraina zostanie oczyszczona" },
  krypta: { name: "Krypta", size: 2, hp: 1100, armor: 4, cost: {}, buildTime: 1, pop: 0, nation: true, info: "Grobowiec, z kt\xF3rego co jaki\u015B czas wychodz\u0105 szkielety. Zburzona daje \u0142up" },
  przystan: { name: "Przysta\u0144", size: 3, hp: 900, armor: 2, cost: { wood: 150 }, buildTime: 30, pop: 0, dropoff: true, trains: ["lodz", "kog", "drakkar", "galera", "okret"], research: ["sieci", "desant"], info: "Stawiana na brzegu: buduje \u0142odzie rybackie, kogi (Wikingowie tak\u017Ce drakkary) i okr\u0119ty; tu \u0142odzie oddaj\u0105 ryby" },
  // ---------- wersja 0.28: umocnienia ----------
  baszta: { name: "Baszta", size: 2, hp: 1e3, armor: 6, cost: { wood: 80, stone: 160 }, buildTime: 35, pop: 0, fort: { atk: 11, range: 7.5, cd: 1.8, shots: 1 }, crew: 4, research: ["machikuly", "strzelnice"], info: "Kamienna wie\u017Ca strzelnicza: sama ostrzeliwuje wrog\xF3w; za\u0142oga (do 4) dok\u0142ada strza\u0142y i jest bezpieczna w \u015Brodku" },
  warownia: { epoch: 1, name: "Warownia", size: 3, hp: 2400, armor: 7, cost: { wood: 160, stone: 380, gold: 60 }, buildTime: 55, pop: 5, fort: { atk: 11, range: 8.5, cd: 2, shots: 2 }, crew: 8, research: ["machikuly", "strzelnice"], info: "Umocniony gr\xF3d z blankami: dwie strza\u0142y na salw\u0119, za\u0142oga do 8, +5 ludno\u015Bci" },
  forteca: { epoch: 2, name: "Forteca", size: 4, hp: 4500, armor: 8, cost: { wood: 260, stone: 650, gold: 160, iron: 60 }, buildTime: 80, pop: 10, fort: { atk: 12, range: 9.5, cd: 2, shots: 3, stone: true }, crew: 12, trains: ["swordsman", "spearman", "archer", "crossbowman", "knight"], research: ["machikuly", "strzelnice"], info: "Twierdza z basztami naro\u017Cnymi: trzy strza\u0142y na salw\u0119 i co trzecia salwa g\u0142az z katapulty; za\u0142oga do 12; szkoli wojsko; +10 ludno\u015Bci" },
  akademia: { epoch: 2, short: "Akademia", name: "Akademia wojenna", size: 3, hp: 1400, armor: 3, cost: { wood: 150, stone: 150, gold: 50 }, buildTime: 50, pop: 0, research: ["nauka", "hart_ciala", "bohaterstwo"], info: "Do\u015Bwiadczenie wojska: szybsze awanse, zdrowie i atak za stopnie (jak Gildia Wojownik\xF3w w Tzarze)" }
};
var BUILDING_LIST = Object.keys(BUILDINGS);
var PEN_CAPACITY = 6;
var BASE_MODS = {
  meleeAtk: 0,
  rangedAtk: 0,
  range: 0,
  armor: 0,
  swordHp: 1,
  swordAtk: 0,
  cavHp: 1,
  cavSpeed: 1,
  speed: 1,
  gather: 1,
  carry: 0,
  wallHp: 1,
  heal: 0,
  animalGrow: 1,
  animalYield: 1,
  work: 1,
  atkMul: 1,
  atkAdd: 0,
  meleeAdd: 0,
  fortHp: 1,
  shod: 0,
  cavAtk: 0,
  cavArmor: 0,
  infArmor: 0,
  milHp: 1,
  wojHp: 1,
  wojAtk: 0,
  templeHeal: 1,
  uniqHp: 1,
  uniqAtk: 0,
  uniqArmor: 0,
  uniqSpeed: 1,
  foodGather: 1,
  mineGather: 1,
  forestHeal: 0,
  shipHp: 1,
  shipSpeed: 1,
  build: 1,
  fortAtk: 0,
  wojRegen: 0,
  woodGather: 1,
  farmYield: 1,
  stoneGather: 1,
  goldGather: 1,
  ironGather: 1,
  peasantCost: 1,
  cavCost: 1,
  drill: 1,
  siegeAtk: 1,
  ramHp: 1,
  fishGather: 1,
  shipCap: 0,
  fortShots: 0,
  xpMul: 1,
  rankHp: 0,
  rankAtk: 0,
  wedge: 0,
  shieldwall: 0,
  volley: 0,
  research: 1,
  pop: 0,
  trade: 0,
  income: {}
};
var TECHS = {
  ostrza1: { short: "Ostrza I", epoch: 1, name: "Hartowane ostrza", info: "+2 do ataku wr\u0119cz", cost: { iron: 100, gold: 50 }, time: 40, apply: (m) => {
    m.meleeAtk += 2;
  } },
  ostrza2: { short: "Ostrza II", epoch: 3, name: "Stal damasce\u0144ska", info: "kolejne +2 do ataku wr\u0119cz", cost: { iron: 200, gold: 150 }, time: 60, req: "ostrza1", apply: (m) => {
    m.meleeAtk += 2;
  } },
  pancerz1: { epoch: 1, short: "\u0141uska", name: "Zbroja \u0142uskowa", info: "+1 pancerza dla wojska", cost: { iron: 120, gold: 60 }, time: 45, apply: (m) => {
    m.armor += 1;
  } },
  kolczuga: { epoch: 2, name: "Kolczugi", info: "kolejne +1 pancerza dla wojska; pozwala szkoli\u0107 rycerzy", cost: { iron: 180, gold: 100 }, time: 50, req: "pancerz1", apply: (m) => {
    m.armor += 1;
  } },
  pancerz2: { epoch: 3, short: "P\u0142yty", name: "Zbroje p\u0142ytowe", info: "kolejne +1 pancerza dla wojska", cost: { iron: 250, gold: 150 }, time: 60, req: "kolczuga", apply: (m) => {
    m.armor += 1;
  } },
  belty: { short: "Be\u0142ty", epoch: 1, name: "Stalowe be\u0142ty", info: "+2 do ataku z dystansu, +0,5 zasi\u0119gu", cost: { iron: 120, wood: 80 }, time: 45, apply: (m) => {
    m.rangedAtk += 2;
    m.range += 0.5;
  } },
  podkowy: { epoch: 1, name: "Podkowy", info: "jazda o 10% szybsza i nie zwalnia w \u015Bniegu ani w b\u0142ocie", cost: { iron: 60, gold: 40 }, time: 35, apply: (m) => {
    m.cavSpeed *= 1.1;
    m.shod = 1;
  } },
  ciezkajazda: { epoch: 3, name: "Ci\u0119\u017Cka jazda", info: "jazda ma o 25% wi\u0119cej zdrowia", cost: { food: 150, gold: 150 }, time: 60, apply: (m) => {
    m.cavHp *= 1.25;
  } },
  gwardia: { epoch: 2, name: "Gwardia", info: "miecznicy: +25% zdrowia i +2 ataku", cost: { food: 200, gold: 150 }, time: 55, apply: (m) => {
    m.swordHp *= 1.25;
    m.swordAtk += 2;
  } },
  narzedzia: { short: "Narz\u0119dzia", name: "Lepsze narz\u0119dzia", info: "zbieranie surowc\xF3w o 20% szybsze", cost: { wood: 150, iron: 50 }, time: 40, apply: (m) => {
    m.gather *= 1.2;
  } },
  taczki: { epoch: 1, name: "Taczki", info: "ch\u0142op niesie 15 zamiast 10", cost: { wood: 200, gold: 50 }, time: 45, apply: (m) => {
    m.carry += 5;
  } },
  murarstwo: { epoch: 2, req: "architektura", name: "Murarstwo", info: "mury i bramy o 50% wytrzymalsze, baszty, warownie i fortece o 25%", cost: { stone: 200, gold: 100 }, time: 50, apply: (m) => {
    m.wallHp *= 1.5;
    m.fortHp *= 1.25;
  } },
  medycyna: { epoch: 2, name: "Medycyna", info: "ranni powoli wracaj\u0105 do zdrowia poza walk\u0105", cost: { gold: 200, food: 100 }, time: 60, apply: (m) => {
    m.heal += 0.5;
  } },
  cz_ogien: { short: "Kula ognia", epoch: 1, name: "Czar: Kula ognia", info: "czarodzieje rzucaj\u0105 kul\u0119 ognia w skupiska wrog\xF3w", cost: { gold: 150, wood: 50 }, time: 40, apply: () => {
  } },
  cz_leczenie: { short: "Leczenie", epoch: 1, name: "Czar: Leczenie", info: "czarodzieje lecz\u0105 rannych sojusznik\xF3w", cost: { gold: 150, food: 100 }, time: 40, apply: () => {
  } },
  cz_lod: { short: "Burza lodowa", epoch: 2, name: "Czar: Burza lodowa", info: "czarodzieje rani\u0105 i spowalniaj\u0105 skupiska wrog\xF3w", cost: { gold: 220, stone: 80 }, time: 55, apply: () => {
  } },
  cz_kamien: { short: "Petryfikacja", epoch: 3, name: "Czar: Petryfikacja", info: "czarodzieje zamieniaj\u0105 w kamie\u0144 najsilniejszego wroga w pobli\u017Cu (8 s)", cost: { gold: 300, stone: 150 }, time: 70, req: "cz_ogien", apply: () => {
  } },
  runy: { epoch: 2, name: "Runy", info: "wie\u017Ca zaklina bro\u0144 \u017Co\u0142nierzy stoj\u0105cych obok: runa ognia, lodu albo krwi", cost: { gold: 250, iron: 100 }, time: 60, apply: () => {
  } },
  hodowla: { short: "Hodowla", name: "Selekcja hodowlana", info: "zwierz\u0119ta rosn\u0105 dwa razy szybciej i daj\u0105 o 25% wi\u0119cej", cost: { food: 100, gold: 100 }, time: 40, apply: (m) => {
    m.animalGrow *= 2;
    m.animalYield *= 1.25;
  } },
  epoka1: { era: 1, short: "Gr\xF3d", name: "Epoka: Gr\xF3d", info: "stajnia, ku\u017Ania, targ, \u015Bwi\u0105tynia, brama i bohaterowie; +2 punkty \u015Bcie\u017Cek", cost: { food: 400, wood: 250 }, time: 60, apply: () => {
  } },
  epoka2: { era: 2, short: "Ksi\u0119stwo", name: "Epoka: Ksi\u0119stwo", info: "jednostka wyj\u0105tkowa frakcji, drugi zamek, gwardia, medycyna, murarstwo; +2 punkty \u015Bcie\u017Cek", cost: { food: 1e3, gold: 400, stone: 300 }, time: 100, apply: () => {
  } },
  epoka3: { era: 3, short: "Kr\xF3lestwo", name: "Epoka: Kr\xF3lestwo", info: "stal damasce\u0144ska, zbroje p\u0142ytowe, ci\u0119\u017Cka jazda; +2 punkty \u015Bcie\u017Cek", cost: { food: 1500, gold: 800, stone: 400, iron: 300 }, time: 150, apply: () => {
  } },
  plonace: { epoch: 1, short: "Ogie\u0144", name: "P\u0142on\u0105ce strza\u0142y", info: "strzelcy i galery podpalaj\u0105 budynki (drewniane \u0142atwo, kamienne rzadko); po\u017Car ro\u015Bnie, przerzuca si\u0119 na s\u0105siednie budynki i ga\u015Bnie, gdy ch\u0142opi go zdusz\u0105", cost: { wood: 100, gold: 60 }, time: 40, apply: () => {
  } },
  // 0.52: badania świątyni (tylko dla wybranej wiary)
  kacina: { epoch: 1, faith: "dawni", short: "K\u0105cina", name: "K\u0105cina \u015Awi\u0119towita", info: "\u015Bwi\u0105tynie i kap\u0142ani lecz\u0105 o 50% mocniej, a woje lecz\u0105 si\u0119 nawet w walce (+1 zdrowia na sekund\u0119)", cost: { wood: 150, gold: 100 }, time: 45, apply: (m) => {
    m.templeHeal *= 1.5;
    m.wojRegen += 1;
  } },
  druzyna: { epoch: 2, faith: "dawni", short: "Dru\u017Cyna", name: "Dru\u017Cyna Peruna", info: "woje: +25% zdrowia i +2 ataku", cost: { food: 200, gold: 150 }, time: 55, apply: (m) => {
    m.wojHp *= 1.25;
    m.wojAtk += 2;
  } },
  bialykon: { epoch: 2, faith: "dawni", short: "Bia\u0142y ko\u0144", name: "Wr\xF3\u017Cba z bia\u0142ego konia", info: "jazda: +1 ataku i +1 pancerza", cost: { food: 150, gold: 150 }, time: 50, apply: (m) => {
    m.cavAtk += 1;
    m.cavArmor += 1;
  } },
  dziesiecina: { epoch: 1, faith: "chrzest", name: "Dziesi\u0119cina", info: "dziesi\u0119cina ro\u015Bnie: kolejne +6 z\u0142ota na minut\u0119", cost: { food: 150, gold: 50 }, time: 45, apply: (m) => {
    m.income.gold = (m.income.gold ?? 0) + 0.1;
  } },
  relikwie: { epoch: 2, faith: "chrzest", name: "Relikwie", info: "relikwie niesione przed wojskiem: \u017Co\u0142nierze i okr\u0119ty wojenne maj\u0105 o 10% wi\u0119cej zdrowia", cost: { gold: 300, stone: 150 }, time: 60, apply: (m) => {
    m.milHp *= 1.1;
  } },
  skryptorium: { epoch: 2, faith: "chrzest", name: "Skryptorium", info: "badania o 20% szybsze", cost: { wood: 150, gold: 200 }, time: 55, apply: (m) => {
    m.research *= 1.2;
  } },
  // 0.52: doktryny w zamku (jedna z trzech w Księstwie i jedna z trzech w Królestwie)
  d_rycerska: { epoch: 2, group: "dok2", short: "Rycerska", name: "Doktryna rycerska", info: "jazda: +1 ataku i +10% zdrowia; jazda w klinie uderza z +35% zamiast +20% i nie dostaje dodatkowych obra\u017Ce\u0144", cost: { food: 250, gold: 200 }, time: 60, apply: (m) => {
    m.cavAtk += 1;
    m.cavHp *= 1.1;
    m.wedge = 1;
  } },
  d_piechota: { epoch: 2, group: "dok2", short: "Piesza", name: "Doktryna piesza", info: "mur tarcz: piechota walcz\u0105ca wr\u0119cz w szyku zwartym albo czworoboku ma +1 pancerza, szyk zwarty nie zwalnia marszu, a czworobok zwalnia o 20% zamiast 40%", cost: { food: 250, iron: 150 }, time: 60, apply: (m) => {
    m.shieldwall = 1;
  } },
  d_strzelcy: { epoch: 2, group: "dok2", short: "Strzelecka", name: "Doktryna strzelecka", info: "strzelcy: +1 ataku i +0,5 zasi\u0119gu; rozkaz \u201ESalwa\u201D: zaznaczeni strzelcy strzelaj\u0105 od razu i przez 6 s maj\u0105 +30% ataku (co 45 s)", cost: { wood: 250, gold: 150 }, time: 60, apply: (m) => {
    m.rangedAtk += 1;
    m.range += 0.5;
    m.volley = 1;
  } },
  d_gospodarna: { epoch: 3, group: "dok3", short: "Gospodarna", name: "Korona gospodarna", info: "zbieranie o 15% szybsze i +15 ludno\u015Bci", cost: { food: 300, gold: 300 }, time: 70, apply: (m) => {
    m.gather *= 1.15;
    m.pop += 15;
  } },
  d_obronna: { epoch: 3, group: "dok3", short: "Obronna", name: "Korona obronna", info: "mury, bramy, baszty, warownie i fortece o 25% wytrzymalsze, a baszty, warownie i fortece strzelaj\u0105 mocniej (+3 ataku)", cost: { stone: 300, gold: 300 }, time: 70, apply: (m) => {
    m.wallHp *= 1.25;
    m.fortHp *= 1.25;
    m.fortAtk += 3;
  } },
  d_wojenna: { epoch: 3, group: "dok3", short: "Wojenna", name: "Korona wojenna", info: "ca\u0142e wojsko: +1 ataku", cost: { iron: 300, gold: 300 }, time: 70, apply: (m) => {
    m.atkAdd += 1;
  } },
  // 0.53: badania frakcji (jednostka wyjątkowa i gospodarka)
  f_kopia: { epoch: 2, faction: "europa", short: "Kopia", name: "Kopia kruszona", info: "rycerze: +3 ataku i +1 pancerza", cost: { food: 200, gold: 200 }, time: 60, apply: (m) => {
    m.uniqAtk += 3;
    m.uniqArmor += 1;
  } },
  f_cechy: { epoch: 1, faction: "europa", short: "Cechy", name: "Cechy rzemie\u015Blnicze", info: "budowa i naprawa o 30% szybsze", cost: { wood: 150, gold: 100 }, time: 45, apply: (m) => {
    m.build *= 1.3;
  } },
  f_cienie: { epoch: 2, faction: "azja", short: "Szko\u0142a cieni", name: "Szko\u0142a cieni", info: "ninja: +2 ataku i o 15% szybsi", cost: { food: 200, gold: 200 }, time: 60, apply: (m) => {
    m.uniqAtk += 2;
    m.uniqSpeed *= 1.15;
  } },
  f_tarasy: { epoch: 1, faction: "azja", short: "Tarasy", name: "Tarasy ry\u017Cowe", info: "\u017Cywno\u015B\u0107 zbierana o 15% szybciej", cost: { wood: 150, food: 100 }, time: 45, apply: (m) => {
    m.foodGather *= 1.15;
  } },
  f_alchemia: { epoch: 2, faction: "arabia", name: "Alchemia", info: "czarownicy: +30% zdrowia i +3 ataku", cost: { food: 150, gold: 250 }, time: 60, apply: (m) => {
    m.uniqHp *= 1.3;
    m.uniqAtk += 3;
  } },
  f_karawany: { epoch: 1, faction: "arabia", short: "Karawany", name: "Szlaki karawan", info: "+6 z\u0142ota na minut\u0119 i targ z narzutem mniejszym o 5%", cost: { food: 100, gold: 100 }, time: 45, apply: (m) => {
    m.income.gold = (m.income.gold ?? 0) + 0.1;
    m.trade += 0.05;
  } },
  f_korzenie: { epoch: 2, faction: "natura", short: "Korzenie", name: "Prastare korzenie", info: "drzewce: +25% zdrowia i +2 pancerza", cost: { food: 150, wood: 250 }, time: 60, apply: (m) => {
    m.uniqHp *= 1.25;
    m.uniqArmor += 2;
  } },
  f_zywica: { epoch: 1, faction: "natura", name: "\u017Bywica", info: "leczenie przy drzewach dwa razy mocniejsze", cost: { wood: 150, food: 100 }, time: 45, apply: (m) => {
    m.forestHeal += 1;
  } },
  f_kowadlo: { epoch: 2, faction: "krasnoludy", short: "Kowad\u0142o", name: "Runiczne kowad\u0142o", info: "topornicy: +2 ataku i +20% zdrowia", cost: { iron: 200, gold: 150 }, time: 60, apply: (m) => {
    m.uniqAtk += 2;
    m.uniqHp *= 1.2;
  } },
  f_sztolnie: { epoch: 1, faction: "krasnoludy", short: "Sztolnie", name: "G\u0142\u0119bokie sztolnie", info: "kamie\u0144, z\u0142oto i \u017Celazo wydobywane o 15% szybciej", cost: { wood: 150, stone: 100 }, time: 45, apply: (m) => {
    m.mineGather *= 1.15;
  } },
  f_odyn: { epoch: 2, faction: "wikingowie", short: "Krew Odyna", name: "Krew Odyna", info: "berserkerzy: +30% zdrowia i +1 ataku", cost: { food: 200, gold: 150 }, time: 60, apply: (m) => {
    m.uniqHp *= 1.3;
    m.uniqAtk += 1;
  } },
  f_kadluby: { epoch: 1, faction: "wikingowie", short: "Kad\u0142uby", name: "Smo\u0142owane kad\u0142uby", info: "drewno zbierane o 10% szybciej, a statki maj\u0105 +25% zdrowia i s\u0105 o 10% szybsze", cost: { wood: 200, gold: 50 }, time: 45, apply: (m) => {
    m.shipHp *= 1.25;
    m.shipSpeed *= 1.1;
    m.woodGather *= 1.1;
  } },
  // 0.59: łańcuchy ulepszeń w budynkach (jak w Tzarze: piła w składzie drewna, płodozmian na farmie, górnictwo w magazynie...)
  pila: { epoch: 0, name: "Pi\u0142a", info: "drewno \u015Bcinane o 15% szybciej", cost: { wood: 100, gold: 40 }, time: 30, apply: (m) => {
    m.woodGather *= 1.15;
  } },
  pila2: { epoch: 2, short: "Pi\u0142a tart.", name: "Pi\u0142a tartaczna", info: "drewno o kolejne 10% szybciej", cost: { wood: 200, iron: 80 }, time: 45, req: "pila", apply: (m) => {
    m.woodGather *= 1.1;
  } },
  g_kamien: { epoch: 1, short: "Kamieniarz", name: "Kamieniarstwo", info: "kamie\u0144 wydobywany o 20% szybciej", cost: { wood: 120, gold: 60 }, time: 40, apply: (m) => {
    m.stoneGather *= 1.2;
  } },
  g_zloto: { epoch: 1, short: "P\u0142uczka", name: "P\u0142ukanie z\u0142ota", info: "z\u0142oto wydobywane o 20% szybciej", cost: { wood: 150, stone: 60 }, time: 40, apply: (m) => {
    m.goldGather *= 1.2;
  } },
  g_zelazo: { epoch: 1, short: "Dymarka", name: "Dymarki", info: "\u017Celazo wydobywane o 20% szybciej", cost: { wood: 150, stone: 80 }, time: 40, apply: (m) => {
    m.ironGather *= 1.2;
  } },
  kolowrot: { epoch: 2, short: "Ko\u0142owr\xF3t", name: "Ko\u0142owr\xF3t g\xF3rniczy", info: "kamie\u0144, z\u0142oto i \u017Celazo o kolejne 15% szybciej", cost: { wood: 200, gold: 150 }, time: 55, req: "g_kamien", apply: (m) => {
    m.stoneGather *= 1.15;
    m.goldGather *= 1.15;
    m.ironGather *= 1.15;
  } },
  plodozmian: { epoch: 1, name: "P\u0142odozmian", info: "farmy daj\u0105 o 20% wi\u0119cej \u017Cywno\u015Bci", cost: { wood: 150, gold: 50 }, time: 40, apply: (m) => {
    m.farmYield *= 1.2;
  } },
  nawadnianie: { epoch: 2, short: "Nawadnianie", name: "Nawadnianie", info: "farmy daj\u0105 o kolejne 15% wi\u0119cej", cost: { wood: 200, stone: 100, gold: 100 }, time: 55, req: "plodozmian", apply: (m) => {
    m.farmYield *= 1.15;
  } },
  feudalizm: { epoch: 1, name: "Feudalizm", info: "ch\u0142opi o 25% ta\u0144si", cost: { food: 100, gold: 50 }, time: 45, apply: (m) => {
    m.peasantCost *= 0.75;
  } },
  architektura: { epoch: 1, short: "Architekt.", name: "Architektura", info: "budowa o 20% szybsza; prowadzi do Murarstwa", cost: { wood: 150, stone: 150 }, time: 45, apply: (m) => {
    m.build *= 1.2;
  } },
  musztra: { epoch: 1, name: "Musztra", info: "koszary szkol\u0105 o 25% szybciej", cost: { food: 150, gold: 80 }, time: 40, apply: (m) => {
    m.drill *= 1.25;
  } },
  sztuka_jazdy: { epoch: 1, short: "Siod\u0142o", name: "Sztuka jazdy konnej", info: "pozwala szkoli\u0107 konnych \u0142ucznik\xF3w", cost: { food: 150, gold: 100 }, time: 40, apply: () => {
  } },
  hodowla_koni: { epoch: 2, short: "Hodowla k.", name: "Hodowla koni", info: "jazda o 20% ta\u0144sza", cost: { food: 250, gold: 150 }, time: 55, req: "sztuka_jazdy", apply: (m) => {
    m.cavCost *= 0.8;
  } },
  inzynieria: { epoch: 2, name: "In\u017Cynieria", info: "tarany i katapulty zadaj\u0105 o 25% wi\u0119cej obra\u017Ce\u0144; pozwala budowa\u0107 katapulty", cost: { wood: 250, gold: 150 }, time: 55, apply: (m) => {
    m.siegeAtk *= 1.25;
  } },
  okute_tarany: { epoch: 3, short: "Okucia", name: "Okute tarany", info: "tarany maj\u0105 o 40% wi\u0119cej zdrowia", cost: { wood: 200, iron: 150 }, time: 50, req: "inzynieria", apply: (m) => {
    m.ramHp *= 1.4;
  } },
  sieci: { epoch: 0, name: "Sieci", info: "\u0142odzie \u0142owi\u0105 o 25% wi\u0119cej ryb", cost: { wood: 120, gold: 40 }, time: 35, apply: (m) => {
    m.fishGather *= 1.25;
  } },
  desant: { epoch: 2, short: "Desant", name: "Taktyka desantu", info: "statki transportowe zabieraj\u0105 o 4 \u017Co\u0142nierzy wi\u0119cej", cost: { wood: 200, gold: 150 }, time: 50, apply: (m) => {
    m.shipCap += 4;
  } },
  machikuly: { epoch: 2, short: "Machiku\u0142y", name: "Machiku\u0142y", info: "baszty, warownie i fortece: +2 ataku", cost: { stone: 200, gold: 100 }, time: 50, apply: (m) => {
    m.fortAtk += 2;
  } },
  strzelnice: { epoch: 3, short: "Strzelnice", name: "Strzelnice", info: "baszty, warownie i fortece strzelaj\u0105 jedn\u0105 strza\u0142\u0105 wi\u0119cej", cost: { stone: 250, gold: 200 }, time: 60, req: "machikuly", apply: (m) => {
    m.fortShots += 1;
  } },
  nauka: { epoch: 2, name: "Nauka", info: "awanse dwa razy szybsze: o po\u0142ow\u0119 mniej zabitych do ka\u017Cdego stopnia (1, 3 i 5 zamiast 2, 5 i 10)", cost: { food: 200, gold: 200 }, time: 55, apply: (m) => {
    m.xpMul *= 0.5;
  } },
  hart_ciala: { epoch: 2, short: "Hart cia\u0142a", name: "Hartowanie cia\u0142a", info: "ka\u017Cdy stopie\u0144 daje dodatkowo +10% zdrowia", cost: { food: 250, gold: 150 }, time: 55, apply: (m) => {
    m.rankHp += 0.1;
  } },
  bohaterstwo: { epoch: 3, short: "Bohaterstwo", name: "Bohaterstwo", info: "wojsko z awansem (weteran, elita, bohater): +1 ataku", cost: { food: 300, gold: 300 }, time: 70, req: "nauka", apply: (m) => {
    m.rankAtk += 1;
  } },
  epoka4: { era: 4, short: "Korona", name: "Epoka: Korona", info: "szczyt pot\u0119gi: +10% ataku i zbierania, \u015Bcie\u017Cki do 5. poziomu; +2 punkty \u015Bcie\u017Cek", cost: { food: 2500, gold: 1500, stone: 600, iron: 500 }, time: 180, apply: (m) => {
    m.atkMul *= 1.1;
    m.gather *= 1.1;
  } }
};
var TECH_LIST = Object.keys(TECHS);
var ARTIFACTS = {
  wicher: { name: "Korona Wichr\xF3w", info: "wszystkie jednostki o 15% szybsze", color: "#8fe3ff", apply: (m) => {
    m.speed *= 1.15;
  } },
  zaranie: { name: "Miecz Zarania", info: "+2 do ataku wszystkich jednostek", color: "#ffb347", apply: (m) => {
    m.meleeAtk += 2;
    m.rangedAtk += 2;
  } },
  przodkowie: { name: "Tarcza Przodk\xF3w", info: "+1 pancerza dla wszystkich", color: "#b9c4ff", apply: (m) => {
    m.armor += 1;
  } },
  obfitosc: { name: "R\xF3g Obfito\u015Bci", info: "+30 \u017Cywno\u015Bci i +15 z\u0142ota na minut\u0119", color: "#9dff7a", apply: (m) => {
    m.income.food = (m.income.food ?? 0) + 0.5;
    m.income.gold = (m.income.gold ?? 0) + 0.25;
  } },
  medrcy: { name: "Kamie\u0144 M\u0119drc\xF3w", info: "badania i szkolenie o 25% szybsze", color: "#e08bff", apply: (m) => {
    m.work *= 1.25;
  } },
  serce: { name: "Serce Eenhedvera", info: "+3 do ataku i +1 pancerza dla wszystkich, +1 z\u0142ota na sekund\u0119", color: "#ff4a2a", legend: true, apply: (m) => {
    m.meleeAtk += 3;
    m.rangedAtk += 3;
    m.armor += 1;
    m.income.gold = (m.income.gold ?? 0) + 1;
  } }
};
var ARTIFACT_KEYS = Object.keys(ARTIFACTS);
var ARTIFACT_LIST = Object.keys(ARTIFACTS).filter((a) => !ARTIFACTS[a].legend);
var RANKS = [
  { name: "Rekrut", kills: 0, mul: 1, armor: 0 },
  { name: "Weteran", kills: 2, mul: 1.12, armor: 0 },
  { name: "Elita", kills: 5, mul: 1.25, armor: 1 },
  { name: "Bohater", kills: 10, mul: 1.4, armor: 2 }
];
var HERO_XP = [0, 3, 7, 12, 18, 25, 33, 42, 52, 63];
var HERO_MAX_LEVEL = HERO_XP.length;
var heroMul = (lvl) => 1 + 0.08 * Math.max(0, lvl - 1);
var HERO_SLOTS = 4;
var SPELLS = {
  okrzyk: { name: "Okrzyk bojowy", info: "sojusznicy w pobli\u017Cu zadaj\u0105 o 30% wi\u0119ksze obra\u017Cenia przez 12 s", mana: 40, cd: 30, target: "self", range: 0, radius: 6 },
  wir: { name: "Wir ostrzy", info: "pot\u0119\u017Cne ci\u0119cie dooko\u0142a: wrogowie obok trac\u0105 podw\xF3jny atak bohatera", mana: 50, cd: 18, target: "self", range: 0, radius: 2.5 },
  szarza: { name: "Szar\u017Ca", info: "bohater p\u0119dzi na wroga, pierwszy cios podw\xF3jny", mana: 30, cd: 15, target: "unit", range: 9, radius: 0 },
  kula: { name: "Kula ognia", info: "wybuch rani\u0105cy wszystkich wrog\xF3w w promieniu 2 kafelk\xF3w (70 obra\u017Ce\u0144)", mana: 45, cd: 10, target: "point", range: 8, radius: 2.2 },
  leczenie: { name: "Leczenie", info: "przywraca 90 zdrowia sojusznikom w promieniu 4 kafelk\xF3w", mana: 50, cd: 20, target: "point", range: 7, radius: 4 },
  burza: { name: "Burza lodowa", info: "45 obra\u017Ce\u0144 i spowolnienie wrog\xF3w na 6 s", mana: 80, cd: 40, target: "point", range: 8, radius: 3 },
  salwa: { name: "Salwa", info: "grad strza\u0142: do 8 trafie\u0144 po 28 obra\u017Ce\u0144 w promieniu 3 kafelk\xF3w", mana: 40, cd: 12, target: "point", range: 9, radius: 3.2 },
  celny: { name: "Celny strza\u0142", info: "jeden strza\u0142 za 110 obra\u017Ce\u0144 (+10 na poziom)", mana: 35, cd: 14, target: "unit", range: 11, radius: 0 },
  wilki: { name: "Zew watahy", info: "przywo\u0142uje dwa wilki na 45 s", mana: 70, cd: 60, target: "self", range: 0, radius: 0 },
  tarcza: { name: "Tarcza Swaroga", info: "sojusznicy w pobli\u017Cu dostaj\u0105 +3 pancerza na 15 s", mana: 50, cd: 35, target: "self", range: 0, radius: 5 },
  grom: { name: "Grom Peruna", info: "piorun: 110 obra\u017Ce\u0144 i og\u0142uszenie na 3 s w ma\u0142ym promieniu", mana: 60, cd: 22, target: "point", range: 8, radius: 1.6 },
  kamien: { name: "Petryfikacja", info: "wr\xF3g zamienia si\u0119 w kamie\u0144 na 8 s: nie rusza si\u0119 i nie walczy", mana: 60, cd: 30, target: "unit", range: 7, radius: 0 },
  golem: { name: "Przyzwanie golema", info: "z ziemi wstaje kamienny golem i walczy przez 40 s", mana: 90, cd: 75, target: "self", range: 0, radius: 0 },
  sidla: { name: "Sid\u0142a", info: "wrogowie w promieniu 2,5 kafelka unieruchomieni na 4 s", mana: 45, cd: 25, target: "point", range: 8, radius: 2.5 },
  deszcz: { name: "Deszcz strza\u0142", info: "do 16 trafie\u0144 po 24 obra\u017Cenia w promieniu 4 kafelk\xF3w", mana: 70, cd: 30, target: "point", range: 10, radius: 4 }
};
var HERO_CHOICE_LEVEL = 5;
var HERO_CHOICE = { hwarrior: ["tarcza", "grom"], hmage: ["kamien", "golem"], hhunter: ["sidla", "deszcz"] };
var TOWER_SPELLS = [["cz_ogien", "kula"], ["cz_lod", "burza"], ["cz_leczenie", "leczenie"], ["cz_kamien", "kamien"]];
var RUNES = {
  ogien: { name: "Runa ognia", info: "+2 do ataku, budynki p\u0142on\u0105: o po\u0142ow\u0119 wi\u0119ksze obra\u017Cenia", color: "#ff7a3a", cost: { gold: 25, iron: 10 } },
  lod: { name: "Runa lodu", info: "trafiony wr\xF3g zwalnia na 1,5 s", color: "#8fd8ff", cost: { gold: 25, stone: 10 } },
  krew: { name: "Runa krwi", info: "\u017Co\u0142nierz leczy si\u0119 o 20% zadanych obra\u017Ce\u0144", color: "#e0405a", cost: { gold: 40 } }
};
var RUNE_LIST = Object.keys(RUNES);
var RUNE_RADIUS = 6;
var SPELL_LIST = Object.keys(SPELLS);
var ITEMS = {
  miecz: { name: "Miecz runiczny", info: "+6 do ataku", color: "#ff8a4c", cost: { gold: 200, iron: 100 }, atk: 6 },
  zbroja: { name: "Zbroja z mithrilu", info: "+3 pancerza", color: "#c9d6e8", cost: { gold: 200, iron: 150 }, armor: 3 },
  amulet: { name: "Amulet many", info: "+60 many, mana odnawia si\u0119 o 60% szybciej", color: "#7aa8ff", cost: { gold: 250 }, mana: 60, regen: 0.6 },
  buty: { name: "Buty siedmiomilowe", info: "bohater o 25% szybszy", color: "#d8b26a", cost: { gold: 150, wood: 50 }, speed: 0.25 },
  pierscien: { name: "Pier\u015Bcie\u0144 \u017Bycia", info: "+200 zdrowia, rany goj\u0105 si\u0119 same", color: "#6dff9a", hp: 200 },
  mikstura: { name: "Mikstura zdrowia", info: "jednorazowa: przywraca 350 zdrowia", color: "#ff5a6a", cost: { gold: 60, food: 40 }, use: true },
  eliksir: { name: "Eliksir many", info: "jednorazowy: przywraca 100 many", color: "#5a8aff", cost: { gold: 80 }, use: true },
  zwoj: { name: "Zw\xF3j gromu", info: "jednorazowy: pioruny wok\xF3\u0142 bohatera, 90 obra\u017Ce\u0144 i og\u0142uszenie na 2 s w promieniu 3,5", color: "#ffe36a", cost: { gold: 120 }, use: true }
};
var ITEM_LIST = Object.keys(ITEMS);
var MARKET_ITEMS = ["miecz", "zbroja", "amulet", "buty"];
var TOWER_ITEMS = ["mikstura", "eliksir", "zwoj"];
var TRADE_RES = ["food", "wood", "stone", "iron"];
var BASE_PRICE = { food: 80, wood: 80, stone: 100, iron: 120 };
var TRADE_LOT = 100;
var buyPrice = (p) => Math.ceil(p * 1.15);
var sellPrice = (p) => Math.floor(p * 0.85);
var TRADE_CAP = 0.1;
function tradeQuote(p, fair, tr) {
  const t = Math.min(TRADE_CAP, tr), fb = (fair ? 0.85 : 1) * (1 - t), fs = (fair ? 1.15 : 1) * (1 + t);
  const buy = (q) => Math.ceil(buyPrice(q) * fb);
  return { buy: buy(p), sell: Math.max(1, Math.min(Math.floor(sellPrice(p) * fs), buy(p / 1.06) - 1)) };
}
function unitCost(type, m) {
  const d = UNITS[type], k = !m ? 1 : type === "peasant" ? m.peasantCost : d.mounted ? m.cavCost : 1;
  if (k === 1) return d.cost;
  const out = {};
  for (const [r, v] of Object.entries(d.cost)) out[r] = Math.round(v * k);
  return out;
}
function modHp(type, faction2, m) {
  const d = UNITS[type];
  let hp = d.hp;
  if (type === "swordsman") hp *= m.swordHp;
  if (d.mounted) hp *= m.cavHp;
  if (type === "woj") hp *= m.wojHp;
  if (faction2 && type === FACTION_UNIQUE[faction2]) hp *= m.uniqHp;
  if (d.ship) hp *= m.shipHp;
  if (type === "taran") hp *= m.ramHp;
  if (soldierLike(type) && (!d.ship || d.atk > 0)) hp *= m.milHp;
  return hp;
}
var VOLLEY_TIME = 6;
var VOLLEY_CD = 45;
var volleyable = (type) => {
  const d = UNITS[type];
  return !!d.ranged && soldierLike(type) && !d.ship && !d.splash && !d.caster;
};
function modAtk(type, faction2, m) {
  const d = UNITS[type];
  let a = d.atk + (d.ranged ? m.rangedAtk : m.meleeAtk);
  if (type === "swordsman") a += m.swordAtk;
  if (type === "woj") a += m.wojAtk;
  if (d.mounted) a += m.cavAtk;
  if (faction2 && type === FACTION_UNIQUE[faction2]) a += m.uniqAtk;
  if (!d.gatherer) a = a * m.atkMul + m.atkAdd + (!d.ranged ? m.meleeAdd : 0);
  return a;
}
var soldierLike = (type) => {
  const d = UNITS[type];
  return !d.gatherer && !d.civil && !d.animal && !d.hero && type !== "king" && !d.beast && type !== "taran" && type !== "katapulta";
};
function modArmor(type, faction2, m) {
  const d = UNITS[type];
  if (d.gatherer || d.animal) return d.armor;
  return d.armor + m.armor + (faction2 && type === FACTION_UNIQUE[faction2] ? m.uniqArmor : 0) + (d.mounted ? m.cavArmor : !d.ranged && !d.ship && soldierLike(type) ? m.infArmor : 0);
}
var DAY_LENGTH = 480;
function daylight(time) {
  const t = (time % DAY_LENGTH + DAY_LENGTH) % DAY_LENGTH / DAY_LENGTH;
  if (t < 0.6) return 1;
  if (t < 0.72) return 1 - (t - 0.6) / 0.12;
  if (t < 0.92) return 0;
  return (t - 0.92) / 0.08;
}
var sightMul = (time) => 0.65 + 0.35 * daylight(time);
function bldMaxHp(kind, faction2) {
  return Math.round(BUILDINGS[kind].hp * (faction2 ? FACTION_MUL[faction2].bldHp : 1));
}
function repairCostOf(kind) {
  const c = {};
  for (const [r, v] of Object.entries(BUILDINGS[kind].cost)) if (r !== "food" && v > 0) c[r] = Math.max(1, Math.ceil(v * 0.04));
  return c;
}
function canCapture(t) {
  const d = UNITS[t];
  return !d.gatherer && !d.civil && !d.animal && !d.beast;
}
function canTrain(type, faction2) {
  const d = UNITS[type], f = d.faction;
  return !d.horde && !d.beast && !d.nation && type !== "king" && (!f || f === faction2);
}
var isAnimal = (t) => !!UNITS[t].animal;
var OBJECT_RES = {
  [O.OAK]: { res: "wood", amount: 100 },
  [O.PINE]: { res: "wood", amount: 100 },
  [O.SPRUCE]: { res: "wood", amount: 120 },
  [O.DEAD]: { res: "wood", amount: 60 },
  [O.FISH]: { res: "food", amount: 400 },
  [O.BUSH]: { res: "food", amount: 120 },
  [O.STONE]: { res: "stone", amount: 250 },
  [O.GOLD]: { res: "gold", amount: 250 },
  [O.IRON]: { res: "iron", amount: 250 }
};
var CARRY = 10;
var GATHER_TIME = { food: 0.9, wood: 1, stone: 1.3, gold: 1.4, iron: 1.4 };
var START_RES = { food: 200, wood: 250, stone: 150, gold: 100, iron: 100 };
var POP_LIMIT = 1e3;
var QUEUE_LIMIT = 5;
function damage(atk, armor, opts = {}) {
  let d = Math.max(1, atk - armor);
  if (opts.mountedVsRanged) d = Math.round(d * 1.5);
  return opts.rangedVsBuilding ? Math.max(1, Math.round(d / 3)) : d;
}
function costText(c, genitive = true) {
  return Object.keys(c).map((r) => `${c[r]} ${genitive ? RES_GENITIVE[r] : RES_NAMES[r]}`).join(", ");
}
var FLAMMABLE = {
  house: 1,
  storehouse: 1,
  farm: 0.8,
  barracks: 0.8,
  stable: 0.9,
  forge: 0.5,
  pen: 1,
  market: 0.9,
  przystan: 1,
  warsztat: 0.9,
  chata: 1,
  namiot: 1,
  namiot_szejka: 1,
  gontyna: 0.8,
  dwor: 0.7,
  klasztor: 0.4,
  studnia: 0,
  townhall: 0.25,
  swiatynia: 0.35,
  wieza: 0.3,
  baszta: 0.2,
  warownia: 0.15,
  forteca: 0.1,
  nekropolia: 0.1,
  krypta: 0.1,
  wall: 0,
  gate: 0.2
};
var flammable = (k) => FLAMMABLE[k] ?? 0.6;

// src/sim/seasons.ts
var SEASON_LEN = DAY_LENGTH;
var SEASONS = ["wiosna", "lato", "jesien", "zima"];
var FREEZE_LAG = 30;
function seasonAt(time) {
  const t = Math.max(0, time), n = Math.floor(t / SEASON_LEN), into = t - n * SEASON_LEN, kind = SEASONS[n % 4];
  const winter = kind === "zima";
  const snow = winter ? Math.max(0, Math.min(1, into / 60, (SEASON_LEN - into) / 60)) : 0;
  return { kind, year: Math.floor(n / 4) + 1, left: SEASON_LEN - into, snow, frozen: winter && into >= FREEZE_LAG && into < SEASON_LEN - FREEZE_LAG };
}

// src/sim/weather.ts
var WEATHER_SEG = 150;
var RAMP = 20;
function hash(seed, n) {
  let h = (seed ^ Math.imul(n + 1663821227, 2654435761)) >>> 0;
  h = Math.imul(h ^ h >>> 16, 2246822507) >>> 0;
  h = Math.imul(h ^ h >>> 13, 3266489909) >>> 0;
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}
function weatherAt(time, seed, seasons = false) {
  const seg = Math.floor(Math.max(0, time) / WEATHER_SEG);
  const t = time - seg * WEATHER_SEG;
  const left = WEATHER_SEG - t;
  if (seg === 0) return { kind: "pogodnie", k: 0, left };
  const r = hash(seed, seg);
  let kind = r < 0.45 ? "pogodnie" : r < 0.7 ? "deszcz" : r < 0.85 ? "mgla" : "snieg";
  if (seasons) {
    const s = seasonAt(time).kind;
    if (s === "zima") kind = r < 0.3 ? "pogodnie" : r < 0.42 ? "mgla" : "snieg";
    else if (kind === "snieg") kind = s === "jesien" ? "mgla" : "deszcz";
  }
  const k = kind === "pogodnie" ? 0 : Math.max(0, Math.min(1, t / RAMP, left / RAMP));
  return { kind, k, left };
}
function weatherFx(w) {
  const k = w.k;
  switch (w.kind) {
    case "deszcz":
      return { speed: 1 - 0.08 * k, sight: 1 - 0.12 * k, range: 1 - 0.12 * k, food: 1 + 0.25 * k };
    case "snieg":
      return { speed: 1 - 0.2 * k, sight: 1 - 0.15 * k, range: 1, food: 1 - 0.3 * k };
    case "mgla":
      return { speed: 1, sight: 1 - 0.4 * k, range: 1 - 0.18 * k, food: 1 };
    default:
      return { speed: 1, sight: 1, range: 1, food: 1 };
  }
}

// src/sim/dynasty.ts
var FAITHS = {
  dawni: {
    name: "Dawni bogowie",
    unit: "woj",
    likes: ["slowianie"],
    dislikes: ["klasztor"],
    info: "Perun i Weles. \u015Awi\u0105tynia szkoli Woj\xF3w, piechota ma +1 ataku wr\u0119cz. S\u0142owianie ci\u0119 pokochaj\u0105, klasztor odwr\xF3ci si\u0119 od ciebie."
  },
  chrzest: {
    name: "Chrzest",
    unit: "mnich",
    likes: ["klasztor", "kupcy"],
    dislikes: ["slowianie"],
    info: "Nowa wiara z zachodu. \u015Awi\u0105tynia szkoli Mnich\xF3w, kt\xF3rzy lecz\u0105 rannych; dziesi\u0119cina daje +9 z\u0142ota na minut\u0119. Klasztor i kupcy b\u0119d\u0105 \u017Cyczliwsi, S\u0142owianie poczuj\u0105 si\u0119 zdradzeni."
  }
};
function applyFaithMods(m, f) {
  if (f === "dawni") m.meleeAdd += 1;
  if (f === "chrzest") m.income.gold = (m.income.gold ?? 0) + 0.15;
}
var YEAR = 60;
var ADULT = 16;
var PREPARE = 180;
var TRAITS = {
  waleczny: { name: "Waleczny", info: "+6% ataku wojska", good: true },
  madry: { name: "M\u0105dry", info: "badania o 12% szybsze", good: true },
  pobozny: { name: "Pobo\u017Cny", info: "ranni zdrowiej\u0105 szybciej, czyny Wiary licz\u0105 si\u0119 p\xF3\u0142tora raza", good: true },
  gospodarny: { name: "Gospodarny", info: "zbieranie o 6% szybsze", good: true },
  hojny: { name: "Hojny", info: "lepsze ceny na targu (\u22123% narzutu)", good: true },
  budowniczy: { name: "Budowniczy", info: "budowa i badania o 10% szybsze", good: true },
  krzepki: { name: "Krzepki", info: "\u017Cyje d\u0142u\u017Cej", good: true },
  chorowity: { name: "Chorowity", info: "\u017Cyje kr\xF3cej", good: false },
  okrutny: { name: "Okrutny", info: "+1 ataku wojska, ale ludy niezale\u017Cne go nie lubi\u0105", good: false },
  wyksztalcony: { name: "Wykszta\u0142cony", info: "przygotowany do rz\u0105d\xF3w: +5% zbierania i bada\u0144", good: true }
};
var RANDOM_TRAITS = ["waleczny", "madry", "pobozny", "gospodarny", "hojny", "budowniczy", "krzepki", "chorowity", "okrutny"];
var MALE = ["Boles\u0142aw", "Mieszko", "Kazimierz", "W\u0142adys\u0142aw", "Przemys\u0142", "Henryk", "Leszek", "Konrad", "Siemowit", "Ziemomys\u0142", "Bezprym", "Lambert", "Wratys\u0142aw", "Dobros\u0142aw"];
var FEMALE = ["Dobrawa", "Rycheza", "\u015Awi\u0119tos\u0142awa", "Judyta", "Salomea", "Agnieszka", "Gertruda", "El\u017Cbieta", "Ludmi\u0142a", "D\u0105br\xF3wka", "Rejtana", "Wis\u0142awa"];
var ageOf = (p, time) => (time - p.birth) / YEAR;
function pick(rnd, list) {
  return list[Math.floor(rnd() * list.length) % list.length];
}
function newPerson(rnd, id, age, time, nTraits) {
  const female = rnd() < 0.45;
  const traits = [];
  while (traits.length < nTraits) {
    const t = pick(rnd, RANDOM_TRAITS);
    if (!traits.includes(t)) traits.push(t);
  }
  return { id, name: pick(rnd, female ? FEMALE : MALE), female, birth: time - age * YEAR, traits };
}
function deathAge(rnd, p) {
  return 52 + rnd() * 20 + (p.traits.includes("krzepki") ? 7 : 0) - (p.traits.includes("chorowity") ? 9 : 0);
}
function newDynasty(rnd, time) {
  const ruler = newPerson(rnd, 1, 28 + rnd() * 6, time, 2);
  const kid = newPerson(rnd, 2, 5 + rnd() * 4, time, 1);
  return { ruler, death: deathAge(rnd, ruler), warned: false, spouse: null, kids: [kid], heir: -1, heirSince: 0, nextKid: time + 6 * YEAR, nextId: 3, reign: 1 };
}
function applyDynMods(m, d) {
  if (!d) return;
  for (const t of d.ruler.traits) {
    if (t === "waleczny") m.atkMul *= 1.06;
    if (t === "okrutny") m.atkAdd += 1;
    if (t === "madry") m.research *= 1.12;
    if (t === "pobozny") m.heal += 0.3;
    if (t === "gospodarny") m.gather *= 1.06;
    if (t === "hojny") m.trade += 0.03;
    if (t === "budowniczy") {
      m.work *= 1.1;
    }
    if (t === "wyksztalcony") {
      m.gather *= 1.05;
      m.research *= 1.05;
    }
  }
}
function canMarry(g, team, nationTeam) {
  const P = g.players[team], d = P.dyn;
  if (!d || !g.nations) return "brak lud\xF3w";
  if (d.spouse) return "w\u0142adca ma ju\u017C ma\u0142\u017Conka";
  const N = g.nations.of(nationTeam);
  if (!N || N.gone) return "tego ludu ju\u017C nie ma";
  if (N.kind === "klasztor") return "mnisi nie wydaj\u0105 c\xF3rek za m\u0105\u017C";
  if (N.lord !== team && (N.rep[team] ?? 0) < REP_FRIEND) return `potrzeba przyja\u017Ani (reputacja ${REP_FRIEND}, masz ${Math.round(N.rep[team] ?? 0)})`;
  return null;
}
function marry(g, team, nationTeam) {
  if (canMarry(g, team, nationTeam)) return;
  const P = g.players[team], d = P.dyn, N = g.nations.of(nationTeam);
  const mismatch = P.faith && FAITHS[P.faith].dislikes.includes(N.kind) || N.kind === "arabowie";
  const name = pick(() => g.rnd(), d.ruler.female ? MALE : FEMALE);
  d.spouse = { team: nationTeam, name };
  (N.wed ??= []).push(team);
  g.nations.change(g, N, team, mismatch ? 20 : 40, `\u015Blub ${d.ruler.name} z ${name} z ludu ${N.name}`);
  P.res.gold += 200;
  P.res.food += 200;
  d.nextKid = Math.min(d.nextKid, g.time + 1.5 * YEAR);
  g.story(team, `Wesele! ${d.ruler.name} po\u015Blubia ${name} z ludu ${N.name}. Posag: 200 z\u0142ota i 200 \u017Cywno\u015Bci. ${N.name} ${mismatch ? "przyjmuje zwi\u0105zek z rezerw\u0105 (inna wiara)" : "staje si\u0119 twoim sprzymierze\u0144cem"}.`, N.team);
}
function chooseFaith(g, team, f) {
  const P = g.players[team];
  if (P.faith || !FAITHS[f]) return;
  P.faith = f;
  const F = FAITHS[f];
  for (const N of g.nations?.list ?? []) {
    if (N.gone) continue;
    if (F.likes.includes(N.kind)) g.nations.change(g, N, team, 30, `${g.names[team]} przyjmuje wiar\u0119: ${F.name.toLowerCase()}`);
    else if (F.dislikes.includes(N.kind)) g.nations.change(g, N, team, -25, `${g.names[team]} wybiera obc\u0105 wiar\u0119: ${F.name.toLowerCase()}`);
  }
  g.applyMods(team);
  g.story(team, `${F.name}: ${F.info}`, -1);
  for (const t of g.contenders()) if (t !== team && !g.players[t].bot) g.msg(t, `${g.names[team]} przyjmuje wiar\u0119: ${F.name}`, "info");
}
function updateDynasty(g) {
  if (g.steps % 30) return;
  const t = g.time;
  for (const team of g.contenders()) {
    const P = g.players[team], d = P.dyn;
    if (!d || g.defeated[team]) continue;
    const age = ageOf(d.ruler, t);
    if (!d.warned && age >= d.death - 4) {
      d.warned = true;
      if (!P.bot) g.story(team, `${d.ruler.name} s\u0142abnie (${Math.floor(age)} lat). Wska\u017C i przygotuj dziedzica, zanim b\u0119dzie za p\xF3\u017Ano: nieprzygotowana sukcesja to sp\xF3r o tron.`, -1, "alert");
    }
    if (d.spouse && t >= d.nextKid && d.kids.length < 5 && age < 55) {
      const kid = newPerson(() => g.rnd(), d.nextId++, 0, t, 1);
      d.kids.push(kid);
      d.nextKid = t + (3.5 + g.rnd() * 3) * YEAR;
      if (!P.bot) g.msg(team, `Na dworze narodzi\u0142${kid.female ? "a si\u0119 c\xF3rka" : " si\u0119 syn"}: ${kid.name}`, "info");
    }
    const heir = d.kids.find((k) => k.id === d.heir);
    if (heir && t - d.heirSince >= PREPARE && ageOf(heir, t) >= ADULT && !heir.traits.includes("wyksztalcony")) {
      heir.traits.push("wyksztalcony");
      if (!P.bot) g.msg(team, `${heir.name} jest gotow${heir.female ? "a" : "y"} do rz\u0105d\xF3w (Wykszta\u0142con${heir.female ? "a" : "y"})`, "info");
    }
    if (age >= d.death) succession(g, team);
    if (P.bot) {
      if (!heir || ageOf(heir, t) < ADULT) {
        const eldest = d.kids.filter((k) => ageOf(k, t) >= ADULT).sort((a, b) => a.birth - b.birth)[0];
        if (eldest && eldest.id !== d.heir) g.command(team, { t: "heir", id: eldest.id });
      }
      if (!d.spouse && g.nations && g.steps % (30 * 20) === 0) {
        const N = g.nations.list.filter((n) => !canMarry(g, team, n.team)).sort((a, b) => (b.rep[team] ?? 0) - (a.rep[team] ?? 0))[0];
        if (N) g.command(team, { t: "marry", nation: N.team });
      }
      if (!P.faith && g.buildings.some((b) => b.team === team && b.kind === "swiatynia" && b.done)) g.command(team, { t: "faith", f: g.rnd() < 0.5 ? "dawni" : "chrzest" });
    }
  }
}
function succession(g, team) {
  const P = g.players[team], d = P.dyn, t = g.time;
  const old = d.ruler;
  const adults = d.kids.filter((k) => ageOf(k, t) >= ADULT).sort((a, b) => a.birth - b.birth);
  const heir = d.kids.find((k) => k.id === d.heir && ageOf(k, t) >= ADULT);
  const prepared = !!heir && t - d.heirSince >= PREPARE;
  let next, rebel = 0, claimant = "";
  if (prepared) next = heir;
  else if (heir || adults.length) {
    next = heir ?? adults[0];
    const rival = adults.find((k) => k.id !== next.id);
    claimant = rival ? rival.name : `kuzyn ${pick(() => g.rnd(), MALE)}`;
    rebel = 0.2;
    if (rival) d.kids = d.kids.filter((k) => k.id !== rival.id);
  } else {
    next = d.kids.sort((a, b) => a.birth - b.birth)[0] ?? newPerson(() => g.rnd(), d.nextId++, 24, t, 1);
    claimant = `wojewoda ${pick(() => g.rnd(), MALE)}`;
    rebel = 0.35;
    for (const r of Object.keys(P.res)) P.res[r] = Math.floor(P.res[r] * 0.85);
  }
  d.kids = d.kids.filter((k) => k.id !== next.id);
  d.ruler = next;
  d.death = Math.max(ageOf(next, t) + 12, deathAge(() => g.rnd(), next));
  d.warned = false;
  d.heir = -1;
  d.heirSince = 0;
  d.reign++;
  if (d.spouse) {
    const N = g.nations?.of(d.spouse.team);
    if (N?.wed) N.wed = N.wed.filter((x) => x !== team);
  }
  d.spouse = null;
  g.applyMods(team);
  if (next.traits.includes("okrutny")) {
    for (const N of g.nations?.list ?? []) if (!N.gone) g.nations.change(g, N, team, -10, `okrutny w\u0142adca ${next.name} na tronie`, true);
  }
  const age = Math.floor(ageOf(old, t));
  if (!rebel) {
    g.story(team, `${old.name} umiera w wieku ${age} lat. Tron spokojnie obejmuje ${next.name}${next.traits.length ? ` (${next.traits.map((x) => TRAITS[x].name.toLowerCase()).join(", ")})` : ""}.`, -1);
    return;
  }
  const rebels = g.rebelTeam();
  const army2 = g.units.filter((u) => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].hero && u.type !== "king" && u.life <= 0);
  const n = Math.min(army2.length, Math.max(army2.length ? 1 : 0, Math.round(army2.length * rebel)));
  for (const u of army2.slice(0, n)) g.convert(u, rebels);
  const home = g.homeOf(team);
  if (home) g.spawnUnits(rebels, home[0] + 6, home[1] + 6, [["swordsman", 2 + Math.round(rebel * 10)], ["crossbowman", 1 + Math.round(rebel * 6)]]);
  g.story(team, `${old.name} umiera w wieku ${age} lat, a ${next.name} nie by\u0142${next.female ? "a" : ""} przygotowan${next.female ? "a" : "y"} do w\u0142adzy. ${claimant} podnosi bunt: ${n} twoich \u017Co\u0142nierzy przechodzi na jego stron\u0119, a pod stolic\u0105 zbieraj\u0105 si\u0119 jego ludzie!`, -1, "alert", home ? [Math.floor(home[0]), Math.floor(home[1])] : void 0);
}
function dynView(g, team) {
  const P = g.players[team], d = P.dyn;
  if (!d) return null;
  const t = g.time;
  return {
    faith: P.faith ?? null,
    pat: P.patron ? { id: P.patron, ready: Math.max(0, Math.ceil((P.patronAt ?? 0) - t)), bless: P.bless && P.bless[1] > t ? Math.ceil(P.bless[1] - t) : 0 } : null,
    ruler: { name: d.ruler.name, female: d.ruler.female, age: Math.floor(ageOf(d.ruler, t)), traits: d.ruler.traits, weak: d.warned, reign: d.reign },
    spouse: d.spouse ? `${d.spouse.name} (${g.names[d.spouse.team]})` : null,
    kids: d.kids.map((k) => ({ id: k.id, name: k.name, female: k.female, age: Math.floor(ageOf(k, t)), traits: k.traits })),
    heir: d.heir,
    ready: d.heir >= 0 ? Math.max(0, Math.ceil(PREPARE - (t - d.heirSince))) : 0,
    marry: (g.nations?.list ?? []).filter((N) => !N.gone && N.kind !== "klasztor").map((N) => ({ team: N.team, name: N.name, why: canMarry(g, team, N.team) }))
  };
}

// src/sim/stories.ts
function fillText(s, N, player) {
  const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
  return s.replace(/\{Wodz\}/g, cap(N.leader)).replace(/\{wodz\}/g, N.leader).replace(/\{lud\}/g, N.name).replace(/\{gracz\}/g, player);
}
var rep = (c, d, why) => c.nations.change(c.g, c.N, c.team, d, why);
var repAtLeast = (c, v, why) => rep(c, Math.max(0, v - c.N.rep[c.team]), why);
var res = (c, r) => {
  const P = c.g.players[c.team];
  for (const [k, v] of Object.entries(r)) P.res[k] += v;
};
function join(c, type, n) {
  const free = c.g.units.filter((u) => u.team === c.N.team && u.type === type && u.hp > 0 && !c.q.units.includes(u.id)).slice(0, n);
  for (const u of free) c.g.transfer(u, c.team);
  const home = c.g.homeOf(c.team);
  if (free.length < n && home) c.g.spawnUnits(c.team, home[0], home[1], [[type, n - free.length]]);
  c.g.story(c.team, `${n} \xD7 ${UNITS[type].name} ${n > 1 ? "do\u0142\u0105czaj\u0105" : "do\u0142\u0105cza"} do twoich wojsk`, c.N.team);
}
var army = (g, team) => g.units.filter((u) => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;
var slowianie = {
  start: "wiec",
  steps: {
    wiec: {
      title: "Wiec pod \u015Bwi\u0119tym d\u0119bem",
      text: "Go\u0144cy przynosz\u0105 wie\u015B\u0107: {wodz} zwo\u0142a\u0142 wiec pod d\u0119bem Peruna. Starszyzna ({lud}) radzi, czy przybysze s\u0105 druhami, czy wrogami. Knia\u017A prosi, by tw\xF3j pose\u0142 stan\u0105\u0142 przed wiecem w jego grodzie.",
      goal: "visit",
      goalText: "Wy\u015Blij dowoln\u0105 jednostk\u0119 do grodu ({lud})",
      limit: 600,
      doneText: "Tw\xF3j pose\u0142 staje przed wiecem. Starcy milkn\u0105, a {wodz} czeka na twoje s\u0142owo.",
      setup: (c) => {
        c.q.spot = [c.N.x, c.N.y + 3];
      },
      fail: (c) => {
        rep(c, -10, "nie przys\u0142a\u0142e\u015B pos\u0142a na wiec");
        return null;
      },
      options: [
        { label: "Z\u0142\xF3\u017C dary na o\u0142tarzu Peruna", info: "reputacja +20", cost: { food: 150, gold: 50 }, go: (c) => {
          rep(c, 20, "z\u0142o\u017Cy\u0142e\u015B dary Perunowi");
          return "olbrzym";
        } },
        {
          label: "Za\u017C\u0105daj daniny w zamian za pok\xF3j",
          info: "tylko z silnym wojskiem: +250 \u017Cywno\u015Bci, reputacja \u221230, gniew kniazia",
          when: (c) => army(c.g, c.team) >= Math.max(6, army(c.g, c.N.team) * 1.5),
          go: (c) => {
            res(c, { food: 250 });
            rep(c, -30, "za\u017C\u0105da\u0142e\u015B od nas daniny");
            return "zemsta";
          }
        },
        { label: "Zapewnij o pokoju, bez dar\xF3w", info: "reputacja +5", go: (c) => {
          rep(c, 5, "tw\xF3j pose\u0142 m\xF3wi\u0142 o pokoju");
          return "olbrzym";
        } }
      ]
    },
    olbrzym: {
      title: "Olbrzym z kurhanu",
      text: "W starym kurhanie zbudzi\u0142 si\u0119 kamienny olbrzym. Tratuje pola i porywa owce, a wojowie kniazia nie daj\u0105 mu rady. Kto go powali, temu {wodz} odda, czego za\u017C\u0105da.",
      goal: "kill",
      goalText: "Pokonaj olbrzyma z kurhanu i jego wilki",
      limit: 900,
      doneText: "Olbrzym rozsypa\u0142 si\u0119 w gruz. W grodzie p\u0142on\u0105 ogniska na twoj\u0105 cze\u015B\u0107.",
      setup: (c) => {
        const p = c.g.spotNear(c.N.x, c.N.y, 12, 20) ?? [c.N.x + 12, c.N.y];
        c.q.spot = p;
        const g = c.g.spawnUnits(c.g.beastTeam >= 0 ? c.g.beastTeam : c.N.team, p[0], p[1], [["golem", 1], ["wolf", 2]]);
        for (const u of g) {
          u.hx = p[0];
          u.hy = p[1];
          if (u.type === "golem") {
            u.maxHp = Math.round(u.maxHp * 1.3);
            u.hp = u.maxHp;
          }
        }
        c.q.units = g.map((u) => u.id);
      },
      fail: (c) => {
        rep(c, -5, "olbrzym wci\u0105\u017C pustoszy nasze pola");
        return null;
      },
      options: [
        { label: "Niech trzech woj\xF3w p\xF3jdzie ze mn\u0105", info: "3 \xD7 W\xF3j na twojej s\u0142u\u017Cbie, reputacja +15", go: (c) => {
          join(c, "woj", 3);
          rep(c, 15, "pokona\u0142e\u015B olbrzyma z kurhanu");
          return "postrzyzyny";
        } },
        { label: "Wol\u0119 mi\xF3d, zbo\u017Ce i futra", info: "+200 \u017Cywno\u015Bci, +150 drewna, reputacja +15", go: (c) => {
          res(c, { food: 200, wood: 150 });
          rep(c, 15, "pokona\u0142e\u015B olbrzyma z kurhanu");
          return "postrzyzyny";
        } }
      ]
    },
    postrzyzyny: {
      title: "Postrzy\u017Cyny",
      text: "Syn kniazia ko\u0144czy siedem wiosen. Na postrzy\u017Cynach go\u015B\u0107 ucina ch\u0142opcu pierwszy kosmyk w\u0142os\xF3w i zostaje jego opiekunem na ca\u0142e \u017Cycie. {Wodz} wybra\u0142 ciebie.",
      options: [
        { label: "Zosta\u0144 opiekunem ch\u0142opca: przymierze krwi", info: "sojusz (wsp\xF3lny widok, dary co minut\u0119)", cost: { gold: 100 }, go: (c) => {
          repAtLeast(c, REP_ALLY + 20, "zosta\u0142e\u015B opiekunem syna kniazia");
          return null;
        } },
        { label: "Przymierze handlowe: zbo\u017Ce za \u017Celazo", info: "sta\u0142a dostawa 40 \u017Cywno\u015Bci na minut\u0119, reputacja +20", cost: { iron: 100 }, go: (c) => {
          c.N.trade[c.team] = 40;
          rep(c, 20, "zawar\u0142e\u015B z nami przymierze handlowe");
          return null;
        } }
      ]
    },
    zemsta: {
      title: "Zemsta kniazia",
      text: "{Wodz} nie zapomni upokorzenia. Na wiecu postanowiono: wojowie {lud} rusz\u0105 na twoj\u0105 osad\u0119. Mo\u017Cesz jeszcze zap\u0142aci\u0107 g\u0142\xF3wszczyzn\u0119 albo zda\u0107 si\u0119 na miecz.",
      setup: (c) => {
        if (c.N.rep[c.team] > REP_HOSTILE - 10) c.N.rep[c.team] = REP_HOSTILE - 10;
        c.g.relationsChanged();
      },
      options: [
        { label: "Zap\u0142a\u0107 g\u0142\xF3wszczyzn\u0119", info: "pok\xF3j: reputacja wraca do zera", cost: { gold: 300 }, go: (c) => {
          rep(c, -c.N.rep[c.team], "zap\u0142aci\u0142e\u015B g\u0142\xF3wszczyzn\u0119");
          return null;
        } },
        { label: "Niech rozstrzygnie miecz", info: "zburz dw\xF3r kniazia, a plemi\u0119 z\u0142o\u017Cy ci ho\u0142d", go: () => "hold" }
      ]
    },
    hold: {
      title: "Miecz rozstrzyga",
      text: "Wojna z {lud} trwa. Gdy runie dw\xF3r kniazia, plemi\u0119 b\u0119dzie musia\u0142o z\u0142o\u017Cy\u0107 ci ho\u0142d.",
      goal: "kill",
      goalText: "Zburz dw\xF3r kniazia ({lud})",
      limit: 1500,
      setup: (c) => {
        c.q.blds = [c.N.chief];
        c.q.spot = [c.N.x, c.N.y];
      },
      fail: () => null,
      doneText: "Dw\xF3r kniazia p\u0142onie. Starszyzna {lud} wychodzi z chlebem i sol\u0105.",
      options: [
        { label: "Przyjmij ho\u0142d", info: "plemi\u0119 p\u0142aci danin\u0119 co minut\u0119", go: () => null },
        { label: "Ka\u017C odbudowa\u0107 dw\xF3r i zostaw ich w spokoju", info: "reputacja +20 u wszystkich lud\xF3w", go: (c) => {
          for (const o of c.nations.list) if (!o.gone) c.nations.change(c.g, o, c.team, o === c.N ? 30 : 10, "okaza\u0142e\u015B \u0142ask\u0119 pokonanym");
          return null;
        } }
      ]
    }
  }
};
var arabowie = {
  start: "studnia",
  steps: {
    studnia: {
      title: "Wyschni\u0119ta studnia",
      text: "Do twojej osady przybywa je\u017Adziec na zdro\u017Conym koniu: \xABPok\xF3j z tob\u0105. Studnia w oazie {lud} wysycha, a wielb\u0142\u0105dy padaj\u0105 z pragnienia. {Wodz} prosi o pomoc. Hojno\u015B\u0107 nigdy nie zostaje zapomniana.\xBB",
      options: [
        { label: "Po\u015Blij cie\u015Bli i drewno na now\u0105 cembrowin\u0119", info: "reputacja +15", cost: { wood: 200 }, go: (c) => {
          rep(c, 15, "pomog\u0142e\u015B pog\u0142\u0119bi\u0107 studni\u0119");
          return "kadzidlo";
        } },
        { label: "Po\u015Blij zbo\u017Ce dla ludzi i zwierz\u0105t", info: "reputacja +15", cost: { food: 150 }, go: (c) => {
          rep(c, 15, "nakarmi\u0142e\u015B nasze stada");
          return "kadzidlo";
        } },
        { label: "Odm\xF3w", info: "reputacja \u221210", go: (c) => {
          rep(c, -10, "odm\xF3wi\u0142e\u015B wody spragnionym");
          return null;
        } }
      ]
    },
    kadzidlo: {
      title: "Zaginiona karawana z kadzid\u0142em",
      text: "Karawana {lud} z kadzid\u0142em i jedwabiem utkn\u0119\u0142a w dzikich ost\u0119pach, osaczona przez wilki. {Wodz} prosi: oczy\u015B\u0107 drog\u0119 i odprowad\u017A wozy do oazy.",
      goal: "escort",
      goalText: "Przego\u0144 wilki i odprowad\u017A karawan\u0119 do oazy ({lud})",
      limit: 1e3,
      doneText: "Wozy wtaczaj\u0105 si\u0119 do oazy. Kobiety wznosz\u0105 okrzyki rado\u015Bci.",
      setup: (c) => {
        const p = c.g.spotNear(c.N.x, c.N.y, 22, 34) ?? [c.N.x + 20, c.N.y + 10];
        const [w] = c.g.spawnUnits(c.N.team, p[0], p[1], [["karawana", 1]]);
        const wolves = c.g.spawnUnits(c.g.beastTeam >= 0 ? c.g.beastTeam : c.N.team, p[0] + 2, p[1] + 2, [["wolf", 3]]);
        for (const u of wolves) {
          u.hx = p[0];
          u.hy = p[1];
        }
        c.q.units = w ? [w.id] : [];
        c.q.spot = [c.N.x, c.N.y + 3];
        c.g.story(c.team, "Karawana czeka, a\u017C wilki zostan\u0105 przegonione; potem sama ruszy do oazy.", c.N.team, "info", p);
        c.q.guards = wolves.map((u) => u.id);
      },
      fail: (c) => {
        rep(c, -10, "karawana z kadzid\u0142em przepad\u0142a");
        return null;
      },
      options: [
        { label: "Dw\xF3ch je\u017Ad\u017Ac\xF3w pustyni pojedzie ze mn\u0105", info: "2 \xD7 Je\u017Adziec pustyni, reputacja +15", go: (c) => {
          join(c, "beduin", 2);
          rep(c, 15, "ocali\u0142e\u015B nasz\u0105 karawan\u0119");
          return "przysiega";
        } },
        { label: "Kadzid\u0142o i z\u0142oto", info: "+250 z\u0142ota, reputacja +10", go: (c) => {
          res(c, { gold: 250 });
          rep(c, 10, "ocali\u0142e\u015B nasz\u0105 karawan\u0119");
          return "przysiega";
        } },
        { label: "Mapa pustyni: gdzie \u015Bpi\u0105 stra\u017Cnicy skarb\xF3w", info: "ods\u0142ania legowiska artefakt\xF3w, reputacja +10", go: (c) => {
          c.g.revealRelics(c.team);
          rep(c, 10, "ocali\u0142e\u015B nasz\u0105 karawan\u0119");
          return "przysiega";
        } }
      ]
    },
    przysiega: {
      title: "Chleb i s\xF3l",
      text: "{Wodz} zaprasza ci\u0119 do swojego namiotu. Kto zje z nim chleb i s\xF3l, ten jest jego go\u015Bciem i bratem, a go\u015B\u0107 jest \u015Bwi\u0119ty.",
      options: [
        { label: "Przysi\u0119gnij braterstwo", info: "sojusz (wsp\xF3lny widok, z\u0142oto co minut\u0119)", go: (c) => {
          repAtLeast(c, REP_ALLY + 20, "zjad\u0142e\u015B z nami chleb i s\xF3l");
          return null;
        } },
        { label: "Otw\xF3rz szlak handlowy przez oaz\u0119", info: "40 z\u0142ota na minut\u0119, kupcy +20", go: (c) => {
          c.N.trade[c.team] = 40;
          rep(c, 15, "otworzy\u0142e\u015B z nami szlak handlowy");
          const k = c.nations.list.find((n) => n.kind === "kupcy");
          if (k) c.nations.change(c.g, k, c.team, 20, "otworzy\u0142e\u015B szlak przez oaz\u0119");
          return null;
        } }
      ]
    }
  }
};
var klasztor = {
  start: "skryptorium",
  steps: {
    skryptorium: {
      title: "Skryptorium w ruinie",
      text: "{Wodz} pisze: \xABBurza zerwa\u0142a dach naszego skryptorium. Ksi\u0119gi, w kt\xF3rych spisujemy dzieje tej krainy, mokn\u0105. Wesprzyj nas, a twoje imi\u0119 trafi do kroniki.\xBB",
      options: [
        { label: "Po\u015Blij drewno i kamie\u0144", info: "reputacja +15", cost: { wood: 150, stone: 60 }, go: (c) => {
          rep(c, 15, "odbudowa\u0142e\u015B dach skryptorium");
          return "pomor";
        } },
        { label: "Po\u015Blij z\u0142oto", info: "reputacja +15", cost: { gold: 100 }, go: (c) => {
          rep(c, 15, "ufundowa\u0142e\u015B nowy dach skryptorium");
          return "pomor";
        } },
        { label: "Odm\xF3w", info: "reputacja \u22125", go: (c) => {
          rep(c, -5, "odm\xF3wi\u0142e\u015B pomocy mnichom");
          return null;
        } }
      ]
    },
    pomor: {
      title: "Pom\xF3r w dolinie",
      text: "Mnisi znaj\u0105 lek na gor\u0105czk\u0119, ale ziele ro\u015Bnie tylko na dalekiej polanie, kt\xF3r\u0105 zaznaczyli na mapie. Wy\u015Blij kogo\u015B po ziele, zanim pom\xF3r dotrze do twoich ch\u0142op\xF3w.",
      goal: "visit",
      goalText: "Wy\u015Blij jednostk\u0119 po ziele na oznaczon\u0105 polan\u0119",
      limit: 900,
      doneText: "Tw\xF3j wys\u0142annik wraca z nar\u0119czem ziela.",
      setup: (c) => {
        c.q.spot = c.g.spotNear(c.N.x, c.N.y, 26, 44) ?? [c.N.x + 26, c.N.y];
      },
      fail: (c) => {
        rep(c, -5, "ziele nie dotar\u0142o na czas");
        return null;
      },
      options: [
        { label: "Zatrzymaj zio\u0142a: twoi medycy si\u0119 ich naucz\u0105", info: "darmowa Medycyna, reputacja +5", go: (c) => {
          c.g.grantTech(c.team, "medycyna");
          rep(c, 5, "przynios\u0142e\u015B ziele z polany");
          return "kronika";
        } },
        { label: "Oddaj zio\u0142a klasztorowi", info: "mnich zamieszka w twojej osadzie i b\u0119dzie leczy\u0142, reputacja +20", go: (c) => {
          join(c, "mnich", 1);
          rep(c, 20, "odda\u0142e\u015B nam ziele na lek");
          return "kronika";
        } }
      ]
    },
    kronika: {
      title: "Kronika krainy",
      text: "{Wodz} otwiera przed tob\u0105 star\u0105 kronik\u0119. Zapisano w niej, gdzie przed wiekami ukryto relikwie i skarby tej ziemi, i co spotka\u0142o tych, kt\xF3rzy je zabrali.",
      options: [
        { label: "Ufunduj nowy relikwiarz", info: "b\u0142ogos\u0142awie\u0144stwo: rany twoich wojsk goj\u0105 si\u0119 same; reputacja +20", cost: { gold: 300 }, go: (c) => {
          if (!c.N.blessed.includes(c.team)) c.N.blessed.push(c.team);
          rep(c, 20, "ufundowa\u0142e\u015B relikwiarz");
          return null;
        } },
        { label: "Przepisz kronik\u0119: poznaj kryj\xF3wki artefakt\xF3w", info: "ods\u0142ania legowiska artefakt\xF3w, reputacja +5", go: (c) => {
          c.g.revealRelics(c.team);
          rep(c, 5, "kronikarze pracowali dla ciebie");
          return null;
        } }
      ]
    }
  }
};
var kupcy = {
  start: "clo",
  steps: {
    clo: {
      title: "C\u0142o od kupc\xF3w",
      text: "{Wodz} k\u0142ania si\u0119 nisko: \xABWieziemy bursztyn znad morza, futra, s\xF3l i srebro z dalekiego Po\u0142udnia. Ile za\u017C\u0105dasz za przejazd przez twoje ziemie?\xBB",
      options: [
        { label: "Niskie c\u0142o: niech przyje\u017Cd\u017Caj\u0105 cz\u0119sto", info: "20 z\u0142ota i towary z ka\u017Cdej wizyty, reputacja +10", go: (c) => {
          c.N.tariff[c.team] = 0;
          rep(c, 10, "ustali\u0142e\u015B niskie c\u0142o");
          return "eskorta";
        } },
        { label: "Wysokie c\u0142o", info: "70 z\u0142ota z ka\u017Cdej wizyty, reputacja \u221210 i spada z ka\u017Cd\u0105 wizyt\u0105", go: (c) => {
          c.N.tariff[c.team] = 1;
          rep(c, -10, "ustali\u0142e\u015B wysokie c\u0142o");
          return "eskorta";
        } },
        { label: "Zakaz wjazdu", info: "karawany omin\u0105 twoj\u0105 osad\u0119, reputacja \u221220", go: (c) => {
          c.N.tariff[c.team] = 2;
          rep(c, -20, "zamkn\u0105\u0142e\u015B przed nami drogi");
          return null;
        } }
      ]
    },
    eskorta: {
      title: "Eskorta przez puszcz\u0119",
      text: "Nast\u0119pna karawana {wodz} ma przejecha\u0107 przez puszcz\u0119, w kt\xF3rej grasuj\u0105 wilki. Kupiec prosi o eskort\u0119 a\u017C do celu i p\u0142aci srebrem.",
      goal: "escort",
      goalText: "Dopilnuj, by karawana dotar\u0142a do celu",
      limit: 900,
      doneText: "Karawana dociera ca\u0142a. Kupcy dziel\u0105 si\u0119 srebrem.",
      setup: (c) => {
        const home = c.g.homeOf(c.team);
        const car = c.nations.sendCaravan(c.g, c.N, c.team, true, home ? [home[0] + 3, home[1] + 5] : void 0);
        if (!car) return;
        car.quest = true;
        c.q.units = [car.unit];
        const dest = car.route[0];
        c.q.spot = dest;
        const u = c.g.unit(car.unit);
        if (u) {
          const mx = Math.round((u.x + dest[0]) / 2), my = Math.round((u.y + dest[1]) / 2);
          const wolves = c.g.spawnUnits(c.g.beastTeam >= 0 ? c.g.beastTeam : c.N.team, mx, my, [["wolf", 3]]);
          for (const w of wolves) {
            w.hx = mx;
            w.hy = my;
          }
        }
      },
      fail: (c) => {
        rep(c, -10, "karawana przepad\u0142a w puszczy");
        return null;
      },
      options: [
        { label: "Srebro", info: "+250 z\u0142ota, reputacja +10", go: (c) => {
          res(c, { gold: 250 });
          rep(c, 10, "eskortowa\u0142e\u015B nasz\u0105 karawan\u0119");
          return "faktoria";
        } },
        { label: "Miecz z dalekiego Po\u0142udnia dla bohatera", info: "Miecz runiczny, reputacja +10", go: (c) => {
          c.g.giveItemTo(c.team, "miecz");
          rep(c, 10, "eskortowa\u0142e\u015B nasz\u0105 karawan\u0119");
          return "faktoria";
        } }
      ]
    },
    faktoria: {
      title: "Faktoria",
      text: "Gildia chce za\u0142o\u017Cy\u0107 w twojej osadzie faktori\u0119: kantor, sk\u0142ad i stajni\u0119 dla koni. Zyskiem podzielimy si\u0119 uczciwie.",
      options: [
        { label: "Zgoda", info: "40 z\u0142ota na minut\u0119, reputacja +15", go: (c) => {
          c.N.trade[c.team] = 40;
          rep(c, 15, "pozwoli\u0142e\u015B za\u0142o\u017Cy\u0107 faktori\u0119");
          return null;
        } },
        { label: "Nie potrzebuj\u0119 obcych kupc\xF3w w grodzie", info: "reputacja \u22125", go: (c) => {
          rep(c, -5, "odm\xF3wi\u0142e\u015B nam faktorii");
          return null;
        } }
      ]
    }
  }
};
var STORIES = { slowianie, arabowie, klasztor, kupcy };

// src/sim/nations.ts
var NATION_LIST = ["slowianie", "arabowie", "klasztor", "kupcy"];
var NATIONS = {
  slowianie: {
    names: ["Wi\u015Blanie", "L\u0119dzianie", "\u015Al\u0119\u017Canie", "Dul\u0119bowie", "Bu\u017Canie", "Opolanie"],
    leaders: ["knia\u017A M\u015Bciw\xF3j", "knia\u017A Siemomys\u0142", "knia\u017A Bolemir", "knia\u017A Dobromir", "knia\u017A Ziemowit", "knia\u017A Lestek"],
    people: "plemi\u0119 s\u0142owia\u0144skie",
    info: "Gr\xF3d z dworem kniazia i gontyn\u0105 Peruna. Dumni wojownicy, pami\u0119tliwi i hojni dla druh\xF3w.",
    color: 6
  },
  arabowie: {
    names: ["Banu Kamar", "Banu Nad\u017Cm", "Banu Rih", "Banu Sahra"],
    leaders: ["szejk Ra\u0161id", "szejk Zajd", "szejk Tarik", "szejk Hamid"],
    people: "plemi\u0119 z pustyni",
    info: "Oaza z namiotami i studni\u0105. Je\u017Ad\u017Acy pustyni, kupcy kadzid\u0142a; go\u015Bcinno\u015B\u0107 jest u nich \u015Bwi\u0119tym prawem.",
    color: 7
  },
  klasztor: {
    names: ["Opactwo na \u0141ysej G\xF3rze", "Opactwo \u015Awi\u0119tego Krzy\u017Ca", "Klasztor nad Jeziorem"],
    leaders: ["opat Bonifacy", "opat Gerward", "przeorysza Dobros\u0142awa"],
    people: "mnisi",
    info: "Lecz\u0105 rannych, spisuj\u0105 dzieje krainy i strzeg\u0105 starych ksi\u0105g. Nigdy nie chwytaj\u0105 za bro\u0144.",
    color: 8
  },
  kupcy: {
    names: ["Gildia Szlaku Bursztynowego"],
    leaders: ["Ibrahim ibn Jakub", "kupiec Wolimir", "kupiec Hasan z Kordoby"],
    people: "kupcy",
    info: "Karawany z bursztynem, sol\u0105 i srebrem kr\u0105\u017C\u0105 mi\u0119dzy osadami. P\u0142ac\u0105 za spokojn\u0105 drog\u0119.",
    color: 9
  }
};
var REP_HOSTILE = -30;
var REP_FRIEND = 30;
var REP_ALLY = 60;
function repStatus(rep2, lord) {
  if (lord) return "ho\u0142downik";
  return rep2 <= REP_HOSTILE ? "wrogi" : rep2 < 0 ? "nieufny" : rep2 < REP_FRIEND ? "neutralny" : rep2 < REP_ALLY ? "przyjazny" : "sojusznik";
}
var WARRIORS = {
  slowianie: { type: "woj", cap: 7, every: 45 },
  arabowie: { type: "beduin", cap: 6, every: 50 },
  klasztor: { type: "mnich", cap: 4, every: 90 },
  kupcy: null
};
var Nations = class {
  list = [];
  /** Drużyna → lud (dla szybkiego sprawdzania relacji). */
  byTeam = /* @__PURE__ */ new Map();
  /** Kto ostatnio ranił jednostkę lub budynek ludu (id → drużyna). */
  blame = /* @__PURE__ */ new Map();
  rng;
  constructor(seed) {
    this.rng = new Rng((seed ^ 2050855365) >>> 0);
  }
  /** Rozmieszcza ludy na mapie (osady z dala od baz graczy i od siebie). */
  setup(g, firstTeam) {
    const seed = g.world.gen.seedNum >>> 0;
    const kinds = NATION_LIST;
    kinds.forEach((kind, i) => {
      const def = NATIONS[kind], team = firstTeam + i;
      const N = {
        kind,
        team,
        name: def.names[(seed + i * 7) % def.names.length],
        leader: def.leaders[(seed >>> 3) % def.leaders.length],
        x: -1,
        y: -1,
        rep: g.players.map(() => 0),
        memory: [],
        lord: -1,
        chief: -1,
        spawnAt: 60,
        raidAt: g.players.map(() => 0),
        giftAt: 0,
        trade: g.players.map(() => 0),
        tariff: g.players.map(() => -1),
        quests: [],
        done: [],
        caravans: [],
        caravanAt: 100 + i * 20,
        blessed: [],
        gone: false
      };
      g.names[team] = N.name;
      this.list.push(N);
      this.byTeam.set(team, N);
    });
    const taken = [];
    for (const N of this.list) {
      if (N.kind === "kupcy") continue;
      const spot = g.findSettlement(taken);
      if (!spot) {
        N.gone = true;
        continue;
      }
      taken.push(spot);
      [N.x, N.y] = spot;
      this.buildSettlement(g, N);
    }
    for (const N of this.list) if (!N.gone && N.kind !== "kupcy") this.buildPort(g, N, N.x, N.y, 18);
    const K = this.list.find((n) => n.kind === "kupcy");
    if (K) {
      const c = this.coastSpot(g);
      if (c) this.buildPort(g, K, c[0], c[1], 2);
    }
  }
  buildPort(g, N, x, y, R) {
    for (let r = 2; r <= R; r++) for (let k = 0; k < 8 * r; k++) {
      const a = k / (8 * r) * Math.PI * 2, px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (!g.canPlace("przystan", px, py, N.team)) continue;
      N.port = g.addBuilding("przystan", N.team, px, py, true).id;
      return;
    }
  }
  /** Wybrzeże daleko od zamków graczy i osad ludów (bez losowania: siatka punktów). */
  coastSpot(g) {
    const w = g.world, step = Math.max(6, Math.floor(w.size / 40)), c = w.size / 2;
    const away = [...g.spawns, ...this.list.filter((n) => !n.gone && n.kind !== "kupcy").map((n) => [n.x, n.y])];
    let best = null, bs = -Infinity;
    for (let y = 8; y < w.size - 8; y += step) for (let x = 8; x < w.size - 8; x += step) {
      if (!g.canPlace("przystan", x, y, 0)) continue;
      const d = Math.min(60, ...away.map(([ax, ay]) => Math.hypot(ax - x, ay - y)));
      if (d < 24) continue;
      const s = d * 1e3 - Math.hypot(x - c, y - c);
      if (s > bs) {
        bs = s;
        best = [x, y];
      }
    }
    return best;
  }
  buildSettlement(g, N) {
    const { x, y, team } = N;
    g.clearArea(x - 6, y - 6, 13);
    const put = (kind, dx, dy) => g.addBuilding(kind, team, x + dx, y + dy, true);
    let chief;
    if (N.kind === "slowianie") {
      chief = put("dwor", -1, -1);
      put("gontyna", 3, -4);
      put("chata", -5, -3);
      put("chata", -4, 3);
      put("chata", 3, 3);
      g.spawnUnits(team, x, y + 4, [["kniaz", 1], ["woj", 5]]);
    } else if (N.kind === "arabowie") {
      chief = put("namiot_szejka", -1, -1);
      put("studnia", 3, -3);
      put("namiot", -5, -2);
      put("namiot", -3, 3);
      put("namiot", 3, 2);
      g.spawnUnits(team, x, y + 4, [["szejk", 1], ["beduin", 4]]);
    } else {
      chief = put("klasztor", -1, -1);
      put("chata", 3, 2);
      g.spawnUnits(team, x, y + 4, [["mnich", 4]]);
    }
    N.chief = chief.id;
    for (const u of g.units) if (u.team === team) {
      u.hx = x;
      u.hy = y;
    }
  }
  of(team) {
    return this.byTeam.get(team);
  }
  /** Relacje: lud i gracz są przyjaciółmi przy reputacji sojuszu albo hołdzie. */
  friends(N, team) {
    return N.lord === team || (N.rep[team] ?? 0) >= REP_ALLY;
  }
  hostile(N, team) {
    return N.lord !== team && (N.rep[team] ?? 0) <= REP_HOSTILE;
  }
  /** Zmiana reputacji z wpisem do pamięci ludu i do kroniki gracza. */
  change(g, N, team, d, text, quiet = false) {
    if (!g.players[team] || N.gone) return;
    const before = N.rep[team];
    N.rep[team] = Math.max(-100, Math.min(100, before + d));
    N.memory.push({ t: g.time, team, text, d });
    if (N.memory.length > 40) N.memory.splice(0, N.memory.length - 40);
    if (!quiet && !g.players[team].ai) {
      const s0 = repStatus(before, false), s1 = repStatus(N.rep[team], false);
      g.story(team, `${N.name}: ${text} (${d > 0 ? "+" : ""}${d}${s0 !== s1 ? `, teraz: ${s1}` : ""})`, N.team);
    }
    g.relationsChanged();
  }
  /** Wypowiedzenie wojny ludowi przez gracza. */
  declareWar(g, N, team) {
    if (N.lord === team) N.lord = -1;
    (N.war ??= []).includes(team) || N.war.push(team);
    this.change(g, N, team, Math.min(-5, REP_HOSTILE - 15 - N.rep[team]), "wypowiedzia\u0142e\u015B nam wojn\u0119");
  }
  /** Dar dla ludu: 100 surowca to +5 reputacji (najwyżej +15 za raz). */
  gift(g, N, team, res2, amount) {
    const d = Math.max(1, Math.min(15, Math.round(amount / 20)));
    this.change(g, N, team, d, `przyj\u0119li dar: ${amount} ${RES_GENITIVE[res2]}`);
  }
  // ---------- co sekundę ----------
  update(g) {
    if (g.steps % 30) return;
    const t = g.time;
    for (const N of this.list) {
      if (N.gone) continue;
      const chief = g.building(N.chief);
      const mine = g.units.filter((u) => u.team === N.team && u.hp > 0);
      if (g.steps % (30 * 90) === 0) N.rep.forEach((r, i) => {
        if (r < 0) N.rep[i] = r + 1;
      });
      for (const team of N.wed ?? []) if (N.rep[team] < REP_ALLY) N.rep[team] = REP_ALLY;
      if (g.steps % (30 * 120) === 0) g.players.forEach((P, team) => {
        if (!P.faith) return;
        const F = FAITHS[P.faith];
        if (F.likes.includes(N.kind) && N.rep[team] < 70) N.rep[team] = Math.min(70, N.rep[team] + 2);
        if (F.dislikes.includes(N.kind) && N.rep[team] > -20 && !(N.wed ?? []).includes(team)) N.rep[team] -= 1;
      });
      if (N.kind === "kupcy") {
        this.updateCaravans(g, N);
        this.updateQuests(g, N);
        continue;
      }
      const W = WARRIORS[N.kind];
      if (W && chief && t >= N.spawnAt && N.lord < 0) {
        N.spawnAt = t + W.every;
        if (mine.filter((u) => u.type === W.type).length < W.cap) {
          for (const u of g.spawnUnits(N.team, N.x, N.y + 3, [[W.type, 1]])) {
            u.hx = N.x;
            u.hy = N.y;
          }
        }
      }
      this.guard(g, N, mine);
      if (N.kind === "klasztor") this.updateMonks(g, N, mine);
      else this.updateRaids(g, N, mine);
      this.updateGifts(g, N);
      this.updateQuests(g, N);
    }
    for (const N of this.list) for (const team of N.blessed) for (const u of g.units) if (u.team === team && u.hp > 0 && u.hp < u.maxHp && !UNITS[u.type].animal) u.hp = Math.min(u.maxHp, u.hp + 1);
    for (const N of this.list) this.triggerChains(g, N);
  }
  /** Wojownicy wracają do osady, gdy nie mają nic do roboty. */
  guard(g, N, mine) {
    const questUnits = new Set(N.quests.flatMap((q) => q.units));
    for (const u of mine) {
      if (u.order.k !== "idle" || questUnits.has(u.id) || UNITS[u.type].civil && u.type === "karawana") continue;
      if (Math.hypot(u.x - N.x, u.y - N.y) > 9) g.command(N.team, { t: "move", ids: [u.id], x: N.x + (u.id % 5 - 2), y: N.y + 3 + (u.id >> 2) % 3 });
    }
  }
  /** Mnisi chodzą po okolicy klasztoru; leczenie robi gra (zdolność `heals`). */
  updateMonks(g, N, mine) {
    for (const u of mine) {
      if (u.order.k !== "idle" || this.rng.next() > 0.08) continue;
      const a = this.rng.next() * Math.PI * 2, r = 2 + this.rng.next() * 5;
      g.command(N.team, { t: "move", ids: [u.id], x: Math.round(N.x + Math.cos(a) * r), y: Math.round(N.y + Math.sin(a) * r) });
    }
  }
  /** Wrogi lud wyprawia się na osadę gracza; zwiadowcy uprzedzają, skąd nadchodzi. */
  updateRaids(g, N, mine) {
    const warriors = mine.filter((u) => !UNITS[u.type].civil && u.type !== "kniaz" && u.type !== "szejk");
    for (let team = 0; team < g.players.length; team++) {
      if (!g.contender(team) || g.defeated[team] || !this.hostile(N, team) || g.time < N.raidAt[team] || g.time < g.peaceUntil && !N.war?.includes(team)) continue;
      if (warriors.filter((u) => u.order.k === "idle").length < 4) continue;
      const target = g.buildings.filter((b) => b.team === team).sort((a, b) => Math.hypot(a.x - N.x, a.y - N.y) - Math.hypot(b.x - N.x, b.y - N.y))[0];
      if (!target) continue;
      N.raidAt[team] = g.time + (g.pace === "umiarkowane" ? 240 : 420);
      const party = warriors.filter((u) => u.order.k === "idle").slice(0, Math.max(3, warriors.length - 2));
      g.command(N.team, { t: "amove", ids: party.map((u) => u.id), x: target.x, y: target.y + target.size });
      g.story(team, `Zwiadowcy donosz\u0105: ${party.length} wojownik\xF3w (${N.name}) nadci\u0105ga ${compass(target.x - N.x, target.y - N.y)}!`, N.team, "alert", [N.x, N.y]);
    }
  }
  /** Przyjaciele i hołdownicy przysyłają dary i dostawy. */
  updateGifts(g, N) {
    if (g.steps % (30 * 60)) return;
    for (let team = 0; team < g.players.length; team++) {
      const P = g.players[team];
      if (!P || !g.contender(team) || this.hostile(N, team)) continue;
      const give = {};
      if (N.lord === team) {
        give.food = 40;
        give.gold = 20;
      }
      if (N.trade[team]) {
        const r = N.kind === "slowianie" ? "food" : "gold";
        give[r] = (give[r] ?? 0) + N.trade[team];
      }
      if (N.rep[team] >= REP_ALLY && N.lord !== team && g.time >= N.giftAt) {
        if (N.kind === "slowianie") {
          give.food = (give.food ?? 0) + 60;
          give.wood = (give.wood ?? 0) + 40;
        } else if (N.kind === "arabowie") give.gold = (give.gold ?? 0) + 50;
        else if (N.kind === "klasztor") give.food = (give.food ?? 0) + 40;
      }
      const keys = Object.keys(give);
      if (!keys.length) continue;
      for (const r of keys) P.res[r] += give[r];
      if (!P.ai) g.story(team, `${N.name} przysy\u0142aj\u0105 ${keys.map((r) => `${give[r]} ${RES_GENITIVE[r]}`).join(", ")}`, N.team);
    }
  }
  // ---------- kupcy ----------
  updateCaravans(g, N) {
    const t = g.time;
    for (const c of N.caravans.slice()) {
      const u = g.unit(c.unit);
      if (!u || u.hp <= 0) {
        N.caravans.splice(N.caravans.indexOf(c), 1);
        continue;
      }
      const esc = c.escorts.map((id) => g.unit(id)).filter((e) => !!e && e.hp > 0);
      for (const e of esc) if (e.order.k === "idle" && Math.hypot(e.x - u.x, e.y - u.y) > 2.5) g.command(N.team, { t: "move", ids: [e.id], x: Math.floor(u.x), y: Math.floor(u.y) });
      const [tx, ty] = c.route[c.leg];
      if (Math.hypot(u.x - tx - 0.5, u.y - ty - 0.5) < 3.5) {
        this.arrive(g, N, c);
        c.leg++;
        if (c.leg >= c.route.length) {
          for (const v of [u, ...esc]) g.vanish(v);
          N.caravans.splice(N.caravans.indexOf(c), 1);
          continue;
        }
        g.command(N.team, { t: "move", ids: [u.id], x: c.route[c.leg][0], y: c.route[c.leg][1] });
      } else if (u.order.k === "idle") {
        g.command(N.team, { t: "move", ids: [u.id], x: tx, y: ty });
      }
      if (t - c.since > 420 && !c.quest) {
        for (const v of [u, ...esc]) g.vanish(v);
        N.caravans.splice(N.caravans.indexOf(c), 1);
      }
    }
    if (t < N.caravanAt || N.caravans.length >= 2) return;
    N.caravanAt = t + 150 + this.rng.next() * 60;
    this.sendCaravan(g, N, -1, false);
  }
  /** Wysyła karawanę: z brzegu mapy do osady gracza (wg reputacji i cła), potem do plemienia i znów na brzeg. */
  sendCaravan(g, N, forTeam, quest, from) {
    const stops = [];
    const teams = forTeam >= 0 ? [forTeam] : g.players.map((_, i) => i).filter((i) => g.contender(i) && !g.defeated[i] && !this.hostile(N, i) && N.tariff[i] !== 2);
    if (!teams.length && forTeam < 0) return null;
    const pick2 = teams[Math.floor(this.rng.next() * teams.length)];
    const town = g.buildings.find((b) => b.team === pick2 && b.kind === "market" && b.done) ?? g.buildings.find((b) => b.team === pick2 && b.kind === "townhall");
    if (town) stops.push([town.x + 1, town.y + town.size + 1, pick2]);
    const villages = this.list.filter((v2) => (v2.kind === "slowianie" || v2.kind === "arabowie") && !v2.gone && g.building(v2.chief));
    const v = villages[Math.floor(this.rng.next() * villages.length)];
    if (v) stops.push([v.x, v.y + 4, -1]);
    const start = from ?? g.edgeSpot(this.rng.next());
    const end = g.edgeSpot(this.rng.next());
    if (!start || !end || !stops.length) return null;
    if (quest) stops.splice(0, stops.length - 1, ...stops.slice(-1));
    const [wagon] = g.spawnUnits(N.team, start[0], start[1], [["karawana", 1]]);
    if (!wagon) return null;
    const escorts = g.spawnUnits(N.team, start[0], start[1], [["crossbowman", quest ? 1 : 2]]);
    const c = { unit: wagon.id, escorts: escorts.map((e) => e.id), route: [...stops.map((s) => [s[0], s[1]]), end], leg: 0, visit: stops[0][2], since: g.time, quest };
    N.caravans.push(c);
    g.command(N.team, { t: "move", ids: [wagon.id], x: c.route[0][0], y: c.route[0][1] });
    return c;
  }
  /** Karawana dotarła do przystanku: handel z osadą gracza. */
  arrive(g, N, c) {
    const [x, y] = c.route[c.leg];
    const team = g.buildings.find((b) => g.contender(b.team) && Math.hypot(b.x + b.size / 2 - x, b.y + b.size / 2 - y) < 5)?.team;
    if (team === void 0 || this.hostile(N, team)) return;
    const P = g.players[team];
    const tariff = N.tariff[team];
    const toll = tariff === 0 ? 20 : tariff === 1 ? 70 : 35;
    const goods = ["food", "wood", "stone", "iron"][Math.floor(this.rng.next() * 4)];
    const amount = g.buildings.some((b) => b.team === team && b.kind === "market" && b.done) ? 120 : 60;
    P.res.gold += toll;
    P.res[goods] += amount;
    if (!P.ai) g.story(team, `Karawana (${N.leader}) zawita\u0142a do osady: c\u0142o ${toll} z\u0142ota i ${amount} ${RES_GENITIVE[goods]} na wymian\u0119`, N.team);
    if (tariff === 1) this.change(g, N, team, -2, "zap\u0142acili wysokie c\u0142o", true);
    else this.change(g, N, team, tariff === 0 ? 3 : 1, "udany handel w twojej osadzie", true);
    if (!P.ai && !N.quests.some((q) => q.team === team) && !N.done.includes(team)) this.startChain(g, N, team);
  }
  // ---------- historie ----------
  triggerChains(g, N) {
    if (N.gone || N.kind === "kupcy") return;
    for (let team = 0; team < g.players.length; team++) {
      const P = g.players[team];
      if (!P || P.ai || !g.active[team] || g.defeated[team] || N.done.includes(team) || N.quests.some((q) => q.team === team) || this.hostile(N, team)) continue;
      const idx = NATION_LIST.indexOf(N.kind);
      const near = g.units.some((u) => u.team === team && Math.hypot(u.x - N.x, u.y - N.y) < 16);
      if (near || g.time >= 240 + idx * 100) this.startChain(g, N, team);
    }
  }
  startChain(g, N, team) {
    this.enter(g, N, { team, step: STORIES[N.kind].start, phase: "choice", spot: null, units: [], blds: [], guards: [], until: 0, since: g.time });
  }
  ctx(g, N, q) {
    return { g, N, team: q.team, q, nations: this };
  }
  /** Wejście w krok historii: przygotowanie, opowieść w kronice, cel albo karta decyzji. */
  enter(g, N, q) {
    const st = STORIES[N.kind].steps[q.step];
    if (!N.quests.includes(q)) N.quests.push(q);
    q.since = g.time;
    q.units = [];
    q.blds = [];
    q.guards = [];
    q.spot = null;
    q.phase = st.goal ? "goal" : "choice";
    q.until = st.limit ? g.time + st.limit : 0;
    st.setup?.(this.ctx(g, N, q));
    g.story(q.team, `${st.title}. ${fillText(st.text, N, g.names[q.team])}`, N.team, "info", q.spot ?? (N.x >= 0 ? [N.x, N.y] : void 0));
  }
  finish(N, q) {
    N.quests.splice(N.quests.indexOf(q), 1);
    if (!N.done.includes(q.team)) N.done.push(q.team);
  }
  updateQuests(g, N) {
    for (const q of N.quests.slice()) {
      const st = STORIES[N.kind].steps[q.step];
      if (q.phase !== "goal") continue;
      const c = this.ctx(g, N, q);
      let ok = false, failed = false;
      if (st.goal === "visit" && q.spot) ok = g.units.some((u) => u.team === q.team && u.hp > 0 && Math.hypot(u.x - q.spot[0] - 0.5, u.y - q.spot[1] - 0.5) < 3.5);
      else if (st.goal === "kill") ok = q.units.every((id) => !g.unit(id)) && q.blds.every((id) => !g.building(id));
      else if (st.goal === "escort") {
        const w = g.unit(q.units[0]);
        if (!w) failed = true;
        else {
          ok = !!q.spot && Math.hypot(w.x - q.spot[0] - 0.5, w.y - q.spot[1] - 0.5) < 4;
          if (!ok && q.spot && w.order.k === "idle" && q.guards.every((id) => !g.unit(id)) && !N.caravans.some((c2) => c2.unit === w.id)) g.command(N.team, { t: "move", ids: [w.id], x: q.spot[0], y: q.spot[1] });
        }
      }
      if (!ok && !failed && q.until && g.time > q.until) failed = true;
      if (failed) {
        const next = st.fail?.(c) ?? null;
        if (next) {
          q.step = next;
          this.enter(g, N, q);
        } else this.finish(N, q);
        continue;
      }
      if (ok) {
        st.done?.(c);
        q.phase = "choice";
        if (st.doneText) g.story(q.team, fillText(st.doneText, N, g.names[q.team]), N.team);
      }
    }
  }
  /** Gracz wybiera opcję na karcie decyzji. */
  choose(g, team, nationTeam, option) {
    const N = this.of(nationTeam);
    const q = N?.quests.find((x) => x.team === team && x.phase === "choice");
    if (!N || !q) return;
    const st = STORIES[N.kind].steps[q.step];
    const opt = st.options[option];
    const c = this.ctx(g, N, q);
    if (!opt || opt.when && !opt.when(c)) return;
    if (opt.cost && !g.tryPay(team, opt.cost)) return;
    const next = opt.go(c);
    if (next) {
      q.step = next;
      this.enter(g, N, q);
    } else this.finish(N, q);
  }
  /** Dostępność opcji dla interfejsu (bitmaska). */
  optionMask(g, N, q) {
    const st = STORIES[N.kind].steps[q.step], c = this.ctx(g, N, q);
    return st.options.reduce((m, o, i) => !o.when || o.when(c) ? m | 1 << i : m, 0);
  }
  // ---------- zdarzenia z gry ----------
  /** Ktoś zranił jednostkę lub budynek ludu. */
  hit(id, attacker) {
    this.blame.set(id, attacker);
  }
  /** Jednostka padła: kradzież karawany, zabity wódz, pokonane bestie przy osadzie. */
  unitDied(g, u) {
    const by = this.blame.get(u.id);
    this.blame.delete(u.id);
    const N = this.of(u.team);
    if (N && by !== void 0 && g.contender(by)) {
      if (u.type === "karawana") {
        g.players[by].res.gold += 150;
        g.players[by].res.food += 100;
        this.change(g, N, by, -40, "obrabowa\u0142e\u015B karawan\u0119");
        for (const o of this.list) if (o !== N && !o.gone) this.change(g, o, by, -10, "wie\u015B\u0107 o napa\u015Bci na kupc\xF3w niesie si\u0119 po krainie");
      } else if (u.type === "mnich") {
        for (const o of this.list) if (!o.gone) this.change(g, o, by, o === N ? -30 : -15, "zabi\u0142e\u015B bezbronnego mnicha");
      } else if (u.type === "kniaz" || u.type === "szejk") this.change(g, N, by, -20, `poleg\u0142 nasz w\xF3dz, ${N.leader}`);
    }
    if (UNITS[u.type].beast && by !== void 0 && g.contender(by)) {
      for (const o of this.list) if (!o.gone && o.x >= 0 && Math.hypot(u.x - o.x, u.y - o.y) < 16) this.change(g, o, by, 3, "ubi\u0142e\u015B besti\u0119 gro\u017C\u0105c\u0105 naszej osadzie");
    }
  }
  /** Budynek ludu zburzony: siedziba plemienia oznacza hołd, klasztor świętokradztwo. */
  buildingDestroyed(g, b) {
    const by = this.blame.get(b.id);
    this.blame.delete(b.id);
    const N = this.of(b.team);
    if (!N || b.id !== N.chief || by === void 0 || !g.contender(by)) return;
    if (N.kind === "klasztor") {
      N.gone = true;
      for (const o of this.list) if (!o.gone) this.change(g, o, by, -40, `spali\u0142e\u015B ${N.name}: \u015Bwi\u0119tokradztwo!`);
      g.story(-1, `${N.name} leg\u0142o w gruzach. Kroniki krainy sp\u0142on\u0119\u0142y razem z nim.`, N.team, "alert");
      for (const u of g.units) if (u.team === N.team) g.vanish(u);
      return;
    }
    N.lord = by;
    N.rep[by] = Math.max(N.rep[by], REP_ALLY + 5);
    N.memory.push({ t: g.time, team: by, text: "zburzy\u0142e\u015B siedzib\u0119 wodza i przyj\u0105\u0142e\u015B ho\u0142d", d: 0 });
    for (const o of this.list) if (o !== N && !o.gone) this.change(g, o, by, -15, `${N.name} musieli z\u0142o\u017Cy\u0107 ci ho\u0142d`, true);
    g.story(-1, `${N.name} sk\u0142adaj\u0105 ho\u0142d: ${g.names[by]} jest teraz ich panem. Co minut\u0119 b\u0119d\u0105 p\u0142aci\u0107 danin\u0119.`, N.team, "alert");
    g.relationsChanged();
  }
  save() {
    return { list: this.list, rng: this.rng.state };
  }
  load(d) {
    this.list = d.list;
    this.rng.state = d.rng >>> 0;
    this.byTeam = new Map(this.list.map((N) => [N.team, N]));
  }
};
function compass(dx, dy) {
  const sx = dx - dy, sy = dx + dy;
  const a = Math.atan2(sy, sx);
  const dirs = ["ze wschodu", "z po\u0142udniowego wschodu", "z po\u0142udnia", "z po\u0142udniowego zachodu", "z zachodu", "z p\xF3\u0142nocnego zachodu", "z p\xF3\u0142nocy", "z p\xF3\u0142nocnego wschodu"];
  const i = Math.round((a + Math.PI) / (Math.PI / 4)) % 8;
  return dirs[i];
}
function nationsView(g, team) {
  const NS = g.nations;
  if (!NS) return { nations: [], quests: [] };
  const nations = NS.list.map((N) => ({
    team: N.team,
    kind: N.kind,
    name: N.name,
    leader: N.leader,
    x: N.x,
    y: N.y,
    rep: N.rep[team] ?? 0,
    lord: N.lord,
    gone: N.gone,
    trade: N.trade[team] ?? 0,
    tariff: N.tariff[team] ?? -1,
    blessed: N.blessed.includes(team),
    memory: N.memory.filter((m) => m.team === team).slice(-5).map((m) => ({ t: Math.round(m.t), text: m.text, d: m.d }))
  }));
  const quests = [];
  for (const N of NS.list) for (const q of N.quests) if (q.team === team) {
    quests.push({ nation: N.team, step: q.step, phase: q.phase, spot: q.spot, left: q.until ? Math.max(0, Math.round(q.until - g.time)) : -1, mask: NS.optionMask(g, N, q) });
  }
  return { nations, quests };
}

// src/sim/trade.ts
var TRADE_GOODS = {
  slowianie: { name: "futra, mi\xF3d i wosk", res: { food: 35, wood: 20 }, item: "mikstura" },
  arabowie: { name: "kadzid\u0142o i przyprawy", res: { gold: 25 }, item: "amulet" },
  klasztor: { name: "wino, zio\u0142a i ksi\u0119gi", res: { food: 20, gold: 10 }, item: "zwoj" },
  kupcy: { name: "bursztyn, s\xF3l i srebro", res: { iron: 20, stone: 20 }, item: "pierscien" },
  gracz: { name: "towary sojusznika", res: {}, item: "eliksir" }
};
function tradeLoad(kind, dist) {
  const pay = { gold: Math.round(4 + dist * 0.4) };
  const k = Math.max(0.25, Math.min(2, dist / 100));
  for (const [r, v] of Object.entries(TRADE_GOODS[kind].res)) pay[r] = (pay[r] ?? 0) + Math.round(v * k);
  return pay;
}
var RARE_CHANCE = 0.08;
var TRADE_REP_CAP = REP_FRIEND + 10;
function tradePartner(g, team, b) {
  if (b.kind !== "przystan" || !b.done || b.team === team || b.hp <= 0) return null;
  const N = g.nations?.of(b.team);
  if (N) return N.gone || g.nations.hostile(N, team) ? null : { kind: N.kind, name: N.name };
  if (g.contender(b.team) && g.friends(team, b.team)) return { kind: "gracz", name: g.names[b.team] };
  return null;
}
function tradePorts(g, team) {
  return g.buildings.filter((b) => tradePartner(g, team, b));
}
var SUPPLY_REF = { food: 900, wood: 900, stone: 500, iron: 400 };
function marketTarget(g, r) {
  const teams = g.players.map((_, t) => t).filter((t) => g.contender(t) && !g.defeated[t]);
  if (!teams.length) return BASE_PRICE[r];
  const avg = teams.reduce((s, t) => s + g.players[t].res[r], 0) / teams.length;
  const ref = SUPPLY_REF[r];
  const k = Math.pow(ref / Math.max(50, avg), 0.35);
  return BASE_PRICE[r] * Math.max(0.7, Math.min(1.5, k));
}

// src/sim/patrons.ts
var PATRON_LIST = ["perun", "weles", "mokosza", "swarog", "wojciech", "florian", "jerzy", "kinga"];
var PATRONS = {
  perun: { name: "Perun", faith: "dawni", power: "Grom Peruna", target: true, radius: 2, dur: 0, info: "nad wskazanym miejscem zbiera si\u0119 chmura, a po p\xF3\u0142torej sekundy bije piorun: 50 obra\u017Ce\u0144 najwy\u017Cej dziesi\u0119ciu wrogom (budynkom 40) i kr\xF3tkie og\u0142uszenie" },
  weles: { name: "Weles", faith: "dawni", power: "Strach Welesa", target: true, radius: 6, dur: 0, info: "wrogowie we wskazanym miejscu trac\u0105 ducha (morale spada do 20; przy chor\u0105gwi tylko o 45): bij\u0105 s\u0142abiej i \u0142atwo pierzchaj\u0105" },
  mokosza: { name: "Mokosza", faith: "dawni", power: "Urodzaj Mokoszy", target: false, dur: 180, info: "od razu 350 \u017Cywno\u015Bci, a przez 3 minuty \u017Cywno\u015B\u0107 zbiera si\u0119 o 30% szybciej" },
  swarog: { name: "Swar\xF3g", faith: "dawni", power: "Ku\u017Ania Swaroga", target: false, dur: 45, info: "przez 45 sekund ca\u0142e wojsko ma +2 pancerza" },
  wojciech: { name: "\u015Bw. Wojciech", faith: "chrzest", power: "Cud uzdrowienia", target: true, radius: 9, dur: 0, info: "wojsko i ch\u0142opi, twoi i sojusznik\xF3w, w szerokim kr\u0119gu odzyskuj\u0105 70% zdrowia i pe\u0142ni\u0119 ducha" },
  florian: { name: "\u015Bw. Florian", faith: "chrzest", power: "Opieka Floriana", target: false, dur: 180, info: "gasi wszystkie po\u017Cary, naprawia budynki o 40% i przez 3 minuty nic twojego si\u0119 nie zapali" },
  jerzy: { name: "\u015Bw. Jerzy", faith: "chrzest", power: "Znak Jerzego", target: false, dur: 120, info: "przez 2 minuty wojsko bije o 30% mocniej, a bestie, potwory i nieumar\u0142ych o 45%" },
  kinga: { name: "\u015Bw. Kinga", faith: "chrzest", power: "Dar Kingi", target: false, dur: 180, info: "od razu 120 z\u0142ota, 120 kamienia i 80 \u017Celaza, a przez 3 minuty kopie si\u0119 o 30% szybciej" }
};
var PATRON_CD = 720;
var PERUN_DELAY = 1.5;
var PERUN_DMG = 50;
var PERUN_MAX = 10;
var PERUN_MISS_CD = 60;
var PATRON_GIFT = { mokosza: { food: 350 }, kinga: { gold: 120, stone: 120, iron: 80 } };
var patronsOf = (f) => PATRON_LIST.filter((p) => PATRONS[p].faith === f);

// src/sim/noise.ts
var F2 = 0.5 * (Math.sqrt(3) - 1);
var G2 = (3 - Math.sqrt(3)) / 6;
var GRAD = [1, 1, -1, 1, 1, -1, -1, -1, 1, 0, -1, 0, 0, 1, 0, -1];
var Simplex = class {
  perm = new Uint8Array(512);
  constructor(seed) {
    const rnd = mulberry32(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
  }
  /** Wartość w przybliżeniu z zakresu [-1, 1]. */
  noise(xin, yin) {
    const perm = this.perm;
    const s = (xin + yin) * F2;
    const i = Math.floor(xin + s), j = Math.floor(yin + s);
    const t = (i + j) * G2;
    const x0 = xin - (i - t), y0 = yin - (j - t);
    const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 > 0) {
      const g = (perm[ii + perm[jj]] & 7) * 2;
      t0 *= t0;
      n += t0 * t0 * (GRAD[g] * x0 + GRAD[g + 1] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 > 0) {
      const g = (perm[ii + i1 + perm[jj + j1]] & 7) * 2;
      t1 *= t1;
      n += t1 * t1 * (GRAD[g] * x1 + GRAD[g + 1] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 > 0) {
      const g = (perm[ii + 1 + perm[jj + 1]] & 7) * 2;
      t2 *= t2;
      n += t2 * t2 * (GRAD[g] * x2 + GRAD[g + 1] * y2);
    }
    return 70 * n;
  }
  /** Suma oktaw (fractal Brownian motion), wynik ~[-1, 1]. */
  fbm(x, y, octaves, lacunarity = 2, gain = 0.5) {
    let amp = 1, freq = 1, sum = 0, norm = 0;
    for (let o = 0; o < octaves; o++) {
      sum += amp * this.noise(x * freq + o * 17.3, y * freq - o * 9.1);
      norm += amp;
      amp *= gain;
      freq *= lacunarity;
    }
    return sum / norm;
  }
};

// src/sim/regions.ts
var REALM_FROM = 512;
var REGION_NAMES = [
  "Kujawy",
  "Mazowsze",
  "Podlasie",
  "Pomorze",
  "Wo\u0142y\u0144",
  "Podole",
  "\u015Al\u0105sk",
  "\u0141u\u017Cyce",
  "Kaszuby",
  "Warmia",
  "Spisz",
  "Orawa",
  "Polesie",
  "Pokucie",
  "\u017Bmud\u017A",
  "Pa\u0142uki",
  "Kociewie",
  "Krajna",
  "Ponidzie",
  "Roztocze",
  "Podhale",
  "\u017Bu\u0142awy",
  "Kurpie",
  "Nadsanie",
  "Zawi\u015Ble",
  "Pog\xF3rze",
  "Bieszczady",
  "Mazury",
  "Powi\u015Ble",
  "S\u0105decczyzna",
  "Lubelszczyzna",
  "Che\u0142mszczyzna",
  "Ziemia Dobrzy\u0144ska",
  "Ziemia \u0141\u0119czycka",
  "Ziemia Sieradzka",
  "Ziemia Czerska",
  "Ziemia Wielu\u0144ska",
  "Ziemia Be\u0142ska",
  "Ziemia Lubuska",
  "Ziemia K\u0142odzka",
  "Ru\u015B Czerwona",
  "Siedmiogr\xF3d"
];
var SEA_NAMES = ["Morze Wareskie", "Morze Sarmackie", "Morze Swebskie", "Zatoka Wendyjska", "G\u0142\u0119bia Bursztynowa", "Cie\u015Bnina Du\u0144ska", "Morze Bia\u0142e", "Zatoka Kuro\u0144ska", "Morze Norma\u0144skie", "Zalew Pucki", "G\u0142\u0119bia Gotlandzka", "Morze Pruskie"];
var REGION_KIND = {
  mroz: "mro\u017Ana rubie\u017C",
  puszcza: "puszcza",
  step: "step",
  wyzyna: "wy\u017Cyna",
  pojezierze: "pojezierze",
  rownina: "r\xF3wnina",
  wybrzeze: "wybrze\u017Ce",
  morze: "morze",
  nawia: "kraina nieumar\u0142ych"
};
var kindLabel = (r, onLand = true) => r.kind === "morze" && onLand ? "wyspa" : REGION_KIND[r.kind];
var Realm = class {
  constructor(size, seed, nawia, sample) {
    this.size = size;
    const s = Math.max(2, Math.ceil(size / 340)), n = Math.ceil(size / s);
    this.s = s;
    this.n = n;
    const N = n * n;
    this.grid = new Uint8Array(N);
    this.bits = new Uint8Array(Math.ceil(size * size / 8));
    const rng = new Rng((seed ^ 6185226) >>> 0);
    const cls = new Uint8Array(N), lvl = new Uint8Array(N), ter = new Uint8Array(N), cld = new Uint8Array(N);
    let snow = 0;
    const stats = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.min(size - 1, i * s + (s >> 1)), y = Math.min(size - 1, j * s + (s >> 1));
      const b = sample(x, y), t = b.terrain, k = j * n + i;
      cls[k] = t === T.SHALLOW || t === T.FORD || t === T.ICE ? 2 : t === T.DEEP || t === T.ROCK || t === T.SNOW ? 3 : t === T.FOREST || t === T.SNOWFIELD ? 1 : 0;
      lvl[k] = b.height;
      ter[k] = t;
      cld[k] = b.cold > 0 ? 1 : 0;
      if (b.cold > 0) snow = 1;
    }
    const per = size >= 2048 ? 6 : size >= 1024 ? 4 : 3, cell = size / per;
    const names = [...REGION_NAMES];
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    for (let gy = 0; gy < per; gy++) for (let gx = 0; gx < per; gx++) {
      let px = -1, py = -1;
      for (let t = 0; t < 40; t++) {
        const x = Math.floor((gx + 0.2 + rng.next() * 0.6) * cell), y = Math.floor((gy + 0.2 + rng.next() * 0.6) * cell);
        const k = Math.floor(y / s) * n + Math.floor(x / s);
        if (cls[k] <= 1 && lvl[k] <= 3) {
          px = x;
          py = y;
          if (cls[k] === 0) break;
        }
      }
      const id = this.regions.length;
      const land = px >= 0;
      if (!land) {
        px = Math.floor((gx + 0.5) * cell);
        py = Math.floor((gy + 0.5) * cell);
      }
      this.regions.push({ id, name: names[id % names.length], kind: "rownina", x: px, y: py, land });
      stats.push([0, 0, 0, 0, 0, 0, 0]);
    }
    const R = this.regions;
    const landAt = R.map(() => [-1, Infinity]);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i * s + s / 2, y = j * s + s / 2;
      const wob = Math.sin(x * 0.021 + y * 0.013 + seed) * cell * 0.08, wob2 = Math.cos(y * 0.019 - x * 0.011 + seed) * cell * 0.08;
      let best = 0, bd = Infinity;
      for (const r of R) {
        const d = (r.x - x - wob) ** 2 + (r.y - y - wob2) ** 2;
        if (d < bd) {
          bd = d;
          best = r.id;
        }
      }
      const k = j * n + i;
      this.grid[k] = best;
      if (cls[k] <= 1 && lvl[k] <= 3) {
        const d = (R[best].x - x) ** 2 + (R[best].y - y) ** 2;
        if (d < landAt[best][1]) {
          landAt[best][0] = k;
          landAt[best][1] = d;
        }
      }
      const st = stats[best], t = ter[k];
      if (t === T.DEEP) {
        st[6]++;
        continue;
      }
      if (t === T.SHALLOW || t === T.FORD || t === T.ICE) {
        st[1]++;
        continue;
      }
      st[0]++;
      if (t === T.FOREST) st[2]++;
      if (t === T.DRY || t === T.DIRT || t === T.SAND) st[3]++;
      if (lvl[k] >= 3 || t === T.ROCK || t === T.SNOW) st[4]++;
      if (snow && cld[k]) st[5]++;
    }
    let sea = 0;
    for (const r of R) {
      const st = stats[r.id], all = st[0] + st[1] + st[6], L = Math.max(1, st[0]);
      const [, lakes, wood, dry, high, cold, deep] = st;
      if (st[0] < all * 0.03 || landAt[r.id][0] < 0) {
        r.land = false;
        r.kind = "morze";
        r.name = SEA_NAMES[sea++ % SEA_NAMES.length];
        continue;
      }
      if (!r.land) {
        const k = landAt[r.id][0];
        r.x = k % n * s + (s >> 1);
        r.y = Math.floor(k / n) * s + (s >> 1);
        r.land = true;
      }
      r.kind = cold / L > 0.45 ? "mroz" : high / L > 0.3 ? "wyzyna" : lakes / all > 0.1 ? "pojezierze" : deep / all > 0.35 ? "wybrzeze" : wood / L > 0.3 ? "puszcza" : dry / L > 0.3 ? "step" : "rownina";
    }
    if (nawia) {
      const c = size / 2;
      const cand = R.filter((r) => r.land && r.kind !== "mroz").sort((a, b) => Math.hypot(a.x - c, a.y - c) - Math.hypot(b.x - c, b.y - c))[0];
      if (cand) {
        cand.kind = "nawia";
        cand.name = "Nawia";
      }
    }
    this.buildRoads(cls, lvl, rng);
  }
  regions = [];
  /** Siatka krain (komórka `s` kafelków). */
  grid;
  s;
  n;
  /** Trakty jako łamane w kafelkach (do minimapy). */
  roads = [];
  bits;
  /** Kraina kafelka. */
  regionAt(x, y) {
    const n = this.n, i = Math.max(0, Math.min(n - 1, Math.floor(x / this.s))), j = Math.max(0, Math.min(n - 1, Math.floor(y / this.s)));
    return this.regions[this.grid[j * n + i]];
  }
  /** Czy kafelek leży na trakcie. */
  road(x, y) {
    const k = y * this.size + x;
    return (this.bits[k >> 3] & 1 << (k & 7)) !== 0;
  }
  buildRoads(cls, lvl, rng) {
    const n = this.n, s = this.s, N = n * n, R = this.regions.filter((r) => r.land);
    const adj = /* @__PURE__ */ new Set();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = this.grid[j * n + i];
      if (i + 1 < n) {
        const b = this.grid[j * n + i + 1];
        if (a !== b) adj.add(Math.min(a, b) * 256 + Math.max(a, b));
      }
      if (j + 1 < n) {
        const b = this.grid[(j + 1) * n + i];
        if (a !== b) adj.add(Math.min(a, b) * 256 + Math.max(a, b));
      }
    }
    const land = new Set(R.map((r) => r.id));
    const edges = [...adj].map((k) => [Math.floor(k / 256), k % 256]).filter(([a, b]) => land.has(a) && land.has(b)).map(([a, b]) => ({ a, b, d: Math.hypot(this.regions[a].x - this.regions[b].x, this.regions[a].y - this.regions[b].y) })).sort((p, q) => p.d - q.d);
    const up = this.regions.map((_, i) => i);
    const find = (x) => up[x] === x ? x : up[x] = find(up[x]);
    const chosen = [];
    for (const e of edges) {
      const ra = find(e.a), rb = find(e.b);
      if (ra !== rb) {
        up[ra] = rb;
        chosen.push(e);
      } else if (rng.next() < 0.3) chosen.push(e);
    }
    const onRoad = new Uint8Array(N);
    const g = new Float32Array(N), from = new Int32Array(N), mark = new Uint32Array(N);
    let gen2 = 0;
    for (const e of chosen) {
      const A = this.regions[e.a], B = this.regions[e.b];
      const sk = Math.floor(A.y / s) * n + Math.floor(A.x / s), tk = Math.floor(B.y / s) * n + Math.floor(B.x / s);
      gen2 += 2;
      const OPEN = gen2, CLOSED = gen2 + 1;
      const tx = tk % n, ty = Math.floor(tk / n);
      const heap = [], f = [];
      const push = (i, v) => {
        heap.push(i);
        f.push(v);
        let k = heap.length - 1;
        while (k > 0) {
          const p = k - 1 >> 1;
          if (f[p] <= f[k]) break;
          [heap[p], heap[k]] = [heap[k], heap[p]];
          [f[p], f[k]] = [f[k], f[p]];
          k = p;
        }
      };
      const pop = () => {
        const top = heap[0];
        const li = heap.pop(), lf = f.pop();
        if (heap.length) {
          heap[0] = li;
          f[0] = lf;
          let k = 0;
          for (; ; ) {
            const a = 2 * k + 1, b = a + 1;
            let m = k;
            if (a < heap.length && f[a] < f[m]) m = a;
            if (b < heap.length && f[b] < f[m]) m = b;
            if (m === k) break;
            [heap[m], heap[k]] = [heap[k], heap[m]];
            [f[m], f[k]] = [f[k], f[m]];
            k = m;
          }
        }
        return top;
      };
      g[sk] = 0;
      from[sk] = -1;
      mark[sk] = OPEN;
      push(sk, 0);
      let found = false, expanded = 0;
      while (heap.length && expanded < 12e4) {
        const c = pop();
        if (mark[c] === CLOSED) continue;
        mark[c] = CLOSED;
        expanded++;
        if (c === tk) {
          found = true;
          break;
        }
        const cx = c % n, cy = (c - cx) / n;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= n || y >= n) continue;
          const q = y * n + x, cq = cls[q];
          if (cq === 3 || mark[q] === CLOSED) continue;
          if (dx && dy && (cls[cy * n + x] === 3 || cls[y * n + cx] === 3)) continue;
          const dh = Math.abs(lvl[q] - lvl[c]);
          if (dh > s) continue;
          const base = onRoad[q] ? 0.35 : cq === 0 ? 1 : cq === 1 ? 1.5 : 7;
          const ng = g[c] + (dx && dy ? 1.414 : 1) * (base + dh * 0.8);
          if (mark[q] === OPEN && g[q] <= ng) continue;
          g[q] = ng;
          from[q] = c;
          mark[q] = OPEN;
          const hx = Math.abs(tx - x), hy = Math.abs(ty - y);
          push(q, ng + (Math.max(hx, hy) + 0.414 * Math.min(hx, hy)) * 0.4);
        }
      }
      if (!found) continue;
      const cells = [];
      for (let k = tk; k >= 0; k = from[k]) cells.push(k);
      cells.reverse();
      const line = [];
      for (const k of cells) {
        onRoad[k] = 1;
        line.push(k % n * s + (s >> 1), Math.floor(k / n) * s + (s >> 1));
      }
      this.roads.push(line);
      for (let i = 0; i + 3 < line.length; i += 2) this.paint(line[i], line[i + 1], line[i + 2], line[i + 3]);
    }
  }
  /** Odcinek traktu szeroki na dwa kafelki. */
  paint(x0, y0, x1, y1) {
    const S = this.size, steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let t = 0; t <= steps; t++) {
      const x = Math.round(x0 + (x1 - x0) * t / steps), y = Math.round(y0 + (y1 - y0) * t / steps);
      for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= S || py >= S) continue;
        const k = py * S + px;
        this.bits[k >> 3] |= 1 << (k & 7);
      }
    }
  }
};

// src/sim/mapgen.ts
var MAP_SIZES = [
  { label: "Ma\u0142a (128\xD7128)", size: 128 },
  { label: "\u015Arednia (256\xD7256)", size: 256 },
  { label: "Du\u017Ca (512\xD7512)", size: 512 },
  { label: "Ogromna (1024\xD71024)", size: 1024 },
  { label: "Ultra (2048\xD72048)", size: 2048 }
];
var MAP_TYPES = [
  { label: "Kontynent", type: "kontynent" },
  { label: "Wyspy", type: "wyspy" },
  { label: "L\u0105d z jeziorami", type: "lad" }
];
var SEA = 0.42;
var LEVEL = 0.075;
var MAX_LEVEL = 9;
var smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
var NEIGH4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
var MapGen = class {
  constructor(params) {
    this.params = params;
    this.seedNum = hashString(params.seed + "|" + params.type);
    const s = this.seedNum;
    this.hN = new Simplex(s);
    this.mN = new Simplex(s + 1);
    this.rN = new Simplex(s + 2);
    this.fN = new Simplex(s + 3);
    this.dN = new Simplex(s + 4);
    this.gN = new Simplex(s + 5);
    this.kN = new Simplex(s + 6);
    const base = params.type === "wyspy" ? 70 : 120;
    this.wl = base * Math.sqrt(Math.max(params.size, 128) / 256);
  }
  seedNum;
  hN;
  mN;
  rN;
  fN;
  dN;
  gN;
  kN;
  wl;
  /** Wysokość terenu 0..1 (przed klasyfikacją). */
  elevation(x, y) {
    const { size, type } = this.params;
    const wl = this.wl;
    let e = this.hN.fbm(x / wl, y / wl, 5) * 0.5 + 0.5;
    const ridge = 1 - Math.abs(this.kN.fbm(x / (wl * 0.6), y / (wl * 0.6), 3));
    e += Math.max(0, e - 0.5) * ridge * ridge * 0.9;
    const nx = x / size - 0.5, ny = y / size - 0.5;
    const d = Math.min(1, Math.max(Math.abs(nx), Math.abs(ny)) * 2 * 0.6 + Math.hypot(nx, ny) * 2 * 0.4);
    if (type === "kontynent") e = e + 0.08 - Math.pow(d, 3.2) * 0.75;
    else if (type === "wyspy") e = e + 0.02 - Math.pow(d, 2.5) * 0.45;
    else e = e * 0.8 + 0.17;
    return e;
  }
  /**
   * Wysokość narożnika (x, y) w poziomach, liczba zmiennoprzecinkowa: teren opada łagodnie zamiast schodkami.
   * Miękkie tarasy dają płaskie wierzchowiny (miejsce na budowę) połączone łagodnymi zboczami.
   */
  cornerLevel(x, y) {
    const L = (this.elevation(x, y) - SEA - 0.025) / LEVEL;
    if (L <= 0) return 0;
    if (L >= 4) return Math.min(MAX_LEVEL, 4 + (L - 4) * 2);
    const f = Math.floor(L);
    return f + smooth(0.2, 0.8, L - f);
  }
  /** Teren i wysokość bez obiektów: wystarczy do minimapy. Woda jest nieprzechodnia poza brodami. */
  base(x, y) {
    const key = y * 65536 + x;
    const hit = this.baseCache?.get(key);
    if (hit) return hit;
    let b = this.raw(x, y);
    if (b.terrain === T.SHALLOW && (b.m === 1 && this.riverFord(x, y) || this.fordAt(x, y))) b.terrain = T.FORD;
    const R = this.params.size >= REALM_FROM ? this.realm : null;
    if (R && R.road(x, y)) {
      const t = b.terrain;
      if (t === T.SHALLOW || t === T.ICE) b = { ...b, terrain: T.FORD };
      else if (t !== T.DEEP && t !== T.ROCK && t !== T.SNOW && t !== T.FORD) b = { ...b, terrain: T.ROAD, wood: false };
    }
    if (this.params.nawia && this.inNawia(x, y)) {
      const t = b.terrain;
      if (t === T.GRASS || t === T.MEADOW || t === T.DRY || t === T.DIRT || t === T.FOREST || t === T.SNOWFIELD || t === T.SAND)
        b = { ...b, terrain: T.ASH, wood: t === T.FOREST || !!b.wood };
      const rot = this.kN.noise(x / 8 + 311, y / 8 - 97) + this.dN.noise(x / 3 - 7, y / 3 + 5) * 0.15;
      if (rot > 0.52 && b.height <= 3 && (b.terrain === T.ASH || b.terrain === T.SHALLOW || b.terrain === T.FORD)) b = { ...b, terrain: T.ROT, wood: false };
    }
    if (this.baseCache) {
      if (this.baseCache.size > 2e5) this.baseCache.clear();
      this.baseCache.set(key, b);
    }
    return b;
  }
  realmData = null;
  /** Krainy i trakty (mapy od 512): liczone raz, przy pierwszym użyciu. */
  get realm() {
    if (!this.realmData) {
      this.realmData = new Realm(this.params.size, this.seedNum, !!this.params.nawia, (x, y) => {
        const b = this.raw(x, y);
        const t = b.terrain === T.SHALLOW && (b.m === 1 && this.riverFord(x, y) || this.fordAt(x, y)) ? T.FORD : b.terrain;
        return { terrain: t, height: b.height, cold: this.cold(x, y) };
      });
    }
    return this.realmData;
  }
  nawiaData;
  /** Nawia: na mapach od 512 kraina najbliżej środka, na mniejszych okrąg wokół lądu w środku mapy. */
  get nawia() {
    if (this.nawiaData !== void 0) return this.nawiaData;
    if (!this.params.nawia) return this.nawiaData = null;
    const S = this.params.size;
    if (S >= REALM_FROM) {
      const R = this.realm, reg = R.regions.find((r) => r.kind === "nawia");
      if (reg) return this.nawiaData = { x: reg.x, y: reg.y, r: Math.round(S / (S >= 2048 ? 6 : S >= 1024 ? 4 : 3) * 0.45), region: reg.id };
    }
    const c = S / 2, dry = (t) => t !== T.DEEP && t !== T.SHALLOW && t !== T.ROCK && t !== T.SNOW && t !== T.ICE;
    let fallback = null;
    for (let d = 0; d < S / 4; d += 2) for (let k = 0; k < Math.max(1, d * 2); k++) {
      const a = k / Math.max(1, d * 2) * Math.PI * 2, x = Math.round(c + Math.cos(a) * d), y = Math.round(c + Math.sin(a) * d);
      const b = this.raw(x, y);
      if (!dry(b.terrain) || b.height > 3) continue;
      fallback ??= [x, y];
      let flat = true;
      for (let dy = -3; dy <= 3 && flat; dy++) for (let dx = -3; dx <= 3 && flat; dx++) {
        const q = this.raw(x + dx, y + dy);
        flat = dry(q.terrain) && q.height === b.height;
      }
      if (flat) return this.nawiaData = { x, y, r: S <= 128 ? 11 : S <= 256 ? 18 : 26, region: -1 };
    }
    return this.nawiaData = fallback ? { x: fallback[0], y: fallback[1], r: S <= 128 ? 11 : S <= 256 ? 18 : 26, region: -1 } : null;
  }
  /** Czy kafelek leży w Nawii (pad: dodatkowy margines w kafelkach, tylko dla okręgu i do odsuwania osad). */
  inNawia(x, y, pad = 0) {
    const N = this.nawia;
    if (!N) return false;
    if (N.region >= 0) {
      const R = this.realm;
      if (!pad) return R.regionAt(x, y).id === N.region;
      for (const [dx, dy] of [[0, 0], [pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if (R.regionAt(x + dx, y + dy).id === N.region) return true;
      return false;
    }
    return Math.hypot(x - N.x, y - N.y) + this.dN.noise(x / 9 + 17, y / 9 - 41) * 3 < N.r + pad;
  }
  /** Pamięć podręczna base() (tylko w czasie przygotowania gry; potem zwalniana). */
  baseCache = /* @__PURE__ */ new Map();
  /** Koniec przygotowań: zwalnia pamięć podręczną kafelków. */
  dropCache() {
    this.baseCache = null;
  }
  /** Brody na rzekach co kawałek (plamy szumu kilka kafelków szerokie, więc przecinają koryto). */
  riverFord(x, y) {
    return this.dN.noise(x / 7 + 913, y / 7 - 371) > 0.5;
  }
  fordGrid = null;
  fordStep = 1;
  fordN = 1;
  fordAt(x, y) {
    const g = this.fords(), n = this.fordN, s = this.fordStep;
    return g[Math.min(n - 1, Math.floor(y / s)) * n + Math.min(n - 1, Math.floor(x / s))] === 1;
  }
  /**
   * Siatka brodów gwarantujących, że każdy większy kawałek lądu da się osiągnąć pieszo: od największego lądu
   * szukamy najtańszych przejść przez płycizny (0-1 BFS) do pozostałych lądów i zamieniamy je w brody.
   * Liczone raz na mapę, na siatce najwyżej 512×512 (na większych mapach komórka ma kilka kafelków).
   */
  fords() {
    if (this.fordGrid) return this.fordGrid;
    const size = this.params.size, s = Math.max(1, Math.ceil(size / 512)), n = Math.ceil(size / s);
    this.fordStep = s;
    this.fordN = n;
    const N = n * n, grid = new Uint8Array(N);
    this.fordGrid = grid;
    const cls = new Uint8Array(N), wet = new Uint8Array(N);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = Math.min(size - 1, i * s + (s >> 1)), y = Math.min(size - 1, j * s + (s >> 1));
      const b = this.raw(x, y), t = b.terrain;
      cls[j * n + i] = t === T.SHALLOW ? b.m === 1 && this.riverFord(x, y) ? 0 : 1 : t === T.DEEP || t === T.ROCK || t === T.SNOW ? 2 : 0;
      wet[j * n + i] = t === T.SHALLOW || t === T.DEEP || t === T.ICE ? 1 : 0;
    }
    let hgt = null;
    if (s === 1) {
      const W = n + 1, cor = new Float32Array(W * W);
      const wetAt = (x, y) => x < 0 || y < 0 || x >= n || y >= n || wet[y * n + x] === 1;
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
        cor[y * W + x] = wetAt(x - 1, y - 1) || wetAt(x, y - 1) || wetAt(x - 1, y) || wetAt(x, y) ? 0 : this.cornerLevel(x, y);
      }
      hgt = new Float32Array(N);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) hgt[y * n + x] = (cor[y * W + x] + cor[y * W + x + 1] + cor[(y + 1) * W + x] + cor[(y + 1) * W + x + 1]) / 4;
    }
    const step = (a, b) => !hgt || Math.abs(hgt[a] - hgt[b]) <= 1;
    const comp = new Int32Array(N).fill(-1), sizes = [], stack = [];
    for (let k = 0; k < N; k++) {
      if (cls[k] !== 0 || comp[k] >= 0) continue;
      const id = sizes.length;
      let cnt = 0;
      comp[k] = id;
      stack.push(k);
      while (stack.length) {
        const c = stack.pop();
        cnt++;
        const cx = c % n, cy = (c - cx) / n;
        for (const [dx, dy] of NEIGH4) {
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= n || y >= n) continue;
          const q = y * n + x;
          if (cls[q] === 0 && comp[q] < 0 && step(c, q)) {
            comp[q] = id;
            stack.push(q);
          }
        }
      }
      sizes.push(cnt);
    }
    if (sizes.length < 2) return grid;
    let main = 0;
    for (let c = 1; c < sizes.length; c++) if (sizes[c] > sizes[main]) main = c;
    const dist = new Int32Array(N).fill(2147483647), parent = new Int32Array(N).fill(-1);
    const dq = new Int32Array(N * 2 + 2);
    let head = N + 1, tail = N + 1;
    for (let k = 0; k < N; k++) if (comp[k] === main) {
      dist[k] = 0;
      dq[tail++] = k;
    }
    while (head < tail) {
      const c = dq[head++], cx = c % n, cy = (c - cx) / n;
      for (const [dx, dy] of NEIGH4) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const q = y * n + x, w = cls[q];
        if (w === 2 || !step(c, q)) continue;
        const d = dist[c] + w;
        if (d >= dist[q]) continue;
        dist[q] = d;
        parent[q] = c;
        if (w === 0) dq[--head] = q;
        else dq[tail++] = q;
      }
    }
    const minCells = Math.max(4, Math.round(80 / (s * s)));
    const best = new Int32Array(sizes.length).fill(-1);
    for (let k = 0; k < N; k++) {
      const c = comp[k];
      if (c < 0 || c === main || sizes[c] < minCells || dist[k] === 2147483647) continue;
      if (best[c] < 0 || dist[k] < dist[best[c]]) best[c] = k;
    }
    for (let c = 0; c < sizes.length; c++) {
      for (let k = best[c]; k >= 0 && dist[k] > 0; k = parent[k]) {
        if (cls[k] !== 1) continue;
        grid[k] = 1;
        const cx = k % n, cy = (k - cx) / n;
        for (const [dx, dy] of NEIGH4) {
          const x = cx + dx, y = cy + dy;
          if (x >= 0 && y >= 0 && x < n && y < n && cls[y * n + x] === 1) grid[y * n + x] = 1;
        }
      }
    }
    return grid;
  }
  /**
   * Mroźna północ: górny róg mapy (małe x + y) pod śniegiem, z postrzępioną granicą.
   * Dodatnie wartości to śnieg; powyżej 1.4 zamarza też głęboka woda (pak lodowy).
   */
  cold(x, y) {
    const S = this.params.size, edge = this.params.type === "lad" ? 0.42 : 0.56;
    return (S * edge - (x + y)) / (S * 0.08) + this.dN.noise(x / 23 + 71, y / 23 - 29) * 0.7;
  }
  /** Teren przed wyznaczeniem brodów, z mroźną północą. */
  raw(x, y) {
    const b = this.warm(x, y), c = this.cold(x, y);
    if (c <= 0) return b;
    const t = b.terrain;
    if (t === T.SHALLOW || t === T.DEEP && c > 1.4) return { ...b, terrain: T.ICE, m: 0 };
    if (t === T.SAND || t === T.GRASS || t === T.MEADOW || t === T.DRY || t === T.DIRT) return { ...b, terrain: T.SNOWFIELD };
    if (t === T.FOREST) return { ...b, terrain: T.SNOWFIELD, wood: true };
    return b;
  }
  warm(x, y) {
    const e = this.elevation(x, y);
    const wl = this.wl;
    if (e < SEA - 0.07) return { terrain: T.DEEP, height: 0, e, m: 0 };
    if (e < SEA) return { terrain: T.SHALLOW, height: 0, e, m: 0 };
    const rv = Math.abs(this.rN.fbm(x / (wl * 1.4), y / (wl * 1.4), 3));
    const rw = 0.012 + 6e-3 * (this.dN.noise(x / 40, y / 40) + 1);
    if (rv < rw && e < SEA + 0.2) return { terrain: T.SHALLOW, height: 0, e, m: 1 };
    if (e < SEA + 0.025 || rv < rw * 1.7 && e < SEA + 0.2) return { terrain: T.SAND, height: 0, e, m: 0.5 };
    const level = Math.floor((e - SEA - 0.025) / LEVEL);
    if (level >= 5) return { terrain: e > SEA + 0.5 ? T.SNOW : T.ROCK, height: 5, e, m: 0.5 };
    if (level >= 4) return { terrain: T.ROCK, height: 4, e, m: 0.5 };
    const m = this.mN.fbm(x / (wl * 0.7), y / (wl * 0.7), 3) * 0.5 + 0.5 - level * 0.04;
    let terrain = T.GRASS;
    if (m < 0.36) terrain = this.dN.noise(x / 18, y / 18) > 0.35 ? T.DIRT : T.DRY;
    else if (m > 0.6) terrain = T.MEADOW;
    else if (this.dN.noise(x / 14, y / 14) > 0.62) terrain = T.DIRT;
    const f = this.fN.fbm(x / 34, y / 34, 3) + (m - 0.5) * 1.1;
    if (f > 0.22 && terrain !== T.DIRT) terrain = T.FOREST;
    return { terrain, height: level, e, m };
  }
  /** Pełny kafelek z obiektami i wyglądem. */
  tile(x, y) {
    const b = this.base(x, y);
    const s = this.seedNum;
    const r = hash2(x, y, s);
    let obj = O.NONE;
    const t = b.terrain;
    if (t === T.DEEP || t === T.SHALLOW) {
      const f = this.gN.noise(x / 13 + 900, y / 13 - 400);
      if (f > 0.62 && b.m !== 1 && b.e < SEA - 0.03 && r < 0.3) obj = O.FISH;
    } else if (t === T.FOREST) {
      if (r < 0.78) obj = b.height >= 2 || hash2(x, y, s + 9) < 0.25 ? O.PINE : O.OAK;
    } else if (t === T.SNOWFIELD) {
      const st = this.gN.noise(x / 9 + 300, y / 9 - 300), ir = this.gN.noise(x / 10 - 500, y / 10 + 700);
      if (b.wood) {
        if (r < 0.72) obj = O.SPRUCE;
      } else if (ir > 0.8 && r < 0.55 && b.height >= 1) obj = O.IRON;
      else if (st > 0.8 && r < 0.55 && b.height >= 1) obj = O.STONE;
      else if (r < 0.035) obj = O.SPRUCE;
    } else if (t === T.ASH) {
      const g = this.gN.noise(x / 11, y / 11), ir = this.gN.noise(x / 10 - 500, y / 10 + 700);
      if (b.wood) {
        if (r < 0.42) obj = O.DEAD;
      } else if (g > 0.72 && r < 0.6 && b.height >= 1) obj = O.GOLD;
      else if (ir > 0.75 && r < 0.55 && b.height >= 1) obj = O.IRON;
      else if (r < 0.03) obj = O.DEAD;
    } else if (t !== T.DEEP && t !== T.SHALLOW && t !== T.FORD && t !== T.SAND && t !== T.ROCK && t !== T.SNOW && t !== T.ICE && t !== T.ROAD) {
      const g = this.gN.noise(x / 11, y / 11);
      const st = this.gN.noise(x / 9 + 300, y / 9 - 300);
      const ir = this.gN.noise(x / 10 - 500, y / 10 + 700);
      if (g > 0.83 && r < 0.55 && b.height >= 1) obj = O.GOLD;
      else if (ir > 0.82 && r < 0.55 && b.height >= 1) obj = O.IRON;
      else if (st > 0.8 && r < 0.55 && b.height >= 1) obj = O.STONE;
      else if (t === T.MEADOW && r < 0.03) obj = O.BUSH;
      else if ((t === T.GRASS || t === T.MEADOW) && r < 0.022) obj = O.OAK;
      else if (t === T.DRY && r < 6e-3) obj = O.PINE;
    }
    const shade = Math.max(0, Math.min(3, Math.floor((this.dN.noise(x / 9 + 50, y / 9 + 50) + 1) * 2)));
    const variant = Math.floor(hash2(x, y, s + 3) * 4);
    return { terrain: t, height: b.height, obj, look: variant | shade << 2 };
  }
};

// src/sim/world.ts
var CHUNK = 32;
var NAVAL = 1 << 30;
var AVOID = 1 << 29;
var CHUNK_AREA = CHUNK * CHUNK;
var CW = CHUNK + 1;
var World = class {
  constructor(params) {
    this.params = params;
    this.size = params.size;
    this.chunksPerSide = Math.ceil(params.size / CHUNK);
    this.gen = new MapGen(params);
    this.chunks = new Array(this.chunksPerSide * this.chunksPerSide);
  }
  size;
  /** Wołane, gdy zmienia się przejezdność kafelka (budynek, wycięte drzewo): unieważnia zgrubną siatkę dróg. */
  onPass = null;
  chunksPerSide;
  gen;
  chunks;
  made = 0;
  generatedTiles = 0;
  /** Wszystkie zmiany obiektów od początku gry i te od ostatniej migawki (dla sieci). */
  changed = /* @__PURE__ */ new Map();
  dirty = [];
  get chunkCount() {
    return this.made;
  }
  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.size && y < this.size;
  }
  chunk(cx, cy) {
    const key = cy * this.chunksPerSide + cx;
    let c = this.chunks[key];
    if (!c) {
      c = this.generateChunk(cx, cy);
      this.chunks[key] = c;
      this.made++;
    }
    return c;
  }
  hasChunk(cx, cy) {
    return !!this.chunks[cy * this.chunksPerSide + cx];
  }
  /** Gotowy chunk policzony gdzie indziej (wątek generujący): ten sam wynik co generateChunk. */
  adopt(key, d) {
    if (this.chunks[key]) return;
    this.chunks[key] = { terrain: d.terrain, corners: d.corners, obj: d.obj, look: d.look, h: d.h, block: new Uint8Array(CHUNK_AREA), revision: 0 };
    this.made++;
    this.generatedTiles += CHUNK_AREA;
  }
  /** Klucze chunków jeszcze nie wygenerowanych. */
  missing() {
    const out = [];
    for (let k = 0; k < this.chunks.length; k++) if (!this.chunks[k]) out.push(k);
    return out;
  }
  /** Wygenerowanie chunka o kluczu (dla wątku generującego). */
  make(key) {
    return this.chunk(key % this.chunksPerSide, Math.floor(key / this.chunksPerSide));
  }
  generateChunk(cx, cy) {
    const c = {
      terrain: new Uint8Array(CHUNK_AREA),
      corners: new Float32Array(CW * CW),
      obj: new Uint8Array(CHUNK_AREA),
      look: new Uint8Array(CHUNK_AREA),
      block: new Uint8Array(CHUNK_AREA),
      h: new Float32Array(CHUNK_AREA),
      revision: 0
    };
    const x0 = cx * CHUNK, y0 = cy * CHUNK;
    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const x = x0 + lx, y = y0 + ly;
        if (x >= this.size || y >= this.size) continue;
        const t = this.gen.tile(x, y);
        const i = ly * CHUNK + lx;
        c.terrain[i] = t.terrain;
        c.obj[i] = t.obj;
        c.look[i] = t.look;
      }
    }
    const water = (x, y) => {
      if (!this.inBounds(x, y)) return true;
      const t = x >= x0 && y >= y0 && x < x0 + CHUNK && y < y0 + CHUNK ? c.terrain[(y - y0) * CHUNK + (x - x0)] : this.gen.base(x, y).terrain;
      return isWaterLevel(t);
    };
    for (let j = 0; j < CW; j++) for (let i = 0; i < CW; i++) {
      const x = x0 + i, y = y0 + j;
      const wet = water(x - 1, y - 1) || water(x, y - 1) || water(x - 1, y) || water(x, y);
      c.corners[j * CW + i] = wet ? 0 : this.gen.cornerLevel(x, y);
    }
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      const k = j * CW + i;
      c.h[j * CHUNK + i] = (c.corners[k] + c.corners[k + 1] + c.corners[k + CW] + c.corners[k + CW + 1]) / 4;
    }
    this.generatedTiles += CHUNK_AREA;
    return c;
  }
  /** Wysokość narożnika kafelków (x, y ∈ 0..size). */
  corner(x, y) {
    x = Math.max(0, Math.min(this.size, x));
    y = Math.max(0, Math.min(this.size, y));
    const cx = Math.min(this.chunksPerSide - 1, Math.floor(x / CHUNK)), cy = Math.min(this.chunksPerSide - 1, Math.floor(y / CHUNK));
    return this.chunk(cx, cy).corners[(y - cy * CHUNK) * CW + (x - cx * CHUNK)];
  }
  /** Wysokość powierzchni w dowolnym punkcie (kafelki jako współrzędne zmiennoprzecinkowe). */
  surface(fx, fy) {
    const x = Math.max(0, Math.min(this.size - 1e-6, fx)), y = Math.max(0, Math.min(this.size - 1e-6, fy));
    const ix = Math.floor(x), iy = Math.floor(y), u = x - ix, v = y - iy;
    const a = this.corner(ix, iy), b = this.corner(ix + 1, iy), c = this.corner(ix, iy + 1), d = this.corner(ix + 1, iy + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  /** Średnia wysokość podstawy n×n i jej nierówność (różnica skrajnych narożników). */
  footprint(x, y, n) {
    let sum = 0, lo = Infinity, hi = -Infinity;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const h = this.corner(x + i, y + j);
      sum += h;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    return { h: sum / ((n + 1) * (n + 1)), uneven: hi - lo };
  }
  at(x, y) {
    const c = this.chunk(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
    return [c, y % CHUNK * CHUNK + x % CHUNK];
  }
  terrain(x, y) {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    return c.terrain[i];
  }
  /** Wysokość kafelka: średnia z jego czterech narożników. */
  height(x, y) {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    return c.h[i];
  }
  obj(x, y) {
    if (!this.inBounds(x, y)) return O.NONE;
    const [c, i] = this.at(x, y);
    return c.obj[i];
  }
  look(x, y) {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    return c.look[i];
  }
  setObj(x, y, o) {
    if (!this.inBounds(x, y)) return;
    const [c, i] = this.at(x, y);
    if (c.obj[i] !== o) {
      c.obj[i] = o;
      c.revision++;
      this.onPass?.(x, y);
      const k = y * this.size + x;
      this.changed.set(k, o);
      this.dirty.push(k);
    }
  }
  /** true/false: budynek albo wolne; liczba: brama drużyny o tym numerze. */
  setBlock(x, y, v) {
    if (!this.inBounds(x, y)) return;
    const [c, i] = this.at(x, y);
    c.block[i] = v === true ? 1 : v === false ? 0 : 2 + v;
    c.revision++;
    this.onPass?.(x, y);
  }
  blockAt(x, y) {
    if (!this.inBounds(x, y)) return 1;
    const [c, i] = this.at(x, y);
    return c.block[i];
  }
  /**
   * Koszt wejścia na kafelek; 0 oznacza przeszkodę. `pass`: maska bitowa drużyn, których bramy są otwarte
   * dla idącego (on sam i jego sojusznicy); 0 = wszystkie bramy zamknięte.
   */
  /** Zima: płycizny, brody i jeziora skute lodem (przejście pieszo, statki stoją). */
  frozen = false;
  /** Czy kafelek zamarza zimą: płycizna, bród albo głęboka woda jeziora (nie morza). */
  freezes(t, x, y) {
    return t === T.SHALLOW || t === T.FORD || t === T.DEEP && this.lakeAt(x, y);
  }
  /** Koszt przejścia przez teren z uwzględnieniem lodu. */
  tcost(t, x, y) {
    return this.frozen && this.freezes(t, x, y) ? 1.4 : TERRAIN[t].cost;
  }
  /**
   * Jeziora: zbiorniki wody, które nie sięgają brzegu mapy i są nie większe niż 1/30 mapy (liczone raz, przy pierwszym pytaniu).
   * Tylko mapy do 512×512: na większych przeszukanie całej wody trwałoby za długo; tam zamarzają płycizny i brody.
   */
  lakes = null;
  lakeAt(x, y) {
    if (this.size > 512 || !this.inBounds(x, y)) return false;
    if (!this.lakes) this.lakes = this.findLakes();
    return this.lakes[y * this.size + x] === 1;
  }
  findLakes() {
    const S = this.size, mask = new Uint8Array(S * S), seen = new Uint8Array(S * S), q = new Int32Array(S * S);
    const wet = (k) => {
      const t = this.terrain(k % S, k / S | 0);
      return t === T.DEEP || t === T.SHALLOW || t === T.FORD;
    };
    const max = S * S / 30;
    for (let k0 = 0; k0 < S * S; k0++) {
      if (seen[k0] || !wet(k0)) continue;
      let head = 0, tail = 0, edge = false;
      q[tail++] = k0;
      seen[k0] = 1;
      while (head < tail) {
        const k = q[head++], x = k % S, y = k / S | 0;
        if (x === 0 || y === 0 || x === S - 1 || y === S - 1) edge = true;
        if (x > 0 && !seen[k - 1] && wet(k - 1)) {
          seen[k - 1] = 1;
          q[tail++] = k - 1;
        }
        if (x < S - 1 && !seen[k + 1] && wet(k + 1)) {
          seen[k + 1] = 1;
          q[tail++] = k + 1;
        }
        if (y > 0 && !seen[k - S] && wet(k - S)) {
          seen[k - S] = 1;
          q[tail++] = k - S;
        }
        if (y < S - 1 && !seen[k + S] && wet(k + S)) {
          seen[k + S] = 1;
          q[tail++] = k + S;
        }
      }
      if (!edge && tail <= max) for (let i = 0; i < tail; i++) mask[q[i]] = 1;
    }
    return mask;
  }
  walkCost(x, y, pass = 0) {
    if (pass & NAVAL) return this.sailCost(x, y);
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    const b = c.block[i];
    if (b && !(b >= 2 && pass >> b - 2 & 1) || objectBlocks(c.obj[i])) return 0;
    const t = c.terrain[i];
    return pass & AVOID && (t === T.ASH || t === T.ROT) ? TERRAIN[t].cost * 3 : this.tcost(t, x, y);
  }
  /** Koszt wpłynięcia statku na kafelek (0: ląd, lód, budowla albo ławica ryb). */
  sailCost(x, y) {
    if (!this.inBounds(x, y)) return 0;
    const [c, i] = this.at(x, y);
    const t = c.terrain[i];
    if (t !== T.DEEP && t !== T.SHALLOW && t !== T.FORD || c.block[i] || objectBlocks(c.obj[i])) return 0;
    if (this.frozen && this.freezes(t, x, y)) return 0;
    return t === T.DEEP ? 1 : t === T.SHALLOW ? 1.15 : 1.6;
  }
  /** Ruch między sąsiednimi kafelkami: zbocze stromsze niż 1 poziom na kafelek jest nie do przejścia. */
  canStep(x0, y0, x1, y1, pass = 0) {
    if (pass & NAVAL) return this.sailCost(x1, y1) > 0;
    if (x1 < 0 || y1 < 0 || x1 >= this.size || y1 >= this.size) return false;
    const c = this.chunk(x1 >> 5, y1 >> 5), i = (y1 & 31) * CHUNK + (x1 & 31);
    const b = c.block[i];
    if (b && !(b >= 2 && pass >> b - 2 & 1) || objectBlocks(c.obj[i]) || this.tcost(c.terrain[i], x1, y1) === 0) return false;
    return Math.abs(c.h[i] - this.height(x0, y0)) <= 1;
  }
};

// src/sim/wilds.ts
var NEST_NAMES = {
  wilki: "Wilcza nora",
  niedzwiedz: "Gawra",
  golem: "Kamienne legowisko",
  bloto: "Bagnisko",
  lisciec: "Serce puszczy",
  mroz: "Lodowa nora",
  renifery: "Pastwisko renifer\xF3w",
  jama: "Jama Eenhedvera"
};
var ROAMERS = ["wilki", "niedzwiedz", "mroz", "bloto"];
var GRAM_FROM = 1200;
var EEN_FROM = 1500;
var Wilds = class {
  s;
  rng;
  constructor(seed, players) {
    this.rng = new Rng((seed ^ 2007094755) >>> 0);
    this.s = { rng: 0, nests: [], flights: [], gram: { id: -1, next: GRAM_FROM, wx: 0, wy: 0, loot: 0, wait: 0 }, een: { id: -1, hit: -1 }, night: false, warned: Array(players).fill(-999) };
  }
  save() {
    return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state }));
  }
  load(st) {
    this.s = st;
    this.rng.state = st.rng >>> 0;
  }
  r() {
    return this.rng.next();
  }
  // ---------- rozmieszczenie ----------
  setup(g) {
    const w = g.world, S = w.size, B = g.beastTeam;
    if (B < 0) return;
    for (const u of g.units) {
      if (u.team !== B) continue;
      const near2 = this.s.nests.find((n) => Math.hypot(n.x - u.hx, n.y - u.hy) < 4);
      if (near2) {
        near2.members.push(u.id);
        continue;
      }
      const kind = u.type === "golem" ? "golem" : u.type === "bear" ? "niedzwiedz" : u.type === "wolf" ? "wilki" : "golem";
      if (u.type === "golem" || u.type === "bear" || u.type === "wolf") this.s.nests.push({ id: g.newId(), kind, x: u.hx, y: u.hy, members: [u.id], next: 0 });
    }
    const per = (k) => Math.max(1, Math.round(S / 256 * (S / 256) * k));
    const taken = () => [
      ...g.spawns,
      ...this.s.nests.map((n) => [n.x, n.y]),
      ...(g.nations?.list ?? []).map((N) => [N.x, N.y]),
      ...(g.places?.s.sites ?? []).map((s) => [s.x, s.y])
    ];
    const place = (kind, test, gap, cold, deep = 0.9) => {
      for (let tries = 0; tries < 160; tries++) {
        const x = 10 + Math.floor(this.r() * (S - 20)), y = 10 + Math.floor(this.r() * (S - 20));
        const c = w.gen.cold(x, y);
        if (cold ? c < (kind === "jama" ? deep : 0.2) : c > -0.3) continue;
        const woods = kind === "lisciec";
        if (!test(x, y) || !this.open(g, x, y, woods)) continue;
        if (taken().some((t) => Math.hypot(t[0] - x, t[1] - y) < gap)) continue;
        if (g.spawns.some((s) => Math.hypot(s[0] - x, s[1] - y) < (cold ? 30 : 40))) continue;
        if (woods) {
          if (!this.trail(g, x, y)) continue;
          g.clearAround(x, y, 1);
        }
        if (g.spawns[0] && !g.reachableFrom([g.spawns[0][0] + 3, g.spawns[0][1] + 3], [x, y])) continue;
        const n = { id: g.newId(), kind, x, y, members: [], next: 0 };
        this.s.nests.push(n);
        this.fill(g, n, true);
        return n;
      }
      return null;
    };
    const trees = (x, y) => {
      let k = 0;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (isTree(w.obj(x + dx, y + dy))) k++;
      return k;
    };
    const near = (x, y, r, f) => {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (f(w.terrain(x + dx, y + dy))) return true;
      return false;
    };
    for (let i = 0; i < per(0.9); i++) place("lisciec", (x, y) => trees(x, y) >= 30, 40, false);
    for (let i = 0; i < per(0.9); i++) place("bloto", (x, y) => near(x, y, 3, (t) => t === T.SHALLOW), 30, false);
    for (let i = 0; i < per(0.8); i++) place("golem", (x, y) => near(x, y, 4, (t) => t === T.ROCK), 30, false);
    for (let i = 0; i < per(0.9); i++) place("wilki", () => true, 30, false);
    for (let i = 0; i < per(1.2); i++) place("mroz", () => true, 22, true);
    for (let i = 0; i < per(1.6); i++) place("renifery", () => true, 18, true);
    const jama = place("jama", () => true, 20, true) ?? place("jama", () => true, 12, true, 0.3);
    if (jama) g.clearAround(jama.x, jama.y, 2);
  }
  /** Puszcza: od polany prowadzi wąska ścieżka do najbliższego wolnego miejsca (wycinamy ją, jeśli trzeba). */
  trail(g, x, y) {
    const w = g.world;
    let best = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const path = [];
      for (let k = 2; k <= 12; k++) {
        const tx = x + dx * k, ty = y + dy * k;
        if (!w.inBounds(tx, ty) || isWaterLevel(w.terrain(tx, ty)) || w.terrain(tx, ty) === T.ROCK || w.terrain(tx, ty) === T.SNOW) break;
        if (w.obj(tx, ty) === O.NONE && w.walkCost(tx, ty) > 0) {
          if (!best || path.length < best.length) best = path.slice();
          break;
        }
        path.push([tx, ty]);
      }
    }
    if (!best) return false;
    for (const [tx, ty] of best) if (isTree(w.obj(tx, ty))) w.setObj(tx, ty, O.NONE);
    return true;
  }
  /** Wolny skrawek 3×3 bez drzew i wody. */
  open(g, x, y, woods = false) {
    const w = g.world;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const tx = x + dx, ty = y + dy;
      if (!w.inBounds(tx, ty) || w.terrain(tx, ty) === T.ICE || w.terrain(tx, ty) === T.ROCK || w.terrain(tx, ty) === T.SNOW || isWaterLevel(w.terrain(tx, ty))) return false;
      if (!woods && (w.walkCost(tx, ty) === 0 || w.obj(tx, ty) !== O.NONE)) return false;
    }
    return true;
  }
  /** Skład legowiska zależy od epoki najdalej rozwiniętego władcy. */
  roster(g, kind) {
    const lv = g.maxEpoch();
    switch (kind) {
      case "wilki":
        return lv >= 2 ? [["wolf", 3 + lv], ["bear", 1]] : [["wolf", 3 + lv]];
      case "niedzwiedz":
        return [["bear", 2 + (lv >= 2 ? 1 : 0)], ["wolf", 1]];
      case "golem":
        return [["golem", lv >= 2 ? 2 : 1]];
      case "bloto":
        return [["golembl", lv >= 1 ? 2 : 1]];
      case "lisciec":
        return lv >= 3 ? [["lisciec", 1], ["treant", 2]] : [["lisciec", 1]];
      case "mroz":
        return [["snowwolf", 3 + lv]];
      case "renifery":
        return [["renifer", 5]];
      case "jama":
        return [["eenhedver", 1]];
    }
  }
  /** Dopełnia legowisko (na starcie całe, potem po jednym stworze). */
  fill(g, n, all) {
    const want = this.roster(g, n.kind);
    const have = /* @__PURE__ */ new Map();
    for (const id of n.members) {
      const u = g.unit(id);
      if (u && u.hp > 0) have.set(u.type, (have.get(u.type) ?? 0) + 1);
    }
    for (const [type, k] of want) {
      const miss = k - (have.get(type) ?? 0);
      if (miss <= 0) continue;
      const us = g.spawnUnits(g.beastTeam, n.x, n.y, [[type, all ? miss : 1]]);
      for (const u of us) {
        u.hx = n.x;
        u.hy = n.y;
        u.dir = Math.floor(this.r() * 8);
        if (UNITS[type].animal) u.age = 999;
        n.members.push(u.id);
        if (type === "eenhedver") {
          this.s.een.id = u.id;
          this.s.flights.push({ id: u.id, lx: n.x, ly: n.y, state: "sleep", tx: 0, ty: 0, until: 0, target: -1, next: EEN_FROM + this.r() * 300 });
        }
      }
      if (!all) return;
    }
  }
  // ---------- co krok ----------
  update(g, dt) {
    for (const f of this.s.flights) this.flight(g, f, dt);
    if (g.steps % 30) return;
    this.s.nests.forEach((n) => {
      n.members = n.members.filter((id) => {
        const u = g.unit(id);
        return u && u.hp > 0 && u.team === g.beastTeam;
      });
    });
    this.regen(g);
    if (g.steps % 60 === 0) this.respawn(g);
    if (g.steps % 60 === 30) this.forestWrath(g);
    this.nightWalk(g);
    this.marauder(g);
  }
  /** Stwory leczą się w swoim żywiole. */
  regen(g) {
    const w = g.world;
    for (const n of this.s.nests) for (const id of n.members) {
      const u = g.unit(id), d = UNITS[u.type];
      if (!d.regen || u.hp >= u.maxHp) continue;
      const x = Math.floor(u.x), y = Math.floor(u.y);
      let ok = Math.hypot(u.x - n.x, u.y - n.y) < 5;
      if (u.type === "golembl") for (let dy = -2; dy <= 2 && !ok; dy++) for (let dx = -2; dx <= 2 && !ok; dx++) {
        const t = w.terrain(x + dx, y + dy);
        ok = t === T.SHALLOW || t === T.FORD || t === T.ICE;
      }
      if (u.type === "lisciec") {
        let k = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (isTree(w.obj(x + dx, y + dy))) k++;
        ok = ok || k >= 4;
      }
      if (ok && u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + d.regen);
    }
  }
  /** Odradzanie: puste i niezajęte legowisko po kilku minutach wypełnia się na nowo. */
  respawn(g) {
    const t = g.time;
    for (const n of this.s.nests) {
      if (n.kind === "jama") continue;
      const cap = this.roster(g, n.kind).reduce((s, [, k]) => s + k, 0);
      if (n.members.length >= cap) {
        n.next = 0;
        continue;
      }
      if (g.buildings.some((b) => g.contender(b.team) && Math.hypot(b.x - n.x, b.y - n.y) < 14)) continue;
      if (g.unitsNear(n.x, n.y, 10).some((u) => u.hp > 0 && g.contender(u.team) && !UNITS[u.type].animal)) continue;
      if (!n.next) {
        n.next = t + (n.members.length ? 240 + this.r() * 120 : 600 + this.r() * 300);
        continue;
      }
      if (t < n.next) continue;
      this.fill(g, n, false);
      n.next = 0;
      if (n.members.length === 1 && n.kind !== "renifery") for (const t2 of g.contenders()) {
        if (g.buildings.some((b) => b.team === t2 && Math.hypot(b.x - n.x, b.y - n.y) < 45)) g.msg(t2, `W pobliskiej dziczy odrodzi\u0142o si\u0119 legowisko: ${NEST_NAMES[n.kind]}`, "info", [n.x, n.y]);
      }
    }
  }
  /** Liściec mści się na drwalach w swojej puszczy. */
  forestWrath(g) {
    for (const n of this.s.nests) {
      if (n.kind !== "lisciec") continue;
      const ent = n.members.map((id) => g.unit(id)).find((u) => u.type === "lisciec");
      if (!ent || ent.order.k === "attack") continue;
      const cutter = g.unitsNear(n.x, n.y, 10).find((u) => u.hp > 0 && g.contender(u.team) && UNITS[u.type].gatherer && u.order.k === "gather" && u.order.res === "wood" && Math.hypot(u.x - n.x, u.y - n.y) < 10);
      if (!cutter) continue;
      g.command(ent.team, { t: "attack", ids: [ent.id], unit: cutter.id });
      if (g.time - (this.s.warned[cutter.team] ?? -999) > 90) {
        this.s.warned[cutter.team] = g.time;
        g.msg(cutter.team, "Li\u015Bciec budzi si\u0119 w gniewie: wycinasz jego puszcz\u0119!", "alert", [n.x, n.y]);
      }
    }
  }
  /** Nocą część stworów wychodzi z legowisk na żer, o świcie wraca. */
  nightWalk(g) {
    const night = daylight(g.time) < 0.3;
    if (night === this.s.night) return;
    this.s.night = night;
    const calm = g.pace === "brak" || g.time < g.peaceUntil + 600;
    for (const n of this.s.nests) {
      if (!ROAMERS.includes(n.kind)) continue;
      const us = n.members.map((id) => g.unit(id)).filter((u) => u.order.k !== "attack");
      if (!us.length) continue;
      if (!night) {
        for (const u of us) {
          u.hx = n.x;
          u.hy = n.y;
        }
        g.command(g.beastTeam, { t: "move", ids: us.map((u) => u.id), x: n.x, y: n.y });
        continue;
      }
      if (this.r() > 0.5) continue;
      let tx = n.x, ty = n.y;
      const town = calm ? null : g.buildings.filter((b) => g.contender(b.team) && Math.hypot(b.x - n.x, b.y - n.y) < 40).sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0];
      if (town && this.r() < 0.15) {
        const d = Math.hypot(town.x - n.x, town.y - n.y), k = Math.max(0, (d - 9) / d);
        tx = Math.round(n.x + (town.x - n.x) * k);
        ty = Math.round(n.y + (town.y - n.y) * k);
      } else {
        const a = this.r() * Math.PI * 2, r = 12 + this.r() * 14;
        tx = Math.round(n.x + Math.cos(a) * r);
        ty = Math.round(n.y + Math.sin(a) * r);
      }
      const p = g.spotFor(tx, ty, 1);
      if (!p || !g.reachableFrom([n.x, n.y], p)) continue;
      for (const u of us) {
        u.hx = p[0];
        u.hy = p[1];
      }
      g.command(g.beastTeam, { t: "amove", ids: us.map((u) => u.id), x: p[0], y: p[1] });
    }
  }
  // ---------- Grambuar ----------
  marauder(g) {
    const G = this.s.gram, B = g.beastTeam;
    if (G.id < 0) {
      if (g.time < Math.max(G.next, g.peaceUntil + 600) || g.pace === "brak") return;
      const S = g.world.size;
      const p = g.edgeSpot(this.r());
      if (!p) {
        G.next = g.time + 120;
        return;
      }
      const [u2] = g.spawnUnits(B, p[0], p[1], [["grambuar", 1]]);
      if (!u2) return;
      G.id = u2.id;
      G.loot = 0;
      G.wx = p[0];
      G.wy = p[1];
      G.wait = 0;
      u2.hx = p[0];
      u2.hy = p[1];
      g.story(-1, `Z ${S > 0 ? "g\xF3r na skraju krainy" : ""} zszed\u0142 Grambuar, ogromny maruder. \u0141upi spichlerze i karawany, a zrabowane z\u0142oto nosi przy sobie.`, -1, "alert", p);
      return;
    }
    const u = g.unit(G.id);
    if (!u || u.hp <= 0) return;
    if (u.order.k !== "idle") return;
    if (g.time < G.wait) return;
    const r = this.r();
    let target = null;
    if (r < 0.55) {
      const towns = g.buildings.filter((b2) => (g.contender(b2.team) || g.nations?.of(b2.team)) && Math.hypot(b2.x - u.x, b2.y - u.y) < 70);
      const b = towns[Math.floor(this.r() * towns.length)];
      if (b) target = [b.x, b.y];
    }
    if (!target) target = g.spotNear(u.x, u.y, 15, 35);
    if (!target) return;
    G.wx = target[0];
    G.wy = target[1];
    G.wait = g.time + 20 + this.r() * 25;
    u.hx = target[0];
    u.hy = target[1];
    g.command(u.team, { t: "amove", ids: [u.id], x: target[0], y: target[1] });
    const owner = g.buildings.find((b) => b.x === target[0] && b.y === target[1])?.team;
    if (owner !== void 0 && g.contender(owner)) g.msg(owner, "Grambuar idzie na twoj\u0105 osad\u0119!", "alert", [Math.floor(u.x), Math.floor(u.y)]);
  }
  /** Grambuar uderzył w budynek: zabiera część zapasów. */
  plunder(g, u, team) {
    if (u.id !== this.s.gram.id || !g.contender(team)) return;
    const P = g.players[team];
    const gold = Math.min(P.res.gold, 25), food = Math.min(P.res.food, 25);
    P.res.gold -= gold;
    P.res.food -= food;
    this.s.gram.loot += gold + Math.round(food / 2);
    if (gold + food > 0 && g.steps % 90 < 3) g.msg(team, `Grambuar \u0142upi twoje zapasy (niesie ju\u017C ${this.s.gram.loot} z\u0142ota)`, "warn", [Math.floor(u.x), Math.floor(u.y)]);
  }
  // ---------- loty smoków ----------
  /** Smok z wydarzenia (albo inny) wylatuje na osadę. */
  raid(g, u, team) {
    let f = this.s.flights.find((x) => x.id === u.id);
    if (!f) {
      f = { id: u.id, lx: Math.floor(u.x), ly: Math.floor(u.y), state: "sleep", tx: 0, ty: 0, until: 0, target: -1, next: 0 };
      this.s.flights.push(f);
    }
    if (f.state !== "sleep") return;
    this.launch(g, u, f, team);
  }
  isResting(id) {
    const f = this.s.flights.find((x) => x.id === id);
    return !f || f.state === "sleep";
  }
  launch(g, u, f, team) {
    const home = g.homeOf(team);
    if (!home) return;
    f.state = "fly";
    f.target = team;
    f.tx = home[0] + 0.5;
    f.ty = home[1] + 0.5;
    u.air = 1;
    u.path = [];
    u.pathIndex = 0;
    u.moving = true;
    g.command(u.team, { t: "stop", ids: [u.id] });
    const name = u.type === "eenhedver" ? "Eenhedver, Czarny Smok," : "Smok";
    g.story(team, `${name} wzbi\u0142 si\u0119 w powietrze i leci na twoj\u0105 osad\u0119! W powietrzu si\u0119gn\u0105 go tylko strzelcy i czary.`, -1, "alert", [Math.floor(u.x), Math.floor(u.y)]);
    for (const t of g.contenders()) if (t !== team) g.msg(t, `${name} leci na osad\u0119: ${g.names[team]}`, "info", [Math.floor(u.x), Math.floor(u.y)]);
  }
  flight(g, f, dt) {
    const u = g.unit(f.id);
    if (!u || u.hp <= 0) return;
    const def = UNITS[u.type];
    if (f.state === "sleep") {
      u.air = 0;
      const hunt = g.missions?.mission?.goals.some((gl) => gl.kind === "kill" && gl.what === "eenhedver");
      if (u.type !== "eenhedver" || g.time < (hunt ? Math.max(f.next, 720) : Math.max(f.next, EEN_FROM, g.peaceUntil + 600)) || g.pace === "brak" || u.order.k === "attack") return;
      if (u.hp < u.maxHp * 0.8) {
        f.next = g.time + 30;
        return;
      }
      const ts = g.contenders().filter((t) => !g.defeated[t] && g.homeOf(t));
      if (!ts.length) {
        f.next = g.time + 120;
        return;
      }
      this.launch(g, u, f, ts[Math.floor(this.r() * ts.length)]);
      return;
    }
    u.air = 1;
    const speed = def.speed * (u.bSlow > 0 ? 0.6 : 1);
    const go = (x, y) => {
      const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy);
      if (d < 0.05) return 0;
      const step = Math.min(d, speed * dt);
      u.x += dx / d * step;
      u.y += dy / d * step;
      u.moving = true;
      u.dir = screenDirOf(dx, dy);
      u.z += (g.world.surface(u.x, u.y) - u.z) * Math.min(1, dt * 4);
      return d - step;
    };
    if (f.state === "fly") {
      if (go(f.tx, f.ty) < 2.5) {
        f.state = "burn";
        f.until = g.time + 35;
      }
      return;
    }
    if (f.state === "burn") {
      const a = g.time * 0.5 + f.id;
      go(f.tx + Math.cos(a) * 4, f.ty + Math.sin(a) * 4);
      if (u.cd <= 0) {
        const tgt = g.flameTarget(u, 7);
        if (tgt) {
          g.breathe(u, tgt[0], tgt[1]);
          u.cd = def.cooldown;
          u.working = true;
        }
      }
      if (g.time > f.until || u.hp < u.maxHp * 0.35) {
        f.state = "home";
        if (u.hp < u.maxHp * 0.35) g.story(-1, `${def.name} ranny ucieka do swojego legowiska!`, -1, "story", [Math.floor(u.x), Math.floor(u.y)]);
      }
      return;
    }
    if (go(f.lx + 0.5, f.ly + 0.5) < 0.3) {
      f.state = "sleep";
      u.air = 0;
      u.moving = false;
      u.hx = f.lx;
      u.hy = f.ly;
      f.next = g.time + 420 + this.r() * 240;
    }
  }
  /** Ktoś zranił Eenhedvera. */
  hit(u, attacker) {
    if (u.id === this.s.een.id) this.s.een.hit = attacker;
  }
  unitDied(g, u, killer) {
    if (u.id === this.s.gram.id) {
      const G = this.s.gram, gold = G.loot + 300;
      G.id = -1;
      G.next = g.time + 900 + this.r() * 300;
      g.loot.push({ id: g.newId(), kind: ITEM_LIST[Math.floor(this.r() * ITEM_LIST.length)], x: Math.floor(u.x), y: Math.floor(u.y) });
      if (killer >= 0 && g.contender(killer)) {
        g.players[killer].res.gold += gold;
        g.deed(killer, "wojna", 6);
        g.story(-1, `${g.names[killer]} powali\u0142 Grambuara! Zrabowane z\u0142oto wraca do zwyci\u0119zcy (+${gold} z\u0142ota), a przy cielsku le\u017Cy przedmiot.`, -1, "alert", [Math.floor(u.x), Math.floor(u.y)]);
      } else g.story(-1, "Grambuar pad\u0142. Przy jego cielsku le\u017Cy przedmiot.", -1, "story", [Math.floor(u.x), Math.floor(u.y)]);
    }
    if (u.id === this.s.een.id) {
      const by = this.s.een.hit >= 0 ? this.s.een.hit : killer;
      this.s.een.id = -2;
      const f = this.s.flights.find((x) => x.id === u.id);
      const [lx, ly] = f ? [f.lx, f.ly] : [Math.floor(u.x), Math.floor(u.y)];
      g.relics.push({ id: g.newId(), kind: "serce", x: lx, y: ly });
      for (let i = 0; i < 2; i++) g.loot.push({ id: g.newId(), kind: ITEM_LIST[Math.floor(this.r() * ITEM_LIST.length)], x: Math.floor(u.x) + i, y: Math.floor(u.y) });
      if (by >= 0 && g.contender(by)) {
        g.players[by].res.gold += 1500;
        g.deed(by, "wojna", 15);
        if (g.nations) {
          for (const N of g.nations.list) if (!N.gone) g.nations.change(g, N, by, 20, "pokona\u0142e\u015B Eenhedvera", true);
        }
        g.story(-1, `${g.names[by]} zg\u0142adzi\u0142 Eenhedvera, Czarnego Smoka! Skarb z jamy (+1500 z\u0142ota) i s\u0142awa na ca\u0142\u0105 krain\u0119. W jamie na p\xF3\u0142nocy czeka Serce Eenhedvera.`, -1, "alert", [lx, ly]);
      } else g.story(-1, "Eenhedver pad\u0142. W jego jamie na p\xF3\u0142nocy czeka Serce Eenhedvera.", -1, "story", [lx, ly]);
    }
    this.s.flights = this.s.flights.filter((f) => f.id !== u.id);
  }
  /** Legowiska i bossowie dla minimapy i podpowiedzi. */
  view(g) {
    return {
      nests: this.s.nests.filter((n) => n.members.length).map((n) => ({ kind: n.kind, x: n.x, y: n.y })),
      bosses: [this.s.gram.id, this.s.een.id].map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0).map((u) => ({ type: u.type, hp: u.hp / u.maxHp }))
    };
  }
};
function screenDirOf(dx, dy) {
  const sx = dx - dy, sy = (dx + dy) / 2;
  return (Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) % 8 + 8) % 8;
}

// src/sim/legends.ts
var SOURCES = [
  ["Zwiadowcy donosz\u0105", 1],
  ["Kupcy na targu m\xF3wi\u0105", 0.8],
  ["W karczmie gadaj\u0105", 0.6],
  ["Pijany w\u0119drowiec przysi\u0119ga", 0.3]
];
var RUMOUR_COST = 40;
var RUMOUR_FIRST = 240;
var RUMOUR_EVERY = [270, 420];
var PILG_FIRST = 720;
var PILG_EVERY = [900, 1300];
var PILG_TIME = 720;
var OWN_PILG_COST = { gold: 150, food: 150 };
var OWN_PILG_EVERY = 1800;
var OWN_PILG_NEED = 3;
var OWN_PILG_TIME = 900;
var OWN_PILG_SAME = 7200;
var OATH_TIME = 1800;
var CRUSADE_COST = { gold: 300, food: 200 };
var CRUSADE_TIME = 300;
var CRUSADE_COOLDOWN = 1200;
var CRUSADE_EPOCH = 2;
var CRUSADE_ATK = 1.2;
var NAWIA_TRUCE_DELAY = 45;
var DIRS = ["na wschodzie", "na po\u0142udniowym wschodzie", "na po\u0142udniu", "na po\u0142udniowym zachodzie", "na zachodzie", "na p\xF3\u0142nocnym zachodzie", "na p\xF3\u0142nocy", "na p\xF3\u0142nocnym wschodzie"];
function dirWord(a, b) {
  const sx = b[0] - b[1] - (a[0] - a[1]), sy = b[0] + b[1] - (a[0] + a[1]);
  const ang = Math.atan2(sy, sx);
  return DIRS[(Math.round(ang / (Math.PI / 4)) % 8 + 8) % 8];
}
var Legends = class _Legends {
  s;
  rng;
  constructor(seed, players) {
    this.rng = new Rng((seed ^ 1816074871) >>> 0);
    this.s = { rng: 0, rumours: [], nextRumour: Array(players).fill(RUMOUR_FIRST), pilgrims: [], nextPilg: PILG_FIRST, crusades: [], nextCrusade: Array(players).fill(0) };
  }
  save() {
    this.s.rng = this.rng.state;
    return JSON.parse(JSON.stringify(this.s));
  }
  load(st) {
    this.s = st;
    this.rng.state = st.rng >>> 0;
  }
  r() {
    return this.rng.next();
  }
  pick(a) {
    return a[Math.floor(this.r() * a.length)];
  }
  update(g) {
    if (g.steps % 30 !== 13) return;
    const t = g.time;
    for (const team of g.contenders()) {
      if (g.players[team].ai || g.defeated[team]) continue;
      const hasMarket = g.buildings.some((b) => b.team === team && b.done && b.kind === "market");
      if (t >= (this.s.nextRumour[team] ?? RUMOUR_FIRST)) {
        this.s.nextRumour[team] = t + (RUMOUR_EVERY[0] + this.r() * (RUMOUR_EVERY[1] - RUMOUR_EVERY[0])) * (hasMarket ? 0.7 : 1);
        this.rumour(g, team, null);
      }
    }
    this.s.rumours = this.s.rumours.filter((r) => t - r.t < 300);
    this.updatePilgrims(g);
    this.updateOwnPilgrims(g);
    this.updateCrusades(g);
  }
  // ---------- pogłoski ----------
  /** Nowa pogłoska dla gracza; source: wymuszone źródło (kupiona na targu: kupcy). */
  rumour(g, team, source) {
    const home = g.homeOf(team) ?? g.spawns[team] ?? [g.world.size / 2, g.world.size / 2];
    const si = source ?? (this.r() < 0.25 ? 0 : this.r() < 0.45 ? 1 : this.r() < 0.75 ? 2 : 3);
    const [who, trust] = SOURCES[si];
    const vis = g.visionFor(team);
    const unseen = (x, y) => !vis || !vis.isExplored(Math.floor(x), Math.floor(y));
    const far = (x, y, d = 18) => Math.hypot(x - home[0], y - home[1]) > d;
    const truths = [
      () => {
        const S = g.world.size;
        for (let i = 0; i < 60; i++) {
          const x = 10 + Math.floor(this.r() * (S - 20)), y = 10 + Math.floor(this.r() * (S - 20));
          const o = g.world.obj(x, y);
          if ((o === O.GOLD || o === O.IRON) && unseen(x, y) && far(x, y, 22)) return { team, x, y, t: g.time, text: `${o === O.GOLD ? "pasterze widzieli \u017Cy\u0142\u0119 z\u0142ota" : "w\u0119glarze znale\u017Ali bogat\u0105 rud\u0119 \u017Celaza"} ${dirWord(home, [x, y])} od twojej osady` };
        }
        return null;
      },
      () => {
        const n = (g.wilds?.s.nests ?? []).filter((n2) => n2.members.length && far(n2.x, n2.y)).sort(() => this.r() - 0.5)[0];
        return n ? { team, x: n.x, y: n.y, t: g.time, text: `${dirWord(home, [n.x, n.y])} le\u017Cy ${NEST_NAMES[n.kind].toLowerCase()}; drwale omijaj\u0105 tamte strony` } : null;
      },
      () => {
        const s = (g.places?.s.sites ?? []).filter((s2) => s2.kind !== "gaj" && s2.looted < 0 && unseen(s2.x, s2.y)).sort(() => this.r() - 0.5)[0];
        return s ? { team, x: s.x, y: s.y, t: g.time, text: `${s.kind === "ruiny" ? "w starych ruinach" : "w jaskini"} ${dirWord(home, [s.x, s.y])} czeka skarb, ale strzeg\u0105 go potwory` } : null;
      },
      () => {
        const boss = g.units.find((u) => (u.type === "grambuar" || u.type === "eenhedver") && u.hp > 0);
        return boss ? { team, x: Math.floor(boss.x), y: Math.floor(boss.y), t: g.time, text: `${UNITS[boss.type].name} ${boss.type === "eenhedver" ? "kr\u0105\u017Cy nad krain\u0105" : "w\u0142\xF3czy si\u0119"} ${dirWord(home, [boss.x, boss.y])}; lepiej trzyma\u0107 wojsko w gotowo\u015Bci` } : null;
      },
      () => {
        const h = g.missions?.s.hunts.find((h2) => h2.stage === "clue");
        return h ? { team, x: h.cx, y: h.cy, t: g.time, text: `kamie\u0144 wr\xF3\u017Cebny ${dirWord(home, [h.cx, h.cy])} zna drog\u0119 do zaginionego artefaktu` } : null;
      },
      () => {
        const rivals = g.contenders().filter((o2) => o2 !== team && !g.defeated[o2] && !g.friends(o2, team));
        if (!rivals.length) return null;
        const o = this.pick(rivals);
        const n = g.units.filter((u) => u.team === o && u.hp > 0 && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;
        const oh = g.homeOf(o);
        if (!oh) return null;
        const bot = g.botOf(o);
        const soon = bot && bot.target === team ? " i szykuje wypraw\u0119 na twoje ziemie" : bot && bot.attackAt - g.time < 150 && bot.attackAt > g.time ? "; jego wojsko lada chwila ruszy na wypraw\u0119" : "";
        return { team, x: Math.floor(oh[0]), y: Math.floor(oh[1]), t: g.time, text: `${g.names[o]} ma pod broni\u0105 oko\u0142o ${Math.max(5, Math.round(n / 5) * 5)} \u017Co\u0142nierzy${soon}` };
      }
    ];
    let rm = null;
    const lie = this.r() >= trust;
    if (!lie) for (const f of truths.slice().sort(() => this.r() - 0.5)) {
      rm = f();
      if (rm) break;
    }
    if (!rm) {
      const S = g.world.size;
      let x = 0, y = 0;
      for (let i = 0; i < 30; i++) {
        x = 10 + Math.floor(this.r() * (S - 20));
        y = 10 + Math.floor(this.r() * (S - 20));
        if (far(x, y, 20)) break;
      }
      const rivals = g.contenders().filter((o) => o !== team && !g.defeated[o]);
      const fakes = [
        `${dirWord(home, [x, y])} zakopano skrzyni\u0119 z\u0142ota z czas\xF3w dawnych wojen`,
        `smok widziany ${dirWord(home, [x, y])}, nad samym lasem`,
        `${dirWord(home, [x, y])} bije cudowne \u017Ar\xF3d\u0142o, kt\xF3re leczy wszystkie rany`,
        ...rivals.length ? [`${g.names[this.pick(rivals)]} straci\u0142 po\u0142ow\u0119 wojska i b\u0142aga o pok\xF3j`] : []
      ];
      rm = { team, x, y, t: g.time, text: this.pick(fakes) };
    }
    rm.text = `Pog\u0142oska. ${who}: ${rm.text}.`;
    this.s.rumours.push(rm);
    g.story(team, rm.text, -1, "story", [rm.x, rm.y]);
  }
  /** Pogłoska kupiona na targu (kupcy: 80% prawdy). */
  buy(g, team) {
    const P = g.players[team];
    if (!g.buildings.some((b) => b.team === team && b.done && b.kind === "market")) {
      g.msg(team, "Pog\u0142oski kupisz na targu: zbuduj targ", "warn");
      return;
    }
    if (P.res.gold < RUMOUR_COST) {
      g.msg(team, `Pog\u0142oska kosztuje ${RUMOUR_COST} z\u0142ota`, "warn");
      return;
    }
    P.res.gold -= RUMOUR_COST;
    this.rumour(g, team, 1);
  }
  // ---------- pielgrzymki graczy ----------
  /** Minimalna długość drogi pielgrzymki (na małych mapach krótsza). */
  static pilgMin(g) {
    return Math.min(80, g.world.size * 0.3);
  }
  /** Cele pielgrzymki drużyny: miejsca mocy i świątynie sojuszników dość daleko od jej świątyni. */
  pilgDests(g, team) {
    const tp = g.buildings.find((b) => b.team === team && b.kind === "swiatynia" && b.done);
    if (!tp) return [];
    const out = [];
    const min = _Legends.pilgMin(g), paid = (k) => (this.s.paid ?? []).some(([t, key, at]) => t === team && key === k && g.time - at < OWN_PILG_SAME);
    for (const s of g.places?.s.sites ?? []) {
      if (s.kind !== "gaj" && s.kind !== "kapliczka") continue;
      const d = Math.hypot(s.x - tp.x, s.y - tp.y);
      if (d >= min) out.push({ kind: "s", id: s.id, name: s.kind === "gaj" ? "\u015Awi\u0119ty gaj" : "Kapliczka", x: s.x, y: s.y, d: Math.round(d), paid: paid(`s${s.id}`), owner: s.owner ?? -1, faith: s.kind === "gaj" ? "dawni" : "chrzest" });
    }
    for (const b of g.buildings) {
      if (b.kind !== "swiatynia" || !b.done || b.team === team || !g.contender(b.team) || !g.friends(b.team, team)) continue;
      const d = Math.hypot(b.x - tp.x, b.y - tp.y);
      if (d >= min) out.push({ kind: "t", id: b.id, name: `\u015Awi\u0105tynia: ${g.names[b.team]}`, x: b.x, y: b.y, d: Math.round(d), paid: paid(`t${b.team}`), owner: b.team, faith: g.players[b.team]?.faith ?? void 0 });
    }
    const vis = g.fog ? g.visionFor(team) : null;
    const foes = g.buildings.filter((b) => b.hp > 0 && b.team !== team && g.contender(b.team) && !g.friends(b.team, team) && !g.defeated[b.team] && (!vis || vis.isExplored(b.x, b.y)));
    for (const d of out) {
      const risk = /* @__PURE__ */ new Set(), n = Math.max(1, Math.ceil(d.d / 10));
      for (let i = 1; i < n; i++) {
        const px = tp.x + (d.x - tp.x) * i / n, py = tp.y + (d.y - tp.y) * i / n;
        for (const b of foes) if (!risk.has(b.team) && Math.abs(b.x - px) < 18 && Math.abs(b.y - py) < 18) risk.add(b.team);
      }
      d.risk = [...risk].map((t) => g.names[t]);
      d.from = [tp.x + 1, tp.y + 1];
    }
    return out.sort((a, b) => a.d - b.d);
  }
  /** Wyślij pielgrzymkę: czterech pielgrzymów i mnich wychodzą ze świątyni. */
  sendPilgrims(g, team, kind, dest) {
    const say = (t) => {
      if (!g.players[team].ai) g.msg(team, t, "warn");
    };
    const tp = g.buildings.find((b) => b.team === team && b.kind === "swiatynia" && b.done);
    if (!tp) return say("Pielgrzymka: potrzebna \u015Bwi\u0105tynia");
    this.s.outs ??= [];
    this.s.outAt ??= [];
    if (this.s.outs.some((o) => o.team === team)) return say("Pielgrzymka: twoi pielgrzymi s\u0105 ju\u017C w drodze");
    if (g.time < (this.s.outAt[team] ?? 0)) return say(`Pielgrzymka: kolejna za ${Math.ceil((this.s.outAt[team] - g.time) / 60)} min`);
    const d = this.pilgDests(g, team).find((x) => x.kind === kind && x.id === dest);
    if (!d) return say("Pielgrzymka: nie mo\u017Cna tam i\u015B\u0107");
    if (d.paid) return say("Pielgrzymka: to miejsce udzieli\u0142o ci ju\u017C \u0142aski (raz na 2 godziny), wybierz inne");
    if (!g.tryPay(team, OWN_PILG_COST)) return say("Pielgrzymka: brak z\u0142ota albo \u017Cywno\u015Bci");
    const us = g.spawnUnits(team, tp.x + tp.size, tp.y + tp.size, [["pielgrzym", 4], ["mnich", 1]]);
    if (!us.length) return;
    this.s.outs.push({ team, ids: us.map((u) => u.id), kind, dest, t0: g.time });
    this.s.outAt[team] = g.time + OWN_PILG_EVERY;
    g.command(team, { t: "move", ids: us.map((u) => u.id), x: d.x + 1, y: d.y + 2 });
    g.story(team, `Pielgrzymka wyrusza: ${d.name}, ${d.d} p\xF3l drogi. Doj\u015B\u0107 musi co najmniej trzech z pi\u0119ciu: daj im eskort\u0119.`, -1, "story", [tp.x, tp.y]);
  }
  /** Gospodarz przyjmuje albo odprawia pielgrzymów sojusznika. */
  hostPilgrims(g, from, host, accept) {
    const sooner = (t, s) => {
      const P = g.players[t];
      if (P?.patronAt !== void 0) P.patronAt = Math.max(g.time, P.patronAt - s);
    };
    if (!g.players[from] || !g.players[host] || g.defeated[from]) return;
    if (!g.friends(from, host)) {
      g.story(host, `Pielgrzymi rodu ${g.names[from]} odchodz\u0105: wasz sojusz ju\u017C nie istnieje.`, -1);
      return;
    }
    if (!accept) {
      sooner(from, 60);
      g.story(from, `${g.names[host]} odprawia twoich pielgrzym\xF3w: bez daru i bez przysi\u0119gi (moc patrona minut\u0119 wcze\u015Bniej).`, -1);
      return;
    }
    for (const t of [from, host]) {
      sooner(t, 120);
      g.players[t].res.gold += 100;
      g.deed(t, "wiara", 3);
    }
    this.s.oaths = [...(this.s.oaths ?? []).filter(([a, b]) => !(a === from && b === host || a === host && b === from)), [from, host, g.time + OATH_TIME]];
    g.story(from, `${g.names[host]} przyjmuje twoich pielgrzym\xF3w. Oba rody: +100 z\u0142ota, moc patrona 2 minuty wcze\u015Bniej. Przysi\u0119ga: przez 30 minut zerwanie sojuszu to krzywoprzysi\u0119stwo.`, -1);
    g.story(host, `Przyjmujesz pielgrzym\xF3w rodu ${g.names[from]}: +100 z\u0142ota, moc patrona 2 minuty wcze\u015Bniej. Sojusz zaprzysi\u0119\u017Cony na 30 minut.`, -1);
  }
  /** Zerwanie sojuszu: krzywoprzysięstwo, jeśli w czasie przysięgi z pielgrzymki. */
  allianceBroken(g, team, other) {
    const o = (this.s.oaths ?? []).find(([a, b, until]) => until > g.time && (a === team && b === other || a === other && b === team));
    if (!o) return;
    this.s.oaths = this.s.oaths.filter((x) => x !== o);
    if (g.nations) {
      for (const N of g.nations.list) if (!N.gone) g.nations.change(g, N, team, -30, "krzywoprzysi\u0119stwo: zerwany sojusz zaprzysi\u0119\u017Cony pielgrzymk\u0105", true);
    }
    g.msg(-1, `${g.names[team]} \u0142amie przysi\u0119g\u0119 z\u0142o\u017Con\u0105 z pielgrzymk\u0105 i zrywa sojusz z ${g.names[other]}! Wszystkie ludy odwracaj\u0105 si\u0119 od krzywoprzysi\u0119zcy.`, "alert");
    g.chronicle.news(g, -1, `Krzywoprzysi\u0119stwo: ${g.names[team]} zrywa sojusz z ${g.names[other]} wbrew przysi\u0119dze pielgrzym\xF3w`);
  }
  updateOwnPilgrims(g) {
    for (const p of (this.s.outs ?? []).slice()) {
      const alive = p.ids.map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
      const site = p.kind === "s" ? g.places?.s.sites.find((s) => s.id === p.dest) : void 0;
      const bld = p.kind === "t" ? g.building(p.dest) : void 0;
      const at = site ? [site.x + 0.5, site.y + 0.5] : bld ? [bld.x + bld.size / 2, bld.y + bld.size / 2] : null;
      const drop = (text) => {
        for (const u of alive) g.vanish(u);
        this.s.outs.splice(this.s.outs.indexOf(p), 1);
        g.msg(p.team, text, "warn");
      };
      if (!at || bld && (!g.friends(bld.team, p.team) || bld.hp <= 0)) {
        drop("Pielgrzymka zawraca: cel znikn\u0105\u0142 albo sojusz upad\u0142");
        continue;
      }
      if (alive.length < OWN_PILG_NEED) {
        drop(`Pielgrzymka przepad\u0142a: zosta\u0142o ${alive.length} z ${p.ids.length} (potrzeba ${OWN_PILG_NEED})`);
        continue;
      }
      if (g.time - p.t0 > OWN_PILG_TIME) {
        drop("Pielgrzymka zab\u0142\u0105dzi\u0142a i wr\xF3ci\u0142a z niczym");
        continue;
      }
      const arrived = alive.filter((u) => Math.hypot(u.x - at[0], u.y - at[1]) < (bld ? bld.size / 2 + 2.5 : 3));
      if (arrived.length >= OWN_PILG_NEED || arrived.length && arrived.length === alive.length) {
        if (arrived.length < OWN_PILG_NEED) {
          drop("Pielgrzymka dotar\u0142a, ale zbyt nieliczna, by uprosi\u0107 \u0142ask\u0119");
          continue;
        }
        this.s.outs.splice(this.s.outs.indexOf(p), 1);
        for (const u of alive) g.vanish(u);
        const key = site ? `s${site.id}` : `t${bld.team}`;
        this.s.paid = (this.s.paid ?? []).filter(([, , t]) => g.time - t < OWN_PILG_SAME);
        if (this.s.paid.some(([t, k]) => t === p.team && k === key)) {
          g.story(p.team, "Pielgrzymi dotarli i modl\u0105 si\u0119, ale to miejsce udzieli\u0142o ci ju\u017C niedawno \u0142aski (raz na 2 godziny).", -1, "story", [Math.floor(at[0]), Math.floor(at[1])]);
          continue;
        }
        this.s.paid.push([p.team, key, g.time]);
        const sooner = (t, s) => {
          const P = g.players[t];
          if (P.patronAt !== void 0) P.patronAt = Math.max(g.time, P.patronAt - s);
        };
        if (site) {
          sooner(p.team, 240);
          g.deed(p.team, "wiara", 5);
          g.story(p.team, `Odpust u miejsca mocy (${site.kind === "gaj" ? "\u015Bwi\u0119ty gaj" : "kapliczka"}): moc patrona gotowa 4 minuty wcze\u015Bniej, czyny Wiary.`, -1, "story", [site.x, site.y]);
        } else {
          const o = bld.team;
          g.story(p.team, `Pielgrzymi doszli do \u015Bwi\u0105tyni: ${g.names[o]}. Czekaj\u0105, czy gospodarz ich przyjmie.`, -1, "story", [bld.x, bld.y]);
          if (g.director) g.director.askHost(g, o, p.team);
          else this.hostPilgrims(g, p.team, o, true);
        }
        continue;
      }
      const idle = alive.filter((u) => u.order.k === "idle");
      if (idle.length) g.command(p.team, { t: "move", ids: idle.map((u) => u.id), x: Math.floor(at[0]) + 1, y: Math.floor(at[1]) + 2 });
    }
  }
  // ---------- pielgrzymki ----------
  updatePilgrims(g) {
    const t = g.time;
    const N = g.nations?.list.find((n) => n.kind === "klasztor" && !n.gone);
    if (N && t >= this.s.nextPilg && !this.s.pilgrims.length) {
      this.s.nextPilg = t + PILG_EVERY[0] + this.r() * (PILG_EVERY[1] - PILG_EVERY[0]);
      const temples = g.buildings.filter((b) => b.kind === "swiatynia" && b.done && g.contender(b.team) && !g.defeated[b.team]);
      if (temples.length) this.startPilgrimage(g, N.team, this.pick(temples));
    }
    for (const p of this.s.pilgrims.slice()) {
      const alive = p.ids.map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
      const dest = g.building(p.bld);
      if (!alive.length || !dest || t - p.t0 > PILG_TIME) {
        if (alive.length) for (const u of alive) g.vanish(u);
        if (!dest && alive.length) g.msg(p.owner, "Pielgrzymi zawr\xF3cili: \u015Bwi\u0105tynia, do kt\xF3rej szli, ju\u017C nie stoi", "warn");
        this.s.pilgrims.splice(this.s.pilgrims.indexOf(p), 1);
        continue;
      }
      const cx = dest.x + dest.size / 2, cy = dest.y + dest.size / 2;
      const arrived = alive.filter((u) => Math.hypot(u.x - cx, u.y - cy) < dest.size / 2 + 2.5);
      if (arrived.length) {
        const n = alive.length, P = g.players[p.owner];
        P.res.gold += 60 * n;
        P.res.food += 30 * n;
        g.deed(p.owner, "wiara", 3);
        const Nn = g.nations?.list.find((x) => x.kind === "klasztor" && !x.gone);
        if (Nn) g.nations.change(g, Nn, p.owner, 8, "pielgrzymi bezpiecznie dotarli do twojej \u015Bwi\u0105tyni");
        g.story(p.owner, `Pielgrzymi (${n}) dotarli do twojej \u015Bwi\u0105tyni: modl\u0105 si\u0119 i sk\u0142adaj\u0105 dary (+${60 * n} z\u0142ota, +${30 * n} \u017Cywno\u015Bci, czyny Wiary).`, -1, "story", [dest.x, dest.y]);
        for (const o of g.contenders()) if (o !== p.owner && !g.players[o].ai) g.msg(o, `Pielgrzymka dotar\u0142a do \u015Bwi\u0105tyni: ${g.names[p.owner]}`, "info");
        for (const u of alive) g.vanish(u);
        this.s.pilgrims.splice(this.s.pilgrims.indexOf(p), 1);
        continue;
      }
      const idle = alive.filter((u) => u.order.k === "idle" || u.order.k === "move" && Math.hypot(u.order.x - dest.x, u.order.y - dest.y) > 3);
      if (idle.length) g.command(alive[0].team, { t: "move", ids: idle.map((u) => u.id), x: dest.x + dest.size, y: dest.y + dest.size });
    }
  }
  startPilgrimage(g, team, dest) {
    let at = null;
    for (let i = 0; i < 8 && !at; i++) {
      const p = g.edgeSpot(this.r());
      if (p && Math.hypot(p[0] - dest.x, p[1] - dest.y) > g.world.size * 0.3) at = p;
    }
    if (!at) return;
    const us = g.spawnUnits(team, at[0], at[1], [["pielgrzym", 4], ["mnich", 1]]);
    if (!us.length) return;
    const from = this.pick(["z Rzymu", "z Santiago", "z Jerozolimy", "z dalekiego Wschodu", "znad morza", "z g\xF3r"]);
    const ambush = this.r() < 0.4;
    this.s.pilgrims.push({ ids: us.map((u) => u.id), owner: dest.team, bld: dest.id, t0: g.time, ambush, from });
    g.command(team, { t: "move", ids: us.map((u) => u.id), x: dest.x + dest.size, y: dest.y + dest.size });
    g.story(dest.team, `Pielgrzymka ${from} zmierza do twojej \u015Bwi\u0105tyni ${dirWord([dest.x, dest.y], at)}. Na szlaku czyhaj\u0105 bestie i zb\xF3jcy: wy\u015Blij eskort\u0119, a dotr\u0105 z darami.`, -1, "story", at);
    for (const o of g.contenders()) if (o !== dest.team && !g.players[o].ai) g.msg(o, `Pielgrzymka ${from} w\u0119druje do \u015Bwi\u0105tyni: ${g.names[dest.team]}`, "info", at);
    if (ambush && g.rebel >= 0) {
      const mx = Math.round((at[0] + dest.x) / 2), my = Math.round((at[1] + dest.y) / 2);
      const spot = g.spotNear(mx, my, 0, 8);
      if (spot) {
        const band = g.spawnUnits(g.rebel, spot[0], spot[1], [["swordsman", 2], ["archer", 1]]);
        for (const u of band) {
          u.hx = spot[0];
          u.hy = spot[1];
          u.stance = 1;
        }
      }
    }
  }
  /** Pielgrzym zabity przez gracza: łup, ale cała kraina się oburza. */
  unitDied(g, u) {
    if (u.type === "pielgrzym" && u.by !== void 0 && g.contender(u.by)) {
      g.players[u.by].res.gold += 30;
      for (const N of g.nations?.list ?? []) if (!N.gone) g.nations.change(g, N, u.by, N.kind === "klasztor" ? -25 : -10, "napad\u0142e\u015B na bezbronnych pielgrzym\xF3w");
      if (!g.players[u.by].ai) g.msg(u.by, "Zabity pielgrzym: 30 z\u0142ota \u0142upu i ha\u0144ba w ca\u0142ej krainie", "warn");
    }
    for (const c of this.s.crusades) {
      if (u.by !== c.team || g.time > c.until) continue;
      if (c.target >= 0 && u.team === c.target && !UNITS[u.type].animal) c.score += u.type === "king" ? 3 : 0.25;
      else if (c.target === -2 && UNITS[u.type].beast) c.score += UNITS[u.type].boss ? c.need : 1;
      else if (c.target === -3 && UNITS[u.type].horde) c.score += 1;
      else if (c.target === -4 && u.team === g.deadTeam) c.score += UNITS[u.type].boss ? c.need : 1;
    }
  }
  /** Budynek rywala zburzony w czasie krucjaty przeciw niemu. */
  buildingDestroyed(g, b) {
    for (const c of this.s.crusades) if (c.target === b.team && g.time <= c.until && !BUILDINGS[b.kind].wall) c.score += b.kind === "townhall" ? 3 : 1;
  }
  // ---------- krucjaty ----------
  /** Ogłoszenie krucjaty w świątyni (sprawdzenie warunków, ochotnicy, premia). */
  proclaim(g, team, target) {
    const P = g.players[team], ai = P.ai;
    const say = (t) => {
      if (!ai) g.msg(team, t, "warn");
    };
    const temple = g.buildings.find((b) => b.team === team && b.done && b.kind === "swiatynia");
    if (!temple) return say("Krucjat\u0119 og\u0142asza si\u0119 w \u015Bwi\u0105tyni: zbuduj j\u0105 najpierw");
    if (epochOf(P) < CRUSADE_EPOCH) return say("Krucjata: potrzebna epoka Ksi\u0119stwo");
    if (this.active(team)) return say("Trwa ju\u017C twoja krucjata");
    if (g.time < (this.s.nextCrusade[team] ?? 0)) return say(`Kolejna krucjata za ${Math.ceil((this.s.nextCrusade[team] - g.time) / 60)} min`);
    if (target >= 0 && (!g.contender(target) || g.defeated[target] || target === team || g.friends(target, team))) return say("Krucjata tylko przeciw wrogowi");
    if (target === -3 && g.mode !== "najazd") return;
    if (target === -4 && !g.nawia?.alive) return say("Nawia jest ju\u017C oczyszczona");
    if (target === -4 && g.underAttack(team)) return say("Wyprawa na Nawi\u0119: nie w trakcie walki z innym rodem (odczekaj chwil\u0119 spokoju)");
    if (P.res.gold < CRUSADE_COST.gold || P.res.food < CRUSADE_COST.food) return say(`Krucjata kosztuje ${CRUSADE_COST.gold} z\u0142ota i ${CRUSADE_COST.food} \u017Cywno\u015Bci`);
    P.res.gold -= CRUSADE_COST.gold;
    P.res.food -= CRUSADE_COST.food;
    const need = target >= 0 ? 6 : target === -2 ? 8 : target === -4 ? 15 : 40;
    this.s.crusades.push({ team, target, since: g.time, until: g.time + CRUSADE_TIME, score: 0, need });
    this.s.nextCrusade[team] = g.time + CRUSADE_COOLDOWN;
    const vol = [["swordsman", 3], ["spearman", 2], ...epochOf(P) >= 1 ? [["horseman", 1]] : []];
    g.spawnUnits(team, temple.x + temple.size, temple.y + temple.size, vol);
    const what = target >= 0 ? `przeciw: ${g.names[target]}` : target === -2 ? "przeciw potworom i bestiom" : target === -4 ? "na Nawi\u0119 (po 45 s uczestnicy wyprawy maj\u0105 rozejm mi\u0119dzy sob\u0105)" : "przeciw Hordzie";
    for (const o of g.players.map((_, i) => i)) {
      if (g.players[o].ai || !g.contender(o)) continue;
      if (o === team) g.story(o, `Og\u0142osi\u0142e\u015B krucjat\u0119 ${what}. Pod \u015Bwi\u0105tyni\u0119 ci\u0105gn\u0105 ochotnicy, a wojsko walczy z zapa\u0142em (+20% ataku przez 5 minut${target === -4 ? ", tylko przeciw umar\u0142ym" : target >= 0 ? `, tylko przeciw: ${g.names[target]}` : ""}). Cel: ${target >= 0 ? "burz budowle i rozbijaj wojsko wroga" : target === -2 ? "ubij potwora albo osiem bestii" : target === -4 ? "rozbij pi\u0119tna\u015Bcie upior\xF3w Nawii albo zburz nekropoli\u0119; za zwyci\u0119stwo tak\u017Ce artefakt (gdy nekropoli\u0119 zburzy kto\u015B inny, wygrywasz tylko z co najmniej o\u015Bmioma upiorami)" : "rozbij czterdziestu wrog\xF3w z Hordy"}.`, -1, "story", [temple.x, temple.y]);
      else if (o === target) g.story(o, `${g.names[team]} og\u0142asza krucjat\u0119 przeciw tobie! Jego wojsko, wzmocnione ochotnikami, wkr\xF3tce ruszy na twoje ziemie.`, -1, "alert", [temple.x, temple.y]);
      else g.msg(o, `${g.names[team]} og\u0142asza krucjat\u0119 ${what}`, "info", [temple.x, temple.y]);
    }
  }
  active(team) {
    return this.s.crusades.find((c) => c.team === team && this.fresh(c));
  }
  fresh(c) {
    return c.until > 0;
  }
  /** Mnożnik ataku drużyny (krucjata). */
  /** Wyprawa na Nawię: obie drużyny prowadzą ją teraz (rozejm między uczestnikami). */
  nawiaAllies(a, b, now = Infinity) {
    const on = (t) => this.s.crusades.some((c) => c.team === t && c.target === -4 && c.until > 0 && now - c.since >= NAWIA_TRUCE_DELAY);
    return on(a) && on(b);
  }
  /** Zapał krucjaty działa tylko przeciw jej celowi (wyprawa na Nawię: tylko na umarłych). foe −1: cel nieznany. */
  atkMul(team, foe = -1, dead = -1) {
    const c = this.s.crusades.find((x) => x.team === team && x.until > 0);
    if (!c) return 1;
    const ok = c.target >= 0 ? foe === c.target : c.target === -4 ? foe === dead && dead >= 0 : true;
    return ok ? CRUSADE_ATK : 1;
  }
  updateCrusades(g) {
    for (const c of this.s.crusades.slice()) {
      const nawiaGone = c.target === -4 && !g.nawia?.alive;
      const done = c.score >= c.need || c.target >= 0 && g.defeated[c.target] || nawiaGone && (g.nawia?.cleansedBy === c.team || c.score >= c.need / 2);
      if (!done && g.time < c.until) continue;
      this.s.crusades.splice(this.s.crusades.indexOf(c), 1);
      const P = g.players[c.team];
      if (done) {
        P.res.gold += 500;
        g.deed(c.team, "wiara", 10);
        g.deed(c.team, "wojna", 5);
        let relic = "";
        if (c.target === -4) {
          const free = ARTIFACT_LIST.filter((k) => !P.relics.includes(k));
          if (free.length) {
            const k = free[Math.floor(this.r() * free.length)];
            P.relics.push(k);
            g.applyMods(c.team);
            relic = ` i artefakt: ${ARTIFACTS[k].name}`;
          }
        }
        g.story(c.team, `Krucjata zwyci\u0119ska! Pie\u015Bni o twoim wojsku nios\u0105 si\u0119 po krainie (+500 z\u0142ota${relic}, czyny Wiary i Wojny).`, -1, "story");
        for (const o of g.contenders()) if (o !== c.team && !g.players[o].ai) g.msg(o, `${g.names[c.team]}: krucjata zako\u0144czona zwyci\u0119stwem`, "info");
      } else {
        g.msg(c.team, nawiaGone ? "Nawi\u0119 oczy\u015Bci\u0142 kto inny: wyprawa ko\u0144czy si\u0119 bez zwyci\u0119stwa, ochotnicy zostaj\u0105" : "Krucjata dobieg\u0142a ko\u0144ca bez zwyci\u0119stwa: ochotnicy zostaj\u0105, ale zapa\u0142 wygas\u0142", "warn");
      }
    }
  }
};
function legendsView(g, team) {
  const L = g.legends;
  if (!L) return null;
  const c = L.active(team), P = g.players[team];
  const temple = g.buildings.some((b) => b.team === team && b.done && b.kind === "swiatynia");
  const why = !temple ? "Potrzebna \u015Bwi\u0105tynia" : epochOf(P) < CRUSADE_EPOCH ? "Potrzebna epoka Ksi\u0119stwo" : c ? "Trwa krucjata" : g.time < (L.s.nextCrusade[team] ?? 0) ? `Kolejna za ${Math.ceil((L.s.nextCrusade[team] - g.time) / 60)} min` : null;
  return {
    rumours: L.s.rumours.filter((r) => r.team === team).slice(-3).map((r) => ({ text: r.text, x: r.x, y: r.y, age: Math.round(g.time - r.t) })),
    pilgrims: L.s.pilgrims.map((p) => {
      const us = p.ids.map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
      if (!us.length) return null;
      return { x: Math.floor(us.reduce((s, u) => s + u.x, 0) / us.length), y: Math.floor(us.reduce((s, u) => s + u.y, 0) / us.length), n: us.length, mine: p.owner === team };
    }).filter((p) => !!p && (p.mine || !g.visionFor(team) || g.visionFor(team).isExplored(p.x, p.y))),
    crusade: c ? { what: c.target >= 0 ? g.names[c.target] : c.target === -2 ? "potwory" : c.target === -4 ? "Nawia" : "Horda", left: Math.max(0, Math.ceil(c.until - g.time)), score: Math.min(c.need, Math.floor(c.score)), need: c.need } : null,
    canCrusade: why,
    najazd: g.mode === "najazd",
    nawia: !!g.nawia?.alive,
    nawiaWith: L.s.crusades.filter((x) => x.target === -4 && x.until > 0 && x.team !== team).map((x) => g.names[x.team]),
    targets: g.contenders().filter((o) => o !== team && !g.defeated[o] && !g.friends(o, team)).map((o) => ({ team: o, name: g.names[o] })),
    pilg: temple ? (() => {
      const out = (L.s.outs ?? []).find((o) => o.team === team);
      const pw = out ? "Pielgrzymi s\u0105 w drodze" : g.time < (L.s.outAt?.[team] ?? 0) ? `Kolejna za ${Math.ceil((L.s.outAt[team] - g.time) / 60)} min` : null;
      const vis = g.fog ? g.visionFor(team) : null;
      const dests = L.pilgDests(g, team).map((d) => ({ ...d, owner: d.kind === "t" || d.owner === team || !vis || vis.visible(d.x, d.y) ? d.owner : -2, ownerName: d.owner >= 0 ? g.names[d.owner] : void 0 }));
      let path;
      if (out) {
        const ds = L.pilgDests(g, team).find((d) => d.kind === out.kind && d.id === out.dest);
        const us = out.ids.map((id) => g.unit(id)).filter((u) => u && u.hp > 0);
        if (ds && us.length) path = [us[0].x, us[0].y, ds.x, ds.y];
      }
      return { why: pw, dests: dests.map((d) => d.owner === -2 ? { ...d, ownerName: void 0 } : d), out: out ? out.ids.filter((id) => (g.unit(id)?.hp ?? 0) > 0).length : 0, path };
    })() : void 0
  };
}

// src/sim/missions.ts
var HUNT_FIRST = 360;
var HUNT_EVERY = 780;
var HUNT_MAX = 3;
var POINT_NAMES = { gold: "Z\u0142ota \u017Cy\u0142a", iron: "Bogata ruda", stone: "Kamienio\u0142om" };
var POINT_INCOME = { gold: 1, iron: 0.8, stone: 1 };
var POINT_CAPTURE = 20;
var POINT_R = 3.5;
var CAMPAIGN = [
  {
    title: "Gr\xF3d nad Wart\u0105",
    intro: "M\u0142ody knia\u017A obejmuje gr\xF3d po ojcu. Za lasem ro\u015Bnie w si\u0142\u0119 wrogi wojewoda Dobek, kt\xF3ry nie uznaje twojej w\u0142adzy. Postaw koszary, wyszkol dru\u017Cyn\u0119, nape\u0142nij spichrze i rozpraw si\u0119 z buntownikiem.",
    outro: "Gr\xF3d Dobka p\u0142onie, a jego ludzie przysi\u0119gaj\u0105 ci wierno\u015B\u0107. Ziemie nad Wart\u0105 s\u0105 twoje. Kupcy przynosz\u0105 jednak wie\u015B\u0107 o bogatych z\u0142o\u017Cach na wschodzie, o kt\xF3re walcz\u0105 s\u0105siedzi.",
    seed: "warta-966",
    size: 128,
    type: "lad",
    bots: 1,
    difficulty: "latwy",
    rivals: ["Wojewoda Dobek"],
    goals: [
      { text: "Zbuduj koszary", kind: "build", what: "barracks", n: 1 },
      { text: "Wyszkol dru\u017Cyn\u0119: 8 \u017Co\u0142nierzy", kind: "army", n: 8 },
      { text: "Zgromad\u017A 800 \u017Cywno\u015Bci", kind: "res", what: "food", n: 800 },
      { text: "Pokonaj wojewod\u0119 Dobka", kind: "win" }
    ]
  },
  {
    title: "Bitwa o z\u0142o\u017Ca",
    intro: "Na wschodzie le\u017C\u0105 z\u0142ota \u017Cy\u0142a, bogata ruda i kamienio\u0142om. Kto je utrzyma, utrzyma te\u017C wojsko. Ksi\u0105\u017C\u0119 Lestek ju\u017C tam ci\u0105gnie. Zajmij dwa z\u0142o\u017Ca naraz i utrzymaj je przez trzy minuty albo pokonaj Lestka.",
    outro: "Z\u0142o\u017Ca s\u0105 twoje, a skarbiec p\u0119ka w szwach. Tej zimy z p\xF3\u0142nocy przychodz\u0105 jednak z\u0142e wie\u015Bci: Czarny Smok Eenhedver obudzi\u0142 si\u0119 w swojej jamie i pali osady.",
    seed: "zloza-1000",
    size: 192,
    type: "kontynent",
    bots: 1,
    difficulty: "sredni",
    rivals: ["Ksi\u0105\u017C\u0119 Lestek"],
    goals: [
      { text: "Zajmij pierwsze z\u0142o\u017Ce", kind: "hold", n: 1 },
      { text: "Utrzymaj dwa z\u0142o\u017Ca naraz przez 3 minuty", kind: "hold", n: 2 }
    ]
  },
  {
    title: "\u0141owy na Eenhedvera",
    intro: "Eenhedver, Czarny Smok, co kilka minut wylatuje z jamy na mro\u017Anej p\xF3\u0142nocy i pali osady. Wzmocnij gr\xF3d, zbierz strzelc\xF3w i czarodziej\xF3w (w locie si\u0119gn\u0105 go tylko oni), odnajd\u017A jam\u0119 i zg\u0142ad\u017A besti\u0119.",
    outro: "Eenhedver pad\u0142. Pie\u015Bni o twoim czynie nios\u0105 si\u0119 od p\xF3\u0142nocy po morze, a Serce Smoka bije teraz w twoim skarbcu. Korona P\xF3\u0142nocy nale\u017Cy do ciebie.",
    seed: "czarny-smok",
    size: 256,
    type: "lad",
    bots: 0,
    difficulty: "latwy",
    rivals: [],
    goals: [
      { text: "Odnajd\u017A jam\u0119 Eenhedvera na mro\u017Anej p\xF3\u0142nocy", kind: "find" },
      { text: "Zg\u0142ad\u017A Eenhedvera", kind: "kill", what: "eenhedver" }
    ]
  },
  // ---------- samouczek: cztery krótkie lekcje (dopisane na końcu, numery scenariuszy kampanii się nie zmieniają) ----------
  {
    title: "Osada",
    tutorial: true,
    intro: "Pierwsza lekcja: osada. Ch\u0142opi zbieraj\u0105 surowce i stawiaj\u0105 budynki. Zaznacz ch\u0142opa (kliknij albo stuknij go; kilku obrysujesz mysz\u0105 albo przytrzymaniem palca), wybierz budynek na dolnym pasku i wska\u017C miejsce na mapie. Rozkaz pracy: prawy przycisk myszy na drzewo, krzak albo ska\u0142\u0119 (na telefonie: stuknij je przy zaznaczonych ch\u0142opach). Nikt ci\u0119 tu nie napadnie.",
    outro: "Osada stoi na mocnych nogach: masz dom, farm\u0119, drewno i nowych ch\u0142op\xF3w. Czas pomy\u015Ble\u0107 o obronie.",
    seed: "nauka-osada",
    size: 128,
    type: "kontynent",
    bots: 0,
    difficulty: "latwy",
    rivals: [],
    goals: [
      { text: "Zbuduj dom: zaznacz ch\u0142opa, przycisk \u201EDom\u201D, kliknij wolne miejsce", kind: "build", what: "house", n: 1 },
      { text: "Zbuduj farm\u0119: niewyczerpana \u017Cywno\u015B\u0107 dla jednego ch\u0142opa", kind: "build", what: "farm", n: 1 },
      { text: "Zgromad\u017A 300 drewna: ch\u0142opi na las (PPM albo stukni\u0119cie drzewa)", kind: "res", what: "wood", n: 300 },
      { text: "Wyszkol nowych ch\u0142op\xF3w w zamku, a\u017C b\u0119dzie ich 8 (zaznacz zamek, przycisk \u201ECh\u0142op\u201D)", kind: "unit", what: "peasant", n: 8 }
    ]
  },
  {
    title: "Wojsko",
    tutorial: true,
    intro: "Druga lekcja: wojsko. Koszary szkol\u0105 piechot\u0119 i strzelc\xF3w; zaznacz koszary i wybierz jednostk\u0119 na pasku, a wskazanie miejsca na mapie (PPM albo stukni\u0119cie) wyznaczy punkt zbi\xF3rki. Baszta sama strzela do wrog\xF3w, a wojsko w \u015Brodku (wska\u017C baszt\u0119 zaznaczonym wojskiem) dok\u0142ada strza\u0142y. Panel \u201EDow\xF3dztwo\u201D na g\xF3rnym pasku (klawisz K) pokazuje ca\u0142e wojsko.",
    outro: "Masz dru\u017Cyn\u0119 i baszt\u0119. Nast\u0119pna lekcja: prawdziwa walka.",
    seed: "nauka-wojsko",
    size: 128,
    type: "kontynent",
    bots: 0,
    difficulty: "latwy",
    rivals: [],
    goals: [
      { text: "Zbuduj koszary", kind: "build", what: "barracks", n: 1 },
      { text: "Wyszkol 2 \u0142ucznik\xF3w: strzelaj\u0105 z daleka", kind: "unit", what: "archer", n: 2 },
      { text: "Wyszkol dru\u017Cyn\u0119: 6 \u017Co\u0142nierzy", kind: "army", n: 6 },
      { text: "Postaw baszt\u0119 przy osadzie", kind: "build", what: "baszta", n: 1 }
    ]
  },
  {
    title: "Walka",
    tutorial: true,
    intro: "Trzecia lekcja: walka. Za lasem siedzi rozb\xF3jnik Wilczur; przez pierwsze dwie minuty obowi\u0105zuje rozejm, wi\u0119c zbierz dru\u017Cyn\u0119. Potem zaznacz wojsko i wska\u017C wroga (PPM albo stukni\u0119cie), \u017Ceby go zaatakowa\u0107; przycisk \u201EAtak\u201D (klawisz C) i wskazanie miejsca to marsz z walk\u0105 po drodze. Szyk zwarty chroni od przodu, cios z boku i z ty\u0142u boli bardziej, a wojsko bez ducha ucieka: chor\u0105\u017Cy podtrzymuje morale.",
    peace: 120,
    outro: "Wilczur pokonany. Zosta\u0142o ostatnie: morze.",
    seed: "nauka-walka",
    size: 128,
    type: "kontynent",
    bots: 1,
    difficulty: "latwy",
    rivals: ["Rozb\xF3jnik Wilczur"],
    goals: [
      { text: "Zbierz dru\u017Cyn\u0119: 8 \u017Co\u0142nierzy", kind: "army", n: 8 },
      { text: "Pokonaj Wilczura: zburz jego budynki i rozbij wojsko", kind: "win" }
    ]
  },
  {
    title: "Flota",
    tutorial: true,
    intro: "Czwarta lekcja: flota. Twoja wyspa jest ma\u0142a, a jarl Halvard mieszka za wod\u0105. Postaw przysta\u0144 na brzegu, zbuduj kog\u0119, zaznacz oddzia\u0142 i wska\u017C kog\u0119 (PPM albo stukni\u0119cie: wsi\u0105d\u0105), potem zaznacz kog\u0119 i wska\u017C brzeg wroga: pop\u0142ynie i wysadzi wojsko.",
    peace: 300,
    outro: "Halvard pokonany, a ty znasz ju\u017C wszystkie podstawy. Spr\xF3buj kampanii albo Podboju z komputerem.",
    seed: "nauka-flota",
    size: 192,
    type: "wyspy",
    bots: 1,
    difficulty: "latwy",
    rivals: ["Jarl Halvard"],
    goals: [
      { text: "Postaw przysta\u0144 na brzegu (co najmniej trzy kafelki wody)", kind: "build", what: "przystan", n: 1 },
      { text: "Zbuduj kog\u0119 w przystani", kind: "unit", what: "kog", n: 1 },
      { text: "Przep\u0142y\u0144 z wojskiem i pokonaj Halvarda", kind: "win" }
    ]
  },
  {
    title: "Korona",
    tutorial: true,
    korona: true,
    intro: "Pi\u0105ta lekcja: Korona, czyli jak zdobywa si\u0119 ziemie w trwa\u0142ym \u015Bwiecie. Ziemie licz\u0105 si\u0119 od stolicy (tw\xF3j gr\xF3d startowy): na minimapie z\u0142ota korona to stolica, a z\u0142ote linie to \u0142a\u0144cuch. Warownia zajmuje ziemi\u0119 tylko wtedy, gdy stoi najwy\u017Cej 72 pola od stolicy albo od innej warowni w \u0142a\u0144cuchu; podgl\u0105d budowy ostrze\u017Ce, gdy b\u0119dzie za daleko. Zwyk\u0142e budowle licz\u0105 si\u0119 tylko blisko warowni i grod\xF3w. Ziemia zmienia pana po chwili przewagi (w lekcji minuta, w Koronie 10 minut). Na potrzeby lekcji skarbiec jest pe\u0142ny, a epoka Grodu (warownie) jest ju\u017C osi\u0105gni\u0119ta.",
    outro: "Masz \u0142a\u0144cuch i ziemie: tak samo zdobywa si\u0119 je w Koronie. Pami\u0119taj: gdy stolica padnie, po 10 minutach staje si\u0119 ni\u0105 najstarszy Zamek, a pod twoj\u0105 nieobecno\u015B\u0107 r\xF3d prowadzi namiestnik.",
    seed: "nauka-korona",
    size: 512,
    type: "kontynent",
    bots: 1,
    difficulty: "latwy",
    rivals: ["R\xF3d Wi\u015Blan"],
    peace: 1800,
    goals: [
      { text: "Postaw warowni\u0119 w \u0142a\u0144cuchu: najwy\u017Cej 72 pola od stolicy (z\u0142ota korona na minimapie)", kind: "chain", n: 1 },
      { text: "Przed\u0142u\u017C \u0142a\u0144cuch: druga warownia najwy\u017Cej 72 pola od pierwszej", kind: "chain", n: 2 },
      { text: "Zajmij 3 ziemie (licznik w panelu misji; ziemia przechodzi po minucie przewagi)", kind: "lands", n: 3 }
    ]
  }
];
var HOLD_TIME = 180;
var Missions = class {
  s;
  rng;
  constructor(seed, camp) {
    this.rng = new Rng((seed ^ 795576861) >>> 0);
    this.s = { rng: 0, hunts: [], nextHunt: 0, huntN: 0, points: [], camp, goal: 0, holdSince: -1 };
  }
  save() {
    this.s.rng = this.rng.state;
    return JSON.parse(JSON.stringify(this.s));
  }
  load(st) {
    this.s = st;
    this.rng.state = st.rng >>> 0;
  }
  r() {
    return this.rng.next();
  }
  get mission() {
    return this.s.camp >= 0 ? CAMPAIGN[this.s.camp] ?? null : null;
  }
  /** Miejsce z dala od baz, osiągalne pieszo od pierwszej bazy. */
  spot(g, far, taken, gap) {
    const S = g.world.size;
    for (let tries = 0; tries < 600; tries++) {
      const x = 12 + Math.floor(this.r() * (S - 24)), y = 12 + Math.floor(this.r() * (S - 24));
      const tt = g.world.terrain(x, y);
      if (isWaterLevel(tt) || tt === T.ROCK || tt === T.SNOW || tt === T.SNOWFIELD) continue;
      if (g.spawns.some((s) => Math.hypot(s[0] - x, s[1] - y) < far - 6)) continue;
      const p = g.spotFor(x, y, 2);
      if (!p) continue;
      if (g.spawns.some((s) => Math.hypot(s[0] - p[0], s[1] - p[1]) < far)) continue;
      if (taken.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < gap)) continue;
      if (g.spawns[0] && !g.reachableFrom([g.spawns[0][0] + 3, g.spawns[0][1] + 3], p)) continue;
      return p;
    }
    return null;
  }
  setup(g) {
    if (this.mission?.tutorial) return;
    const n = Math.min(6, g.players.filter((_, t) => g.contender(t)).length + 1 + (this.mission ? 1 : 0));
    const taken = [...g.relics.map((r) => [r.x, r.y]), ...(g.places?.s.sites ?? []).map((s) => [s.x, s.y])];
    const kinds = ["gold", "iron", "stone"];
    for (let i = 0; i < n; i++) {
      const p = this.spot(g, 16 + g.world.size * 0.05, taken, 18);
      if (!p) continue;
      taken.push(p);
      g.clearAround(p[0], p[1], 2);
      this.s.points.push({ id: g.newId(), x: p[0], y: p[1], res: kinds[i % 3], owner: -1, capTeam: -1, cap: 0 });
      if (g.beastTeam >= 0) {
        const guard = i % 2 ? [["bear", 2]] : [["wolf", 3]];
        for (const u of g.spawnUnits(g.beastTeam, p[0] + 1, p[1] + 1, guard)) {
          u.hx = p[0];
          u.hy = p[1];
        }
      }
    }
    this.s.nextHunt = HUNT_FIRST;
    if (this.mission) g.story(-1, `${this.mission.title}. ${this.mission.intro}`, -1, "story");
    if (this.mission?.goals.some((gl) => gl.what === "eenhedver")) for (const f of g.wilds?.s.flights ?? []) f.next = 720;
  }
  update(g) {
    if (g.steps % 30 !== 7) return;
    if (!this.mission?.tutorial) {
      this.updatePoints(g);
      this.updateHunts(g);
    }
    this.updateCampaign(g);
  }
  // ---------- złoża ----------
  updatePoints(g) {
    for (const p of this.s.points) {
      const here = g.unitsNear(p.x + 0.5, p.y + 0.5, POINT_R + 1).filter((u) => u.hp > 0 && canCapture(u.type) && !u.air && Math.hypot(u.x - p.x - 0.5, u.y - p.y - 0.5) <= POINT_R);
      const teams = new Set(here.map((u) => u.team));
      const beasts = here.some((u) => u.team === g.beastTeam);
      const sides = [...teams].filter((t) => g.contender(t));
      const one = sides.length && !beasts && sides.every((a) => sides.every((b) => g.friends(a, b))) ? sides[0] : -1;
      if (one >= 0 && (p.owner < 0 || !g.friends(one, p.owner))) {
        const k = Math.min(4, here.filter((u) => g.friends(u.team, one)).length);
        if (p.capTeam !== one) {
          p.capTeam = one;
          p.cap = 0;
        }
        p.cap += (0.5 + k * 0.5) / POINT_CAPTURE;
        if (p.cap >= 1) {
          const old = p.owner;
          p.owner = one;
          p.cap = 0;
          p.capTeam = -1;
          g.msg(one, `Zaj\u0119to z\u0142o\u017Ce: ${POINT_NAMES[p.res]} (+${Math.round(POINT_INCOME[p.res] * 60)} na minut\u0119)`, "info", [p.x, p.y]);
          if (old >= 0) g.msg(old, `Utracono z\u0142o\u017Ce: ${POINT_NAMES[p.res]}`, "alert", [p.x, p.y]);
          g.deed(one, "wojna", 2);
        }
      } else if (one < 0 && !sides.length) p.cap = Math.max(0, p.cap - 0.05);
      if (p.owner >= 0 && !g.defeated[p.owner]) g.players[p.owner].res[p.res] += POINT_INCOME[p.res];
    }
  }
  // ---------- łowy na artefakt ----------
  updateHunts(g) {
    const t = g.time;
    const active = this.s.hunts.some((h) => h.stage !== "done");
    if (!active && this.s.huntN < HUNT_MAX && t >= this.s.nextHunt) this.startHunt(g);
    for (const h of this.s.hunts) {
      if (h.stage === "clue") {
        const reader = g.unitsNear(h.cx + 0.5, h.cy + 0.5, 3).find((u) => u.hp > 0 && g.contender(u.team) && !UNITS[u.type].animal && Math.hypot(u.x - h.cx - 0.5, u.y - h.cy - 0.5) <= 2);
        if (!reader) continue;
        h.stage = "lair";
        h.finder = reader.team;
        h.reveal = t + 120;
        this.guardLair(g, h);
        g.relics.push({ id: h.id, kind: h.kind, x: h.lx, y: h.ly });
        g.msg(reader.team, `Kamie\u0144 wr\xF3\u017Cebny wskazuje kryj\xF3wk\u0119: ${ARTIFACTS[h.kind].name}. Strzeg\u0105 jej potwory.`, "alert", [h.lx, h.ly]);
        for (const o of g.contenders()) if (o !== reader.team) g.msg(o, `${g.names[reader.team]} odczyta\u0142 kamie\u0144 wr\xF3\u017Cebny. Za dwie minuty wie\u015B\u0107 o kryj\xF3wce rozejdzie si\u0119 po krainie.`, "warn", [h.cx, h.cy]);
      } else if (h.stage === "lair") {
        if (!g.relics.some((r) => r.id === h.id)) {
          h.stage = "done";
          this.s.nextHunt = t + HUNT_EVERY;
          continue;
        }
        if (h.reveal > 0 && t >= h.reveal) {
          h.reveal = 0;
          for (const o of g.contenders()) if (o !== h.finder) g.msg(o, `Wie\u015B\u0107 niesie: ${ARTIFACTS[h.kind].name} spoczywa w kryj\xF3wce. Kto pierwszy, ten lepszy!`, "alert", [h.lx, h.ly]);
        }
      }
    }
  }
  startHunt(g) {
    const owned = new Set(g.players.flatMap((P) => P.relics));
    const onMap = new Set(g.relics.map((r) => r.kind));
    const free = ARTIFACT_LIST.filter((a) => !owned.has(a) && !onMap.has(a));
    if (!free.length) {
      this.s.huntN = HUNT_MAX;
      return;
    }
    const taken = [...this.s.points.map((p) => [p.x, p.y]), ...g.relics.map((r) => [r.x, r.y])];
    const clue = this.spot(g, 14 + g.world.size * 0.05, taken, 14);
    if (!clue) {
      this.s.nextHunt = g.time + 120;
      return;
    }
    let lair = null;
    for (let i = 0; i < 6 && !lair; i++) {
      const p = this.spot(g, 22 + g.world.size * 0.06, [...taken, clue], 14);
      if (p && Math.hypot(p[0] - clue[0], p[1] - clue[1]) > 16) lair = p;
    }
    if (!lair) {
      this.s.nextHunt = g.time + 120;
      return;
    }
    const kind = free[Math.floor(this.r() * free.length)];
    this.s.hunts.push({ id: g.newId(), kind, stage: "clue", cx: clue[0], cy: clue[1], lx: lair[0], ly: lair[1], finder: -1, reveal: 0 });
    this.s.huntN++;
    g.clearAround(clue[0], clue[1], 1);
    g.story(-1, `Pog\u0142oska: ${ARTIFACTS[kind].name} (${ARTIFACTS[kind].info}) spoczywa w strze\u017Conej kryj\xF3wce. Drog\u0119 zna kamie\u0144 wr\xF3\u017Cebny \u2013 kto pierwszy do niego dotrze, ten pozna miejsce.`, -1, "alert", clue);
  }
  guardLair(g, h) {
    g.clearAround(h.lx, h.ly, 2);
    if (g.beastTeam < 0) return;
    const lv = g.maxEpoch();
    const guard = lv >= 2 ? [["golem", 1], ["wolf", 3]] : [["bear", 1], ["wolf", 3]];
    for (const u of g.spawnUnits(g.beastTeam, h.lx + 1, h.ly + 1, guard)) {
      u.hx = h.lx;
      u.hy = h.ly;
    }
  }
  // ---------- kampania ----------
  updateCampaign(g) {
    const m = this.mission;
    if (!m || g.winners !== null) return;
    const me = g.humanTeams()[0];
    if (me === void 0) return;
    if (g.defeated[me]) {
      g.winners = [];
      return;
    }
    while (this.s.goal < m.goals.length && this.done(g, me, m.goals[this.s.goal])) {
      this.s.goal++;
      if (this.s.goal < m.goals.length) g.story(me, `Cel osi\u0105gni\u0119ty. Teraz: ${m.goals[this.s.goal].text}.`, -1, "story");
    }
    if (this.s.goal >= m.goals.length) {
      g.story(-1, `${m.title}: zwyci\u0119stwo! ${m.outro}`, -1, "story");
      g.winners = [me];
    }
  }
  /** Czy cel jest spełniony (cel „utrzymaj” liczy czas od chwili, gdy warunek zaczął być spełniony). */
  done(g, me, goal) {
    const P = g.players[me];
    switch (goal.kind) {
      case "build":
        return g.buildings.filter((b) => b.team === me && b.done && b.kind === goal.what).length >= (goal.n ?? 1);
      case "army":
        return g.units.filter((u) => u.team === me && canCapture(u.type) && u.type !== "king" && u.life <= 0).length >= (goal.n ?? 1);
      case "res":
        return P.res[goal.what] >= (goal.n ?? 0);
      case "win":
        return g.contenders().filter((t) => t !== me).every((t) => g.defeated[t]);
      case "hold": {
        const held = this.s.points.filter((p) => p.owner === me).length >= (goal.n ?? 1);
        if ((goal.n ?? 1) <= 1) return held;
        if (!held) {
          this.s.holdSince = -1;
          return g.contenders().filter((t) => t !== me).every((t) => g.defeated[t]);
        }
        if (this.s.holdSince < 0) {
          this.s.holdSince = g.time;
          g.msg(me, `Trzymasz dwa z\u0142o\u017Ca: jeszcze ${HOLD_TIME / 60} minuty!`, "info");
        }
        return g.time - this.s.holdSince >= HOLD_TIME;
      }
      case "find": {
        const j = g.wilds?.s.nests.find((n) => n.kind === "jama");
        if (!j) return true;
        return g.units.some((u) => u.team === me && u.hp > 0 && Math.hypot(u.x - j.x, u.y - j.y) < 12);
      }
      case "kill":
        return !g.units.some((u) => u.type === goal.what && u.hp > 0);
      case "unit":
        return g.units.filter((u) => u.team === me && u.type === goal.what && u.hp > 0).length >= (goal.n ?? 1);
      case "chain":
        return (g.war?.chainAnchors(me).length ?? 0) - 1 >= (goal.n ?? 1);
      case "lands":
        return (g.war?.view(g, me).own.find(([t]) => t === me)?.[1] ?? 0) >= (goal.n ?? 1);
    }
  }
};
function missionsView(g, team) {
  const M = g.missions;
  if (!M) return null;
  const vis = g.visionFor(team);
  const m = M.mission;
  return {
    hunts: M.s.hunts.filter((h) => h.stage !== "done").map((h) => {
      const known = h.stage === "lair" && (h.finder === team || h.reveal === 0);
      return { id: h.id, kind: h.kind, stage: known ? "lair" : "clue", x: known ? h.lx : h.cx, y: known ? h.ly : h.cy, mine: h.finder === team };
    }),
    points: M.s.points.filter((p) => !vis || vis.isExplored(p.x, p.y) || p.owner === team).map((p) => ({ id: p.id, x: p.x, y: p.y, res: p.res, owner: p.owner, capTeam: p.capTeam, cap: Math.round(p.cap * 100) / 100 })),
    camp: m ? { n: M.s.camp, title: m.title, goals: m.goals.map((gl, i) => ({ text: gl.text, done: i < M.s.goal })), hold: M.s.holdSince >= 0 ? Math.max(0, Math.ceil(HOLD_TIME - (g.time - M.s.holdSince))) : -1 } : null
  };
}

// src/sim/places.ts
var SITE_NAMES = { ruiny: "Ruiny", jaskinia: "Jaskinia", gaj: "\u015Awi\u0119ty gaj", kapliczka: "Kapliczka" };
var isShrine = (k) => k === "gaj" || k === "kapliczka";
var SHRINE_CLAIM = 90;
var SHRINE_TAKE = 150;
var SHRINE_R = 4;
var SHRINE_MAX = 3;
var SHRINE_FAITH = { gaj: "dawni", kapliczka: "chrzest" };
var DESTS = [
  { name: "Dalekie stepy", time: 150, power: 300, info: "\u0142atwa: z\u0142oto i \u017Cywno\u015B\u0107 od koczownik\xF3w" },
  { name: "G\xF3ry Olbrzym\xF3w", time: 210, power: 700, info: "\u015Brednia: przedmioty i do\u015Bwiadczenie" },
  { name: "Kraina \u017Bmija", time: 270, power: 1300, info: "trudna: wielki skarb i szansa na artefakt" }
];
var TOURNEY_COST = { gold: 300, food: 300 };
var TOURNEY_TIME = 60;
var TOURNEY_EVERY = 600;
var MAP_COST = 250;
var Places = class {
  s;
  rng;
  constructor(seed, players) {
    this.rng = new Rng((seed ^ 1366514337) >>> 0);
    this.s = { rng: this.rng.state, sites: [], treasures: [], tourneys: [], nextTourney: Array(players).fill(0), away: [] };
  }
  save() {
    return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state }));
  }
  load(st) {
    this.s = st;
    this.rng.state = st.rng >>> 0;
  }
  // ---------- rozmieszczenie ----------
  setup(g, withMonsters) {
    const w = g.world, want = Math.max(1, Math.round(w.size / 128));
    const kinds = [];
    for (let i = 0; i < want; i++) {
      if (withMonsters) kinds.push("ruiny", "jaskinia");
      kinds.push("gaj");
      if (w.size >= 256) kinds.push("kapliczka");
    }
    const shrineGap = Math.min(50, w.size / 6);
    const taken = [...g.spawns, ...g.relics.map((r) => [r.x, r.y]), ...(g.nations?.list ?? []).map((N) => [N.x, N.y])];
    for (const kind of kinds) {
      for (let tries = 0; tries < 60; tries++) {
        const x = 14 + Math.floor(this.rng.next() * (w.size - 28)), y = 14 + Math.floor(this.rng.next() * (w.size - 28));
        const p = g.spotFor(x, y);
        if (!p || taken.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < (isShrine(kind) ? 22 : 30))) continue;
        if (isShrine(kind) && g.spawns.some((sp) => Math.hypot(sp[0] - p[0], sp[1] - p[1]) < shrineGap) && tries < 45) continue;
        if (isShrine(kind) && g.world.gen.nawia && Math.hypot(g.world.gen.nawia.x - p[0], g.world.gen.nawia.y - p[1]) < g.world.gen.nawia.r + 25 && tries < 45) continue;
        if (g.spawns[0] && !g.reachableFrom([g.spawns[0][0] + 3, g.spawns[0][1] + 3], p)) continue;
        taken.push(p);
        g.clearAround(p[0], p[1], 2);
        const site = { id: g.newId(), kind, x: p[0], y: p[1], guards: [], looted: -1, visited: [], ...isShrine(kind) ? { owner: -1, capTeam: -1, cap: 0 } : {} };
        if (!isShrine(kind) && g.beastTeam >= 0) {
          const guard = kind === "ruiny" ? [["skeleton", 3], ["skwarrior", 2]] : [["wolf", 2], ["bear", 1], [this.rng.next() < 0.5 ? "golem" : "skgiant", 1]];
          for (const u of g.spawnUnits(g.beastTeam, p[0] + 1, p[1] + 1, guard)) {
            u.hx = p[0];
            u.hy = p[1];
            u.stance = 1;
            u.ax = p[0];
            u.ay = p[1];
            site.guards.push(u.id);
          }
        }
        this.s.sites.push(site);
        break;
      }
    }
  }
  // ---------- co sekundę ----------
  update(g) {
    if (g.steps % 15) return;
    if (g.steps % 3600 === 0) {
      const per = /* @__PURE__ */ new Map();
      for (const s of this.s.sites) if (isShrine(s.kind) && (s.owner ?? -1) >= 0) per.set(s.owner, (per.get(s.owner) ?? 0) + 1);
      for (const [t, n] of per) if (!g.defeated[t]) g.deed(t, "wiara", Math.min(SHRINE_MAX, n));
    }
    for (const site of this.s.sites) {
      if (isShrine(site.kind)) {
        this.updateShrine(g, site);
        continue;
      }
      if (site.looted >= 0) continue;
      site.guards = site.guards.filter((id) => {
        const u = g.unit(id);
        return !!u && u.hp > 0;
      });
      if (site.guards.length) continue;
      const taker = g.unitsNear(site.x + 0.5, site.y + 0.5, 2.5).find((u) => u.hp > 0 && g.contender(u.team) && !UNITS[u.type].animal && Math.hypot(u.x - site.x - 0.5, u.y - site.y - 0.5) < 2);
      if (taker) this.loot(g, site, taker);
    }
    for (const tr of this.s.treasures.slice()) {
      const digger = g.unitsNear(tr.x + 0.5, tr.y + 0.5, 2).find((u) => u.team === tr.team && u.hp > 0 && Math.hypot(u.x - tr.x - 0.5, u.y - tr.y - 0.5) < 1.6);
      if (!digger) continue;
      tr.dig += 0.5;
      if (tr.dig < 8) continue;
      this.s.treasures.splice(this.s.treasures.indexOf(tr), 1);
      const gold = 700 + Math.round(this.rng.next() * 400);
      g.players[tr.team].res.gold += gold;
      g.dropItem(this.item(), tr.x, tr.y);
      g.story(tr.team, `Skarb odkopany! ${gold} z\u0142ota i przedmiot w skrzyni (podnie\u015B go bohaterem).`, -1, "story", [tr.x, tr.y]);
    }
    for (const t of this.s.tourneys.slice()) {
      if (g.steps % 90 === 0) g.festive(t.team);
      if (g.time < t.until) continue;
      this.s.tourneys.splice(this.s.tourneys.indexOf(t), 1);
      this.endTourney(g, t.team);
    }
    for (const e of this.s.away.slice()) if (g.time >= e.until) {
      this.s.away.splice(this.s.away.indexOf(e), 1);
      this.returnHome(g, e);
    }
  }
  item() {
    const list = ITEM_LIST.filter((i) => i !== "pierscien");
    return list[Math.floor(this.rng.next() * list.length) % list.length];
  }
  loot(g, site, taker) {
    const team = taker.team, P = g.players[team];
    site.looted = team;
    const parts = [];
    const gold = site.kind === "ruiny" ? 150 + Math.round(this.rng.next() * 150) : 250 + Math.round(this.rng.next() * 250);
    P.res.gold += gold;
    parts.push(`${gold} z\u0142ota`);
    if (this.rng.next() < (site.kind === "ruiny" ? 0.45 : 0.75)) {
      g.dropItem(this.item(), site.x, site.y + 1);
      parts.push("przedmiot (podnie\u015B bohaterem)");
    }
    if (site.kind === "ruiny" && this.rng.next() < 0.5 && !this.s.treasures.some((t) => t.team === team)) {
      if (this.giveMap(g, team)) parts.push("map\u0119 skarb\xF3w");
    }
    if (site.kind === "jaskinia" && this.rng.next() < 0.3) {
      const free = ARTIFACT_LIST.filter((a) => !P.relics.includes(a));
      if (free.length) {
        const a = free[Math.floor(this.rng.next() * free.length) % free.length];
        P.relics.push(a);
        g.applyMods(team);
        parts.push(`artefakt: ${ARTIFACTS[a].name}`);
      }
    }
    g.story(team, `${site.kind === "jaskinia" ? "Jaskinia zdobyta" : "Ruiny zdobyte"}! Znaleziono: ${parts.join(", ")}.`, -1, "story", [site.x, site.y]);
    g.deed(team, "wojna", 3);
  }
  /**
   * Miejsce mocy (co pół sekundy): zajmowanie jak złoże (jedna strona bez wrogów w pobliżu, kapłan, mnich i woj liczą się
   * potrójnie), leczenie właściciela (a przy niczyim gaju wyznawców Dawnych, jak dawniej) i czyny Wiary.
   */
  updateShrine(g, site) {
    site.owner ??= -1;
    site.capTeam ??= -1;
    site.cap ??= 0;
    if (site.owner >= 0 && g.defeated[site.owner]) site.owner = -1;
    const cx = site.x + 0.5, cy = site.y + 0.5;
    const near = g.unitsNear(cx, cy, 7).filter((u) => u.hp > 0 && !u.air && !UNITS[u.type].ship && (canCapture(u.type) || u.type === "kaplan" || u.type === "mnich" || !!UNITS[u.type].beast));
    const here = near.filter((u) => Math.hypot(u.x - cx, u.y - cy) <= SHRINE_R && g.contender(u.team) && !UNITS[u.type].beast);
    const sides = [...new Set(here.map((u) => u.team))];
    const one = sides.length && sides.every((a) => sides.every((b) => g.friends(a, b))) ? sides[0] : -1;
    const blocked2 = one >= 0 && near.some((u) => !g.friends(u.team, one) && (g.contender(u.team) || u.team === g.beastTeam || u.team === g.deadTeam) && !UNITS[u.type].animal);
    if (one >= 0 && !blocked2 && (site.owner < 0 || !g.friends(one, site.owner))) {
      const ours = here.filter((u) => g.friends(u.team, one));
      const w = ours.reduce((a, u) => a + (u.type === "kaplan" || u.type === "mnich" || u.type === "woj" ? 2 : 1), 0);
      if (w >= 3 && ours.length >= 2 && ours.some((u) => canCapture(u.type))) {
        if (site.capTeam !== one) {
          site.capTeam = one;
          site.cap = 0;
          if (site.owner >= 0) g.msg(site.owner, `Wr\xF3g zajmuje twoje miejsce mocy: ${SITE_NAMES[site.kind]}!`, "alert", [site.x, site.y]);
        }
        site.cap += 0.5 / (site.owner < 0 ? SHRINE_CLAIM : SHRINE_TAKE);
        if (site.cap >= 1) {
          const old = site.owner;
          site.owner = one;
          site.cap = 0;
          site.capTeam = -1;
          const own = SHRINE_FAITH[site.kind] === g.players[one]?.faith;
          g.story(one, `${SITE_NAMES[site.kind]} jest tw\xF3j: ${own ? "miejsce twojej wiary" : "miejsce obcej wiary (po\u0142owa \u0142aski)"}. Moc patrona odnawia si\u0119 szybciej, a wojsko leczy si\u0119 tu.`, -1, "story", [site.x, site.y]);
          if (old >= 0) g.msg(old, `Utracono miejsce mocy: ${SITE_NAMES[site.kind]}`, "alert", [site.x, site.y]);
          g.deed(one, "wiara", 4);
        }
      }
    } else if (!sides.length) {
      site.cap = Math.max(0, site.cap - 0.5 / SHRINE_CLAIM);
      if (site.cap === 0) site.capTeam = -1;
    }
    for (const u of near) {
      if (Math.hypot(u.x - cx, u.y - cy) > 4.5 || UNITS[u.type].animal) continue;
      const P = g.players[u.team];
      const heals = site.owner >= 0 ? g.friends(u.team, site.owner) : site.kind === "gaj" && P?.faith === "dawni";
      if (!P || !heals) continue;
      u.hp = Math.min(u.maxHp, u.hp + 1);
      if (site.kind !== "gaj") continue;
      if (!site.visited.includes(u.team) && g.contender(u.team)) {
        site.visited.push(u.team);
        g.deed(u.team, "wiara", 5);
        g.story(u.team, "Modlitwa w \u015Bwi\u0119tym gaju: Perun i Weles patrz\u0105 na ciebie \u0142askawie (czyny Wiary). Twoi wojownicy lecz\u0105 si\u0119 tu szybciej.", -1, "story", [site.x, site.y]);
      }
    }
  }
  // ---------- mapa skarbów ----------
  /** Daje drużynie mapę do skarbu w odległym, osiągalnym miejscu. */
  giveMap(g, team) {
    const home = g.homeOf(team);
    if (!home) return false;
    for (let tries = 0; tries < 60; tries++) {
      const x = 12 + Math.floor(this.rng.next() * (g.world.size - 24)), y = 12 + Math.floor(this.rng.next() * (g.world.size - 24));
      if (Math.hypot(x - home[0], y - home[1]) < Math.min(40, g.world.size * 0.25)) continue;
      const p = g.spotFor(x, y, 1);
      if (!p || !g.reachableFrom([Math.floor(home[0]) + 3, Math.floor(home[1]) + 3], p)) continue;
      this.s.treasures.push({ team, x: p[0], y: p[1], dig: 0 });
      return true;
    }
    return false;
  }
  buyMap(g, team) {
    const K = g.nations?.list.find((N) => N.kind === "kupcy" && !N.gone);
    const P = g.players[team];
    if (!K) {
      g.msg(team, "Nie ma tu kupc\xF3w, kt\xF3rzy sprzedaliby map\u0119", "warn");
      return;
    }
    if (g.nations.hostile(K, team)) {
      g.msg(team, "Kupcy nie handluj\u0105 z wrogiem", "warn");
      return;
    }
    if (this.s.treasures.some((t2) => t2.team === team)) {
      g.msg(team, "Masz ju\u017C map\u0119 skarb\xF3w: najpierw odkop ten skarb", "warn");
      return;
    }
    if (P.res.gold < MAP_COST) {
      g.msg(team, `Mapa kosztuje ${MAP_COST} z\u0142ota`, "warn");
      return;
    }
    if (!this.giveMap(g, team)) return;
    P.res.gold -= MAP_COST;
    const t = this.s.treasures.find((x) => x.team === team);
    g.story(team, `${K.name} sprzedaje ci star\u0105 map\u0119. Krzy\u017Cyk wskazuje miejsce na ${t.x < g.world.size / 2 ? "zachodzie" : "wschodzie"} krainy. Po\u015Blij tam kogo\u015B, by odkopa\u0142 skarb.`, K.team, "story", [t.x, t.y]);
  }
  // ---------- turniej ----------
  tourney(g, team) {
    const P = g.players[team];
    if (this.s.tourneys.some((t) => t.team === team)) return;
    if (g.time < (this.s.nextTourney[team] ?? 0)) {
      g.msg(team, `Nast\u0119pny turniej za ${Math.ceil(((this.s.nextTourney[team] ?? 0) - g.time) / 60)} min`, "warn");
      return;
    }
    if (!g.buildings.some((b) => b.team === team && b.kind === "townhall" && b.done)) return;
    if (P.res.gold < TOURNEY_COST.gold || P.res.food < TOURNEY_COST.food) {
      g.msg(team, `Turniej kosztuje ${TOURNEY_COST.gold} z\u0142ota i ${TOURNEY_COST.food} \u017Cywno\u015Bci`, "warn");
      return;
    }
    P.res.gold -= TOURNEY_COST.gold;
    P.res.food -= TOURNEY_COST.food;
    const [ax, ay] = this.arena(g, team);
    for (let dy = -4; dy <= 4; dy++) for (let dx = -10; dx <= 10; dx++) {
      const o = g.world.obj(ax + dx, ay + dy);
      if (isTree(o) || o === O.BUSH) g.world.setObj(ax + dx, ay + dy, O.NONE);
    }
    this.s.tourneys.push({ team, until: g.time + TOURNEY_TIME, x: ax, y: ay, t0: g.time });
    this.s.nextTourney[team] = g.time + TOURNEY_EVERY;
    g.story(team, "Og\u0142aszasz turniej rycerski! Heroldowie jad\u0105 do wszystkich lud\xF3w krainy, rycerze ostrz\u0105 kopie. Turniej potrwa minut\u0119.", -1);
    for (const t of g.contenders()) if (t !== team && !g.players[t].bot) g.msg(t, `${g.names[team]} wyprawia turniej rycerski`, "info");
  }
  /** Plac na szranki: równy, wolny prostokąt 15×6 w pobliżu zamku (scenka jest tylko na pokaz, nie blokuje drogi). */
  arena(g, team) {
    const th = g.buildings.find((b) => b.team === team && b.kind === "townhall");
    const cx = th ? th.x + th.size / 2 : g.spawns[team]?.[0] ?? 0, cy = th ? th.y + th.size / 2 : g.spawns[team]?.[1] ?? 0;
    const w = g.world;
    let best = null, bestBad = 1e9;
    for (let r = 11; r <= 26 && bestBad > 0; r += 1.5) for (let k = 0; k < 24 && bestBad > 0; k++) {
      const a = k / 24 * Math.PI * 2, x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (!w.inBounds(x - 10, y - 4) || !w.inBounds(x + 10, y + 4)) continue;
      const h0 = w.height(x, y);
      let bad = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -9; dx <= 9; dx++) {
        const ob = w.obj(x + dx, y + dy), clear = ob === O.NONE || ob === O.BUSH || isTree(ob);
        if (!clear || TERRAIN[w.terrain(x + dx, y + dy)].cost <= 0 || Math.abs(w.height(x + dx, y + dy) - h0) > 0.6 || w.blockAt(x + dx, y + dy)) bad++;
        else if (g.buildings.some((b) => x + dx >= b.x - 2 && y + dy >= b.y - 2 && x + dx < b.x + b.size + 2 && y + dy < b.y + b.size + 2)) bad += 3;
      }
      bad += r / 30;
      if (bad < bestBad) {
        bestBad = bad;
        best = [x, y];
      }
    }
    return best ?? [Math.round(cx), Math.round(cy + 6)];
  }
  endTourney(g, team) {
    const P = g.players[team];
    for (const N of g.nations?.list ?? []) if (!N.gone && !g.nations.hostile(N, team)) g.nations.change(g, N, team, 8, `go\u015Bcie na turnieju u ${g.names[team]}`, true);
    const knights = g.units.filter((u) => u.team === team && u.hp > 0 && !UNITS[u.type].gatherer && !UNITS[u.type].hero && !UNITS[u.type].civil && !UNITS[u.type].animal && u.rank < 3).sort((a, b) => Number(!!UNITS[b.type].mounted) - Number(!!UNITS[a.type].mounted) || b.rank - a.rank).slice(0, 3);
    for (const u of knights) g.promote(u);
    P.dev.pts += 1;
    g.deed(team, "handel", 2);
    g.story(team, `Turniej zako\u0144czony! Zwyci\u0119zcy w szrankach awansuj\u0105 (${knights.length}), ludy krainy cieplej patrz\u0105 na tw\xF3j dw\xF3r (+8), a s\u0142awa daje punkt rozwoju.`, -1);
  }
  // ---------- wyprawy ----------
  /** Bohater (i jego drużyna) wyrusza na wyprawę: znika z mapy i wraca po czasie z wynikiem. */
  expedition(g, team, heroId, dest, escort) {
    const h = g.unit(heroId);
    const D = DESTS[dest];
    if (!h || h.team !== team || !UNITS[h.type].hero || !D) return;
    if (this.s.away.some((e) => e.team === team)) {
      g.msg(team, "Jedna wyprawa naraz", "warn");
      return;
    }
    const party = [h, ...escort.map((id) => g.unit(id)).filter((u) => !!u && u.team === team && u.id !== h.id && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal && u.type !== "king").slice(0, 11)];
    const units = party.map((u) => ({ ...u, path: [], pathIndex: 0, order: { k: "idle" }, moving: false, working: false }));
    for (const u of party) g.vanish(u);
    this.s.away.push({ team, dest, until: g.time + D.time, units });
    g.story(team, `${UNITS[h.type].name} wyrusza na wypraw\u0119: ${D.name} (${party.length - 1} towarzyszy). Wr\xF3ci za ${Math.round(D.time / 60)} min.`, -1);
  }
  returnHome(g, e) {
    const D = DESTS[e.dest], P = g.players[e.team];
    const power = e.units.reduce((s, u) => s + u.hp * Math.max(1, UNITS[u.type].atk) / 10, 0);
    const luck = this.rng.next();
    const ratio = power / D.power;
    const lossShare = Math.max(0, Math.min(0.9, (1.1 - ratio) * 0.6 + (luck - 0.5) * 0.3));
    const hero = e.units.find((u) => UNITS[u.type].hero);
    const others = e.units.filter((u) => u !== hero);
    const lost = others.slice(0, Math.round(others.length * lossShare));
    const back = e.units.filter((u) => !lost.includes(u));
    for (const u of back) u.hp = Math.max(1, u.hp * (1 - lossShare * 0.6));
    const success = ratio * (0.7 + luck * 0.6) >= 0.8;
    const parts = [];
    if (success) {
      const gold = Math.round([250, 450, 800][e.dest] * (0.8 + luck * 0.5));
      P.res.gold += gold;
      parts.push(`${gold} z\u0142ota`);
      if (e.dest === 0) {
        P.res.food += 300;
        parts.push("300 \u017Cywno\u015Bci");
      }
      if (e.dest >= 1 && hero.items.length < 4) {
        hero.items.push(this.item());
        parts.push("przedmiot dla bohatera");
      }
      if (e.dest === 2 && this.rng.next() < 0.45) {
        const free = ARTIFACT_LIST.filter((a) => !P.relics.includes(a));
        if (free.length) {
          const a = free[Math.floor(this.rng.next() * free.length) % free.length];
          P.relics.push(a);
          parts.push(`artefakt: ${ARTIFACTS[a].name}`);
        }
      }
      hero.xp += [3, 6, 10][e.dest];
      g.deed(e.team, "wojna", [2, 4, 8][e.dest]);
    } else {
      const gold = Math.round([60, 120, 200][e.dest] * luck);
      P.res.gold += gold;
      parts.push(`tylko ${gold} z\u0142ota`);
    }
    g.welcomeBack(e.team, back);
    g.applyMods(e.team);
    g.story(e.team, `Powr\xF3t z wyprawy (${D.name}): ${success ? "udana!" : "nieudana."} \u0141up: ${parts.join(", ")}.${lost.length ? ` Polegli w drodze: ${lost.length}.` : " Wszyscy wr\xF3cili."}`, -1);
  }
  awayOf(team) {
    return this.s.away.find((e) => e.team === team);
  }
  /** Łaska miejsc mocy: mnożnik odnowienia mocy patrona (−10% za miejsce swojej wiary, −5% obcej, najwyżej trzy). */
  cdMul(g, team) {
    const P = g.players[team];
    const v = this.s.sites.filter((s) => isShrine(s.kind) && s.owner === team).map((s) => SHRINE_FAITH[s.kind] === P?.faith ? 1 : 0.5).sort((a, b) => b - a).slice(0, SHRINE_MAX).reduce((a, b) => a + b, 0);
    return 1 - 0.1 * v;
  }
};
function placesView(g, team) {
  const P = g.places;
  if (!P) return null;
  const vis = g.fog ? g.visionFor(team) : null;
  const tr = P.s.treasures.find((t) => t.team === team);
  const tn = P.s.tourneys.find((t) => t.team === team);
  const aw = P.awayOf(team);
  return {
    // postęp zajmowania tylko, gdy miejsce jest teraz widoczne (albo nasze): mgła nie zdradza, kto je zajmuje
    sites: P.s.sites.filter((s) => !vis || vis.isExplored(s.x, s.y)).map((s) => {
      const seen = !vis || vis.visible(s.x, s.y) || s.owner === team;
      return { id: s.id, kind: s.kind, x: s.x, y: s.y, looted: s.looted >= 0, ...isShrine(s.kind) ? { owner: s.owner ?? -1, capTeam: seen ? s.capTeam ?? -1 : -1, cap: seen ? Math.round((s.cap ?? 0) * 100) / 100 : 0 } : {} };
    }),
    cd: Math.round(P.cdMul(g, team) * 100) / 100,
    treasure: tr ? { x: tr.x, y: tr.y, dig: tr.dig } : null,
    tourney: tn ? Math.max(0, Math.ceil(tn.until - g.time)) : 0,
    nextTourney: Math.max(0, Math.ceil((P.s.nextTourney[team] ?? 0) - g.time)),
    away: aw ? { dest: aw.dest, left: Math.max(0, Math.ceil(aw.until - g.time)), n: aw.units.length } : null,
    scenes: P.s.tourneys.filter((t) => t.x !== void 0 && (!vis || t.team === team || vis.isExplored(t.x, t.y))).map((t) => ({ x: t.x, y: t.y, team: t.team, t0: Math.round(t.t0 * 10) / 10, until: t.until }))
  };
}

// src/sim/dev.ts
var EPOCHS = [
  { name: "Osada", info: "domy, farmy, magazyn, zagroda, koszary, mury" },
  { name: "Gr\xF3d", info: "stajnia, ku\u017Ania, targ, \u015Bwi\u0105tynia, brama i bohaterowie" },
  { name: "Ksi\u0119stwo", info: "jednostka wyj\u0105tkowa frakcji, drugi zamek, gwardia, medycyna, murarstwo" },
  { name: "Kr\xF3lestwo", info: "stal damasce\u0144ska, zbroje p\u0142ytowe, ci\u0119\u017Cka jazda" },
  { name: "Korona", info: "szczyt pot\u0119gi: +10% ataku i zbierania, \u015Bcie\u017Cki do 5. poziomu" }
];
var ERA_TECHS = ["epoka1", "epoka2", "epoka3", "epoka4"];
var ERA_POINTS = 2;
var NEEDS = [
  { pop: 0 },
  { pop: 12, any: ["barracks", "storehouse", "pen", "farm"], n: 2 },
  { pop: 30, any: ["stable", "forge", "market", "swiatynia"], n: 2 },
  { pop: 45, techs: 8 },
  { pop: 70, techs: 14 }
];
function epochOf(P) {
  let e = 0;
  for (const t of P.techs) {
    const era2 = TECHS[t].era ?? 0;
    if (era2 > e) e = era2;
  }
  return e;
}
function eraNeeds(g, team, era2) {
  const n = NEEDS[era2];
  if (!n) return [];
  const P = g.players[team], out = [];
  out.push({ text: `Ludno\u015B\u0107 ${n.pop} (masz ${P.pop})`, ok: P.pop >= n.pop });
  if (n.any) {
    const have = n.any.filter((k) => g.buildings.some((b) => b.team === team && b.kind === k && b.done)).length;
    out.push({ text: `${n.n} z budynk\xF3w: ${n.any.map((k) => BUILDINGS[k].name).join(", ")} (masz ${have})`, ok: have >= n.n });
  }
  if (n.techs) {
    const have = P.techs.filter((t) => !TECHS[t].era).length;
    out.push({ text: `${n.techs} uko\u0144czonych bada\u0144 (masz ${have})`, ok: have >= n.techs });
  }
  return out;
}
var PATH_LIST = ["wojna", "handel", "wiara", "wiedza", "ziemia"];
var PATH_MAX = 5;
var PATHS = {
  wojna: { name: "Wojna", info: "+1 ataku wojska na poziomach 1, 3 i 5; od 3. poziomu +1 pancerza", deed: "pokonani wrogowie", per: 25 },
  handel: { name: "Handel", info: "targ: narzut mniejszy o 4% na poziom; +6 z\u0142ota na minut\u0119 na poziom", deed: "transakcje na targu i trybuty", per: 12 },
  wiara: { name: "Wiara", info: "ranni wracaj\u0105 do zdrowia (+0,3/s na poziom), \u015Bwi\u0105tynie lecz\u0105 mocniej", deed: "minuty modlitw w \u015Bwi\u0105tyniach", per: 5 },
  wiedza: { name: "Wiedza i magia", info: "badania o 8% szybsze na poziom", deed: "uko\u0144czone badania", per: 3 },
  ziemia: { name: "Ziemia", info: "zbieranie o 4% szybsze i +5 ludno\u015Bci na poziom", deed: "zebrana \u017Cywno\u015B\u0107 (w setkach)", per: 40 }
};
var pathCap = (era2) => Math.min(PATH_MAX, era2 + 1);
var newDev = () => ({ lv: [0, 0, 0, 0, 0], pts: 0, deeds: [0, 0, 0, 0, 0], paid: [0, 0, 0, 0, 0] });
function applyPathMods(m, d) {
  const [wo, ha, wi, wd, zi] = d.lv;
  m.atkAdd += Math.ceil(wo / 2);
  if (wo >= 3) m.armor += 1;
  m.trade += 0.04 * ha;
  if (ha) m.income.gold = (m.income.gold ?? 0) + 0.1 * ha;
  m.heal += 0.3 * wi;
  m.research *= 1 + 0.08 * wd;
  m.gather *= 1 + 0.04 * zi;
  m.pop += 5 * zi;
}
function addDeed(d, path, amount) {
  const i = PATH_LIST.indexOf(path);
  d.deeds[i] += amount;
  const earned = Math.floor(d.deeds[i] / PATHS[path].per);
  if (earned > d.paid[i]) {
    d.pts += earned - d.paid[i];
    d.paid[i] = earned;
    return true;
  }
  return false;
}
var UNITY_TIME = 240;
function landOf(g, team) {
  let s = 0;
  for (const b of g.buildings) {
    if (b.team !== team || !b.done) continue;
    const d = BUILDINGS[b.kind];
    if (d.wall || d.gate) continue;
    s += b.kind === "townhall" ? 5 : 1;
  }
  for (const N of g.nations?.list ?? []) if (!N.gone) s += N.lord === team ? 6 : g.nations.friends(N, team) ? 3 : 0;
  return s;
}
function unityFor(g, team) {
  const list = (g.nations?.list ?? []).filter((N) => !N.gone);
  const friends = list.filter((N) => g.nations.friends(N, team)).length;
  const land = landOf(g, team);
  let rival = 0;
  for (const t of g.contenders()) if (t !== team && !g.defeated[t] && !g.friends(t, team)) rival = Math.max(rival, landOf(g, t));
  const majority = list.length >= 2 && friends * 2 > list.length;
  const ahead = land >= Math.ceil(rival * 1.25) && land > 0;
  return { friends, total: list.length, land, rival, majority, ahead, ok: majority && ahead };
}
function devView(g, team) {
  const P = g.players[team];
  const d = P.dev, era2 = epochOf(P);
  const u = g.unity;
  const me = g.mode === "podboj" && g.nations ? unityFor(g, team) : null;
  return {
    era: era2,
    lv: [...d.lv],
    pts: d.pts,
    mo: P.mods,
    vo: Math.max(0, Math.ceil((P.volleyAt ?? 0) - g.time)),
    prog: PATH_LIST.map((p, i) => d.deeds[i] % PATHS[p].per / PATHS[p].per),
    needs: era2 < 4 ? eraNeeds(g, team, era2 + 1) : [],
    uni: u ? { team: u.team, left: Math.max(0, Math.ceil(UNITY_TIME - (g.time - u.since))) } : null,
    me: me ? { friends: me.friends, total: me.total, land: me.land, rival: me.rival, majority: me.majority, ahead: me.ahead } : null,
    dyn: dynView(g, team),
    pl: placesView(g, team),
    mi: missionsView(g, team),
    lg: legendsView(g, team),
    nw: g.nawia ? g.nawia.view(g) : null,
    wr: g.war ? g.war.view(g, team) : null
  };
}
var BOT_PATH_ORDER = ["ziemia", "wojna", "wiedza", "wojna", "handel", "wiara", "ziemia", "wojna", "wiedza", "wiara"];

// src/sim/skirmish.ts
var DIFFICULTY_LIST = ["latwy", "sredni", "trudny"];
var BOT_NAMES = ["Baron Bolko", "Hrabina Wanda", "Ksi\u0105\u017C\u0119 Lestek", "Wojewoda Dobek", "Margrabina Jagna", "Kasztelan Radek", "Ksi\u0119\u017Cna \u015Awi\u0119tos\u0142awa"];
var PROFILES = {
  latwy: { think: 2.5, workers: 14, firstAttack: 540, wave: 7, waveGrow: 3, allIn: 1080, barracks: 1, stable: false, techs: false, hero: false, market: false },
  sredni: { think: 1.5, workers: 22, firstAttack: 420, wave: 10, waveGrow: 4, allIn: 900, barracks: 1, stable: true, techs: true, hero: true, market: true },
  trudny: { think: 0.7, workers: 40, firstAttack: 320, wave: 12, waveGrow: 5, allIn: 780, barracks: 2, stable: true, techs: true, hero: true, market: true }
};
var TECH_ORDER = ["narzedzia", "ostrza1", "pancerz1", "belty", "plonace", "gwardia", "cz_ogien", "cz_leczenie", "taczki", "ostrza2", "pancerz2", "ciezkajazda", "podkowy", "kacina", "dziesiecina", "d_rycerska", "d_piechota", "d_strzelcy", "druzyna", "bialykon", "relikwie", "skryptorium", "medycyna", "murarstwo", "d_gospodarna", "d_obronna", "d_wojenna", "hodowla", "pila2", "nawadnianie", "hodowla_koni", "inzynieria", "machikuly", "nauka", "hart_ciala", "bohaterstwo", "okute_tarany", "strzelnice", "kolowrot", "desant"];
TECH_ORDER.splice(1, 0, "pila", "plodozmian", "g_zloto");
TECH_ORDER.splice(TECH_ORDER.indexOf("gwardia") + 1, 0, "feudalizm", "sztuka_jazdy", "musztra", "architektura", "g_kamien", "g_zelazo", "sieci");
TECH_ORDER.splice(TECH_ORDER.indexOf("pancerz2"), 0, "kolczuga");
var LATE_ECON = /* @__PURE__ */ new Set(["feudalizm", "sztuka_jazdy", "musztra", "architektura", "g_kamien", "g_zelazo", "sieci"]);
var KEEPER_TECHS = /* @__PURE__ */ new Set(["narzedzia", "taczki", "pila", "plodozmian", "g_zloto"]);
TECH_ORDER.splice(2, 0, "f_cechy", "f_tarasy", "f_karawany", "f_zywica", "f_sztolnie", "f_kadluby");
TECH_ORDER.splice(TECH_ORDER.indexOf("druzyna"), 0, "f_kopia", "f_cienie", "f_alchemia", "f_korzenie", "f_kowadlo", "f_odyn");
var MAX_ERA = { latwy: 1, sredni: 3, trudny: 4 };
var MARSHAL_CAP = 0.15;
var SkirmishAI = class {
  constructor(team, diff, seed) {
    this.team = team;
    this.diff = diff;
    this.p = PROFILES[diff];
    this.rng = new Rng((seed ^ Math.imul(team + 1, 1540483477)) >>> 0);
    this.s = { rng: this.rng.state, next: 1 + team * 0.37, attackAt: this.p.firstAttack, waves: 0, target: -1, tradeAt: 0, balanceAt: 0 };
  }
  s;
  rng;
  p;
  /** Namiestnik: zarządza osadą nieobecnego gracza (gospodarka i obrona, bez ataków i wielkich decyzji). */
  keeper = false;
  /** Namiestnik w Koronie: bada też kolejne epoki (świat żyje tygodniami; bez tego ród nieobecnego zastyga). */
  grow = false;
  save() {
    return { ...this.s, rng: this.rng.state };
  }
  /** Na kogo idzie atak (−1: nikt) i kiedy najwcześniej ruszy fala. */
  get targetTeam() {
    return this.s.target;
  }
  get nextAttack() {
    return this.s.attackAt;
  }
  /** Czas pokoju na start: pierwszy atak nie wcześniej. */
  delay(t) {
    this.s.attackAt = Math.max(this.s.attackAt, t);
  }
  load(st) {
    this.s = { ...st };
    this.rng.state = st.rng >>> 0;
  }
  tick(g) {
    if (g.time < this.s.next) return;
    this.s.next = g.time + this.p.think;
    const me = this.team;
    const mine = g.units.filter((u) => u.team === me && u.hp > 0);
    const blds = g.buildings.filter((b) => b.team === me);
    const peasants2 = mine.filter((u) => UNITS[u.type].gatherer);
    const king = mine.find((u) => u.type === "king");
    const army2 = mine.filter((u) => !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].ship && u.type !== "king" && u.life <= 0);
    const th = blds.find((b) => b.kind === "townhall" && b.done) ?? blds.find((b) => b.kind === "townhall");
    const home = th ? [th.x + 1.5, th.y + 1.5] : king ? [king.x, king.y] : peasants2[0] ? [peasants2[0].x, peasants2[0].y] : army2[0] ? [army2[0].x, army2[0].y] : g.spawns[me];
    const battle = g.mode === "bitwa";
    if (this.s.needSea === void 0 && g.time > 60 && !battle) {
      const foes = g.players.map((_, t) => t).filter((t) => t !== me && g.contender(t) && !g.friends(t, me) && g.spawns[t]);
      this.s.needSea = foes.length > 0 && !foes.some((t) => g.landReach(home, [g.spawns[t][0] + 2, g.spawns[t][1] + 4]));
    }
    const saving = battle ? {} : this.economy(g, home, th, peasants2, blds, army2.length);
    this.military(g, home, blds, army2, battle, saving);
    if (!battle) this.repairs(g, blds, peasants2);
    if (!battle) this.navy(g, home, mine, blds);
    if (!this.keeper && this.diff !== "latwy") this.captures(g, army2);
    if (!battle && !this.keeper) this.adventures(g, home, army2, peasants2);
    if (!battle && !this.keeper) this.missions(g, home, army2);
    if (!battle && !this.keeper && this.diff !== "latwy" && g.legends && g.time > 1200 && !g.legends.active(me) && this.rng.next() < 4e-3) {
      const P = g.players[me];
      if (P.res.gold > 700 && P.res.food > 500 && epochOf(P) >= 2 && blds.some((b) => b.kind === "swiatynia" && b.done)) {
        const target = this.s.target >= 0 ? this.s.target : this.pickTarget(g, home);
        if (target >= 0) g.command(me, { t: "crusade", target });
      }
    }
    const hero = army2.find((u) => u.lvl > 0);
    if (hero) this.heroSpells(g, hero);
    if (!battle) this.patron(g, home, army2, blds);
    if (!battle && g.war?.rules) this.marshal(g, home, army2, peasants2, blds);
    if (!battle && !this.keeper && this.diff !== "latwy") this.shrines(g, home, army2);
  }
  /** Miejsca mocy: oddział (z kapłanem lub wojem, jeśli są) zajmuje najbliższy gaj albo kapliczkę, które nie są nasze. */
  shrines(g, home, army2) {
    if (g.time < (this.s.shAt ?? 600) || !g.places) return;
    this.s.shAt = g.time + 90 + this.rng.next() * 60;
    const me = this.team;
    if (army2.length < 8 || g.underAttack(me)) return;
    const mine = g.places.s.sites.filter((s) => (s.kind === "gaj" || s.kind === "kapliczka") && s.owner === me).length;
    if (mine >= 3) return;
    const site = g.places.s.sites.filter((s) => (s.kind === "gaj" || s.kind === "kapliczka") && (s.owner ?? -1) !== me && ((s.owner ?? -1) < 0 || !g.friends(s.owner, me)) && Math.hypot(s.x - home[0], s.y - home[1]) < 70 && g.landReach(home, [s.x, s.y + 2])).sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1]))[0];
    if (!site) return;
    const holy = army2.filter((u) => u.type === "kaplan" || u.type === "mnich" || u.type === "woj");
    const go = [...holy, ...army2.filter((u) => !holy.includes(u) && !u.lvl)].slice(0, 5).map((u) => u.id);
    if (go.length) g.command(me, { t: "amove", ids: go, x: site.x + 1, y: site.y + 1 });
  }
  /**
   * Marszałek ziem (Korona): komputer buduje łańcuch warowni od stolicy na ziemie niczyje albo słabo trzymane,
   * z eskortą, do sufitu 15% ziem (koronę mają zdobywać ludzie). Namiestnik nieobecnego gracza nie rozbudowuje łańcucha.
   */
  marshal(g, home, army2, peasants2, blds) {
    const W = g.war, me = this.team, R = W.rules;
    if (g.time < (this.s.mAt ?? 0)) return;
    this.s.mAt = g.time + 45 + this.rng.next() * 30;
    if (this.keeper || this.diff === "latwy") return;
    if (this.s.mSite) {
      const [x, y, since] = this.s.mSite;
      const b = blds.find((b2) => b2.kind === "warownia" && Math.abs(b2.x - x) <= 1 && Math.abs(b2.y - y) <= 1);
      if (b?.done || g.time - since > 600 || !b && g.time - since > 120) this.s.mSite = void 0;
      else return;
    }
    const P = g.players[me], v = W.view(g, me);
    const own = v.own.find(([t]) => t === me)?.[1] ?? 0;
    if (own >= Math.ceil(v.total * MARSHAL_CAP)) return;
    const warownie = Math.max(0, W.chainAnchors(me).length - 1);
    const limit = Math.min(this.diff === "trudny" ? 6 : 4, 1 + Math.floor(g.time / 1200));
    if (warownie >= limit || blds.filter((b) => b.kind === "warownia" || b.kind === "forteca").length >= limit * 2 || epochOf(P) < (BUILDINGS.warownia.epoch ?? 1) || army2.length < 6 || g.underAttack(me)) return;
    if (!this.afford(g, BUILDINGS.warownia.cost, { wood: 200, stone: 150, gold: 100, food: 200 })) return;
    const anchors = W.chainAnchors(me);
    if (!anchors.length) return;
    const hop = R.reach * 3, { ids, at } = W.landPoints(g), owner = v.reg ?? [];
    const foreign = g.buildings.filter((b) => b.team !== me && b.hp > 0 && (b.kind === "townhall" || b.kind === "warownia" || b.kind === "forteca") && !g.friends(b.team, me));
    let best = null;
    for (const id of ids) {
      if (owner[id] === me) continue;
      const c = at[id];
      let d = Infinity, from = c;
      for (const a of anchors) {
        const k2 = Math.hypot(a[0] - c[0], a[1] - c[1]);
        if (k2 < d) {
          d = k2;
          from = a;
        }
      }
      if (d < 20 || d > hop + 30 || foreign.some((b) => Math.hypot(b.x - c[0], b.y - c[1]) < 25)) continue;
      if (g.nawia?.alive && g.world.gen.realm.regionAt(c[0], c[1]).kind === "nawia") continue;
      const score = (owner[id] < 0 ? 3 : 1) - d / 40 + this.rng.next() * 0.3;
      const k = Math.min(1, (hop - 14) / d), px = from[0] + (c[0] - from[0]) * k, py = from[1] + (c[1] - from[1]) * k;
      if (!best || score > best[2]) best = [px, py, score];
    }
    if (!best) return;
    const spot = this.findSpot(g, "warownia", [best[0], best[1]], 0);
    if (!spot || !anchors.some((a) => Math.hypot(a[0] - spot[0] - 1.5, a[1] - spot[1] - 1.5) <= hop - 1)) return;
    if (!g.landReach(home, spot)) return;
    const ids2 = peasants2.filter((u) => u.order.k !== "build").sort((a, b) => Math.hypot(a.x - spot[0], a.y - spot[1]) - Math.hypot(b.x - spot[0], b.y - spot[1])).slice(0, 3).map((u) => u.id);
    if (!ids2.length) return;
    g.command(me, { t: "build", ids: ids2, kind: "warownia", x: spot[0], y: spot[1] });
    const esc = army2.filter((u) => !u.lvl).slice(0, Math.max(3, Math.floor(army2.length * 0.3))).map((u) => u.id);
    if (esc.length) g.command(me, { t: "amove", ids: esc, x: spot[0] + 1, y: spot[1] + 4 });
    this.s.mSite = [spot[0], spot[1], g.time];
  }
  /** Patron: wybór po wierze i użycie mocy w sytuacji, do której pasuje (bitwa, ranni, pożar, spokój). */
  patron(g, home, army2, blds) {
    const me = this.team, P = g.players[me];
    if (!P.faith || !blds.some((b) => b.kind === "swiatynia" && b.done)) return;
    if (!P.patron) {
      if (this.keeper) return;
      const W = { perun: 35, swarog: 35, mokosza: 15, weles: 15, jerzy: 35, wojciech: 30, kinga: 20, florian: 15 };
      const list = patronsOf(P.faith);
      let r = this.rng.next() * list.reduce((a, p) => a + (W[p] ?? 10), 0), pick2 = list[0];
      for (const p of list) {
        r -= W[p] ?? 10;
        if (r <= 0) {
          pick2 = p;
          break;
        }
      }
      g.command(me, { t: "patron", id: pick2 });
      return;
    }
    if (g.time < (P.patronAt ?? 0) || P.strike) return;
    const id = P.patron;
    const cx = army2.length ? army2.reduce((a, u) => a + u.x, 0) / army2.length : home[0], cy = army2.length ? army2.reduce((a, u) => a + u.y, 0) / army2.length : home[1];
    const foes = [];
    for (const [x, y] of [[cx, cy], home]) for (const v of g.unitsNear(x, y, 14)) {
      if (v.hp <= 0 || !g.isEnemy(v.team, me) || g.truce(v.team, me) || UNITS[v.type].animal || foes.includes(v)) continue;
      if (Math.hypot(v.x - x, v.y - y) <= 14) foes.push(v);
    }
    const best = (list, r) => {
      let top = [0, 0, 0];
      for (const u of list.slice(0, 40)) {
        const n = list.reduce((a, v) => a + (Math.hypot(v.x - u.x, v.y - u.y) <= r ? 1 : 0), 0);
        if (n > top[2]) top = [Math.floor(u.x), Math.floor(u.y), n];
      }
      return top;
    };
    const clash = foes.filter((v) => army2.some((u) => Math.hypot(u.x - v.x, u.y - v.y) < 6) || Math.hypot(v.x - home[0], v.y - home[1]) < 12);
    const pray = (x, y) => g.command(me, { t: "pray", x, y });
    if (id === "perun") {
      const [x, y, n] = best(foes, PATRONS.perun.radius ?? 2);
      if (n >= 4) pray(x, y);
    } else if (id === "weles") {
      const [x, y, n] = best(clash, PATRONS.weles.radius ?? 6);
      if (n >= 7) pray(x, y);
    } else if (id === "swarog") {
      if (clash.length >= 6) pray();
    } else if (id === "jerzy") {
      if (clash.length >= 6 || clash.filter((v) => UNITS[v.type].beast || UNITS[v.type].boss || v.team === g.deadTeam).length >= 4) pray();
    } else if (id === "wojciech") {
      const [x, y, n] = best(army2.filter((u) => u.hp < u.maxHp * 0.5), PATRONS.wojciech.radius ?? 7);
      if (n >= 5) pray(x, y);
    } else if (id === "florian") {
      if (blds.some((b) => b.fire || b.done && b.hp < b.maxHp * 0.6)) pray();
    } else if ((id === "mokosza" || id === "kinga") && !clash.length) pray();
  }
  // ---------- flota ----------
  /** Czy przy osadzie jest woda z rybami (przystań się opłaci). Liczone raz. */
  coastal(g, home) {
    if (this.s.coast !== void 0) return this.s.coast;
    const w = g.world;
    let sea = 0, fish = false;
    for (let dy = -22; dy <= 22; dy += 2) for (let dx = -22; dx <= 22; dx += 2) {
      const x = Math.floor(home[0]) + dx, y = Math.floor(home[1]) + dy;
      if (!w.inBounds(x, y)) continue;
      if (w.sailCost(x, y) > 0) sea++;
      if (w.obj(x, y) === O.FISH || w.obj(x + 1, y) === O.FISH) fish = true;
    }
    return this.s.coast = sea >= 20 && fish;
  }
  /** Łodzie rybackie łowią, galery pilnują wód przy przystani. */
  navy(g, home, mine, blds) {
    const port = blds.find((b) => b.kind === "przystan" && b.done);
    if (!port) return;
    const me = this.team, P = g.players[me], era2 = epochOf(P);
    const boats = mine.filter((u) => u.type === "lodz"), galleys = mine.filter((u) => u.type === "galera");
    const wantBoats = this.diff === "latwy" ? 2 : 4, wantGalleys = era2 < 1 ? 0 : this.diff === "latwy" ? 1 : this.diff === "sredni" ? 2 : 3;
    const queued = (k) => port.queue.filter((q) => q === k).length;
    if (port.queue.length < 2) {
      const tr = P.faction === "wikingowie" ? "drakkar" : "kog";
      const kogs = mine.filter((u) => UNITS[u.type].capacity).length + queued("kog") + queued("drakkar");
      const wantKogs = this.s.needSea ? Math.min(3, Math.ceil(this.p.wave / 10)) : 0;
      const traders = this.diff !== "latwy" && !this.s.needSea && g.time > 480 && this.tradeTargets(g).length ? this.diff === "trudny" ? 2 : 1 : 0;
      if (kogs < Math.max(wantKogs, traders) && this.afford(g, UNITS[tr].cost, { food: 50 })) g.command(me, { t: "train", bld: port.id, unit: tr });
      else if (boats.length + queued("lodz") < wantBoats && this.afford(g, UNITS.lodz.cost, { food: 50 })) g.command(me, { t: "train", bld: port.id, unit: "lodz" });
      else if (galleys.length + queued("galera") < wantGalleys && g.time > 600 && this.afford(g, UNITS.galera.cost, { food: 100 })) g.command(me, { t: "train", bld: port.id, unit: "galera" });
    }
    if (!this.s.needSea && this.diff !== "latwy") {
      for (const k of mine) {
        if (!UNITS[k.type].capacity || k.order.k !== "idle" || k.cargo?.length) continue;
        const t = this.tradeTargets(g).filter((b) => !(this.s.badPorts ?? []).includes(b.id)).sort((a, b) => Math.hypot(a.x - k.x, a.y - k.y) - Math.hypot(b.x - k.x, b.y - k.y))[0];
        if (!t) break;
        g.command(me, { t: "seatrade", ids: [k.id], bld: t.id });
        if (k.order.k !== "trade") (this.s.badPorts ??= []).push(t.id);
      }
    }
    for (const b of boats) {
      if (b.order.k !== "idle") continue;
      const f = this.findFish(g, b.x, b.y, 30);
      if (f) g.command(me, { t: "gather", ids: [b.id], x: f[0], y: f[1] });
    }
    const px = port.x + 1, py = port.y + 1;
    const threat = g.units.find((u) => u.hp > 0 && g.isEnemy(u.team, me) && !UNITS[u.type].animal && Math.hypot(u.x - px, u.y - py) < 26 && (UNITS[u.type].ship || g.world.sailCost(Math.floor(u.x) + 1, Math.floor(u.y)) > 0));
    const idle = galleys.filter((u) => u.order.k === "idle");
    if (threat && idle.length) g.command(me, { t: "amove", ids: idle.map((u) => u.id), x: Math.floor(threat.x), y: Math.floor(threat.y) });
    else for (const u of idle) if (Math.hypot(u.x - px, u.y - py) > 12) g.command(me, { t: "move", ids: [u.id], x: px, y: py });
  }
  /** Porty do handlu (odświeżane co minutę); porty, do których koga nie dopłynie, pomijamy. */
  tports = [];
  tportsAt = -99;
  tradeTargets(g) {
    if (g.time - this.tportsAt > 60) {
      this.tportsAt = g.time;
      this.tports = tradePorts(g, this.team);
    }
    return this.tports.filter((b) => b.hp > 0);
  }
  findFish(g, cx, cy, R) {
    const w = g.world, x0 = Math.floor(cx), y0 = Math.floor(cy);
    for (let r = 1; r <= R; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (w.inBounds(x0 + dx, y0 + dy) && w.obj(x0 + dx, y0 + dy) === O.FISH) return [x0 + dx, y0 + dy];
    }
    return null;
  }
  // ---------- naprawy i przejmowanie ----------
  /** Uszkodzony budynek bez wroga w pobliżu: dwóch najbliższych chłopów idzie go naprawić. */
  repairs(g, blds, peasants2) {
    const hurt = blds.filter((b) => b.done && b.hp < b.maxHp * 0.75 && !BUILDINGS[b.kind].wall).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (!hurt) return;
    const cx = hurt.x + hurt.size / 2, cy = hurt.y + hurt.size / 2;
    if (g.units.some((u) => u.hp > 0 && g.isEnemy(u.team, this.team) && !UNITS[u.type].animal && Math.hypot(u.x - cx, u.y - cy) < 10)) return;
    const busy = peasants2.filter((u) => u.order.k === "build" && u.order.bld === hurt.id).length;
    const P = g.players[this.team];
    if (busy >= 2 || !Object.entries(repairCostOf(hurt.kind)).every(([r, v]) => P.res[r] >= v + 50)) return;
    const free = peasants2.filter((u) => u.order.k !== "build").sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, 2 - busy);
    if (free.length) g.command(this.team, { t: "help", ids: free.map((u) => u.id), bld: hurt.id });
  }
  /** Wojsko, które burzy osłabiony budynek, próbuje go zdobyć (koszary i warsztaty wroga przydają się). */
  captures(g, army2) {
    const by = /* @__PURE__ */ new Map();
    for (const u of army2) {
      const o = u.order;
      if (o.k !== "attack" || o.bld === void 0 || o.cap || !canCapture(u.type)) continue;
      const b = g.building(o.bld);
      if (!b || b.hp > b.maxHp * 0.5 || !g.capturable(b, this.team)) continue;
      by.set(b.id, [...by.get(b.id) ?? [], u.id]);
    }
    for (const [bld, ids] of by) if (ids.length >= 2) g.command(this.team, { t: "capture", ids, bld });
  }
  // ---------- przygody: miejsca, skarby, turnieje, wyprawy ----------
  adventures(g, home, army2, peasants2) {
    const PL = g.places, t = g.time, me = this.team, P = g.players[me];
    if (!PL || t < (this.s.advAt ?? 0)) return;
    this.s.advAt = t + 6;
    const era2 = epochOf(P);
    const tr = PL.s.treasures.find((x) => x.team === me);
    if (tr && !g.unitsNear(tr.x + 0.5, tr.y + 0.5, 2).some((u) => u.team === me)) {
      const digger = army2.filter((u) => u.order.k === "idle" && !u.lvl)[0] ?? peasants2[0];
      if (digger) g.command(me, { t: "move", ids: [digger.id], x: tr.x, y: tr.y });
    }
    if (!tr && this.diff !== "latwy" && P.res.gold > 900 && g.nations?.list.some((N) => N.kind === "kupcy" && !N.gone && !g.nations.hostile(N, me)) && this.rng.next() < 0.1) g.command(me, { t: "buymap" });
    if (era2 >= 1 && P.res.gold > 700 && P.res.food > 700 && !PL.s.tourneys.some((x) => x.team === me) && t >= (PL.s.nextTourney[me] ?? 0) && this.rng.next() < 0.15) g.command(me, { t: "tournament" });
    const hero = army2.find((u) => u.lvl > 0);
    const free = army2.filter((u) => !u.lvl && !(this.s.sent ?? []).includes(u.id) && !(this.s.mis ?? []).includes(u.id) && !UNITS[u.type].civil);
    if (hero && this.s.target < 0 && !PL.awayOf(me) && free.length >= this.p.wave && this.rng.next() < 0.08) {
      const dest = hero.lvl >= 5 && free.length >= 16 ? 2 : hero.lvl >= 3 ? 1 : 0;
      g.command(me, { t: "expedition", id: hero.id, dest, ids: free.slice(0, 3 + dest * 2).map((u) => u.id) });
      return;
    }
    const raid = (this.s.raid ?? []).map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
    if (raid.length) {
      const site2 = PL.s.sites.filter((s) => s.kind !== "gaj" && s.looted < 0).sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1]))[0];
      if (!site2) {
        this.s.raid = [];
        return;
      }
      const idle = raid.filter((u) => u.order.k === "idle");
      if (idle.length) g.command(me, { t: "amove", ids: idle.map((u) => u.id), x: site2.x, y: site2.y + 1 });
      return;
    }
    this.s.raid = [];
    if (this.s.target >= 0 || free.length < this.p.wave + 4) return;
    const site = PL.s.sites.filter((s) => s.kind !== "gaj" && s.looted < 0 && Math.hypot(s.x - home[0], s.y - home[1]) < g.world.size * 0.45).sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1]))[0];
    if (!site) return;
    const n = site.kind === "jaskinia" ? 10 : 7;
    const party = free.sort((a, b) => Math.hypot(a.x - home[0], a.y - home[1]) - Math.hypot(b.x - home[0], b.y - home[1])).slice(0, n);
    this.s.raid = party.map((u) => u.id);
    g.command(me, { t: "amove", ids: this.s.raid, x: site.x, y: site.y + 1 });
  }
  // ---------- misje: złoża i łowy na artefakt ----------
  /** Oddział idzie po artefakt (kamień wróżebny albo znana kryjówka) albo zajmuje najbliższe cudze złoże i go pilnuje. */
  missions(g, home, army2) {
    const M = g.missions, t = g.time, me = this.team;
    if (!M || t < (this.s.misAt ?? 0) || t < g.peaceUntil * 0.5) return;
    this.s.misAt = t + (this.diff === "latwy" ? 14 : 8);
    const near = (x, y) => Math.hypot(x - home[0], y - home[1]);
    let goal = null, want = 5, walk = false;
    const hunt = M.s.hunts.find((h) => h.stage !== "done");
    if (hunt && this.diff !== "latwy") {
      if (hunt.stage === "clue") {
        goal = [hunt.cx, hunt.cy];
        want = 4;
        walk = true;
      } else if (hunt.finder === me || hunt.reveal === 0) {
        goal = [hunt.lx, hunt.ly];
        want = 9;
      }
    }
    if (!goal) {
      const pt = M.s.points.filter((p) => (p.owner < 0 || !g.friends(p.owner, me)) && near(p.x, p.y) < g.world.size * 0.5).sort((a, b) => near(a.x, a.y) - near(b.x, b.y))[0];
      if (pt) {
        goal = [pt.x, pt.y];
        want = pt.owner >= 0 ? 8 : 5;
      }
    }
    let squad = (this.s.mis ?? []).map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
    if (!goal) {
      this.s.mis = squad.map((u) => u.id);
      return;
    }
    if (this.s.target >= 0 && !squad.length) return;
    if (squad.length < want) {
      const busy = /* @__PURE__ */ new Set([...this.s.sent && this.s.target >= 0 ? this.s.sent : [], ...this.s.raid ?? [], ...squad.map((u) => u.id)]);
      const free = army2.filter((u) => !busy.has(u.id) && !u.lvl && canCapture(u.type) && !UNITS[u.type].civil && u.order.k !== "attack");
      if (free.length >= want - squad.length + (this.p.wave >> 1)) squad = [...squad, ...free.sort((a, b) => near(a.x, a.y) - near(b.x, b.y)).slice(0, want - squad.length)];
    }
    if (squad.length < Math.min(3, want)) {
      this.s.mis = squad.map((u) => u.id);
      return;
    }
    this.s.mis = squad.map((u) => u.id);
    const away = squad.filter((u) => u.order.k === "idle" && Math.hypot(u.x - goal[0], u.y - goal[1]) > 2.5);
    if (away.length) g.command(me, { t: walk ? "move" : "amove", ids: away.map((u) => u.id), x: goal[0], y: goal[1] + 1 });
  }
  // ---------- gospodarka ----------
  afford(g, c, keep = {}) {
    const P = g.players[this.team];
    return RES_LIST.every((r) => (c[r] || 0) + (keep[r] || 0) <= P.res[r]);
  }
  /** Gospodarka; zwraca koszt budynku, na który komputer teraz oszczędza (wojsko go nie ruszy). */
  economy(g, home, th, peasants2, blds, armyN) {
    let saving = {};
    const P = g.players[this.team], t = g.time, me = this.team;
    const count = (k) => blds.filter((b) => b.kind === k).length;
    const building = blds.filter((b) => !b.done && !BUILDINGS[b.kind].wall);
    if (th?.done && peasants2.length + th.queue.filter((q) => q === "peasant").length < this.p.workers && th.queue.length < 2 && this.afford(g, UNITS.peasant.cost))
      g.command(me, { t: "train", bld: th.id, unit: "peasant" });
    if (!th && peasants2.length && this.afford(g, BUILDINGS.townhall.cost)) {
      const sp = g.spawns[me], at = sp && this.findSpot(g, "townhall", [Math.round(sp[0]), Math.round(sp[1])], 4) ? [Math.round(sp[0]), Math.round(sp[1])] : home;
      this.build(g, "townhall", at, peasants2, 2);
    }
    const houseBuilding = building.some((b) => b.kind === "house");
    if (P.popCap < 200 && P.popCap - P.pop <= 3 + Math.floor(P.pop / 12) && !houseBuilding) {
      if (this.afford(g, BUILDINGS.house.cost)) this.build(g, "house", home, peasants2, 1);
      else saving = BUILDINGS.house.cost;
    }
    const era2 = epochOf(P);
    if ((!this.keeper || this.grow) && era2 < MAX_ERA[this.diff] && th?.done && !th.research && !blds.some((b) => b.research && TECHS[b.research].era)) {
      const tech = ERA_TECHS[era2];
      if (eraNeeds(g, me, era2 + 1).every((n) => n.ok)) {
        if (this.afford(g, TECHS[tech].cost, { food: 60 })) g.command(me, { t: "research", bld: th.id, tech });
        else if (armyN >= this.p.wave) saving = TECHS[tech].cost;
      }
    }
    for (let k = 0; k < BOT_PATH_ORDER.length && P.dev.pts > 0 && !this.keeper; k++) {
      const path = BOT_PATH_ORDER[(k + this.team) % BOT_PATH_ORDER.length];
      if (P.dev.lv[PATH_LIST.indexOf(path)] < pathCap(era2)) g.command(me, { t: "path", path });
    }
    if (building.filter((b) => b.kind !== "house").length < (this.diff === "trudny" ? 2 : 1)) {
      const barracks = count("barracks");
      const plan = [
        [barracks === 0 && (peasants2.length >= 7 || t > 150), "barracks"],
        // wrogowie za wodą: przystań zaraz po koszarach (bez floty nie ma wojny)
        [!!this.s.needSea && count("przystan") === 0 && barracks > 0, "przystan"],
        [count("storehouse") === 0 && peasants2.length >= 6 && (this.woodFar(g, home) || t > 240), "storehouse"],
        [era2 >= 1 && this.p.techs && count("forge") === 0 && barracks > 0, "forge"],
        [era2 >= 1 && this.p.stable && count("stable") === 0 && barracks > 0, "stable"],
        [this.needFarm(g, home, blds, peasants2), "farm"],
        [barracks > 0 && barracks < this.p.barracks + (this.diff !== "latwy" && RES_LIST.reduce((s, r) => s + P.res[r], 0) > 3e3 ? 1 : 0) && t > 400, "barracks"],
        [era2 >= 1 && this.p.market && count("market") === 0 && t > 540, "market"],
        [era2 >= 1 && this.diff !== "latwy" && count("swiatynia") === 0 && t > 600, "swiatynia"],
        [era2 >= 2 && this.diff !== "latwy" && count("wieza") === 0 && t > 780, "wieza"],
        [era2 >= 2 && this.diff !== "latwy" && count("warsztat") === 0 && t > 900, "warsztat"],
        [era2 >= 2 && this.diff === "trudny" && count("akademia") === 0 && t > 1e3, "akademia"],
        // umocnienia: baszta przy osadzie (średni i trudny), trudny także warownia
        [this.diff !== "latwy" && count("baszta") < (this.diff === "trudny" ? 2 : 1) && t > 540 && barracks > 0, "baszta"],
        [era2 >= 1 && this.diff === "trudny" && count("warownia") === 0 && t > 1100, "warownia"],
        // flota dopiero po pierwszej wyprawie lądowej: wcześniej drewno i złoto idą na wojsko
        [count("przystan") === 0 && (this.s.needSea || (this.s.waves >= 1 || t > 1e3) && this.coastal(g, home)) && count("barracks") > 0, "przystan"]
      ];
      for (const [want, kind] of plan) {
        if (!want) continue;
        const keep = kind === "farm" ? {} : { food: 50 };
        if (this.afford(g, BUILDINGS[kind].cost, keep)) this.build(g, kind, home, peasants2, kind === "farm" ? 1 : 2);
        else if (!Object.keys(saving).length) saving = BUILDINGS[kind].cost;
        break;
      }
    }
    if (this.p.techs && t > 360) {
      const order = FACTION_UNIQUE[P.faction] === "knight" && era2 >= 2 ? ["pancerz1", "kolczuga"].concat(TECH_ORDER) : TECH_ORDER;
      const keepRes = { food: 100 };
      for (const r of RES_LIST) keepRes[r] = (keepRes[r] ?? 0) + (saving[r] ?? 0);
      for (const tech of order) {
        if (P.techs.includes(tech) || blds.some((b) => b.research === tech)) continue;
        if (this.keeper && !KEEPER_TECHS.has(tech)) continue;
        if (era2 < 2 && LATE_ECON.has(tech)) continue;
        if (tech === "desant" && !this.s.needSea) continue;
        const def = TECHS[tech];
        if (def.req && !P.techs.includes(def.req)) continue;
        if ((def.epoch ?? 0) > era2) continue;
        if (def.faith && def.faith !== P.faith || def.faction && def.faction !== P.faction) continue;
        if (def.group) {
          const grp = TECH_LIST.filter((x) => TECHS[x].group === def.group);
          if (grp.some((x) => P.techs.includes(x) || blds.some((b) => b.research === x)) || this.doctrine(g, def.group) !== tech) continue;
        }
        const at = blds.find((b) => b.done && !b.research && BUILDINGS[b.kind].research?.includes(tech));
        if (!at) continue;
        if (this.afford(g, def.cost, keepRes)) g.command(me, { t: "research", bld: at.id, tech });
        else if (!Object.keys(saving).length && this.rng.next() < 0.5) saving = def.cost;
        break;
      }
    }
    const market = blds.find((b) => b.kind === "market" && b.done);
    if (market && t >= this.s.tradeAt) {
      const bank = RES_LIST.reduce((sum, r) => sum + P.res[r], 0), flush = bank > 3e3 && this.diff !== "latwy";
      this.s.tradeAt = t + (flush ? 3 : 8);
      const rich = TRADE_RES.filter((r) => P.res[r] > (flush ? 600 : 900)).sort((a, b) => P.res[b] - P.res[a])[0];
      const poor = TRADE_RES.filter((r) => P.res[r] < (flush ? 250 : 60)).sort((a, b) => P.res[a] - P.res[b])[0];
      const lack = Object.keys(saving).find((r) => r !== "gold" && TRADE_RES.includes(r) && P.res[r] < (saving[r] ?? 0));
      if (lack && P.res.gold >= buyPrice(g.market[lack]) + (saving.gold ?? 0) + 100) g.command(me, { t: "trade", bld: market.id, res: lack, buy: true });
      else if (rich && P.res.gold < 400) g.command(me, { t: "trade", bld: market.id, res: rich, buy: false });
      else if (poor && P.res.gold >= buyPrice(g.market[poor]) + 150) g.command(me, { t: "trade", bld: market.id, res: poor, buy: true });
      else if (rich && sellPrice(g.market[rich]) > 60 && (P.res.gold < 900 || flush)) g.command(me, { t: "trade", bld: market.id, res: rich, buy: false });
    }
    this.assignWorkers(g, home, peasants2, blds);
    return saving;
  }
  woodFar(g, home) {
    const w = this.findRes(g, "wood", home[0], home[1], 9);
    return !w;
  }
  needFarm(g, home, blds, peasants2) {
    const farms = blds.filter((b) => b.kind === "farm").length;
    if (peasants2.length < 8) return false;
    const food = Math.round(this.shares(g).food * peasants2.length);
    const cap = this.findRes(g, "food", home[0], home[1], 12) ? 2 : Math.min(food, 8);
    return farms < cap;
  }
  /** Postaw budynek w pobliżu osady, wysyłając najbliższych chłopów. */
  build(g, kind, home, peasants2, workers) {
    let center = home;
    if (kind === "storehouse") {
      const w = this.findRes(g, "wood", home[0], home[1], 30) ?? this.findRes(g, "gold", home[0], home[1], 30);
      if (w) center = [w[0], w[1]];
    }
    const spot = this.findSpot(g, kind, center, kind === "storehouse" ? 2 : kind === "farm" ? 3 : 4);
    if (!spot) return;
    const free = peasants2.filter((u) => u.order.k !== "build").sort((a, b) => Math.hypot(a.x - spot[0], a.y - spot[1]) - Math.hypot(b.x - spot[0], b.y - spot[1]));
    const ids = free.slice(0, workers).map((u) => u.id);
    if (!ids.length) return;
    g.command(this.team, { t: "build", ids, kind, x: spot[0], y: spot[1] });
  }
  /** Wolne miejsce na budynek: spirala od środka, z odstępem od innych budynków (przejścia dla jednostek). */
  findSpot(g, kind, c, r0) {
    const n = BUILDINGS[kind].size, pad = kind === "farm" ? 0 : 1;
    const cx = Math.round(c[0] - n / 2), cy = Math.round(c[1] - n / 2);
    const a0 = this.rng.next() * Math.PI * 2;
    for (let r = r0; r <= 24; r++) {
      const steps = Math.max(8, Math.round(r * 6));
      for (let i = 0; i < steps; i++) {
        const a = a0 + i / steps * Math.PI * 2;
        const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
        if (!g.canPlace(kind, x, y, this.team)) continue;
        if (g.buildings.some((b) => x - pad < b.x + b.size && b.x < x + n + pad && y - pad < b.y + b.size && b.y < y + n + pad)) continue;
        if (kind !== "farm" && kind !== "storehouse" && kind !== "przystan" && this.touchesResource(g, x, y, n)) continue;
        if (kind === "przystan" && this.s.needSea && !this.portReaches(g, x, y)) continue;
        return [x, y];
      }
    }
    return null;
  }
  /** Rywale nieosiągalni (do kiedy ich pomijamy). */
  /** Woda wroga: kafelek morza najbliżej najbliższej wrogiej bazy (liczony raz). */
  seaGoal;
  portReaches(g, x, y) {
    const C2 = g.seaCoarse;
    if (!C2) return true;
    if (this.seaGoal === void 0) {
      const me = this.team, home = g.spawns[me];
      const foes = g.contenders().filter((t) => t !== me && g.isEnemy(t, me) && g.spawns[t]).sort((a, b) => Math.hypot(g.spawns[a][0] - home[0], g.spawns[a][1] - home[1]) - Math.hypot(g.spawns[b][0] - home[0], g.spawns[b][1] - home[1]));
      const f = foes[0] !== void 0 ? g.spawns[foes[0]] : null;
      this.seaGoal = f ? freeTilesAround(g.world, f[0], f[1], 800, 60, NAVAL).filter((_, i) => i % 120 === 0) : [];
    }
    if (!this.seaGoal.length) return true;
    const wt = freeTilesAround(g.world, x + 1, y + 1, 1, 3, NAVAL)[0];
    return !!wt && this.seaGoal.some(([gx, gy]) => C2.reach(wt[0], wt[1], gx, gy) !== false);
  }
  touchesResource(g, x, y, n) {
    const w = g.world;
    for (let dy = -1; dy <= n; dy++) for (let dx = -1; dx <= n; dx++) {
      const o = OBJECT_RES[w.obj(x + dx, y + dy)];
      if (o && o.res !== "wood") return true;
    }
    return false;
  }
  /** Najbliższe złoże surowca (pierścieniami od punktu). */
  findRes(g, res2, cx, cy, R) {
    const w = g.world, x0 = Math.floor(cx), y0 = Math.floor(cy);
    for (let r = 1; r <= R; r++) {
      let best = null, bd = Infinity;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = x0 + dx, y = y0 + dy;
        if (!w.inBounds(x, y)) continue;
        const ob = w.obj(x, y), o = OBJECT_RES[ob];
        if (!o || o.res !== res2 || ob === O.FISH || g.resourceLeft(x, y) <= 0) continue;
        if (g.nawia?.alive && w.gen.inNawia(x, y, 6)) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          best = [x, y];
        }
      }
      if (best) return best;
    }
    return null;
  }
  /** Udział chłopów w surowcach: wczesna gra żywność i drewno, później żelazo i złoto na wojsko. */
  shares(g) {
    const t = g.time;
    if (t < 240) return { food: 0.45, wood: 0.4, gold: 0.05, stone: 0.05, iron: 0.05 };
    if (t < 540) return { food: 0.35, wood: 0.27, gold: 0.13, stone: 0.07, iron: 0.18 };
    return { food: 0.3, wood: 0.25, gold: 0.18, stone: 0.05, iron: 0.22 };
  }
  assignWorkers(g, home, peasants2, blds) {
    const P = g.players[this.team];
    const counts = { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 };
    for (const u of peasants2) if (u.order.k === "gather") counts[u.order.res]++;
    const want = this.shares(g), N = peasants2.length;
    const deficit = (r) => want[r] * N - counts[r] - Math.max(0, (P.res[r] - 600) / 150) + (P.res[r] < 100 ? 1.5 : 0);
    const idle = peasants2.filter((u) => u.order.k === "idle");
    if (!idle.length && g.time >= this.s.balanceAt && N >= 6) {
      this.s.balanceAt = g.time + 8;
      const over = RES_LIST.filter((r) => counts[r] > 0).sort((a, b) => deficit(a) - deficit(b))[0];
      const under = RES_LIST.slice().sort((a, b) => deficit(b) - deficit(a))[0];
      if (over && under && over !== under && deficit(under) - deficit(over) >= 2) {
        const u = peasants2.filter((v) => v.order.k === "gather" && v.order.res === over).sort((a, b) => a.carryN - b.carryN)[0];
        if (u) idle.push(u);
      }
    }
    const farmUse = /* @__PURE__ */ new Map();
    for (const u of peasants2) if (u.order.k === "gather" && u.order.farm !== void 0) farmUse.set(u.order.farm, (farmUse.get(u.order.farm) ?? 0) + 1);
    for (const u of idle) {
      const order = RES_LIST.slice().sort((a, b) => deficit(b) - deficit(a));
      let done = false;
      for (const r of order) {
        if (r === "food") {
          const farm = blds.find((b) => b.kind === "farm" && b.done && !farmUse.get(b.id));
          if (farm) {
            farmUse.set(farm.id, 1);
            g.command(this.team, { t: "gather", ids: [u.id], x: farm.x + 1, y: farm.y + 1 });
            counts.food++;
            done = true;
            break;
          }
        }
        const spot = this.findRes(g, r, home[0], home[1], 34);
        if (!spot) continue;
        g.command(this.team, { t: "gather", ids: [u.id], x: spot[0], y: spot[1] });
        counts[r]++;
        done = true;
        break;
      }
      if (!done) break;
    }
  }
  // ---------- wojsko ----------
  military(g, home, blds, army2, battle, saving) {
    const me = this.team, P = g.players[me], t = g.time;
    const reserve = { ...saving, food: (saving.food ?? 0) + 60 };
    const calm = g.pace !== "umiarkowane";
    const hard = this.diff === "trudny";
    const waveNow = Math.min(45, Math.round((this.p.wave + this.s.waves * this.p.waveGrow) * (calm ? hard ? 0.9 : 0.75 : 1)));
    const bank = RES_LIST.reduce((sum, r) => sum + P.res[r], 0);
    const grow = bank > 4e3 ? 2.4 : hard ? 2 : 1.6;
    const capped = this.diff === "latwy" && army2.length >= 10 + 4 * this.s.waves || t < g.peaceUntil && army2.length >= this.p.wave + 4 || calm && army2.length >= Math.round(waveNow * grow) + 4;
    if (!battle && !capped) {
      const uniq = FACTION_UNIQUE[P.faction];
      for (const b of blds) {
        if (!b.done || b.queue.length >= 2) continue;
        if (b.kind === "barracks") {
          const roll = this.rng.next();
          const foeHorse = g.units.some((v) => v.hp > 0 && g.isEnemy(v.team, me) && g.contender(v.team) && UNITS[v.type].mounted);
          let pick2 = roll < 0.3 ? "swordsman" : roll < (foeHorse ? 0.5 : 0.4) ? "spearman" : roll < 0.58 ? "crossbowman" : roll < 0.76 ? "archer" : uniq;
          if (!BUILDINGS.barracks.trains.includes(pick2) || !g.epochOk(me, UNITS[pick2].epoch)) pick2 = "swordsman";
          if (!this.afford(g, UNITS[pick2].cost, reserve)) pick2 = this.afford(g, UNITS.crossbowman.cost, reserve) ? "crossbowman" : P.res.iron < 40 ? roll < 0.5 ? "archer" : "spearman" : "swordsman";
          const banners = army2.filter((u) => u.type === "chorazy").length + blds.reduce((s, x) => s + x.queue.filter((q) => q === "chorazy").length, 0);
          if (this.diff !== "latwy" && g.epochOk(me, 1) && army2.length >= 8 && banners < (army2.length >= 30 ? 2 : 1) && this.afford(g, UNITS.chorazy.cost, reserve)) pick2 = "chorazy";
          if (this.afford(g, UNITS[pick2].cost, reserve) && P.pop < P.popCap) g.command(me, { t: "train", bld: b.id, unit: pick2 });
        } else if (b.kind === "swiatynia" && this.diff !== "latwy") {
          if (army2.filter((u) => u.type === "kaplan").length + b.queue.filter((q) => q === "kaplan").length < 2 && g.epochOk(me, 1) && this.afford(g, UNITS.kaplan.cost, reserve) && P.pop < P.popCap) g.command(me, { t: "train", bld: b.id, unit: "kaplan" });
        } else if (b.kind === "warsztat") {
          const rams = army2.filter((u) => u.type === "taran").length, cats = army2.filter((u) => u.type === "katapulta").length;
          const pick2 = rams < 2 ? "taran" : cats < (this.diff === "trudny" ? 2 : 1) && g.epochOk(me, UNITS.katapulta.epoch) && g.unitUnlocked(me, "katapulta") ? "katapulta" : null;
          if (pick2 && b.queue.length === 0 && this.afford(g, UNITS[pick2].cost, reserve) && P.pop < P.popCap) g.command(me, { t: "train", bld: b.id, unit: pick2 });
        } else if (b.kind === "wieza") {
          const mages = army2.filter((u) => u.type === "czarodziej").length;
          if (g.spellsOf({ type: "czarodziej", team: me }).length && mages < 2 + this.s.waves && this.afford(g, UNITS.czarodziej.cost, reserve) && P.pop < P.popCap) g.command(me, { t: "train", bld: b.id, unit: "czarodziej" });
        } else if (b.kind === "stable") {
          const r2 = this.rng.next();
          const pick2 = uniq === "knight" && r2 < 0.45 && g.epochOk(me, UNITS.knight.epoch) && g.unitUnlocked(me, "knight") ? "knight" : r2 > 0.7 && g.unitUnlocked(me, "horsearcher") ? "horsearcher" : "horseman";
          if (this.afford(g, UNITS[pick2].cost, reserve) && P.pop < P.popCap) g.command(me, { t: "train", bld: b.id, unit: pick2 });
        } else if (b.kind === "townhall" && this.p.hero && t > 260 && g.epochOk(me, 1) && !g.heroOf(me) && !blds.some((x) => x.queue.some((q) => UNITS[q].hero))) {
          const cls = ["hwarrior", "hmage", "hhunter"][Math.floor(this.rng.next() * 3)];
          if (this.afford(g, UNITS[cls].cost, { food: 100 })) g.command(me, { t: "train", bld: b.id, unit: cls });
        }
      }
    }
    if (!army2.length) {
      this.s.target = -1;
      return;
    }
    if (P.mods.volley && t >= (P.volleyAt ?? 0)) {
      const engaged = army2.filter((u) => volleyable(u.type) && u.order.k === "attack");
      if (engaged.length >= 3) g.command(me, { t: "volley", ids: engaged.map((u) => u.id) });
    }
    const threat = this.threat(g, blds);
    if (threat) {
      const idleDefenders = army2.filter((u) => u.order.k !== "attack");
      if (idleDefenders.length) g.command(me, { t: "amove", ids: idleDefenders.map((u) => u.id), x: Math.floor(threat.x), y: Math.floor(threat.y) });
      return;
    }
    if (this.keeper) {
      const [rx2, ry2] = this.rally(g, home);
      const idleFar = army2.filter((u) => u.order.k === "idle" && Math.hypot(u.x - rx2, u.y - ry2) > 9);
      if (idleFar.length) g.command(me, { t: "move", ids: idleFar.map((u) => u.id), x: rx2, y: ry2 });
      return;
    }
    const waveSize = waveNow;
    const allIn = battle || t >= Math.max(this.p.allIn, g.peaceUntil + (calm ? 1200 : 300));
    if (this.s.target >= 0 && this.s.sea && this.seaLeg(g)) return;
    if (this.s.target >= 0) {
      const sent = new Set(this.s.sent ?? army2.map((u) => u.id));
      const wave = allIn ? army2 : army2.filter((u) => sent.has(u.id));
      if (g.defeated[this.s.target] || !allIn && wave.length < Math.max(3, Math.floor(waveSize * 0.3))) {
        this.s.target = -1;
        this.s.waves++;
        this.s.sent = void 0;
        this.s.attackAt = t + (this.diff === "latwy" ? 150 : calm ? 180 : 100);
        const [rx2, ry2] = this.rally(g, home);
        g.command(me, { t: "move", ids: wave.map((u) => u.id), x: rx2, y: ry2 });
        return;
      }
      const idle = wave.filter((u) => u.order.k === "idle");
      if (idle.length) {
        const c = this.centroid(idle);
        const tg = this.targetPoint(g, this.s.target, c);
        const mid = idle.reduce((b, u) => (u.x - c[0]) ** 2 + (u.y - c[1]) ** 2 < (b.x - c[0]) ** 2 + (b.y - c[1]) ** 2 ? u : b, idle[0]);
        if (tg && !g.landReach([Math.floor(mid.x), Math.floor(mid.y)], tg) && !this.s.sea) {
          (this.s.noReach ??= {})[this.s.target] = t + 240;
          this.s.target = -1;
          this.s.sent = void 0;
          this.s.attackAt = t + 30;
        } else if (tg) {
          const [x, y] = this.around(g, c, tg);
          g.command(me, { t: "amove", ids: idle.map((u) => u.id), x, y });
        } else this.s.target = -1;
      }
      return;
    }
    if (t >= this.s.attackAt && army2.length >= waveSize || allIn && army2.length >= (battle ? 1 : 4)) {
      const target = this.pickTarget(g, home);
      if (target < 0) return;
      this.s.target = target;
      const [hx, hy] = home;
      const go = allIn ? army2 : army2.slice().sort((a, b) => Math.hypot(a.x - hx, a.y - hy) - Math.hypot(b.x - hx, b.y - hy)).slice(-Math.ceil(waveSize * 1.25));
      const tg = this.targetPoint(g, target, this.centroid(go));
      this.s.sent = go.map((u) => u.id);
      if (tg) this.launch(g, go, tg);
      return;
    }
    const [rx, ry] = this.rally(g, home);
    const strays = army2.filter((u) => u.order.k === "idle" && Math.hypot(u.x - rx, u.y - ry) > 7 && !(this.s.raid ?? []).includes(u.id) && !(this.s.mis ?? []).includes(u.id));
    if (strays.length) g.command(me, { t: "move", ids: strays.map((u) => u.id), x: rx, y: ry });
  }
  /** Doktryna według składu wojska (0.55; wcześniej według numeru drużyny): jazda, strzelcy albo piechota; w Królestwie wojenna przy dużej armii, w Koronie obronna. */
  doctrine(g, group) {
    const army2 = g.units.filter((u) => u.team === this.team && u.hp > 0 && soldierLike(u.type));
    if (group === "dok2") {
      const cav = army2.filter((u) => UNITS[u.type].mounted).length, rng = army2.filter((u) => UNITS[u.type].ranged && !UNITS[u.type].mounted).length, inf = army2.length - cav - rng;
      return cav >= Math.max(inf, rng) && cav > 0 ? "d_rycerska" : rng > inf ? "d_strzelcy" : "d_piechota";
    }
    return g.war ? "d_obronna" : army2.length >= 20 ? "d_wojenna" : "d_gospodarna";
  }
  centroid(us) {
    return [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.y, 0) / us.length];
  }
  /** Miejsce zbiórki: kilka kafelków od zamku w stronę środka mapy. */
  rally(g, home) {
    const c = g.world.size / 2, dx = c - home[0], dy = c - home[1], d = Math.hypot(dx, dy) || 1;
    return [Math.floor(home[0] + dx / d * 8), Math.floor(home[1] + dy / d * 8)];
  }
  /** Najbliższy wróg w pobliżu naszych budynków (16 kafelków). */
  threat(g, blds) {
    let best = null, bd = 16;
    const peace = g.time < g.peaceUntil;
    for (const u of g.units) {
      if (peace && UNITS[u.type].gatherer) continue;
      if (u.hp <= 0 || !g.isEnemy(u.team, this.team) || UNITS[u.type].animal || UNITS[u.type].beast && u.life <= 0 && Math.hypot(u.x - u.hx, u.y - u.hy) < 6) continue;
      for (const b of blds) {
        const d = Math.hypot(u.x - b.x - b.size / 2, u.y - b.y - b.size / 2);
        if (d < bd) {
          bd = d;
          best = u;
        }
      }
    }
    return best ? { x: best.x, y: best.y } : null;
  }
  /** Cel ataku: najbliższy żywy rywal; ludzie mają pierwszeństwo, gdy są niewiele dalej. */
  pickTarget(g, home) {
    let best = -1, bd = Infinity;
    const wv = g.war?.rules ? g.war.view(g) : null, top = wv?.own[0];
    const lead = top && wv && top[1] >= wv.need * 0.8 ? top : null;
    for (let t = 0; t < g.players.length; t++) {
      if (t === this.team || g.defeated[t] || !g.contender(t) || !g.active[t] || g.friends(t, this.team)) continue;
      if ((this.s.noReach?.[t] ?? -1) > g.time) continue;
      const base = g.buildings.find((b) => b.team === t) ?? g.units.find((u) => u.team === t);
      if (!base) continue;
      let d = Math.hypot(base.x - home[0], base.y - home[1]);
      const raid = g.raidedBy[this.team];
      if (raid && raid[0] === t && g.time - raid[1] < 240) d *= 0.5;
      const others = [...g.bots, ...g.keepers.values()].filter((b) => b !== this && !g.defeated[b.team] && b.targetTeam === t).length;
      d *= 1 + 0.5 * others;
      d *= 0.85 + (this.team * 7919 + t * 104729) % 31 / 30 * 0.3;
      if (lead && lead[0] === t) d *= 0.3;
      if (d < bd) {
        bd = d;
        best = t;
      }
    }
    return best;
  }
  /** Punkt ataku na drużynę: najbliższy jej budynek (nie mur), a gdy ich brak, najbliższa jednostka. */
  /**
   * Wymarsz fali: piechota i strzelcy w szyku zwartym (strzelcy z tyłu), jazda wręcz osobno, łukiem na skrzydło,
   * żeby uderzyć z boku (łatwy komputer idzie zwykłą gromadą).
   */
  /**
   * Droga z ominięciem Nawii: jeśli prosta do celu przecina krainę nieumarłych, najpierw punkt obok niej
   * (po bliższej stronie), dopiero stamtąd na cel. Bez tego fale komputera ginęły w Nawii.
   */
  around(g, from, tg) {
    const N = g.world.gen.nawia;
    if (!N || !g.nawia?.alive) return tg;
    const gen2 = g.world.gen, L = Math.hypot(tg[0] - from[0], tg[1] - from[1]);
    let cross = false;
    for (let k = 1; k < 20 && !cross; k++) {
      const x = Math.floor(from[0] + (tg[0] - from[0]) * k / 20), y = Math.floor(from[1] + (tg[1] - from[1]) * k / 20);
      cross = gen2.inNawia(x, y);
    }
    if (!cross || L < 20) return tg;
    const mx = (from[0] + tg[0]) / 2, my = (from[1] + tg[1]) / 2;
    let px = -(tg[1] - from[1]) / L, py = (tg[0] - from[0]) / L;
    if ((mx - N.x) * px + (my - N.y) * py < 0) {
      px = -px;
      py = -py;
    }
    const ok = (x, y) => g.world.inBounds(x, y) && g.world.walkCost(x, y) > 0 && !gen2.inNawia(x, y, 4) && Math.hypot(x - from[0], y - from[1]) > 10;
    for (const extra of [14, 24, 36]) {
      const x = Math.round(N.x + px * (N.r + extra)), y = Math.round(N.y + py * (N.r + extra));
      if (ok(x, y)) return [x, y];
      const x2 = Math.round(N.x - px * (N.r + extra)), y2 = Math.round(N.y - py * (N.r + extra));
      if (ok(x2, y2)) return [x2, y2];
    }
    return tg;
  }
  /**
   * Desant: wojsko wsiada na kogi, kogi płyną pod cel i wysadzają. Zwraca true, póki desant trwa
   * (wtedy fala nie jest uznawana za rozbitą, choć jej ludzie są na pokładzie).
   */
  seaLeg(g) {
    const S = this.s.sea, me = this.team;
    const ships = S.ships.map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
    if (!ships.length) {
      this.s.sea = void 0;
      return false;
    }
    const aboard = ships.reduce((n, s) => n + (s.cargo?.length ?? 0), 0);
    if (S.phase === "load") {
      const ashore = S.ids.map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
      if (!ashore.length || g.time > S.until) {
        if (!aboard) {
          this.s.sea = void 0;
          return false;
        }
        for (const u of ashore) if (u.order.k === "board") g.command(me, { t: "stop", ids: [u.id] });
        g.command(me, { t: "unload", ids: ships.map((s) => s.id), x: S.tx, y: S.ty });
        if (!ships.some((s) => s.order.k === "unload")) {
          g.command(me, { t: "unload", ids: ships.map((s) => s.id), x: -1, y: -1 });
          if (this.s.target >= 0) (this.s.noReach ??= {})[this.s.target] = g.time + 300;
          this.s.sea = void 0;
          this.s.target = -1;
          return false;
        }
        S.phase = "sail";
        S.until = g.time + 400;
      }
      return true;
    }
    if (!aboard || g.time > S.until) {
      if (aboard) g.command(me, { t: "unload", ids: ships.map((s) => s.id), x: -1, y: -1 });
      this.s.sea = void 0;
      return false;
    }
    return true;
  }
  launch(g, go, target) {
    const me = this.team;
    const [mx, my] = this.centroid(go);
    const mid = go.reduce((b, u) => (u.x - mx) ** 2 + (u.y - my) ** 2 < (b.x - mx) ** 2 + (b.y - my) ** 2 ? u : b, go[0]);
    const from = [Math.floor(mid.x), Math.floor(mid.y)];
    if (!g.landReach(from, target)) {
      this.s.needSea = true;
      const ships = g.units.filter((u) => u.team === me && UNITS[u.type].capacity && u.hp > 0 && u.order.k === "idle" && !u.cargo?.length);
      if (!ships.length) {
        this.s.target = -1;
        this.s.attackAt = g.time + 60;
        return;
      }
      const cap = ships.reduce((s, sh) => s + g.capOf(sh), 0), riders2 = go.slice(0, cap);
      riders2.forEach((u, i) => g.command(me, { t: "board", ids: [u.id], ship: ships[i % ships.length].id }));
      this.s.sea = { ships: ships.map((s) => s.id), ids: riders2.map((u) => u.id), tx: target[0], ty: target[1], phase: "load", until: g.time + 70 };
      this.s.sent = riders2.map((u) => u.id);
      return;
    }
    const tg = this.around(g, this.centroid(go), target);
    if (this.diff === "latwy" || go.length < 4) {
      g.command(me, { t: "amove", ids: go.map((u) => u.id), x: tg[0], y: tg[1] });
      return;
    }
    const riders = go.filter((u) => UNITS[u.type].mounted && !UNITS[u.type].ranged);
    const foot = go.filter((u) => !riders.includes(u));
    if (foot.length) g.command(me, { t: "amove", ids: foot.map((u) => u.id), x: tg[0], y: tg[1], form: foot.length >= 3 ? "linia" : void 0 });
    if (!riders.length) return;
    const [cx, cy] = this.centroid(go);
    let dx = tg[0] - cx, dy = tg[1] - cy;
    const L = Math.hypot(dx, dy) || 1;
    dx /= L;
    dy /= L;
    const side = this.rng.next() < 0.5 ? 1 : -1, off = Math.min(16, L * 0.35);
    const fx = Math.round(tg[0] - dx * off * 0.5 - dy * off * side), fy = Math.round(tg[1] - dy * off * 0.5 + dx * off * side);
    const ok = g.world.inBounds(fx, fy) && g.world.walkCost(fx, fy) > 0;
    g.command(me, { t: "amove", ids: riders.map((u) => u.id), x: ok ? fx : tg[0], y: ok ? fy : tg[1], form: riders.length >= 3 ? "klin" : void 0 });
  }
  targetPoint(g, team, from) {
    let best = null, bd = Infinity;
    const korona2 = !!g.war?.rules;
    for (const b of g.buildings) {
      if (b.team !== team || BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate) continue;
      const d = Math.hypot(b.x - from[0], b.y - from[1]) * (korona2 && (b.kind === "warownia" || b.kind === "forteca") ? 0.6 : 1);
      if (d < bd) {
        bd = d;
        best = [b.x + Math.floor(b.size / 2), b.y + b.size];
      }
    }
    if (best) return best;
    for (const u of g.units) {
      if (u.team !== team || u.hp <= 0) continue;
      const d = Math.hypot(u.x - from[0], u.y - from[1]);
      if (d < bd) {
        bd = d;
        best = [Math.floor(u.x), Math.floor(u.y)];
      }
    }
    return best;
  }
  // ---------- bohater ----------
  heroSpells(g, h) {
    const spells = UNITS[h.type].hero;
    const foes = g.units.filter((u) => u.hp > 0 && g.isEnemy(u.team, this.team) && !UNITS[u.type].animal && Math.hypot(u.x - h.x, u.y - h.y) < 9);
    if (!foes.length) return;
    const near = foes.sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y));
    for (let i = 0; i < spells.length; i++) {
      const id = spells[i], sp = SPELLS[id];
      if (h.scd[i] > 0 || h.mana < sp.mana || h.order.k === "cast") continue;
      if (id === "leczenie") {
        const hurt = g.units.filter((u) => u.team === this.team && u.hp < u.maxHp * 0.6 && Math.hypot(u.x - h.x, u.y - h.y) < 7);
        if (hurt.length < 3) continue;
        const [cx2, cy2] = this.centroid(hurt);
        g.command(this.team, { t: "cast", id: h.id, spell: id, x: Math.floor(cx2), y: Math.floor(cy2) });
        return;
      }
      if (sp.target === "self") {
        const close = near.filter((u) => Math.hypot(u.x - h.x, u.y - h.y) < (sp.radius || 5)).length;
        if (close < (id === "wilki" ? 1 : 2)) continue;
        g.command(this.team, { t: "cast", id: h.id, spell: id });
        return;
      }
      if (sp.target === "unit") {
        g.command(this.team, { t: "cast", id: h.id, spell: id, unit: near[0].id });
        return;
      }
      const group = near.filter((u) => Math.hypot(u.x - near[0].x, u.y - near[0].y) < sp.radius + 1);
      if (group.length < 2) continue;
      const [cx, cy] = this.centroid(group);
      g.command(this.team, { t: "cast", id: h.id, spell: id, x: Math.floor(cx), y: Math.floor(cy) });
      return;
    }
  }
};

// src/sim/director.ts
var KEEPER_RITE = { wiosna: 1, lato: 1, jesien: 0, zima: 0 };
var FERN = "w nocnym lesie: 30% szcz\u0119\u015Bcie (artefakt, raz na gr\u0119; potem 300 z\u0142ota), 30% wilki pod osad\u0105, 40% nic";
var RITES = {
  wiosna: { dawni: "Jare Gody", chrzest: "Wielkanoc", opts: [
    { dawni: ["Topienie Marzanny", "zima odchodzi: przez ca\u0142\u0105 wiosn\u0119 zbieracie o 10% szybciej"], chrzest: ["\u015Awi\u0119cenie pokarm\xF3w", "przez ca\u0142\u0105 wiosn\u0119 zbieracie o 10% szybciej"], cost: { wood: 150 } },
    { dawni: ["Gaik i \u015Bmigus", "rado\u015B\u0107 ludu: czyny Wiary i przychylno\u015B\u0107 wszystkich lud\xF3w"], chrzest: ["Rezurekcja", "czyny Wiary i przychylno\u015B\u0107 wszystkich lud\xF3w"] }
  ] },
  lato: { dawni: "Noc Kupa\u0142y", chrzest: "Noc \u015Bwi\u0119toja\u0144ska", opts: [
    { dawni: ["Szuka\u0107 kwiatu paproci", FERN], chrzest: ["Szuka\u0107 kwiatu paproci", FERN] },
    { dawni: ["Puszczanie wiank\xF3w", "wojsko w dobrym duchu: przez ca\u0142e lato atak +6%"], chrzest: ["Puszczanie wiank\xF3w", "przez ca\u0142e lato atak +6%"], cost: { food: 100 } }
  ] },
  jesien: { dawni: "Dziady", chrzest: "Zaduszki", opts: [
    { dawni: ["Nakarmi\u0107 przodk\xF3w", "pochody Nawii omijaj\u0105 tw\xF3j r\xF3d do ko\u0144ca roku"], chrzest: ["Wypominki za zmar\u0142ych", "pochody Nawii omijaj\u0105 tw\xF3j r\xF3d do ko\u0144ca roku"], cost: { food: 200 } },
    { dawni: ["Wywo\u0142a\u0107 duchy", "ryzyko: po\u0142owa szans na sza\u0142 bojowy (atak +15% przez 3 minuty), po\u0142owa na upiory pod osad\u0105"], chrzest: ["Msza za poleg\u0142ych", "czyny Wiary i przychylno\u015B\u0107 klasztoru"], cost: { gold: 100 } }
  ] },
  zima: { dawni: "Szczodre Gody", chrzest: "Bo\u017Ce Narodzenie", opts: [
    { dawni: ["Kol\u0119dnicy", "chodz\u0105 od grodu do grodu: przychylno\u015B\u0107 wszystkich lud\xF3w"], chrzest: ["Kol\u0119dnicy", "przychylno\u015B\u0107 wszystkich lud\xF3w"] },
    { dawni: ["Wielka uczta", "punkt rozwoju \u015Bcie\u017Cki"], chrzest: ["Wigilijna uczta", "punkt rozwoju \u015Bcie\u017Cki"], cost: { food: 300 } }
  ] }
};
var RAIDERS = [
  { name: "Waregowie", units: [["swordsman", 0.55], ["crossbowman", 0.3], ["knight", 0.15]] },
  { name: "Pieczyngowie", units: [["horseman", 0.4], ["beduin", 0.25], ["swordsman", 0.35]] }
];
var HEROES = ["Bolko Szczerbiec", "Dobrogost z Kruszwicy", "Jaksa z Kopanicy", "Ratibor Jednooki", "Zaw\xF3j Rudy", "Wszebor Nied\u017Awied\u017A"];
var Director = class {
  constructor(team, seed, players) {
    this.team = team;
    this.rng = new Rng((seed ^ 1592594996) >>> 0);
    const r = RAIDERS[seed % RAIDERS.length];
    this.raidersName = r.name;
    this.raiderMix = r.units;
    this.s = {
      rng: this.rng.state,
      threat: Array(players).fill(0),
      raidAt: Array(players).fill(420),
      raids: [],
      eventAt: 300,
      last: [],
      decisions: [],
      fx: [],
      world: [],
      nextId: 1,
      heroes: 0,
      dragon: -1,
      dragonHit: -1
    };
  }
  s;
  rng;
  raidersName;
  raiderMix;
  save() {
    return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state }));
  }
  load(st) {
    this.s = st;
    this.rng.state = st.rng >>> 0;
  }
  active(kind, time) {
    return this.s.world.some((w) => w.kind === kind && w.until > time);
  }
  /** Karta gospodarza: pielgrzymi sojusznika czekają u świątyni. */
  askHost(g, host, from) {
    this.s.decisions.push({
      id: this.s.nextId++,
      team: host,
      kind: "pielgrzymi",
      from,
      until: g.time + 120,
      title: `Pielgrzymi: ${g.names[from]}`,
      text: `Pielgrzymi rodu ${g.names[from]} doszli do twojej \u015Bwi\u0105tyni i prosz\u0105 o modlitw\u0119. Przyj\u0119cie to dar dla obu rod\xF3w i przysi\u0119ga: przez 30 minut zerwanie sojuszu b\u0119dzie krzywoprzysi\u0119stwem.`,
      options: [{ label: "Przyj\u0105\u0107 pielgrzym\xF3w", info: "obu rodom +100 z\u0142ota i moc patrona 2 minuty wcze\u015Bniej; przysi\u0119ga sojuszu na 30 minut" }, { label: "Odprawi\u0107", info: "bez daru i bez przysi\u0119gi; pielgrzymi wracaj\u0105 z po\u0142ow\u0105 \u0142aski" }]
    });
  }
  /** Obrzęd Dziadów: czy Nawia oszczędza teraz ten ród. */
  spared(team, time) {
    return (this.s.spare?.[team] ?? -1) > time;
  }
  /** Początek pory roku: karta obrzędu dla każdego rodu, który ma świątynię i wiarę. */
  rites(g) {
    const n = Math.floor(g.time / SEASON_LEN);
    if (n === (this.s.rite ?? 0) || g.mode === "bitwa") return;
    this.s.rite = n;
    const sk = seasonAt(g.time).kind, R = RITES[sk];
    for (const team of g.contenders()) {
      const P = g.players[team], f = P?.faith;
      if (!f || g.defeated[team] || !g.buildings.some((b) => b.team === team && b.kind === "swiatynia" && b.done)) continue;
      this.s.decisions = this.s.decisions.filter((d) => !(d.team === team && d.kind === "obrzed"));
      const name = R[f];
      this.s.decisions.push({
        // karta ważna do końca pory roku
        id: this.s.nextId++,
        team,
        kind: "obrzed",
        sk,
        until: g.time + seasonAt(g.time).left - 1,
        title: `${name}`,
        text: `${name}: lud zbiera si\u0119 przy \u015Bwi\u0105tyni. Jak \u015Bwi\u0119tujecie w tym roku?`,
        options: [...R.opts.map((o) => ({ label: o[f][0], info: o[f][1], cost: o.cost })), { label: "Bez obrz\u0119d\xF3w", info: "praca nie czeka" }]
      });
    }
  }
  /** Skutek obrzędu. */
  rite(g, team, sk, option) {
    const t = g.time, left = seasonAt(t).left, home = g.homeOf(team);
    const fx = (name, s, atk, gather) => {
      this.s.fx.push({ team, name, until: t + s, atk, gather });
      g.applyMods(team);
    };
    const nations = (d, why, kind) => {
      if (g.nations) {
        for (const N of g.nations.list) if (!N.gone && (!kind || N.kind === kind)) g.nations.change(g, N, team, d, why, true);
      }
    };
    if (option === 2) return;
    if (sk === "wiosna") {
      if (option === 0) {
        fx("Wiosenne \u015Bwi\u0119to", left, void 0, 1.1);
        g.story(team, "Obrz\u0119d odprawiony: przez ca\u0142\u0105 wiosn\u0119 praca idzie ra\u017Aniej (+10% zbierania).", -1);
      } else {
        g.deed(team, "wiara", 4);
        nations(5, "wiosenne \u015Bwi\u0119to");
        g.story(team, "\u015Awi\u0119to wiosny: lud si\u0119 raduje, s\u0105siedzi patrz\u0105 \u017Cyczliwie.", -1);
      }
    } else if (sk === "lato") {
      if (option === 0) {
        const r = this.rng.next(), P = g.players[team];
        if (r < 0.3) {
          this.s.fern ??= [];
          const free = this.s.fern.includes(team) ? [] : ARTIFACT_LIST.filter((a) => !P.relics.includes(a));
          if (free.length) this.s.fern.push(team);
          if (free.length) {
            const a = free[Math.floor(this.rng.next() * free.length) % free.length];
            P.relics.push(a);
            g.applyMods(team);
            g.story(team, `Kwiat paproci zakwit\u0142! Szcz\u0119\u015Bcie sprzyja: artefakt ${ARTIFACTS[a].name}.`, -1, "story", home ?? void 0);
          } else {
            P.res.gold += 300;
            g.story(team, "Kwiat paproci zakwit\u0142: skarb w korzeniach (300 z\u0142ota).", -1);
          }
        } else if (r < 0.6 && home && g.beastTeam >= 0) {
          const p = g.spotNear(home[0] + 8, home[1] + 8, 0, 10);
          if (p) g.spawnUnits(g.beastTeam, p[0], p[1], [["wolf", 3]]);
          g.story(team, "Zamiast kwiatu paproci w nocnym lesie czeka\u0142y wilki! Id\u0105 pod osad\u0119.", -1, "alert", p ?? home);
        } else g.story(team, "Kwiatu paproci nie znaleziono; noc min\u0119\u0142a na ta\u0144cach.", -1);
      } else {
        fx("Kupalne wianki", left, 1.06);
        g.story(team, "Wianki pop\u0142yn\u0119\u0142y z nurtem: wojsko w dobrym duchu przez ca\u0142e lato (+6% ataku).", -1);
      }
    } else if (sk === "jesien") {
      if (option === 0) {
        this.s.spare ??= [];
        this.s.spare[team] = t + left + SEASON_LEN;
        g.story(team, "Przodkowie nakarmieni: pochody Nawii omin\u0105 tw\xF3j r\xF3d do ko\u0144ca roku.", -1);
      } else if (g.players[team].faith === "dawni") {
        if (this.rng.next() < 0.5) {
          fx("Sza\u0142 przodk\xF3w", 180, 1.15);
          g.story(team, "Duchy przodk\xF3w wst\u0105pi\u0142y w wojownik\xF3w: sza\u0142 bojowy (+15% ataku przez 3 minuty).", -1);
        } else {
          const p = home ? g.spotNear(home[0] + 6, home[1] + 6, 0, 8) : null;
          if (p && g.deadTeam >= 0) g.spawnUnits(g.deadTeam, p[0], p[1], [["skeleton", 4]]);
          g.story(team, "Wywo\u0142ane duchy nie by\u0142y przyjazne: upiory pod osad\u0105!", -1, "alert", p ?? void 0);
          nations(-10, "wywo\u0142ywanie duch\xF3w", "klasztor");
        }
      } else {
        g.deed(team, "wiara", 5);
        nations(10, "msza za poleg\u0142ych", "klasztor");
        g.story(team, "Msza za poleg\u0142ych: czyny Wiary i wdzi\u0119czno\u015B\u0107 klasztoru.", -1);
      }
    } else {
      if (option === 0) {
        nations(8, "kol\u0119dnicy");
        g.story(team, "Kol\u0119dnicy obeszli s\u0105siad\xF3w: wszystkie ludy patrz\u0105 na ciebie \u017Cyczliwiej.", -1);
      } else {
        g.players[team].dev.pts += 1;
        g.story(team, "Wielka uczta: rado\u015B\u0107 w grodzie, punkt rozwoju \u015Bcie\u017Cki.", -1);
      }
    }
  }
  /** Mnożniki z czasowych skutków (do przeliczenia modyfikatorów drużyny). */
  fxFor(team, time) {
    let atk = 1, gather = 1;
    for (const f of this.s.fx) if (f.team === team && f.until > time) {
      atk *= f.atk ?? 1;
      gather *= f.gather ?? 1;
    }
    return { atk, gather };
  }
  update(g) {
    if (g.steps % 30) return;
    const t = g.time;
    const before = this.s.fx.length;
    const expired2 = this.s.fx.filter((f) => f.until <= t);
    this.s.fx = this.s.fx.filter((f) => f.until > t);
    this.s.world = this.s.world.filter((w) => w.until > t);
    if (this.s.fx.length !== before) for (const team of new Set(expired2.map((f) => f.team))) g.applyMods(team);
    for (const d of this.s.decisions.slice()) {
      if (g.players[d.team]?.ai) {
        const i = d.options.findIndex((o) => !o.cost || g.canAfford(d.team, o.cost));
        this.decide(g, d.team, d.id, i < 0 ? d.options.length - 1 : i);
      } else if (g.keepers.get(d.team)?.keeper && (d.kind === "obrzed" || d.kind === "pielgrzymi")) {
        let i = d.kind === "pielgrzymi" ? 1 : d.sk ? KEEPER_RITE[d.sk] : d.options.length - 1;
        if (d.options[i]?.cost && !g.canAfford(d.team, d.options[i].cost)) i = d.options.length - 1;
        this.decide(g, d.team, d.id, i);
      } else if (t > d.until) this.decide(g, d.team, d.id, d.options.length - 1);
    }
    if (g.mode !== "najazd") this.updateRaids(g);
    this.updateDragon(g);
    this.rites(g);
    if (t >= this.s.eventAt) this.nextEvent(g);
  }
  // ---------- najazdy ----------
  /** Pokusa (bogactwo i rozwój) i siła (wojsko) drużyny. */
  measure(g, team) {
    const P = g.players[team];
    const res2 = RES_LIST.reduce((s, r) => s + P.res[r] * (r === "gold" ? 2 : r === "iron" ? 1.5 : 1), 0);
    const blds = g.buildings.filter((b) => b.team === team && b.done && !b.kind.startsWith("wall")).length;
    const army2 = g.units.filter((u) => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;
    const lure = res2 / 1e3 + blds * 0.06 + P.techs.length * 0.12 + P.relics.length * 0.35;
    const expect = 4 + g.time / 50;
    return { res: res2, blds, army: army2, lure, weak: Math.max(0, 1 - army2 / expect) };
  }
  updateRaids(g) {
    const t = g.time;
    const calm = g.pace !== "umiarkowane";
    for (let team = 0; team < g.players.length; team++) {
      if (g.pace === "brak" || t < g.peaceUntil) break;
      if (!g.contender(team) || g.defeated[team] || !g.active[team]) continue;
      const m = this.measure(g, team);
      this.s.threat[team] += (calm ? 0.12 : 0.3) * (1 + m.lure * 0.6 + m.weak * 0.8);
      if (t < this.s.raidAt[team] || this.s.threat[team] < 100 || this.s.raids.some((r) => r.team === team)) continue;
      this.launchRaid(g, team, m);
    }
    for (const r of this.s.raids.slice()) {
      const alive = r.ids.map((id) => g.unit(id)).filter((u) => !!u && u.hp > 0);
      if (!alive.length) {
        this.s.raids.splice(this.s.raids.indexOf(r), 1);
        const loot = r.size * (r.sea ? 60 : 15);
        if (g.players[r.team]) g.players[r.team].res.gold += loot;
        g.story(r.team, r.sea ? `Piraci zatopieni! Z wrak\xF3w wy\u0142owiono skrzynie: ${loot} z\u0142ota.` : `Najazd odparty! ${this.raidersName} uciekli, zostawiaj\u0105c \u0142upy: ${loot} z\u0142ota.`, -1, "story");
        continue;
      }
      if (!r.retreat && (alive.length < r.size * 0.35 || t > r.until)) {
        r.retreat = true;
        g.command(this.team, { t: "move", ids: alive.map((u) => u.id), x: r.from[0], y: r.from[1] });
        g.story(r.team, r.sea ? "Piraci odp\u0142ywaj\u0105 na pe\u0142ne morze!" : `${this.raidersName} wycofuj\u0105 si\u0119!`, -1, "story");
      }
      if (r.retreat) {
        for (const u of alive) if (Math.hypot(u.x - r.from[0], u.y - r.from[1]) < 4) g.vanish(u);
        if (alive.every((u) => u.order.k === "idle")) for (const u of alive) g.vanish(u);
      } else {
        const idle = alive.filter((u) => u.order.k === "idle");
        if (idle.length && r.sea) {
          const ships = g.units.filter((u) => u.team === r.team && UNITS[u.type].ship && u.hp > 0);
          const tgt = ships.sort((a, b) => Math.hypot(a.x - idle[0].x, a.y - idle[0].y) - Math.hypot(b.x - idle[0].x, b.y - idle[0].y))[0];
          const port = g.buildings.find((b) => b.team === r.team && b.kind === "przystan");
          if (tgt) g.command(this.team, { t: "attack", ids: idle.map((u) => u.id), unit: tgt.id });
          else if (port) g.command(this.team, { t: "attack", ids: idle.map((u) => u.id), bld: port.id });
          else r.retreat = true;
        } else if (idle.length) {
          const b = g.buildings.filter((x) => x.team === r.team).sort((a, b2) => Math.hypot(a.x - idle[0].x, a.y - idle[0].y) - Math.hypot(b2.x - idle[0].x, b2.y - idle[0].y))[0];
          if (b) g.command(this.team, { t: "amove", ids: idle.map((u) => u.id), x: b.x, y: b.y + b.size });
          else r.retreat = true;
        }
      }
    }
  }
  /**
   * Piraci: okręty z morza na przystań i łodzie drużyny, która ma flotę. Zamiast co trzeciego najazdu,
   * gdy drużyna ma przystań, a w pobliżu jest otwarte morze.
   */
  pirates(g, team) {
    const port = g.buildings.find((b) => b.team === team && b.kind === "przystan" && b.done);
    if (!port || this.rng.next() > 0.4) return false;
    const from = g.seaSpotNear(port.x + 1, port.y + 1, 28, 46);
    if (!from) return false;
    const done = this.s.count?.[team] ?? 0;
    const list = [["galera", Math.min(3, 1 + Math.floor(done / 2))]];
    if (done >= 4 && g.maxEpoch() >= 2) list.push(["okret", 1]);
    const units = g.spawnUnits(this.team, from[0], from[1], list);
    if (!units.length) return false;
    this.s.threat[team] = 0;
    this.s.count[team] = done + 1;
    this.s.raidAt[team] = g.time + (g.pace === "umiarkowane" ? 200 : 450) + this.rng.next() * 120;
    this.s.raids.push({ team, ids: units.map((u) => u.id), size: units.length, from, until: g.time + 220, retreat: false, sea: true });
    g.command(this.team, { t: "amove", ids: units.map((u) => u.id), x: port.x + 1, y: port.y + 1 });
    const home = g.homeOf(team) ?? [port.x, port.y];
    g.story(team, `Piraci! ${units.length === 1 ? "Okr\u0119t" : `${units.length} okr\u0119ty`} pod czarn\u0105 bander\u0105 p\u0142yn\u0105 ${compass(home[0] - from[0], home[1] - from[1])} na twoj\u0105 przysta\u0144 i \u0142odzie. Galery i strzelcy na brzegu mog\u0105 ich odp\u0119dzi\u0107.`, -1, "alert", from);
    return true;
  }
  launchRaid(g, team, m) {
    const home = g.homeOf(team);
    if (!home) return;
    this.s.count ??= Array(g.players.length).fill(0);
    if (this.pirates(g, team)) return;
    const from = g.spotNear(home[0], home[1], 30, 42);
    if (!from) {
      this.s.raidAt[team] = g.time + 30;
      return;
    }
    const calm = g.pace !== "umiarkowane";
    const since = Math.max(0, g.time - g.peaceUntil), done = (this.s.count ??= Array(g.players.length).fill(0))[team] ?? 0;
    const cap = Math.min(calm ? 16 : 26, (calm ? 4 : 6) + done * 3);
    const n = Math.max(3, Math.min(cap, Math.round((calm ? 0.45 : 0.65) * m.army + m.res / (calm ? 1500 : 900) + m.blds / (calm ? 10 : 6) + since / (calm ? 600 : 300))));
    const bot = g.players[team].bot, k = bot === "latwy" ? 0.5 : bot ? 0.75 : 1;
    const list = this.raiderMix.map(([u, f]) => [u, Math.max(0, Math.round(n * k * f / (UNITS[u].mounted ? 1.5 : 1)))]).filter(([, c]) => c > 0);
    const units = g.spawnUnits(this.team, from[0], from[1], list);
    if (!units.length) return;
    this.s.threat[team] = 0;
    this.s.count[team] = done + 1;
    this.s.raidAt[team] = g.time + (g.pace === "umiarkowane" ? 180 + this.rng.next() * 60 : 420 + this.rng.next() * 180);
    this.s.raids.push({ team, ids: units.map((u) => u.id), size: units.length, from, until: g.time + 240, retreat: false });
    const th = g.buildings.find((b) => b.team === team && b.kind === "townhall") ?? g.buildings.find((b) => b.team === team);
    if (th) g.command(this.team, { t: "amove", ids: units.map((u) => u.id), x: th.x, y: th.y + th.size });
    g.story(team, `Zwiadowcy donosz\u0105: ${units.length} ${this.raidersName === "Waregowie" ? "woj\xF3w Wareg\xF3w" : "je\u017Ad\u017Ac\xF3w Pieczyng\xF3w"} nadci\u0105ga ${compass(home[0] - from[0], home[1] - from[1])}! Skusi\u0142y ich bogactwa twojej osady.`, -1, "alert", from);
  }
  // ---------- wydarzenia ----------
  nextEvent(g) {
    const t = g.time;
    this.s.eventAt = t + 200 + this.rng.next() * 120;
    const humans = g.players.map((_, i) => i).filter((i) => g.contender(i) && !g.defeated[i] && g.active[i]);
    if (!humans.length) return;
    const pool = [["kometa", 1], ["zacmienie", 0.7], ["jarmark", 1], ["bohater", this.s.heroes < 3 ? 0.9 : 0], ["smok", t > Math.max(900, g.peaceUntil + 300) && g.pace !== "brak" && this.s.dragon < 0 ? 0.5 : 0]];
    const choices = pool.filter(([k, w]) => w > 0 && !this.s.last.slice(-2).includes(k));
    const sum = choices.reduce((s, [, w]) => s + w, 0);
    let r = this.rng.next() * sum, kind = choices[0][0];
    for (const [k, w] of choices) {
      if ((r -= w) <= 0) {
        kind = k;
        break;
      }
    }
    this.s.last.push(kind);
    if (this.s.last.length > 6) this.s.last.shift();
    const card = (team, title, text, options) => {
      this.s.decisions.push({ id: this.s.nextId++, team, kind, title, text, options, until: t + 75 });
      g.story(team, `${title}. ${text}`, -1, "story");
    };
    switch (kind) {
      case "kometa":
        this.s.world.push({ kind, until: t + 90 });
        for (const team of humans) card(team, "Kometa na niebie", "Nad krain\u0105 przelatuje gwiazda z ognistym warkoczem. Lud szepcze o znakach: jedni wr\xF3\u017C\u0105 kl\u0119sk\u0119, inni zwyci\u0119stwo.", [
          { label: "Z\u0142\xF3\u017C ofiar\u0119 bogom", info: "Natchnienie: atak +15% przez 3 minuty", cost: { food: 100, gold: 50 } },
          { label: "Ka\u017C wr\xF3\u017Cbicie odczyta\u0107 znak", info: "ods\u0142ania kryj\xF3wki artefakt\xF3w", cost: { gold: 60 } },
          { label: "Zlekcewa\u017C znak", info: "lud mo\u017Ce si\u0119 przestraszy\u0107 (zbieranie \u221215% przez 2 minuty)" }
        ]);
        break;
      case "zacmienie":
        this.s.world.push({ kind, until: t + 45 });
        for (const team of humans) card(team, "Za\u0107mienie s\u0142o\u0144ca", "W samo po\u0142udnie s\u0142o\u0144ce ga\u015Bnie, a ptaki milkn\u0105. Ch\u0142opi rzucaj\u0105 narz\u0119dzia i biegn\u0105 do dom\xF3w.", [
          { label: "Kap\u0142ani uspokoj\u0105 lud", info: "praca idzie dalej", cost: { gold: 60 } },
          { label: "Wykorzystaj ciemno\u015B\u0107", info: "wojsko +20% ataku przez minut\u0119, ale zbieranie \u221220% przez p\xF3\u0142torej minuty" },
          { label: "Przeczekaj", info: "zbieranie \u221220% przez p\xF3\u0142torej minuty" }
        ]);
        break;
      case "jarmark":
        this.s.world.push({ kind, until: t + 150 });
        g.story(-1, "Jarmark! Przez dwie i p\xF3\u0142 minuty targ handluje taniej (kupno \u221215%, sprzeda\u017C +15%), a przedmioty dla bohatera s\u0105 o 30% ta\u0144sze.", -1, "story");
        break;
      case "bohater": {
        const team = humans[Math.floor(this.rng.next() * humans.length)];
        const name = HEROES[(this.s.heroes + Math.floor(this.rng.next() * HEROES.length)) % HEROES.length];
        this.s.heroes++;
        card(team, `W\u0119drowny bohater: ${name}`, `Pod bram\u0105 zatrzymuje si\u0119 ${name}, wojownik znany z pie\u015Bni w\u0119drownych dziad\xF3w. Szuka pana godnego swojego miecza.`, [
          { label: "Przyjmij go na s\u0142u\u017Cb\u0119", info: "bohater na 3. poziomie (albo dw\xF3ch do\u015Bwiadczonych rycerzy, je\u015Bli masz ju\u017C bohatera)", cost: { gold: 200 } },
          { label: "Ugo\u015B\u0107 go i wys\u0142uchaj opowie\u015Bci", info: "ods\u0142ania kryj\xF3wki artefakt\xF3w; ludy niezale\u017Cne +5", cost: { food: 60 } },
          { label: "Odpraw go", info: "p\xF3jdzie dalej" }
        ]);
        break;
      }
      case "smok":
        this.spawnDragon(g);
        break;
    }
  }
  decide(g, team, id, option) {
    const d = this.s.decisions.find((x) => x.id === id && x.team === team);
    if (!d || !d.options[option]) return;
    const o = d.options[option];
    if (o.cost && !g.tryPay(team, o.cost)) return;
    this.s.decisions.splice(this.s.decisions.indexOf(d), 1);
    const t = g.time;
    const fx = (name, s, atk, gather) => {
      this.s.fx.push({ team, name, until: t + s, atk, gather });
      g.applyMods(team);
    };
    switch (d.kind) {
      case "obrzed":
        if (d.sk) this.rite(g, team, d.sk, option);
        break;
      case "pielgrzymi":
        if (d.from !== void 0) g.legends?.hostPilgrims(g, d.from, team, option === 0);
        break;
      case "kometa":
        if (option === 0) fx("Natchnienie", 180, 1.15);
        else if (option === 1) g.revealRelics(team);
        else if (this.rng.next() < 0.5) {
          fx("Niepok\xF3j", 120, void 0, 0.85);
          g.story(team, "Lud widzi w komecie z\u0142y znak; praca idzie opornie.", -1);
        }
        break;
      case "zacmienie":
        if (option === 1) {
          fx("Ciemno\u015B\u0107", 60, 1.2);
          fx("Strach", 90, void 0, 0.8);
        } else if (option === 2) fx("Strach", 90, void 0, 0.8);
        break;
      case "bohater": {
        const home = g.homeOf(team);
        if (option === 0 && home) {
          if (!g.heroOf(team)) {
            const cls = ["hwarrior", "hmage", "hhunter"][Math.floor(this.rng.next() * 3)];
            const [h] = g.spawnUnits(team, home[0], home[1], [[cls, 1]]);
            if (h) {
              h.xp = 7;
              g.levelHero(h);
              g.story(team, `${d.title.replace("W\u0119drowny bohater: ", "")} staje w twoich szeregach jako ${UNITS[cls].name} na ${h.lvl}. poziomie.`, -1, "story", home);
            }
          } else {
            for (const k of g.spawnUnits(team, home[0], home[1], [["knight", 2]])) {
              k.xp = 5;
              k.rank = 2;
              k.maxHp = g.maxHpOf(k);
              k.hp = k.maxHp;
            }
            g.story(team, "Bohater przyprowadza dw\xF3ch do\u015Bwiadczonych rycerzy.", -1, "story", home);
          }
        } else if (option === 1) {
          g.revealRelics(team);
          if (g.nations) {
            for (const N of g.nations.list) if (!N.gone) g.nations.change(g, N, team, 5, "ugo\u015Bci\u0142e\u015B w\u0119drownego bohatera", true);
          }
        }
        break;
      }
    }
  }
  // ---------- smok ----------
  spawnDragon(g) {
    const team = g.beastTeam >= 0 ? g.beastTeam : this.team;
    const S = g.world.size;
    const p = g.spotNear(S / 2, S / 2, 0, S * 0.3);
    if (!p) return;
    const [d] = g.spawnUnits(team, p[0], p[1], [["smok", 1]]);
    if (!d) return;
    d.hx = p[0];
    d.hy = p[1];
    this.s.dragon = d.id;
    this.s.dragonHit = -1;
    g.story(-1, "Legendarny smok wype\u0142z\u0142 z jaskini i kr\u0105\u017Cy nad krain\u0105! Pali osady najbogatszych. Kto go pokona, zdob\u0119dzie s\u0142aw\u0119, skarby i wdzi\u0119czno\u015B\u0107 wszystkich lud\xF3w.", -1, "alert", p);
  }
  updateDragon(g) {
    if (this.s.dragon < 0) return;
    const d = g.unit(this.s.dragon);
    if (!d) return;
    if (d.order.k !== "idle" || g.steps % (30 * 20) || g.wilds && !g.wilds.isResting(d.id)) return;
    let best = -1, bl = -1;
    for (let t = 0; t < g.players.length; t++) if (g.contender(t) && !g.defeated[t]) {
      const l = this.measure(g, t).lure;
      if (l > bl) {
        bl = l;
        best = t;
      }
    }
    const home = best >= 0 ? g.homeOf(best) : null;
    if (!home) return;
    if (g.wilds) {
      g.wilds.raid(g, d, best);
      return;
    }
    d.hx = home[0];
    d.hy = home[1];
    g.command(d.team, { t: "amove", ids: [d.id], x: home[0], y: home[1] });
    g.story(best, `Smok leci na twoj\u0105 osad\u0119 ${compass(home[0] - d.x, home[1] - d.y)}!`, -1, "alert", [Math.floor(d.x), Math.floor(d.y)]);
  }
  /** Ktoś zranił smoka. */
  hit(u, attacker) {
    if (u.id === this.s.dragon) this.s.dragonHit = attacker;
  }
  unitDied(g, u) {
    if (u.id !== this.s.dragon) return;
    this.s.dragon = -2;
    const by = this.s.dragonHit;
    g.loot.push({ id: g.newId(), kind: "pierscien", x: Math.floor(u.x), y: Math.floor(u.y) });
    if (by >= 0 && g.contender(by)) {
      g.players[by].res.gold += 500;
      if (g.nations) {
        for (const N of g.nations.list) if (!N.gone) g.nations.change(g, N, by, 15, "pokona\u0142e\u015B smoka", true);
      }
      g.story(-1, `${g.names[by]} pokona\u0142 legendarnego smoka! Pie\u015Bni o tym czynie ponios\u0105 si\u0119 po krainie (+500 z\u0142ota, ludy niezale\u017Cne +15; w legowisku zosta\u0142 Pier\u015Bcie\u0144 \u017Bycia).`, -1, "alert", [Math.floor(u.x), Math.floor(u.y)]);
    } else g.story(-1, "Smok pad\u0142. W miejscu jego upadku l\u015Bni Pier\u015Bcie\u0144 \u017Bycia.", -1, "story", [Math.floor(u.x), Math.floor(u.y)]);
  }
};
function directorView(g, team) {
  const D = g.director;
  if (!D) return { decisions: [], world: [], fx: [] };
  const t = g.time;
  return {
    decisions: D.s.decisions.filter((d) => d.team === team),
    world: D.s.world.filter((w) => w.until > t).map((w) => ({ kind: w.kind, left: Math.ceil((w.until - t) / 5) * 5 })),
    fx: D.s.fx.filter((f) => f.team === team && f.until > t).map((f) => ({ name: f.name, left: Math.ceil((f.until - t) / 5) * 5, atk: f.atk, gather: f.gather }))
  };
}

// src/sim/hpa.ts
var C = 16;
var CC = C * C;
var MAXP = 64;
var SKIP = 255;
var GATES = 65535;
var DIRS2 = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
var Coarse = class {
  /** pass: maska przejścia (domyślnie ląd z bramami wszystkich; NAVAL: woda dla statków). */
  constructor(w, pass = GATES) {
    this.w = w;
    this.pass = pass;
    this.n = Math.ceil(w.size / C);
    const prev = w.onPass;
    w.onPass = (x, y) => {
      prev?.(x, y);
      this.touch(x, y);
    };
  }
  n;
  blocks = /* @__PURE__ */ new Map();
  nbrs = /* @__PURE__ */ new Map();
  cache = /* @__PURE__ */ new Map();
  /**
   * Spójne składowe płatów: „czy da się dojść” w O(1) zamiast A* po całej mapie (nieosiągalny cel przeszukiwał
   * wszystko i trwał setki ms). Liczone w tle po kawałku (warm), po zmianach terenu liczone od nowa i podmieniane
   * w całości; do tego czasu odpowiadają poprzednie (najwyżej chwilę nieaktualne).
   */
  comp = null;
  next = null;
  stale = true;
  /** Kafelek zmienił przejezdność: przeliczyć jego blok i powiązania z sąsiadami (leniwie, przy następnej trasie). */
  touch(x, y) {
    const n = this.n, bx = Math.floor(x / C), by = Math.floor(y / C);
    const b = by * n + bx;
    if (!this.blocks.has(b)) return;
    this.blocks.delete(b);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = bx + dx, ny = by + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const nb = ny * n + nx;
      for (let p = 0; p < MAXP; p++) this.nbrs.delete(nb * MAXP + p);
    }
    this.cache.clear();
    this.forget(b);
    this.stale = true;
  }
  /** Numery płatów bloku mogły się zmienić: ich składowe zapominamy do następnego przeliczenia (pytania idą A* po płatach). */
  forget(b) {
    if (this.comp) this.comp.fill(0, b * MAXP, b * MAXP + MAXP);
  }
  /** Bloki o tych numerach (np. z wodą, która zamarzła) liczymy od nowa; reszta mapy zostaje. */
  resetBlocks(list) {
    const n = this.n;
    for (const b of list) {
      this.blocks.delete(b);
      this.forget(b);
      const bx = b % n, by = (b - bx) / n;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = bx + dx, ny = by + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const nb = ny * n + nx;
        for (let p = 0; p < MAXP; p++) this.nbrs.delete(nb * MAXP + p);
      }
    }
    this.cache.clear();
    this.stale = true;
  }
  /** Numer bloku kafelka. */
  blockOf(x, y) {
    return Math.floor(y / C) * this.n + Math.floor(x / C);
  }
  /**
   * Liczenie składowych w tle: najwyżej `budget` płatów na wywołanie. Gdy skończy, podmienia składowe.
   * Zwraca true, gdy jest coś do zrobienia.
   */
  warm(budget = 300) {
    if (!this.next) {
      if (!this.stale) return false;
      this.stale = false;
      this.next = { lab: new Int32Array(this.n * this.n * MAXP), q: [], b: 0, id: 0 };
    }
    const N = this.next, total = this.n * this.n;
    while (budget > 0) {
      if (N.q.length) {
        const v = N.q.pop();
        budget--;
        for (const u of this.neighbors(v)) if (!N.lab[u]) {
          N.lab[u] = N.id;
          N.q.push(u);
        }
        continue;
      }
      if (N.b >= total) {
        this.comp = N.lab;
        this.next = null;
        return false;
      }
      const B = this.block(N.b);
      budget -= 4;
      for (let p = 0; p < B.n; p++) {
        const v = N.b * MAXP + p;
        if (!N.lab[v]) {
          N.lab[v] = ++N.id;
          N.q.push(v);
          break;
        }
      }
      if (!N.q.length) N.b++;
    }
    return true;
  }
  /** Płaty bloku: zalewanie w obrębie 16×16 (te same zasady przejścia co ruch jednostek). */
  block(b) {
    let B = this.blocks.get(b);
    if (B) return B;
    const w = this.w, n = this.n, bx = b % n, by = (b - bx) / n, x0 = bx * C, y0 = by * C;
    const lab = new Uint8Array(CC);
    let count = 0;
    const q = new Int16Array(CC);
    for (let i = 0; i < CC; i++) {
      if (lab[i]) continue;
      const x = x0 + i % C, y = y0 + Math.floor(i / C);
      if (!w.inBounds(x, y) || w.walkCost(x, y, this.pass) <= 0) continue;
      const id = count < MAXP ? ++count : SKIP;
      let h = 0, t = 0;
      q[t++] = i;
      lab[i] = id;
      while (h < t) {
        const j = q[h++], lx = j % C, ly = (j - lx) / C;
        for (const [dx, dy] of DIRS2) {
          const nx = lx + dx, ny = ly + dy;
          if (nx < 0 || ny < 0 || nx >= C || ny >= C) continue;
          const k = ny * C + nx;
          if (lab[k] || !w.canStep(x0 + lx, y0 + ly, x0 + nx, y0 + ny, this.pass)) continue;
          if (dx && dy && (w.walkCost(x0 + lx + dx, y0 + ly, this.pass) <= 0 || w.walkCost(x0 + lx, y0 + ly + dy, this.pass) <= 0)) continue;
          lab[k] = id;
          q[t++] = k;
        }
      }
    }
    B = { lab, n: count };
    this.blocks.set(b, B);
    return B;
  }
  /** Płat kafelka (x, y): węzeł = blok × 64 + płat − 1; −1, gdy kafelek nieprzejezdny. */
  node(x, y) {
    const n = this.n, b = Math.floor(y / C) * n + Math.floor(x / C);
    const p = this.block(b).lab[y % C * C + x % C];
    return p && p !== SKIP ? b * MAXP + p - 1 : -1;
  }
  /** Węzeł najbliższego przejezdnego kafelka (cel bywa na przeszkodzie). */
  nodeNear(x, y, r = 4) {
    for (let d = 0; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d || !this.w.inBounds(x + dx, y + dy)) continue;
      const v = this.node(x + dx, y + dy);
      if (v >= 0) return v;
    }
    return -1;
  }
  /** Sąsiedzi płatu: płaty sąsiednich bloków, do których da się przejść przez wspólną krawędź. */
  neighbors(v) {
    let out = this.nbrs.get(v);
    if (out) return out;
    const w = this.w, n = this.n, b = Math.floor(v / MAXP), p = v % MAXP + 1, bx = b % n, by = (b - bx) / n, x0 = bx * C, y0 = by * C;
    const B = this.block(b), set = /* @__PURE__ */ new Set();
    for (const [dx, dy] of DIRS2) {
      const nbx = bx + dx, nby = by + dy;
      if (nbx < 0 || nby < 0 || nbx >= n || nby >= n) continue;
      for (let k = 0; k < C; k++) {
        let lx, ly;
        if (dx && dy) {
          if (k) break;
          lx = dx > 0 ? C - 1 : 0;
          ly = dy > 0 ? C - 1 : 0;
        } else if (dx) {
          lx = dx > 0 ? C - 1 : 0;
          ly = k;
        } else {
          lx = k;
          ly = dy > 0 ? C - 1 : 0;
        }
        if (B.lab[ly * C + lx] !== p) continue;
        const ax = x0 + lx, ay = y0 + ly;
        const steps = dx && dy ? [[dx, dy]] : dx ? [[dx, -1], [dx, 0], [dx, 1]] : [[-1, dy], [0, dy], [1, dy]];
        for (const [ex, ey] of steps) {
          const cx = ax + ex, cy = ay + ey;
          if (Math.floor(cx / C) !== nbx || Math.floor(cy / C) !== nby || !w.inBounds(cx, cy)) continue;
          if (!w.canStep(ax, ay, cx, cy, this.pass)) continue;
          if (ex && ey && (w.walkCost(ax + ex, ay, this.pass) <= 0 || w.walkCost(ax, ay + ey, this.pass) <= 0)) continue;
          const u = this.node(cx, cy);
          if (u >= 0) set.add(u);
        }
      }
    }
    out = [...set];
    this.nbrs.set(v, out);
    return out;
  }
  /** Płaty od startu do celu (A*); pusta tablica: nie ma przejścia. */
  route(sx, sy, tx, ty) {
    const s = this.nodeNear(sx, sy), t = this.nodeNear(tx, ty);
    if (s < 0 || t < 0) return [];
    if (s === t) return [t];
    const key = s * 1e7 + t;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const n = this.n;
    const bxy = (v) => {
      const b = Math.floor(v / MAXP);
      return [b % n, Math.floor(b / n)];
    };
    const [gx, gy] = bxy(t);
    const h = (v) => {
      const [x, y] = bxy(v), ax = Math.abs(x - gx), ay = Math.abs(y - gy);
      return Math.max(ax, ay) + 0.414 * Math.min(ax, ay);
    };
    const g = /* @__PURE__ */ new Map(), from = /* @__PURE__ */ new Map(), closed = /* @__PURE__ */ new Set();
    const heap = [], f = [];
    const push = (i, v) => {
      heap.push(i);
      f.push(v);
      let k = heap.length - 1;
      while (k > 0) {
        const p = k - 1 >> 1;
        if (f[p] <= f[k]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        [f[p], f[k]] = [f[k], f[p]];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const li = heap.pop(), lf = f.pop();
      if (heap.length) {
        heap[0] = li;
        f[0] = lf;
        let k = 0;
        for (; ; ) {
          const a = 2 * k + 1, b = a + 1;
          let m = k;
          if (a < heap.length && f[a] < f[m]) m = a;
          if (b < heap.length && f[b] < f[m]) m = b;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          [f[m], f[k]] = [f[k], f[m]];
          k = m;
        }
      }
      return top;
    };
    g.set(s, 0);
    push(s, h(s));
    let found = false, expanded = 0;
    while (heap.length && expanded < 6e4) {
      const v = pop();
      if (closed.has(v)) continue;
      closed.add(v);
      expanded++;
      if (v === t) {
        found = true;
        break;
      }
      const [vx, vy] = bxy(v), gv = g.get(v);
      for (const u of this.neighbors(v)) {
        if (closed.has(u)) continue;
        const [ux, uy] = bxy(u);
        const ng = gv + (ux !== vx && uy !== vy ? 1.414 : 1);
        if (ng < (g.get(u) ?? Infinity)) {
          g.set(u, ng);
          from.set(u, v);
          push(u, ng + h(u));
        }
      }
    }
    const out = [];
    if (found) for (let v = t; v !== void 0; v = from.get(v)) out.unshift(v);
    if (this.cache.size > 400) this.cache.clear();
    this.cache.set(key, out);
    return out;
  }
  /**
   * Punkt pośredni dla marszu z (sx, sy) do (tx, ty): kafelek płatu leżącego na trasie około `ahead` kafelków
   * przed idącym. null: cel blisko albo trasy po płatach nie ma (wtedy zwykłe A*).
   */
  waypoint(sx, sy, tx, ty, ahead = 90) {
    const r = this.route(sx, sy, tx, ty);
    if (r.length < 3) return null;
    const steps = Math.max(2, Math.round(ahead / C));
    if (r.length <= steps + 1) return null;
    const pick2 = r[steps], n = this.n;
    const b = Math.floor(pick2 / MAXP), p = pick2 % MAXP + 1, B = this.block(b), x0 = b % n * C, y0 = Math.floor(b / n) * C;
    let best = -1, bd = Infinity;
    for (let i = 0; i < CC; i++) if (B.lab[i] === p) {
      const d = (i % C - C / 2) ** 2 + (Math.floor(i / C) - C / 2) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best < 0 ? null : [x0 + best % C, y0 + Math.floor(best / C)];
  }
  /** Czy z (sx, sy) da się dojść do (tx, ty): false pewne (inny ląd), null gdy nie wiadomo (start/cel w skałach). */
  reach(sx, sy, tx, ty) {
    const s = this.nodeNear(sx, sy, 2), t = this.nodeNear(tx, ty, 2);
    if (s < 0 || t < 0) return null;
    if (s === t) return true;
    const c = this.comp, a = c?.[s], b = c?.[t];
    if (!a || !b) return this.route(sx, sy, tx, ty).length > 0;
    return a === b;
  }
  /** Teren zmienił się wszędzie naraz (lód zimą): wszystko liczymy od nowa, leniwie. */
  reset() {
    this.blocks.clear();
    this.nbrs.clear();
    this.cache.clear();
    this.comp = null;
    this.next = null;
    this.stale = true;
  }
  /** Dokładna ścieżka utknęła: płaty są wierne, więc to zwykle chwilowa przeszkoda (budynek, mur); czyścimy pamięć tras. */
  blocked(..._a) {
    this.cache.clear();
  }
};

// src/sim/undead.ts
var RAID_FROM = 900;
var CAP = 110;
var CURSE = 1;
var Nawia = class {
  s;
  rng;
  constructor(seed, team) {
    this.rng = new Rng((seed ^ 1851881321) >>> 0);
    this.s = { rng: 0, team, necro: -1, lich: -1, crypts: [], raidNext: RAID_FROM, raids: 0, rising: [], cleansed: -1, hitBy: {}, warned: [] };
  }
  save() {
    return JSON.parse(JSON.stringify({ ...this.s, rng: this.rng.state }));
  }
  load(st) {
    this.s = st;
    this.rng.state = st.rng >>> 0;
  }
  r() {
    return this.rng.next();
  }
  get team() {
    return this.s.team;
  }
  /** Póki stoi nekropolia, Nawia żyje. */
  get alive() {
    return this.s.necro >= 0;
  }
  /** Kto zburzył nekropolię (−1: nikt jeszcze). */
  get cleansedBy() {
    return this.s.cleansed;
  }
  // ---------- rozmieszczenie ----------
  setup(g) {
    const A = g.world.gen.nawia, T2 = this.s.team;
    if (!A) return;
    const c = g.nawiaSpot(A.x, A.y, Math.round(A.r * 0.6), 3) ?? g.nawiaSpot(A.x, A.y, A.r, 2);
    if (!c) return;
    g.clearAround(c[0], c[1], 4);
    const necro = g.addBuilding("nekropolia", T2, c[0] - 2, c[1] - 2, true);
    this.s.necro = necro.id;
    const lich = g.spawnUnits(T2, c[0] + 2, c[1] + 3, [["licz", 1]])[0];
    this.s.lich = lich.id;
    for (const u of [lich, ...g.spawnUnits(T2, c[0] - 1, c[1] + 3, [["skwarrior", 2], ["skmage", 1]])]) {
      u.hx = c[0];
      u.hy = c[1] + 3;
    }
    const n = g.world.size <= 128 ? 2 : g.world.size <= 256 ? 3 : 4, a0 = this.r() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * Math.PI * 2, d = Math.max(7, A.r * 0.55);
      const px = Math.round(c[0] + Math.cos(a) * d), py = Math.round(c[1] + Math.sin(a) * d);
      const p = g.nawiaSpot(px, py, 6, 2) ?? g.nawiaSpot(px, py, 8, 1);
      if (!p || Math.hypot(p[0] - c[0], p[1] - c[1]) < 6 || this.s.crypts.some((k) => Math.hypot(k.x - p[0], k.y - p[1]) < 6)) continue;
      g.clearAround(p[0], p[1], 2);
      const b = g.addBuilding("krypta", T2, p[0] - 1, p[1] - 1, true);
      const guards = g.spawnUnits(T2, p[0] + 1, p[1] + 2, [["skeleton", 3], ["skrogue", 1]]);
      for (const u of guards) {
        u.hx = p[0];
        u.hy = p[1] + 2;
      }
      this.s.crypts.push({ id: b.id, x: p[0], y: p[1], members: guards.map((u) => u.id), next: 0 });
    }
    const w = g.world, R = Math.round(A.r * 1.1), cand = [];
    for (let y = A.y - R; y <= A.y + R; y += 2) for (let x = A.x - R; x <= A.x + R; x += 2) {
      if (!w.inBounds(x, y) || w.terrain(x, y) !== T.ROT) continue;
      let n2 = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (w.inBounds(x + dx, y + dy) && w.terrain(x + dx, y + dy) === T.ROT) n2++;
      if (n2 >= 12) cand.push([x, y, n2 + this.r()]);
    }
    cand.sort((a, b) => b[2] - a[2]);
    const want = w.size <= 128 ? 2 : w.size <= 256 ? 3 : w.size <= 512 ? 5 : 8;
    this.s.pools = [];
    for (const [x, y] of cand) {
      if (this.s.pools.length >= want) break;
      if (Math.hypot(x - c[0], y - c[1]) < 8 || this.s.pools.some((p) => Math.hypot(p.x - x, p.y - y) < 12)) continue;
      const snakes = g.spawnUnits(T2, x, y, [["waz", 2 + (this.r() < 0.5 ? 1 : 0)]]);
      for (const u of snakes) {
        u.hx = x;
        u.hy = y;
        u.dir = Math.floor(this.r() * 8);
      }
      this.s.pools.push({ id: g.newId(), x, y, members: snakes.map((u) => u.id), next: 0 });
    }
    this.s.raidNext = Math.max(RAID_FROM, g.peaceUntil + 120);
  }
  // ---------- co sekundę ----------
  update(g) {
    const T2 = this.s.team, t = g.time;
    if (this.s.necro >= 0 && !g.building(this.s.necro)) this.cleanse(g);
    this.rot(g);
    const undead = g.units.filter((u) => u.team === T2);
    if (this.s.rising.length) {
      const now = this.s.rising.filter((r) => r.t <= t);
      this.s.rising = this.s.rising.filter((r) => r.t > t);
      for (const r of now) {
        if (!this.alive || undead.length >= CAP) break;
        const [u] = g.spawnUnits(T2, Math.floor(r.x), Math.floor(r.y), [[r.big ? "skwarrior" : "skeleton", 1]]);
        if (u) {
          u.hx = Math.floor(r.x);
          u.hy = Math.floor(r.y);
          undead.push(u);
          g.raise(u.x, u.y);
        }
      }
    }
    if (!this.alive) return;
    const lich = this.s.lich >= 0 ? g.unit(this.s.lich) : void 0;
    if (lich && lich.hp > 0 && lich.hp < lich.maxHp && lich.order.k === "idle") lich.hp = Math.min(lich.maxHp, lich.hp + 6);
    for (const k of this.s.crypts) {
      if (!g.building(k.id)) continue;
      k.members = k.members.filter((id) => !!g.unit(id));
      const want = 3 + Math.min(3, Math.floor(this.s.raids / 2));
      if (k.members.length < want && t >= k.next && undead.length < CAP) {
        k.next = t + 90;
        const type = this.s.raids >= 3 && this.r() < 0.35 ? "skwarrior" : this.r() < 0.25 ? "skrogue" : "skeleton";
        const [u] = g.spawnUnits(T2, k.x + 1, k.y + 2, [[type, 1]]);
        if (u) {
          u.hx = k.x;
          u.hy = k.y + 2;
          k.members.push(u.id);
        }
      }
    }
    for (const p of this.s.pools ?? []) {
      p.members = p.members.filter((id) => !!g.unit(id));
      if (p.members.length < 3 && t >= p.next && undead.length < CAP) {
        p.next = t + 120;
        const [u] = g.spawnUnits(T2, p.x, p.y, [["waz", 1]]);
        if (u) {
          u.hx = p.x;
          u.hy = p.y;
          p.members.push(u.id);
        }
      }
    }
    for (const u of undead) {
      if (u.order.k !== "idle" || u.raid) continue;
      if (Math.hypot(u.x - u.hx - 0.5, u.y - u.hy - 0.5) > 10) g.command(T2, { t: "move", ids: [u.id], x: u.hx, y: u.hy });
    }
    this.curse(g);
    this.raid(g, undead.length);
  }
  /** Pola zgnilizny: żywych trują i spowalniają (słabiej po oczyszczeniu Nawii), nieumarłych i węże leczą. */
  rot(g) {
    const w = g.world, dmg = this.alive ? 3 : 1;
    for (const u of g.units) {
      if (u.hp <= 0) continue;
      const d = UNITS[u.type];
      if (d.flier || w.terrain(Math.floor(u.x), Math.floor(u.y)) !== T.ROT) continue;
      if (u.team === this.s.team) {
        if (u.hp > 0) u.hp = Math.min(u.maxHp, u.hp + (u.type === "waz" ? 6 : 2));
        continue;
      }
      if (d.boss || d.siegeOnly) continue;
      u.hp -= dmg;
      u.bSlow = Math.max(u.bSlow, 1.2);
      if (u.hp <= 0) u.by = this.s.team;
      if (!this.s.warned.includes(-1 - u.team) && g.contender(u.team)) {
        this.s.warned.push(-1 - u.team);
        g.msg(u.team, "Pole zgnilizny: grz\u0105ska ma\u017A truje i spowalnia \u017Cywych, a umar\u0142ych i w\u0119\u017Ce b\u0142otne leczy. Omijaj j\u0105.", "warn", [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }
  /** Klątwa Nawii: żywi tracą zdrowie (kapłan w pobliżu chroni); nocą nieumarli mocniejsi (atkOf). */
  curse(g) {
    const gen2 = g.world.gen;
    for (const u of g.units) {
      if (u.team === this.s.team || u.hp <= 0) continue;
      const d = UNITS[u.type];
      if (d.animal || d.flier || d.horde || d.boss) continue;
      if (!gen2.inNawia(Math.floor(u.x), Math.floor(u.y))) continue;
      if (g.unitsNear(u.x, u.y, 6).some((v) => v.team === u.team && v.type === "kaplan" && v.hp > 0)) continue;
      u.hp -= CURSE;
      if (u.hp <= 0) u.by = this.s.team;
      if (!this.s.warned.includes(u.team) && g.contender(u.team)) {
        this.s.warned.push(u.team);
        g.msg(u.team, "Wkraczasz do Nawii, krainy nieumar\u0142ych. Kl\u0105twa wysysa \u017Cycie z \u017Cywych (kap\u0142an w pobli\u017Cu chroni), polegli wstaj\u0105 jako szkielety, a noc\u0105 umarli s\u0105 silniejsi. Zburz nekropoli\u0119, by oczy\u015Bci\u0107 krain\u0119.", "alert", [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }
  /** Pochód umarłych na najbliższą osadę gracza (od kwadransa gry, co 5–7 minut, coraz liczniejszy). */
  raid(g, count) {
    if (g.pace === "brak" || g.time < this.s.raidNext) return;
    const nec = g.building(this.s.necro);
    if (!nec) return;
    this.s.raidNext = g.time + Math.max(300, 430 - this.s.raids * 20) * (g.pace === "umiarkowane" ? 0.75 : 1);
    const cx = nec.x + 2, cy = nec.y + 2;
    let target = -1, home = null, bd = Infinity;
    for (const t of g.contenders()) {
      if (g.defeated[t]) continue;
      const h = g.homeOf(t);
      if (!h || !g.reachableFrom([cx, cy + 3], h)) continue;
      const d = Math.hypot(h[0] - cx, h[1] - cy);
      if (d < bd) {
        bd = d;
        target = t;
        home = h;
      }
    }
    if (target < 0 || !home || count >= CAP) return;
    if (g.director?.spared(target, g.time)) {
      this.s.raids++;
      g.msg(target, "Poch\xF3d umar\u0142ych wyszed\u0142 z Nawii, ale nakarmieni przodkowie zawr\xF3cili go na granicy.", "info", [cx, cy]);
      return;
    }
    this.s.raids++;
    const n = Math.min(16, 4 + this.s.raids * 2);
    const list = [["skeleton", Math.ceil(n * 0.45)], ["skwarrior", Math.floor(n * 0.3)], ["skrogue", Math.floor(n * 0.2)], ["skmage", this.s.raids >= 2 ? 1 : 0]];
    if (this.s.raids % 4 === 0) list.push(["skgiant", 1]);
    const us = g.spawnUnits(this.s.team, cx, cy + 3, list.filter(([, k]) => k > 0));
    for (const u of us) u.raid = true;
    g.command(this.s.team, { t: "amove", ids: us.map((u) => u.id), x: home[0], y: home[1], form: "kolumna" });
    g.msg(target, `Z Nawii wyruszy\u0142 poch\xF3d umar\u0142ych (${us.length}) i idzie na twoj\u0105 osad\u0119!`, "alert", [cx, cy]);
    for (const t of g.contenders()) if (t !== target) g.msg(t, `Z Nawii wyruszy\u0142 poch\xF3d umar\u0142ych: idzie na ziemie ${g.names[target]}.`, "info", [cx, cy]);
  }
  // ---------- zdarzenia ----------
  /** Żywy poległ w Nawii: wstanie po kilku sekundach jako szkielet (dopóki stoi nekropolia). */
  unitDied(g, u) {
    if (u.id === this.s.lich) {
      this.s.lich = -1;
      const by = u.by ?? -1;
      for (let i = 0; i < 2; i++) g.dropItem(ITEM_LIST[Math.floor(this.r() * ITEM_LIST.length)], Math.floor(u.x) + i, Math.floor(u.y));
      g.msg(-1, `Licz, w\u0142adca Nawii, rozsypa\u0142 si\u0119 w proch${by >= 0 && g.names[by] ? ` (${g.names[by]})` : ""}. Zostawi\u0142 przedmioty.`, "story", [Math.floor(u.x), Math.floor(u.y)]);
      if (by >= 0 && g.contender(by)) g.deed(by, "wojna", 3);
      return;
    }
    if (!this.alive || u.team === this.s.team || u.raid) return;
    const d = UNITS[u.type];
    if (d.animal || d.flier || d.horde || d.boss) return;
    if (!g.world.gen.inNawia(Math.floor(u.x), Math.floor(u.y))) return;
    this.s.rising.push({ x: u.x, y: u.y, t: g.time + 6, big: !!d.mounted || d.hp >= 150 });
  }
  hit(b, team) {
    if (b.team === this.s.team) this.s.hitBy[b.id] = team;
  }
  buildingDestroyed(g, b) {
    if (b.team !== this.s.team) return;
    const by = this.s.hitBy[b.id] ?? -1;
    if (b.kind === "krypta") {
      if (by >= 0 && g.contender(by)) {
        g.players[by].res.gold += 150;
        g.players[by].res.iron += 60;
        g.msg(by, "Krypta zburzona: w grobowcu by\u0142o 150 z\u0142ota i 60 \u017Celaza.", "info", [b.x, b.y]);
      }
      this.s.crypts = this.s.crypts.filter((k) => k.id !== b.id);
    } else if (b.kind === "nekropolia") this.cleanse(g, by, b);
  }
  /** Nekropolia padła: umarli przestają wstawać, pochody ustają, kto ją zburzył, dostaje skarb. */
  cleanse(g, by = this.s.hitBy[this.s.necro] ?? -1, b) {
    if (this.s.necro < 0) return;
    this.s.necro = -1;
    this.s.rising = [];
    this.s.cleansed = by >= 0 ? by : g.players.length;
    const at = b ? [b.x + 2, b.y + 2] : [g.world.gen.nawia?.x ?? 0, g.world.gen.nawia?.y ?? 0];
    if (by >= 0 && g.contender(by)) {
      const P = g.players[by];
      P.res.gold += 600;
      P.res.iron += 200;
      P.res.stone += 200;
      g.deed(by, "wojna", 6);
      g.deed(by, "wiara", 4);
      const kind = ARTIFACT_LIST[Math.floor(this.r() * ARTIFACT_LIST.length)];
      g.placeRelic(kind, at[0], at[1] + 3);
      g.msg(by, "Nekropolia run\u0119\u0142a! Skarbiec umar\u0142ych: 600 z\u0142ota, 200 \u017Celaza i 200 kamienia, a w gruzach le\u017Cy artefakt.", "story", at);
    }
    g.msg(-1, `Nawia oczyszczona${by >= 0 && g.names[by] ? ` przez: ${g.names[by]}` : ""}. Umarli ju\u017C nie wstaj\u0105, a pochody szkielet\xF3w usta\u0142y.`, "story", at);
    for (const u of g.units) if (u.team === this.s.team) u.hp = Math.max(1, u.hp * 0.5);
  }
  view(g) {
    const A = g.world.gen.nawia;
    if (!A) return null;
    const nec = this.s.necro >= 0 ? g.building(this.s.necro) : void 0;
    return {
      x: nec ? nec.x + 2 : A.x,
      y: nec ? nec.y + 2 : A.y,
      necro: !!nec,
      crypts: this.s.crypts.length,
      cleansed: this.s.cleansed >= 0 ? g.names[this.s.cleansed] ?? "nikt" : null,
      raidIn: nec && g.pace !== "brak" ? Math.max(0, Math.round(this.s.raidNext - g.time)) : null
    };
  }
};
var nightMul = (time) => daylight(time) < 0.4 ? 1.25 : 1;

// src/sim/steward.ts
var newSteward = () => ({ on: false, want: { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 }, rest: "food" });
function targets(st, c) {
  const pool = RES_LIST.reduce((s, r) => s + c[r], 0) + c.idle;
  const sum = RES_LIST.reduce((s, r) => s + st.want[r], 0);
  const t = { ...st.want };
  if (st.rest) t[st.rest] += Math.max(0, pool - sum);
  return t;
}
function jobOf(u) {
  const o = u.order;
  if (o.k === "gather") return o.res;
  if (o.k === "build") return "build";
  if (o.k === "idle") return "idle";
  return "other";
}
function jobCounts(g, team) {
  const c = { food: 0, wood: 0, gold: 0, stone: 0, iron: 0, build: 0, idle: 0, other: 0 };
  for (const u of g.units) if (u.team === team && u.hp > 0 && UNITS[u.type].gatherer) c[jobOf(u)]++;
  return c;
}
function peasants(g, team) {
  return g.units.filter((u) => u.team === team && u.hp > 0 && UNITS[u.type].gatherer);
}
var FARM_WORKERS = 2;
function workFor(g, team, u, res2, busyFarms) {
  if (res2 === "food") {
    const farms = g.buildings.filter((b) => b.team === team && b.kind === "farm" && b.done && (busyFarms.get(b.id) ?? 0) < FARM_WORKERS).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y));
    if (farms[0]) return { x: farms[0].x + 1, y: farms[0].y + 1, farm: farms[0] };
    const an = g.units.filter((a) => a.team === team && a.hp > 0 && UNITS[a.type].animal && a.age >= UNITS[a.type].animal.grow && a.stock > 0).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
    if (an && Math.hypot(an.x - u.x, an.y - u.y) < 40) return { x: Math.floor(an.x), y: Math.floor(an.y), animal: an };
  }
  const drop = g.buildings.filter((b) => b.team === team && b.done && (b.kind === "townhall" || b.kind === "storehouse")).sort((a, b) => Math.hypot(a.x - u.x, a.y - u.y) - Math.hypot(b.x - u.x, b.y - u.y))[0];
  const from = drop ? [[drop.x + 1, drop.y + 1], [Math.floor(u.x), Math.floor(u.y)]] : [[Math.floor(u.x), Math.floor(u.y)]];
  for (const [cx, cy] of from) {
    const p = nearestRes(g, team, res2, cx, cy, 40);
    if (p) return { x: p[0], y: p[1] };
  }
  return null;
}
function nearestRes(g, team, res2, x0, y0, R) {
  const w = g.world, v = g.visions[team];
  for (let r = 1; r <= R; r++) {
    let best = null, bd = Infinity;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = x0 + dx, y = y0 + dy;
      if (!w.inBounds(x, y)) continue;
      const ob = w.obj(x, y), o = OBJECT_RES[ob];
      if (!o || o.res !== res2 || ob === O.FISH || g.resourceLeft(x, y) <= 0 || v && !v.isExplored(x, y)) continue;
      const d = dx * dx + dy * dy;
      if (d < bd) {
        bd = d;
        best = [x, y];
      }
    }
    if (best) return best;
  }
  return null;
}
function farmsInUse(g, team) {
  const s = /* @__PURE__ */ new Map();
  for (const u of peasants(g, team)) if (u.order.k === "gather" && u.order.farm !== void 0) s.set(u.order.farm, (s.get(u.order.farm) ?? 0) + 1);
  return s;
}
function send(g, team, u, res2, busy) {
  const w = workFor(g, team, u, res2, busy);
  if (!w) {
    noWork(g, team, res2);
    return false;
  }
  if (w.farm) {
    busy.set(w.farm.id, (busy.get(w.farm.id) ?? 0) + 1);
    g.setOrderOf(u, { k: "gather", x: w.x, y: w.y, res: "food", farm: w.farm.id, phase: "go" });
  } else if (w.animal) g.setOrderOf(u, { k: "gather", x: w.x, y: w.y, res: "food", animal: w.animal.id, phase: "go" });
  else g.setOrderOf(u, { k: "gather", x: w.x, y: w.y, res: res2, phase: "go" });
  return true;
}
var blocked = /* @__PURE__ */ new WeakMap();
function noWork(g, team, res2) {
  let m = blocked.get(g);
  if (!m) blocked.set(g, m = /* @__PURE__ */ new Map());
  const t = m.get(team) ?? {};
  t[res2] = g.time;
  m.set(team, t);
}
function blockedRes(g, team) {
  const t = blocked.get(g)?.get(team) ?? {};
  return RES_LIST.filter((r) => (t[r] ?? -99) > g.time - 10);
}
var NO_WORK = {
  food: `brak wolnych p\xF3l (na farmie ${FARM_WORKERS} ch\u0142op\xF3w), krzew\xF3w i zwierz\u0105t w zasi\u0119gu: zbuduj farm\u0119`,
  wood: "brak odkrytych drzew w zasi\u0119gu",
  gold: "brak odkrytych z\u0142\xF3\u017C z\u0142ota w zasi\u0119gu",
  stone: "brak odkrytych z\u0142\xF3\u017C kamienia w zasi\u0119gu",
  iron: "brak odkrytych z\u0142\xF3\u017C \u017Celaza w zasi\u0119gu"
};
function pickFree(g, team, not, st) {
  const ps = peasants(g, team);
  const idle = ps.find((u) => u.order.k === "idle");
  if (idle) return idle;
  const c = jobCounts(g, team), tg = st?.on ? targets(st, c) : null;
  const surplus = (r) => tg ? c[r] - tg[r] : c[r];
  const from = RES_LIST.filter((r) => r !== not && c[r] > 0).sort((a, b) => surplus(b) - surplus(a))[0];
  if (!from || st?.on && surplus(from) <= 0) return null;
  return ps.filter((u) => u.order.k === "gather" && u.order.res === from).sort((a, b) => a.carryN - b.carryN)[0] ?? null;
}
function assign(g, team, res2, n) {
  const P = g.players[team];
  if (n < 0) {
    const ps = peasants(g, team).filter((u) => u.order.k === "gather" && u.order.res === res2).sort((a, b) => a.carryN - b.carryN);
    for (const u of ps.slice(0, -n)) g.setOrderOf(u, { k: "idle" });
    return;
  }
  const busy = farmsInUse(g, team);
  let moved = 0;
  for (let i = 0; i < n; i++) {
    const u = pickFree(g, team, res2, P.steward);
    if (!u) break;
    if (u.order.k !== "idle" && !workFor(g, team, u, res2, busy)) {
      noWork(g, team, res2);
      break;
    }
    if (!send(g, team, u, res2, busy)) break;
    moved++;
  }
  if (moved < n) g.msg(team, `${moved ? `Do pracy posz\u0142o ${moved} z ${n} ch\u0142op\xF3w. ` : ""}${RES_NAMES[res2]}: ${blockedRes(g, team).includes(res2) ? NO_WORK[res2] : "nie ma wolnych ch\u0142op\xF3w"}`, "warn");
}
function updateStewards(g) {
  if (g.steps % 60 !== 17) return;
  g.players.forEach((P, team) => {
    const st = P.steward;
    if (!st?.on || g.defeated[team]) return;
    const c = jobCounts(g, team), tg = targets(st, c);
    const deficit = (r2) => tg[r2] - c[r2];
    const need = RES_LIST.filter((r2) => deficit(r2) > 0).sort((a, b) => deficit(b) - deficit(a));
    const over = RES_LIST.filter((x) => c[x] > tg[x]).sort((a, b) => c[b] - tg[b] - (c[a] - tg[a]))[0];
    const busy = farmsInUse(g, team);
    if (!need.length) {
      if (over) {
        const u2 = peasants(g, team).filter((v) => v.order.k === "gather" && v.order.res === over).sort((a, b) => a.carryN - b.carryN)[0];
        if (u2) g.setOrderOf(u2, { k: "idle" });
      }
      return;
    }
    const idle = peasants(g, team).filter((u2) => u2.order.k === "idle");
    let left = 0;
    for (const u2 of idle) {
      let sent = false;
      while (!sent) {
        const r2 = need.find((x) => deficit(x) > 0);
        if (!r2) break;
        if (send(g, team, u2, r2, busy)) {
          c[r2]++;
          sent = true;
        } else need.splice(need.indexOf(r2), 1);
      }
      if (!sent) left++;
    }
    if (left) {
      const order = [...st.rest ? [st.rest] : [], "wood", "food", "stone", "gold", "iron"];
      for (const u2 of peasants(g, team).filter((v) => v.order.k === "idle")) {
        for (const r2 of order) if (send(g, team, u2, r2, busy)) {
          c[r2]++;
          break;
        }
      }
    }
    if (idle.length) return;
    const r = need.find((x) => deficit(x) > 0);
    if (!r || !over) return;
    const u = peasants(g, team).filter((v) => v.order.k === "gather" && v.order.res === over).sort((a, b) => a.carryN - b.carryN)[0];
    if (u && workFor(g, team, u, r, busy)) send(g, team, u, r, busy);
  });
}
var gotCache = /* @__PURE__ */ new WeakMap();
function econView(g, team) {
  const P = g.players[team], t = Math.floor(g.time / 5) * 5;
  const cache = gotCache.get(P);
  const got = cache && cache.t === t ? cache.got : { ...P.got ?? { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 } };
  if (!cache || cache.t !== t) gotCache.set(P, { t, got });
  return { jobs: jobCounts(g, team), st: P.steward ?? newSteward(), got, t, ret: !!P.retreat, no: blockedRes(g, team) };
}

// src/sim/vision.ts
var FOG_HIDDEN = 0;
var FOG_EXPLORED = 1;
var FOG_VISIBLE = 2;
var Vision = class {
  constructor(size) {
    this.size = size;
    this.stamp = new Uint16Array(size * size);
    this.explored = new Uint8Array(size * size);
  }
  stamp;
  explored;
  cur = 1;
  /** Zmienia się po każdym przeliczeniu: renderer wie, kiedy odświeżyć teksturę mgły. */
  revision = 0;
  /** Wrogie budynki raz zobaczone: zostają na mapie jak w Tzarze, choć już ich nie widać. */
  seenBuildings = /* @__PURE__ */ new Set();
  /** Granice obszaru zmienionego od ostatniego odczytu (do przesłania tylko kawałka tekstury). */
  dirty = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  discs = /* @__PURE__ */ new Map();
  prevBox = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
  disc(r) {
    const R = Math.ceil(r);
    let d = this.discs.get(R);
    if (!d) {
      d = new Int8Array(2 * R + 1);
      for (let dy = -R; dy <= R; dy++) d[dy + R] = Math.floor(Math.sqrt(Math.max(0, (r + 0.5) ** 2 - dy * dy)));
      this.discs.set(R, d);
    }
    return d;
  }
  update(sources) {
    const { size, stamp, explored } = this;
    if (++this.cur >= 65535) {
      this.cur = 1;
      stamp.fill(0);
    }
    const cur = this.cur;
    const box = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
    for (const s of sources) {
      const R = Math.ceil(s.r), cx = Math.floor(s.x), cy = Math.floor(s.y);
      const d = this.disc(s.r);
      for (let dy = -R; dy <= R; dy++) {
        const y = cy + dy;
        if (y < 0 || y >= size) continue;
        const hw = d[dy + R];
        const x0 = Math.max(0, cx - hw), x1 = Math.min(size - 1, cx + hw), row = y * size;
        for (let x = x0; x <= x1; x++) {
          stamp[row + x] = cur;
          explored[row + x] = 1;
        }
      }
      if (cx - R < box.x0) box.x0 = Math.max(0, cx - R);
      if (cy - R < box.y0) box.y0 = Math.max(0, cy - R);
      if (cx + R > box.x1) box.x1 = Math.min(size - 1, cx + R);
      if (cy + R > box.y1) box.y1 = Math.min(size - 1, cy + R);
    }
    for (const b of [box, this.prevBox]) {
      if (b.x1 < 0) continue;
      const d = this.dirty;
      d.x0 = Math.min(d.x0, b.x0);
      d.y0 = Math.min(d.y0, b.y0);
      d.x1 = Math.max(d.x1, b.x1);
      d.y1 = Math.max(d.y1, b.y1);
    }
    this.prevBox = box;
    this.revision++;
  }
  visible(x, y) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return false;
    return this.stamp[y * this.size + x] === this.cur;
  }
  /** Czy prostokąt (budynek) jest choć częściowo widoczny. */
  visibleRect(x, y, n) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (this.visible(x + i, y + j)) return true;
    return false;
  }
  isExplored(x, y) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return false;
    return this.explored[y * this.size + x] === 1;
  }
  state(i) {
    return this.stamp[i] === this.cur ? FOG_VISIBLE : this.explored[i] ? FOG_EXPLORED : FOG_HIDDEN;
  }
  /** Odkrywa okrąg (mapa od mnichów albo beduinów). */
  exploreDisc(cx, cy, r) {
    const S = this.size;
    for (let y = Math.max(0, cy - r); y <= Math.min(S - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(S - 1, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      this.explored[y * S + x] = 1;
    }
    const d = this.dirty;
    d.x0 = Math.min(d.x0, cx - r);
    d.y0 = Math.min(d.y0, cy - r);
    d.x1 = Math.max(d.x1, cx + r);
    d.y1 = Math.max(d.y1, cy + r);
    this.revision++;
  }
  /** Odkrywa całą mapę (mgła wyłączona albo koniec gry). */
  revealAll() {
    this.explored.fill(1);
    this.stamp.fill(this.cur);
    this.dirty = { x0: 0, y0: 0, x1: this.size - 1, y1: this.size - 1 };
    this.revision++;
  }
  /** Odkryty teren jako krótki tekst (długości serii 0/1 w systemie 36-kowym), do zapisu gry. */
  exportExplored() {
    const e = this.explored, out = [];
    let cur = 0, run = 0;
    for (let i = 0; i < e.length; i++) {
      if (e[i] === cur) run++;
      else {
        out.push(run.toString(36));
        cur = e[i];
        run = 1;
      }
    }
    out.push(run.toString(36));
    return out.join(",");
  }
  loadExplored(s) {
    let i = 0, cur = 0;
    for (const part of s.split(",")) {
      const n = parseInt(part, 36) || 0;
      if (cur) this.explored.fill(1, i, Math.min(this.explored.length, i + n));
      i += n;
      cur ^= 1;
    }
    this.dirty = { x0: 0, y0: 0, x1: this.size - 1, y1: this.size - 1 };
  }
  takeDirty() {
    const d = this.dirty;
    this.dirty = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
    return d.x1 < 0 ? null : d;
  }
};

// src/sim/chronicle.ts
var CHRONICLE_VERSION = 1;
var MAX = 600;
var FIGHT_R = 16;
var FIGHT_GAP = 25;
var FIGHT_MIN = 6;
var NOTABLE = /* @__PURE__ */ new Set(["forteca", "warownia", "baszta", "przystan", "swiatynia", "wieza", "forge", "stable", "market"]);
var FALLEN = /* @__PURE__ */ new Set(["townhall", "forteca", "warownia", "nekropolia"]);
var Chronicle = class {
  entries = [];
  nextId = 1;
  fights = [];
  built = /* @__PURE__ */ new Set();
  won = false;
  /** Kronika sama wysyła komunikat: msg() nie zapisuje go drugi raz jako wieści. */
  posting = false;
  save() {
    return { v: CHRONICLE_VERSION, e: this.entries.map((e) => ({ ...e })) };
  }
  load(d, g) {
    if (!d || !Array.isArray(d.e)) return;
    this.entries = d.e.map((e) => ({ ...e }));
    this.nextId = this.entries.reduce((m, e) => Math.max(m, e.id + 1), 1);
    for (const e of this.entries) if (e.k === "build" && e.tm) this.built.add(`${e.tm[0]}:${e.s}`);
    this.won = !!g.winners;
  }
  /** Wpisy widoczne dla drużyny (po końcu gry wszystkie). */
  view(team, all) {
    return all ? this.entries : this.entries.filter((e) => !e.vis || e.vis.includes(team));
  }
  add(g, e) {
    const entry = { id: this.nextId++, ...e };
    this.entries.push(entry);
    if (this.entries.length > MAX) {
      const i = this.entries.findIndex((x) => x.w <= 1);
      this.entries.splice(i >= 0 ? i : 0, 1);
    }
    if (e.w < 2 || e.k === "news") return;
    this.posting = true;
    for (let t = 0; t < g.players.length; t++) {
      if (g.players[t].ai || e.vis && !e.vis.includes(t)) continue;
      const mine = !e.tm || e.tm.includes(t);
      if (e.w >= 3 || mine) g.msg(t, chronText(entry, g.names), "story", e.x !== void 0 ? [e.x, e.y] : void 0);
    }
    this.posting = false;
  }
  start(g) {
    const humans = g.players.filter((p, t) => !p.ai && g.contender(t)).length;
    this.add(g, { t: g.time, k: "start", w: 1, s: g.params.type ?? "kontynent", n: [g.world.size, g.players.filter((_, t) => g.contender(t)).length, humans] });
  }
  epoch(g, team, era2) {
    if (!g.contender(team)) return;
    this.add(g, { t: g.time, k: "epoch", w: 1, tm: [team], n: [era2] });
  }
  built1(g, b) {
    if (!g.contender(b.team) || !NOTABLE.has(b.kind)) return;
    const key = `${b.team}:${b.kind}`;
    if (this.built.has(key) && b.kind !== "forteca") return;
    this.built.add(key);
    this.add(g, { t: g.time, k: "build", w: b.kind === "forteca" ? 2 : 1, tm: [b.team], vis: [b.team], ...placeOf(g, b.x + 1, b.y + 1), s: b.kind });
  }
  buildingDown(g, b, by) {
    if (!FALLEN.has(b.kind) || !b.done) return;
    const tm = by >= 0 && by !== b.team ? [b.team, by] : [b.team];
    this.add(g, { t: g.time, k: "fall", w: b.kind === "townhall" || b.kind === "nekropolia" ? 3 : 2, tm, vis: b.kind === "nekropolia" ? void 0 : tm, ...placeOf(g, b.x + 1, b.y + 1), s: b.kind, n: b.fire ? [1] : void 0 });
  }
  defeat(g, team, why) {
    this.add(g, { t: g.time, k: "defeat", w: 3, tm: [team], s: why });
  }
  unitDied(g, u) {
    const d = UNITS[u.type], by = u.by ?? -1;
    if (u.type === "king") this.add(g, { t: g.time, k: "king", w: 3, tm: [u.team, by], ...placeOf(g, u.x, u.y) });
    else if (d.hero || u.lvl > 0) this.add(g, { t: g.time, k: "hero", w: 2, tm: [u.team, by], ...placeOf(g, u.x, u.y), s: u.type, n: [u.lvl] });
    else if (d.boss && by >= 0 && g.contender(by)) this.add(g, { t: g.time, k: "boss", w: 2, tm: [by], ...placeOf(g, u.x, u.y), s: u.type });
    if (d.animal) return;
    let f = this.fights.find((q) => g.time - q.t1 < FIGHT_GAP && (q.x - u.x) ** 2 + (q.y - u.y) ** 2 < FIGHT_R * FIGHT_R);
    if (!f) {
      f = { x: u.x, y: u.y, t0: g.time, t1: g.time, n: 0, loss: /* @__PURE__ */ new Map(), foes: /* @__PURE__ */ new Set() };
      this.fights.push(f);
    }
    f.n++;
    f.t1 = g.time;
    f.x += (u.x - f.x) / f.n;
    f.y += (u.y - f.y) / f.n;
    f.loss.set(u.team, (f.loss.get(u.team) ?? 0) + 1);
    if (by >= 0) f.foes.add(by);
  }
  /** Co dwie sekundy: zamyka ucichłe bitwy, odnotowuje zwycięstwo. */
  update(g) {
    for (const f of this.fights) {
      if (g.time - f.t1 < FIGHT_GAP && !g.over) continue;
      const teams = [.../* @__PURE__ */ new Set([...f.loss.keys(), ...f.foes])].filter((t) => t >= 0);
      if (f.n >= FIGHT_MIN && teams.length >= 2) {
        teams.sort((a, b) => (f.loss.get(a) ?? 0) - (f.loss.get(b) ?? 0));
        const n = teams.map((t) => f.loss.get(t) ?? 0);
        this.add(g, { t: f.t0, k: "battle", w: f.n >= 30 ? 3 : f.n >= 12 ? 2 : 1, tm: teams, vis: teams, ...placeOf(g, f.x, f.y), n: [...n, Math.round(f.t1 - f.t0)] });
      }
      f.n = -1;
    }
    this.fights = this.fights.filter((f) => f.n >= 0);
    if (g.winners && !this.won) {
      this.won = true;
      if (g.winners.length) this.add(g, { t: g.time, k: "win", w: 3, tm: [...g.winners] });
    }
  }
  /** Wieczór Wielkiej Wojny: początek albo koniec z raportem [drużyna, krainy, budowle, wojsko, złoto]×n. */
  session(g, evening, start, report) {
    this.add(g, { t: g.time, k: "session", w: start ? 2 : 3, n: [evening, start ? 1 : 0, ...report] });
  }
  /** Pierwszy kurs kupiecki drużyny do danego portu. */
  trade(g, team, port, partner) {
    if (!g.contender(team)) return;
    this.add(g, { t: g.time, k: "trade", w: 1, tm: [team], vis: [team], x: port.x + 1, y: port.y + 1, pl: partner });
  }
  news(g, team, text, at) {
    this.add(g, { t: g.time, k: "news", w: 1, vis: team >= 0 ? [team] : void 0, s: text, x: at?.[0], y: at?.[1] });
  }
};
function placeOf(g, x, y) {
  const at = { x: Math.floor(x), y: Math.floor(y) };
  let best = null, bd = 22 * 22;
  for (const b of g.buildings) if (b.kind === "townhall") {
    const d = (b.x + 1.5 - x) ** 2 + (b.y + 1.5 - y) ** 2;
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  if (best) return { ...at, pk: "c", pv: best.team };
  const N = g.nations?.list.find((n) => !n.gone && (n.x - x) ** 2 + (n.y - y) ** 2 < 20 * 20);
  if (N) return { ...at, pk: "n", pl: N.name };
  if (g.world.size >= REALM_FROM) return { ...at, pk: "r", pl: g.world.gen.realm.regionAt(at.x, at.y).name };
  const c = g.world.size / 2, sx = x - c - (y - c), sy = x - c + (y - c);
  if (Math.hypot(sx, sy) < g.world.size * 0.25) return { ...at, pk: "d", pv: 8 };
  const a = Math.atan2(sx, -sy);
  return { ...at, pk: "d", pv: (Math.round(a / (Math.PI / 4)) % 8 + 8) % 8 };
}
var SIDES = ["p\xF3\u0142nocnych", "p\xF3\u0142nocno-wschodnich", "wschodnich", "po\u0142udniowo-wschodnich", "po\u0142udniowych", "po\u0142udniowo-zachodnich", "zachodnich", "p\xF3\u0142nocno-zachodnich"];
var ERA = ["Osada", "Gr\xF3d", "Ksi\u0119stwo", "Kr\xF3lestwo", "Korona"];
function where(e, names) {
  switch (e.pk) {
    case "c":
      return `pod grodem (${names[e.pv] ?? "?"})`;
    case "n":
      return `pod osad\u0105 ${e.pl}`;
    case "r":
      return `w krainie ${e.pl}`;
    case "d":
      return e.pv === 8 ? "w sercu mapy" : `na ${SIDES[e.pv]} rubie\u017Cach`;
    default:
      return "";
  }
}
var era = (n) => ERA[n] ?? TECHS[`epoka${n}`]?.name.replace("Epoka: ", "") ?? `epoka ${n}`;
var uname = (t) => t && t in UNITS ? UNITS[t].name : t ?? "";
var bname = (t) => t && t in BUILDINGS ? BUILDINGS[t].name : t ?? "";
function chronText(e, names) {
  const nm = (t) => t !== void 0 && t >= 0 ? names[t] ?? `Dru\u017Cyna ${t + 1}` : "";
  const by = e.tm && e.tm[1] !== void 0 && e.tm[1] >= 0 ? nm(e.tm[1]) : "";
  const w = where(e, names);
  switch (e.k) {
    case "start": {
      const label = MAP_TYPES.find((m) => m.type === e.s)?.label ?? e.s;
      return `Pocz\u0105tek kroniki. Mapa: ${label}, ${e.n[0]}\xD7${e.n[0]}; stron w grze: ${e.n[1]}.`;
    }
    case "epoch":
      return `${nm(e.tm[0])}: nowa epoka, ${era(e.n[0])}.`;
    case "battle": {
      const k = e.tm.length, loss = e.n.slice(0, k), len = e.n[k] ?? 0;
      const parts = e.tm.map((t, i) => `${nm(t)} (${loss[i]})`);
      const total = loss.reduce((s, v) => s + v, 0);
      const lead = loss[0] < loss[1] ? `Przewaga: ${nm(e.tm[0])}.` : "Wynik nierozstrzygni\u0119ty.";
      return `Bitwa ${w}${len >= 60 ? `, ${Math.round(len / 60)} min walki` : ""}. Straty: ${parts.join(", ")}, razem ${total}. ${lead}`;
    }
    case "hero":
      return `Poleg\u0142 bohater (${uname(e.s)}${e.n?.[0] ? `, poziom ${e.n[0]}` : ""}): ${nm(e.tm[0])}, ${w}${by ? `. Zab\xF3jca: ${by}` : ""}.`;
    case "king":
      return `Zgin\u0105\u0142 kr\xF3l: ${nm(e.tm[0])}, ${w}${by ? `. Zab\xF3jca: ${by}` : ""}.`;
    case "boss":
      return `Pokonano potwora (${uname(e.s)}) ${w}. Zas\u0142uga: ${nm(e.tm[0])}.`;
    case "build":
      return `${nm(e.tm[0])}: uko\u0144czona budowla, ${bname(e.s).toLowerCase()}${e.pk === "c" && e.pv === e.tm[0] ? "" : `, ${w}`}.`;
    case "fall":
      return `${e.n?.[0] ? "Strawi\u0142 ogie\u0144" : "Zburzono"}: ${bname(e.s).toLowerCase()} (${nm(e.tm[0])}), ${w}${by ? `. Zdobywca: ${by}` : ""}.`;
    case "defeat":
      return `${nm(e.tm[0])} odpada z gry: ${e.s}.`;
    case "session": {
      const [ev, st, ...r] = e.n;
      if (st) return `Wiecz\xF3r ${ev} Wielkiej Wojny: gra toczy si\u0119 dalej.`;
      const rows = [];
      for (let i = 0; i + 4 < r.length + 1; i += 5) rows.push(`${nm(r[i])}: ziemie ${r[i + 1]}, budowle ${r[i + 2]}, wojsko ${r[i + 3]}, z\u0142oto ${r[i + 4]}`);
      return `Koniec wieczoru ${ev}. ${rows.join("; ")}.`;
    }
    case "trade":
      return `${nm(e.tm[0])}: otwarto szlak kupiecki do portu (${e.pl}).`;
    case "win":
      return `Koniec wojny. Zwyci\u0119stwo: ${e.tm.map(nm).join(", ")}.`;
    case "news":
      return e.s ?? "";
  }
}

// src/sim/war.ts
var WAR_SHARE = 0.6;
var WAR_HOLD = 300;
var CAPITAL_MOVE = 600;
var weight = (k) => k === "townhall" ? 10 : BUILDINGS[k].fort ? 5 : BUILDINGS[k].wall || BUILDINGS[k].gate ? 0 : 1;
function holdText(sec) {
  if (sec >= 3600) {
    const h = Math.round(sec / 360) / 10;
    return `${String(h).replace(".", ",")} ${h === 1 ? "godzin\u0119" : h < 5 && Number.isInteger(h) ? "godziny" : "godzin"}`;
  }
  const m = Math.round(sec / 60);
  return `${m} ${m === 1 ? "minut\u0119" : m < 5 ? "minuty" : "minut"}`;
}
var GreatWar = class _GreatWar {
  s = { owner: [], holder: -1, since: 0, evening: 1 };
  static possible(size) {
    return size >= REALM_FROM;
  }
  /** Ile sekund gry trzeba utrzymać przewagę (Korona: wiele godzin; ustawia serwer świata, nie trafia do zapisu). */
  hold = WAR_HOLD;
  rules = null;
  /** Łańcuchy ziem z ostatniego przeliczenia (nie trafiają do zapisu). */
  chains = /* @__PURE__ */ new Map();
  get share() {
    return this.rules?.share ?? WAR_SHARE;
  }
  save() {
    return JSON.parse(JSON.stringify(this.s));
  }
  load(d) {
    if (d) this.s = JSON.parse(JSON.stringify(d));
  }
  /** Ziemia kafelka: kraina × 4 + strona (góra ekranu: malejące x + y). */
  terr(g, x, y) {
    const r = g.world.gen.realm.regionAt(x, y), dx = x - r.x, dy = y - r.y, sx = dx - dy, sy = dx + dy;
    const q = Math.abs(sx) > Math.abs(sy) ? sx > 0 ? 1 : 3 : sy > 0 ? 2 : 0;
    return r.id * 4 + q;
  }
  /** Ziemie lądowe (poza Nawią) i ich środki: z siatki próbek terenu, liczone raz. */
  landInfo = null;
  lands(g) {
    if (this.landInfo) return this.landInfo.ids;
    const R = g.world.gen.realm, S = g.world.size, step = Math.max(4, Math.floor(S / 96));
    const n = R.regions.length * 4, cnt = new Uint16Array(n), sx = new Float64Array(n), sy = new Float64Array(n);
    for (let y = step >> 1; y < S; y += step) for (let x = step >> 1; x < S; x += step) {
      const r = R.regionAt(x, y);
      if (!r.land || r.kind === "nawia") continue;
      const t = g.world.gen.base(x, y).terrain;
      if (t === 0 || t === 1 || t === 8 || t === 9) continue;
      const id = this.terr(g, x, y);
      cnt[id]++;
      sx[id] += x;
      sy[id] += y;
    }
    const ids = [], at = [];
    for (let i = 0; i < n; i++) {
      at.push(cnt[i] ? [Math.round(sx[i] / cnt[i]), Math.round(sy[i] / cnt[i])] : [-1, -1]);
      if (cnt[i] >= 3) ids.push(i);
    }
    this.landInfo = { ids, at };
    return ids;
  }
  /** Co 10 sekund: kto trzyma które krainy i czy któryś sojusz zdobywa koronę. */
  update(g) {
    if (g.over || !_GreatWar.possible(g.world.size)) return;
    const R = g.world.gen.realm, n = g.players.length;
    const score = /* @__PURE__ */ new Map();
    const reach = this.rules?.reach ?? 0, anchors = /* @__PURE__ */ new Map();
    const anchor = (k) => k === "townhall" || k === "warownia" || k === "forteca";
    const linked = /* @__PURE__ */ new Set();
    if (reach) {
      const cand = /* @__PURE__ */ new Map();
      const homeOf = (b) => {
        const sp = g.spawns[b.team];
        return b.kind === "townhall" && !!sp && (b.x + b.size / 2 - sp[0]) ** 2 + (b.y + b.size / 2 - sp[1]) ** 2 <= 12 * 12;
      };
      for (const b of g.buildings) if (b.done && b.hp > 0 && anchor(b.kind)) {
        let c = cand.get(b.team);
        if (!c) cand.set(b.team, c = []);
        c.push({ id: b.id, x: b.x + b.size / 2, y: b.y + b.size / 2, home: homeOf(b) && b.heldAt === void 0, th: b.kind === "townhall", age: b.heldAt ?? -1 });
      }
      const caps = new Map((this.s.cap ?? []).map(([t, id, lost]) => [t, [id, lost]]));
      for (const [team, list] of cand) {
        const home = list.find((c) => c.home), cur = caps.get(team), alive = cur && list.find((c) => c.id === cur[0]);
        if (home) caps.set(team, [home.id, -1]);
        else if (alive) caps.set(team, [alive.id, -1]);
        else {
          const lost = cur && cur[1] >= 0 ? cur[1] : g.time;
          const oldest = list.filter((c) => c.th).sort((a, b) => a.age - b.age || a.id - b.id)[0];
          if (oldest && g.time - lost >= CAPITAL_MOVE) {
            caps.set(team, [oldest.id, -1]);
            g.msg(team, "Nowa stolica: najstarszy Zamek rodu jest teraz korzeniem \u0142a\u0144cucha ziem.", "info", [Math.floor(oldest.x), Math.floor(oldest.y)]);
          } else {
            if (!cur || cur[1] < 0) g.msg(team, `Stolica pad\u0142a: ziemie licz\u0105 si\u0119 zn\xF3w po odbudowie grodu przy miejscu startu albo za ${CAPITAL_MOVE / 60} minut, gdy stolic\u0105 zostanie najstarszy Zamek.`, "alert");
            caps.set(team, [cur?.[0] ?? -1, lost]);
          }
        }
        const root = caps.get(team);
        if (root[1] >= 0) for (const c of list) c.home = false;
        else for (const c of list) c.home = c.id === root[0] || c.home;
      }
      this.s.cap = [...caps].map(([t, [id, lost]]) => [t, id, lost]);
      const hop = (3 * reach) ** 2;
      this.chains.clear();
      for (const [team, list] of cand) {
        const a = [], links = [];
        const open = list.filter((c) => c.home);
        for (const c of open) linked.add(c.id);
        while (open.length) {
          const c = open.pop();
          a.push([c.x, c.y]);
          for (const d of list) if (!linked.has(d.id) && (d.x - c.x) ** 2 + (d.y - c.y) ** 2 <= hop) {
            linked.add(d.id);
            open.push(d);
            links.push([c.x, c.y, d.x, d.y]);
          }
        }
        anchors.set(team, a);
        const cap = caps.get(team), cb = cap && cap[1] < 0 ? list.find((c) => c.id === cap[0]) : void 0;
        this.chains.set(team, { links, cap: cb ? [cb.x, cb.y] : null, loose: list.filter((c) => !linked.has(c.id)).map((c) => [c.x, c.y]), moveIn: cap && cap[1] >= 0 ? Math.max(0, Math.ceil(CAPITAL_MOVE - (g.time - cap[1]))) : -1 });
      }
    }
    for (const b of g.buildings) {
      if (!b.done || b.hp <= 0 || !g.contender(b.team) || g.defeated[b.team]) continue;
      let w = weight(b.kind);
      if (!w) continue;
      if (reach && b.kind === "baszta") w = 2;
      if (reach && anchor(b.kind) && !linked.has(b.id)) continue;
      if (reach && !anchor(b.kind) && !(anchors.get(b.team) ?? []).some(([ax, ay]) => (ax - b.x - 1) ** 2 + (ay - b.y - 1) ** 2 <= reach * reach)) continue;
      const r = this.terr(g, b.x + 1, b.y + 1);
      let row = score.get(r);
      if (!row) {
        row = new Float32Array(n);
        score.set(r, row);
      }
      row[b.team] += w;
    }
    if (reach) for (const site of g.places?.s.sites ?? []) {
      const o = site.owner ?? -1;
      if (o < 0 || !g.contender(o) || g.defeated[o]) continue;
      if (!(anchors.get(o) ?? []).some(([ax, ay]) => (ax - site.x) ** 2 + (ay - site.y) ** 2 <= reach * reach)) continue;
      const r = this.terr(g, site.x, site.y);
      let row = score.get(r);
      if (!row) {
        row = new Float32Array(n);
        score.set(r, row);
      }
      row[o] += 2;
    }
    this.lands(g);
    const now = Array.from({ length: R.regions.length * 4 }, (_, id) => {
      const row = score.get(id);
      if (!row) return -1;
      let best = -1, bv = 0, second = 0;
      for (let t = 0; t < n; t++) {
        if (row[t] > bv) {
          second = bv;
          bv = row[t];
          best = t;
        } else if (row[t] > second) second = row[t];
      }
      return bv > second ? best : -1;
    });
    const claim = this.rules?.claim ?? 0;
    if (!claim) this.s.owner = now;
    else {
      const pend = new Map((this.s.pend ?? []).map(([id, t, since]) => [id, [t, since]]));
      const next = [];
      this.s.owner = now.map((t, id) => {
        const cur = this.s.owner[id] ?? -1;
        if (t === cur || t < 0 && !score.has(id)) return t;
        const p = pend.get(id), since = p && p[0] === t ? p[1] : g.time;
        if (g.time - since >= claim) return t;
        next.push([id, t, since]);
        return cur;
      });
      this.s.pend = next;
    }
    const lands = this.lands(g), total = lands.length;
    const counted = /* @__PURE__ */ new Map();
    for (const id of lands) {
      const o = this.s.owner[id] ?? -1;
      if (o >= 0) counted.set(o, (counted.get(o) ?? 0) + 1);
    }
    let lead = -1, leadN = 0;
    for (const [t] of counted) {
      const sum = this.rules?.solo ? counted.get(t) : [...counted].filter(([u]) => g.friends(t, u)).reduce((s, [, k]) => s + k, 0);
      if (sum > leadN) {
        leadN = sum;
        lead = t;
      }
    }
    const need = Math.ceil(total * this.share);
    const holds = lead >= 0 && leadN >= need;
    if (this.rules) {
      this.updateCrown(g, lead, leadN, total, holds);
      return;
    }
    if (holds && (this.s.holder < 0 || !g.friends(this.s.holder, lead))) {
      this.s.holder = lead;
      this.s.since = g.time;
      g.msg(-1, `Wielka Wojna: ${allianceName(g, lead)} trzyma ${leadN} z ${total} ziem. Je\u015Bli utrzyma je przez ${holdText(this.hold)}, zdob\u0119dzie koron\u0119!`, "alert");
    } else if (!holds && this.s.holder >= 0) {
      g.msg(-1, `Wielka Wojna: ${allianceName(g, this.s.holder)} traci przewag\u0119 w ziemiach; walka o koron\u0119 trwa.`, "info");
      this.s.holder = -1;
    }
    if (this.s.holder >= 0 && g.time - this.s.since >= this.hold) {
      const h = this.s.holder;
      g.crown(g.contenders().filter((t) => !g.defeated[t] && g.friends(t, h)), `Wielka Wojna rozstrzygni\u0119ta: ${allianceName(g, h)} zdobywa koron\u0119, trzymaj\u0105c ${leadN} z ${total} ziem.`);
    }
  }
  /**
   * Korona: postęp rośnie, gdy ród trzyma przewagę, a po jej utracie maleje powoli (jedna nocna wycieczka wroga
   * nie kasuje dnia wysiłku). Inny ród z przewagą zaczyna od zera.
   */
  updateCrown(g, lead, leadN, total, holds) {
    const dt = 10, s = this.s;
    s.prog ??= 0;
    const name = (t) => g.names[t];
    if (holds && s.holder !== lead) {
      if (s.holder >= 0 && s.prog > 0) g.msg(-1, `Korona: ${name(lead)} odbiera przewag\u0119 rodowi ${name(s.holder)}; post\u0119p do korony liczy si\u0119 od nowa.`, "alert");
      else g.msg(-1, `Korona: ${name(lead)} trzyma ${leadN} z ${total} ziem. Je\u015Bli utrzyma przewag\u0119 \u0142\u0105cznie przez ${holdText(this.hold)}, zdob\u0119dzie koron\u0119.`, "alert");
      s.holder = lead;
      s.prog = 0;
      s.since = g.time;
    }
    if (s.holder < 0) return;
    if (holds) s.prog = Math.min(this.hold, s.prog + dt);
    else {
      const before = s.prog;
      s.prog = Math.max(0, s.prog - dt * (this.rules?.decay ?? 1));
      if (before > 0 && !s.prog) {
        g.msg(-1, `Korona: ${name(s.holder)} straci\u0142 przewag\u0119 w ziemiach i ca\u0142y post\u0119p do korony.`, "info");
        s.holder = -1;
        return;
      }
    }
    if (s.prog >= this.hold) {
      const h = s.holder;
      g.crown([h], `Korona rozstrzygni\u0119ta: ${name(h)} zdobywa koron\u0119, trzymaj\u0105c ${leadN} z ${total} ziem.`);
    }
  }
  view(g, team = -1) {
    const lands = this.lands(g), counts = /* @__PURE__ */ new Map();
    for (const id of lands) {
      const o = this.s.owner[id] ?? -1;
      if (o >= 0) counts.set(o, (counts.get(o) ?? 0) + 1);
    }
    return {
      own: [...counts].sort((a, b) => b[1] - a[1]),
      total: lands.length,
      need: Math.ceil(lands.length * this.share),
      holder: this.s.holder,
      left: this.s.holder < 0 ? -1 : Math.max(0, Math.ceil(this.hold - (this.rules ? this.s.prog ?? 0 : g.time - this.s.since))),
      evening: this.s.evening,
      reg: this.s.owner,
      at: this.landInfo?.at,
      chain: team >= 0 ? this.chains.get(team) : void 0,
      reach: this.rules?.reach
    };
  }
  /** Ziemie lądowe: identyfikatory i środki (dla komputera planującego łańcuch). */
  landPoints(g) {
    this.lands(g);
    return this.landInfo;
  }
  /** Kotwice w łańcuchu drużyny (stolica i połączone warownie) z ostatniego przeliczenia. */
  chainAnchors(team) {
    const c = this.chains.get(team);
    if (!c) return [];
    return [...c.cap ? [c.cap] : [], ...c.links.map((l) => [l[2], l[3]])];
  }
  /** Raport stanu: krainy, budowle, wojsko i złoto każdej strony (do kroniki na koniec wieczoru). */
  report(g) {
    const lands = this.lands(g), out = [];
    for (const t of g.contenders()) {
      if (g.defeated[t]) continue;
      const regions = lands.filter((id) => this.s.owner[id] === t).length;
      const blds = g.buildings.filter((b) => b.team === t && b.done && !BUILDINGS[b.kind].wall).length;
      const army2 = g.units.filter((u) => u.team === t && !UNITS[u.type].gatherer && !UNITS[u.type].animal && !UNITS[u.type].civil).length;
      out.push(t, regions, blds, army2, Math.round(g.players[t].res.gold));
    }
    return out;
  }
};
function allianceName(g, t) {
  const all = g.contenders().filter((u) => !g.defeated[u] && g.friends(t, u));
  return all.map((u) => g.names[u]).join(" i ");
}

// src/sim/game.ts
var HUMAN = 0;
var ENEMY = 1;
var FORMS = ["linia", "klin", "kolumna", "luzem", "czworobok"];
var FLANK_MUL = 1.25;
var REAR_MUL = 1.5;
var FACE = Array.from({ length: 8 }, (_, d) => {
  const c = Math.cos(d * Math.PI / 4), s = Math.sin(d * Math.PI / 4), vx = (c + 2 * s) / 2, vy = (2 * s - c) / 2, L = Math.hypot(vx, vy);
  return [vx / L, vy / L];
});
var PRESS_NEAR = 25;
var PRESS_SIEGE = 150;
var FORTS = /* @__PURE__ */ new Set(["baszta", "warownia", "forteca"]);
var EFFECT = { okrzyk: 0, wir: 1, leczenie: 2, burza: 3, wybuch: 4, przyzwanie: 5, poziom: 6, szarza: 7, tarcza: 8, grom: 9, kamien: 10, sidla: 11, runa: 12, flanka: 13, chmura: 14 };
var MODE_NAMES = { obrona: "Obrona przed falami", podboj: "Podb\xF3j", bitwa: "Bitwa", najazd: "Najazd Hord (razem)" };
var MAX_PLAYERS = 8;
var WARD_MUL = 0.25;
function withNawia(params, opts) {
  const on = opts.mode === "podboj" && opts.nawia !== false && (opts.campaign === void 0 || opts.campaign < 0);
  return { seed: params.seed, size: params.size, type: params.type, ...on ? { nawia: true } : {} };
}
var maxSides = (size) => size <= 128 ? 4 : size <= 256 ? 6 : 8;
var playerColor = (team) => team < 4 ? team : 10 + (team - 4) % 4;
var IDLE = { k: "idle" };
var CAPTURE_HP = 1 / 3;
var CAPTURE_TIME = 30;
var CAPTURE_GUARD = 6;
var REPAIR_SPEED = 0.8;
var repairCost = (b) => repairCostOf(b.kind);
var PATH_BUDGET = 3e4;
var CELL = 8;
var SEP_TABLE = 1 << 15;
function screenDir(vx, vy) {
  const sx = vx - vy, sy = (vx + vy) * 0.5;
  return (Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) + 8) % 8;
}
function distRect(x, y, x0, y0, x1, y1) {
  const dx = Math.max(x0 - x, 0, x - x1), dy = Math.max(y0 - y, 0, y - y1);
  return Math.hypot(dx, dy);
}
var LAND_BAD = /* @__PURE__ */ new Set([T.DEEP, T.SHALLOW, T.FORD, T.ROCK, T.SNOW, T.ICE, T.ROT]);
function wallLine(x0, y0, x1, y1) {
  let dx = x1 - x0, dy = y1 - y0;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax > ay * 2) dy = 0;
  else if (ay > ax * 2) dx = 0;
  else {
    const m = Math.max(ax, ay);
    dx = Math.sign(dx) * m;
    dy = Math.sign(dy) * m;
  }
  const n = Math.min(39, Math.max(Math.abs(dx), Math.abs(dy)));
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const out = [];
  for (let i = 0; i <= n; i++) out.push([x0 + sx * i, y0 + sy * i]);
  return out;
}
function canPlaceAt(w, buildings, units, kind, x, y, team = -1) {
  const def = BUILDINGS[kind];
  const n = def.size;
  if (!w.inBounds(x, y) || !w.inBounds(x + n - 1, y + n - 1)) return false;
  if (w.footprint(x, y, n).uneven > (n === 1 ? 1 : 0.7)) return false;
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
    const tx = x + dx, ty = y + dy;
    if (LAND_BAD.has(w.terrain(tx, ty)) || w.obj(tx, ty) !== O.NONE) return false;
    for (const b of buildings) {
      if (tx < b.x || ty < b.y || tx >= b.x + b.size || ty >= b.y + b.size) continue;
      if (def.gate && b.kind === "wall" && b.team === team) continue;
      return false;
    }
  }
  if (kind === "przystan") {
    let wet = 0;
    for (let dy = -1; dy <= n; dy++) for (let dx = -1; dx <= n; dx++) {
      if (dx >= 0 && dy >= 0 && dx < n && dy < n) continue;
      if (w.sailCost(x + dx, y + dy) > 0) wet++;
    }
    if (wet < 3) return false;
  }
  if (n > 1) for (const u of units) {
    const ux = Math.floor(u.x), uy = Math.floor(u.y);
    if (ux >= x && uy >= y && ux < x + n && uy < y + n) return false;
  }
  return true;
}
var Game = class _Game {
  world;
  units = [];
  buildings = [];
  projectiles = [];
  corpses = [];
  players;
  messages = [];
  time = 0;
  mode;
  names;
  regicide;
  fog;
  /** Drużyny, które wzięły udział w grze, i te już pokonane. */
  active = [];
  defeated = [];
  /** Zwycięskie drużyny (null: gra trwa). */
  winners = null;
  /** Gra po zwycięstwie: zwycięzcy grają dalej spokojnie (eksploracja, Nawia, bestie i potwory), bez nowego końca. */
  endless = false;
  spawns = [];
  enemySpawn = null;
  /** Widok drużyn ludzi (indeks: drużyna); sojusznicy widzą to samo. */
  visions = [];
  /** allied[a][b]: drużyna a chce sojuszu z b. Sojusz działa, gdy chcą obie. */
  allied = [];
  relics = [];
  loot = [];
  effects = [];
  /** Ceny na targu (złoto za 100 jednostek), wspólne dla wszystkich. */
  market = { ...BASE_PRICE };
  bots = [];
  nations = null;
  director = null;
  /** Ruiny, jaskinie, gaje, mapy skarbów, turnieje i wyprawy bohaterów. */
  places = null;
  /** Dzicz: odradzające się legowiska, nocne wędrówki, Grambuar, Eenhedver. */
  wilds = null;
  missions = null;
  legends = null;
  /** Kto jednoczy ludy (zwycięstwo przez zjednoczenie) i od kiedy. */
  unity = null;
  /** Jednostki, które odchodzą bez śladu (karawana opuszcza mapę). */
  vanished = /* @__PURE__ */ new Set();
  /** Pogoda w tym kroku. */
  wfx = { speed: 1, sight: 1, range: 1, food: 1 };
  sightK = 1;
  /** Drużyna bestii (−1: brak). */
  beastTeam = -1;
  /** Nieumarli z Nawii (−1: brak Nawii). */
  deadTeam = -1;
  nawia = null;
  /** Wielka Wojna (krainy i wieczory); null poza nią. */
  war = null;
  /** Pory roku włączone; bieżąca pokrywa śnieżna (0…1). */
  seasons;
  snow = 0;
  beasts;
  params;
  waves;
  /** Horda: fale, ich liczba i miejsca, skąd nadchodzą. */
  horde = { wave: 0, total: 0, next: 0, team: -1, spawns: [], warned: false };
  nextId = 1;
  resLeft = /* @__PURE__ */ new Map();
  unitById = /* @__PURE__ */ new Map();
  bldById = /* @__PURE__ */ new Map();
  ai = { next: 210, wave: 0, warned: false };
  /** Tempo najazdów i koniec czasu pokoju na start (s): wcześniej nikt nie atakuje. */
  pace;
  peaceUntil;
  rng;
  rnd = () => this.rng.next();
  steps = 0;
  pathBudget = PATH_BUDGET;
  ugrid = /* @__PURE__ */ new Map();
  bgrid = /* @__PURE__ */ new Map();
  gridCols;
  lastAlert = [];
  kings = [];
  /** Siatka bloków do dalekich marszów (tylko wielkie mapy). */
  coarse = null;
  /** Zgrubna siatka wody (dalekie rejsy statków). */
  seaCoarse = null;
  /** Trwa przygotowanie gry (rozstawienie): dostępność terenu z etykiet obszarów zamiast wyszukiwania drogi. */
  preparing = true;
  /** world: świat wygenerowany wcześniej (wielkie mapy liczone w wątkach w tle); musi mieć te same parametry. */
  constructor(params, opts = { mode: "obrona", players: 1 }, save, world) {
    if (!save) params = withNawia(params, opts);
    this.params = params;
    this.replayBase = save ? { save: JSON.parse(JSON.stringify(save)) } : { params, opts: JSON.parse(JSON.stringify(opts)) };
    this.world = world && world.size === params.size && world.params.seed === params.seed && world.params.type === params.type && !!world.params.nawia === !!params.nawia ? world : new World(params);
    this.mode = opts.mode;
    this.waves = opts.waves ?? 12;
    this.gridCols = Math.ceil(this.world.size / CELL);
    this.rng = new Rng(this.world.gen.seedNum ^ 2654435769);
    this.regicide = !!opts.regicide && (opts.mode === "podboj" || opts.mode === "bitwa");
    this.fog = opts.fog !== false;
    this.beasts = opts.beasts !== false;
    this.pace = PACE_LIST.includes(opts.pace) ? opts.pace : "spokojne";
    const campPeace = opts.campaign !== void 0 && opts.campaign >= 0 ? CAMPAIGN[opts.campaign]?.peace : void 0;
    this.peaceUntil = campPeace ?? peaceTime(opts.mode, this.pace);
    const match = opts.mode === "podboj" || opts.mode === "bitwa";
    const sides = maxSides(params.size);
    let humans = opts.mode === "obrona" ? 1 : Math.max(1, Math.min(MAX_PLAYERS, opts.players));
    const bots = match ? Math.max(0, Math.min(sides - humans, Math.floor(opts.bots ?? 0))) : 0;
    const camp = opts.campaign !== void 0 && opts.campaign >= 0 && opts.mode === "podboj" ? opts.campaign : -1;
    if (match && humans + bots < 2 && camp < 0) humans = 2;
    const aiTeam = opts.mode === "obrona" || opts.mode === "najazd" ? humans : -1;
    const withNations = opts.nations !== false && opts.mode !== "bitwa";
    const n0 = humans + bots + (aiTeam >= 0 ? 1 : 0) + (this.beasts ? 1 : 0);
    const withEvents = opts.events !== false && opts.mode !== "bitwa";
    const n1 = n0 + (withNations ? NATION_LIST.length : 0);
    const withRebels = opts.mode !== "bitwa";
    const hasNawia = !!this.world.gen.nawia;
    const n2 = n1 + (withEvents ? 1 : 0) + (withRebels ? 1 : 0);
    const n = n2 + (hasNawia ? 1 : 0);
    const raidTeam = withEvents ? n1 : -1;
    const rebelTeam = withRebels ? n2 - 1 : -1;
    const deadTeam = hasNawia ? n - 1 : -1;
    this.deadTeam = deadTeam;
    this.rebel = rebelTeam;
    if (this.beasts) this.beastTeam = n0 - 1;
    const nationTeam = (i) => withNations && i >= n0 && i < n1;
    const isBot = (i) => i >= humans && i < humans + bots;
    const diff = opts.difficulty ?? "sredni";
    const seed = this.world.gen.seedNum >>> 0;
    this.names = Array.from({ length: n }, (_, i) => i === deadTeam ? "Nieumarli z Nawii" : i === rebelTeam ? "Buntownicy" : i === raidTeam ? "Naje\u017Ad\u017Acy" : nationTeam(i) ? NATIONS[NATION_LIST[i - n0]].names[0] : i === this.beastTeam ? "Bestie" : i === aiTeam ? opts.mode === "najazd" ? "Horda" : "Wr\xF3g" : (camp >= 0 && i > 0 ? CAMPAIGN[camp].rivals[i - 1] : void 0) || opts.names?.[i] || (isBot(i) ? BOT_NAMES[(seed + i) % BOT_NAMES.length] : `Gracz ${i + 1}`));
    this.players = Array.from({ length: n }, (_, i) => ({
      res: { ...START_RES },
      pop: 0,
      popCap: 0,
      faction: opts.factions?.[i] ?? (isBot(i) ? FACTION_LIST[(seed + i * 3) % FACTION_LIST.length] : i >= humans ? "europa" : FACTION_LIST[i % 4]),
      ally: i === deadTeam ? 600 : i === rebelTeam ? 400 : i === raidTeam ? 300 : nationTeam(i) ? 200 + i : i === this.beastTeam ? 99 : opts.mode === "najazd" ? i === aiTeam ? 1 : 0 : i,
      ai: i >= humans,
      techs: [],
      relics: [],
      mods: { ...BASE_MODS, income: {} },
      bot: isBot(i) ? diff : null,
      dev: newDev()
    }));
    if (opts.mode !== "bitwa") {
      const dr = new Rng((seed ^ 219830245) >>> 0);
      this.players.forEach((p, i) => {
        if (i < humans || p.bot) p.dyn = newDynasty(() => dr.next(), 0);
      });
      this.players.forEach((_, t) => this.applyMods(t));
    }
    this.ai.next = Math.max(210, this.peaceUntil);
    this.players.forEach((p, t) => {
      if (p.bot) {
        const b = new SkirmishAI(t, p.bot, seed);
        b.delay(this.peaceUntil);
        this.bots.push(b);
      }
    });
    if (withNations) this.nations = new Nations(seed);
    if (opts.mode !== "bitwa") this.places = new Places(seed, n);
    if (opts.mode !== "bitwa" && this.beasts) this.wilds = new Wilds(seed, n);
    if (opts.mode !== "bitwa" && (opts.missions !== false || camp >= 0)) this.missions = new Missions(seed, camp);
    if (opts.mode !== "bitwa") this.legends = new Legends(seed, n);
    if (hasNawia) this.nawia = new Nawia(seed, deadTeam);
    if (opts.war && opts.mode === "podboj" && !opts.campaign && GreatWar.possible(params.size)) this.war = new GreatWar();
    if (camp >= 0 && CAMPAIGN[camp]?.korona && GreatWar.possible(params.size)) {
      this.war = new GreatWar();
      this.war.rules = { solo: true, share: 0.45, reach: 24, decay: 0.25, claim: 60 };
      const P0 = this.players[0];
      for (const r of RES_LIST) P0.res[r] += 2500;
      if (!P0.techs.includes("epoka1")) P0.techs.push("epoka1");
      this.applyMods(0);
    }
    this.seasons = opts.seasons !== false && opts.mode !== "bitwa" && opts.campaign === void 0;
    if (withEvents) {
      this.director = new Director(raidTeam, seed, n);
      this.names[raidTeam] = this.director.raidersName;
    }
    this.allied = this.players.map((a) => this.players.map((b) => a.ally === b.ally));
    this.defeated = Array(n).fill(false);
    this.lastAlert = Array(n).fill(-99);
    this.lastRetreatMsg = Array(n).fill(-99);
    this.kings = Array(n).fill(null);
    if (save) this.restore(save);
    else {
      if (opts.mode === "obrona") this.setupDefence();
      else if (opts.mode === "najazd") this.setupHorde(humans, this.waves);
      else this.setupMatch(humans + bots);
      if (this.beasts) this.setupLairs();
      if (this.nations) this.nations.setup(this, n0);
      if (this.places) this.places.setup(this, this.beasts);
      if (this.wilds) this.wilds.setup(this);
      if (this.missions) this.missions.setup(this);
      if (this.nawia) this.nawia.setup(this);
      this.active = this.players.map((_, t) => this.units.some((u) => u.team === t) || this.buildings.some((b) => b.team === t));
    }
    if (save && this.nations && save.nations) {
      this.nations.load(save.nations);
      for (const N of this.nations.list) this.names[N.team] = N.name;
    }
    if (save?.projectiles) this.projectiles = save.projectiles.map((p) => ({ ...p }));
    if (save && this.places && save.places) this.places.load(save.places);
    if (save && this.wilds && save.wilds) this.wilds.load(save.wilds);
    if (save && this.missions && save.missions) this.missions.load(save.missions);
    if (save && this.legends && save.legends) this.legends.load(save.legends);
    if (save && this.nawia && save.nawia) this.nawia.load(save.nawia);
    if (save?.realmSeen) this.realmSeen = save.realmSeen.map((a) => new Set(a));
    if (save) this.chronicle.load(save.chron, this);
    else this.chronicle.start(this);
    if (save && this.war) {
      this.war.load(save.war);
      if (save.war) this.chronicle.session(this, this.war.s.evening, true, []);
    }
    if (save && this.director && save.director) {
      this.director.load(save.director);
      this.players.forEach((_, t) => this.applyMods(t));
    }
    this.world.gen.dropCache();
    this.preparing = false;
    this.dropLabels();
    if (this.world.size >= 256) {
      this.coarse = new Coarse(this.world);
      this.seaCoarse = new Coarse(this.world, NAVAL);
    }
    this.world.frozen = false;
    if (this.seasons) {
      this.updateSeason();
      this.iceBlocks();
    }
    this.players.forEach((p, t) => {
      if (p.ai || this.visions[t]) return;
      const v = new Vision(this.world.size);
      if (save?.explored?.[t]) v.loadExplored(save.explored[t]);
      if (!this.fog) v.revealAll();
      this.visions[t] = v;
    });
    this.rebuildGrid();
    this.updateVision();
    this.recountPop();
  }
  /** Baza pierwszego gracza (dla zgodności z trybem jednoosobowym). */
  get spawn() {
    return this.spawns[0];
  }
  /** Sojusz działa, gdy obie strony go chcą. */
  friends(a, b) {
    if (a === b) return true;
    const N = this.nations && (this.nations.of(a) ?? this.nations.of(b));
    if (N) {
      const other = N.team === a ? b : a;
      return !this.nations.of(other) && this.nations.friends(N, other);
    }
    return !!this.allied[a]?.[b] && !!this.allied[b]?.[a];
  }
  isEnemy(a, b) {
    if (this.friends(a, b)) return false;
    const N = this.nations && (this.nations.of(a) ?? this.nations.of(b));
    if (N) {
      const other = N.team === a ? b : a;
      if (other === this.beastTeam || other === this.deadTeam) return true;
      if (this.nations.of(other)) return false;
      return this.nations.hostile(N, other);
    }
    return true;
  }
  /** Czy drużyna a chce sojuszu z b (do wysyłki stanu sojuszy klientom). */
  wantsAlly(a, b) {
    if (this.nations && (this.nations.of(a) || this.nations.of(b))) return this.friends(a, b);
    return !!this.allied[a]?.[b];
  }
  /** Barwa drużyny w TEAM_COLORS: gracze po kolei, Horda, bestie, ludy niezależne. */
  colorOf(team) {
    const N = this.nations?.of(team);
    if (N) return NATIONS[N.kind].color;
    if (team === this.beastTeam) return 5;
    if (team === this.deadTeam) return 4;
    if (this.director && team === this.director.team) return 4;
    if (team === this.rebel) return 4;
    return this.mode === "najazd" && this.players[team]?.ai ? 4 : playerColor(team);
  }
  /** Stan relacji zmienił się poza rozkazami (reputacja ludu). */
  relationsChanged() {
    this.relRev++;
  }
  relRev = 0;
  /** Maska drużyn, przez których bramy przejdą jednostki tej drużyny. */
  /** Maska przejścia jednostki: statki liczą drogę po wodzie. */
  passOf(u) {
    const avoid = !!this.nawia?.alive && !!this.players[u.team]?.bot;
    return this.passMask(u.team) | (UNITS[u.type].ship ? NAVAL : 0) | (avoid ? AVOID : 0);
  }
  passMask(team) {
    let m = 0;
    for (let t = 0; t < this.players.length; t++) if (this.friends(team, t)) m |= 1 << t;
    return m;
  }
  /** Zgodność wstecz: numer grupy startowej. */
  allyOf(team) {
    return this.players[team]?.ally ?? -1;
  }
  visionFor(team) {
    return this.visions[team] ?? null;
  }
  /** Czy jednostka o tym numerze należy do drużyny (Korona: rozkaz liczy się jako aktywność tylko dla własnego wojska). */
  ownsUnit(team, id) {
    return this.unitById.get(id)?.team === team;
  }
  kingOf(team) {
    const id = this.kings[team];
    return id !== null ? this.unitById.get(id) : void 0;
  }
  /** Wynik z punktu widzenia drużyny. */
  outcomeFor(team) {
    if (this.endless) return this.defeated[team] ? "lose" : null;
    if (this.winners) return this.winners.includes(team) ? "win" : "lose";
    if (this.defeated[team]) return "lose";
    return null;
  }
  /** Nazwa zwycięzcy do ekranu końca gry. */
  get winnerName() {
    const w = this.winners;
    if (!w || !w.length) return null;
    if (this.mode === "najazd") return this.players[w[0]].ai ? "Horda" : "Obro\u0144cy";
    return w.map((t) => this.names[t]).join(" i ");
  }
  get over() {
    if (this.endless) return this.humanTeams().every((t) => this.defeated[t]);
    return this.winners !== null || this.players.every((p, t) => p.ai || !this.active[t] || this.defeated[t]);
  }
  /** Zmiany obiektów mapy od początku gry (klucz kafelka → obiekt), do wysłania nowym klientom. */
  objectChanges() {
    const out = [];
    for (const [k, o] of this.world.changed) out.push([k % this.world.size, Math.floor(k / this.world.size), o]);
    return out;
  }
  unit(id) {
    return this.unitById.get(id);
  }
  building(id) {
    return this.bldById.get(id);
  }
  /** Pozostały surowiec w obiekcie na kafelku. */
  resourceLeft(x, y) {
    const def = OBJECT_RES[this.world.obj(x, y)];
    if (!def) return 0;
    return this.resLeft.get(y * this.world.size + x) ?? def.amount;
  }
  // ---------- przygotowanie mapy ----------
  findSpawn(cx, cy, maxR, half = 4, nawia = false) {
    const w = this.world, gen2 = w.gen, dead = !!gen2.nawia;
    const good = (x, y, strict) => {
      if (x < 10 || y < 10 || x >= w.size - 10 || y >= w.size - 10) return false;
      if (dead && !nawia && gen2.inNawia(x, y, 12)) return false;
      const h0 = gen2.base(x, y).height;
      for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
        const b = gen2.base(x + dx, y + dy);
        if (b.height !== h0 || LAND_BAD.has(b.terrain) || b.terrain === T.SAND) return false;
        if (strict && b.terrain === T.FOREST) return false;
        if (b.terrain === T.SNOWFIELD || b.terrain === T.ICE) return false;
      }
      return true;
    };
    for (const strict of [true, false]) {
      for (let r = 0; r <= maxR; r += 3) {
        const steps = Math.max(1, Math.floor(r / 3) * 8);
        for (let i = 0; i < steps; i++) {
          const a = i / steps * Math.PI * 2;
          const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
          if (good(x, y, strict)) return [x, y];
        }
      }
    }
    return null;
  }
  placeCluster(cx, cy, obj, n) {
    const w = this.world;
    let placed = 0;
    for (let r = 0; r <= 5 && placed < n; r++) {
      for (let dy = -r; dy <= r && placed < n; dy++) for (let dx = -r; dx <= r && placed < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx, y = cy + dy;
        if (!w.inBounds(x, y) || LAND_BAD.has(w.terrain(x, y)) || w.obj(x, y) || w.walkCost(x, y) === 0) continue;
        w.setObj(x, y, obj);
        placed++;
      }
    }
  }
  prepareBase(x, y) {
    const w = this.world;
    for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) if (dx * dx + dy * dy <= 50) w.setObj(x + dx, y + dy, O.NONE);
    const a = this.rnd() * Math.PI * 2;
    const at = (ang, d) => [Math.round(x + Math.cos(ang) * d), Math.round(y + Math.sin(ang) * d)];
    this.placeCluster(...at(a, 10), O.GOLD, 5);
    this.placeCluster(...at(a + 1.6, 10), O.STONE, 5);
    this.placeCluster(...at(a + 3.2, 11), O.IRON, 5);
    this.placeCluster(...at(a + 4.7, 7), O.BUSH, 6);
  }
  /**
   * Spójne obszary lądu (etykiety) do sprawdzania, czy da się dojść z A do B: liczone zalewaniem tylko tam,
   * gdzie ktoś pyta, i tylko w czasie przygotowania gry (potem zwalniane). Zastępuje setki pełnych wyszukiwań drogi.
   */
  comp = null;
  compQ = null;
  compN = 0;
  label(x, y) {
    const w = this.world, S = w.size;
    if (!w.inBounds(x, y) || w.walkCost(x, y) <= 0) return 0;
    if (!this.comp) {
      this.comp = new Uint16Array(S * S);
      this.compQ = new Int32Array(S * S);
    }
    const comp = this.comp, q = this.compQ;
    const i0 = y * S + x;
    if (comp[i0]) return comp[i0];
    const id = this.compN = this.compN >= 65535 ? 65535 : this.compN + 1;
    let head = 0, tail = 0;
    q[tail++] = i0;
    comp[i0] = id;
    while (head < tail) {
      const i = q[head++], cx = i % S, cy = (i - cx) / S;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
        const j = ny * S + nx;
        if (comp[j] || !w.canStep(cx, cy, nx, ny)) continue;
        if (dx && dy && (w.walkCost(cx + dx, cy) <= 0 || w.walkCost(cx, cy + dy) <= 0)) continue;
        comp[j] = id;
        q[tail++] = j;
      }
    }
    return id;
  }
  /** Etykieta najbliższego przejezdnego kafelka w promieniu r (cel bywa na przeszkodzie albo przy niej). */
  labelNear(x, y, r) {
    const out = /* @__PURE__ */ new Set();
    for (let d = 0; d <= r; d++) for (let dy = -d; dy <= d; dy++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      const l = this.label(x + dx, y + dy);
      if (l) out.add(l);
    }
    return [...out];
  }
  /** Koniec przygotowań: etykiety obszarów zwalniamy (na mapie 2048 to kilkanaście MB). */
  dropLabels() {
    this.comp = null;
    this.compQ = null;
    this.compN = 0;
  }
  reachable(x0, y0, x1, y1) {
    if (this.preparing) {
      const a = this.labelNear(Math.floor(x0), Math.floor(y0), 2);
      if (!a.length) return false;
      const b = this.labelNear(Math.floor(x1), Math.floor(y1), 4);
      return b.some((l) => a.includes(l));
    }
    const r = this.coarse?.reach(Math.floor(x0), Math.floor(y0), Math.floor(x1), Math.floor(y1));
    if (r === true || r === false) return r;
    const p = findPath(this.world, x0, y0, x1, y1, 8e4);
    if (!p.length) return false;
    const ex = p[p.length - 2], ey = p[p.length - 1];
    return Math.hypot(ex - x1, ey - y1) <= 4;
  }
  /** Startowa osada albo armia drużyny. */
  startKit(team, x, y, army2) {
    const uniq = FACTION_UNIQUE[this.players[team].faction];
    const list = army2 ? [["swordsman", 10], ["crossbowman", 6], ["horseman", 4], [uniq, 3]] : [["peasant", 5], ["swordsman", 2], ["crossbowman", 1]];
    if (this.regicide) list.unshift(["king", 1]);
    if (army2) {
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) this.world.setObj(x + dx, y + dy, O.NONE);
      const g = this.spawnGroup(team, x, y, list);
      if (this.regicide) this.kings[team] = g[0]?.id ?? null;
    } else {
      this.prepareBase(x, y);
      this.addBuilding("townhall", team, x - 1, y - 1, true);
      const g = this.spawnGroup(team, x + 3, y + 3, list);
      if (this.regicide) this.kings[team] = g[0]?.id ?? null;
    }
  }
  setupDefence() {
    const w = this.world;
    const c = Math.floor(w.size / 2);
    const s = this.findSpawn(c, c, w.size / 2 - 12) ?? this.fallbackSpawn(c, c, [], 0) ?? [c, c];
    this.spawns = [s];
    const [sx, sy] = s;
    this.startKit(HUMAN, sx, sy, false);
    const D0 = Math.max(40, Math.min(100, Math.round(w.size * 0.22)));
    const a0 = this.rnd() * Math.PI * 2;
    outer: for (const [D, half] of [[D0, 4], [D0 * 0.8, 3], [D0 * 1.3, 3], [D0 * 1.7, 3], [D0 * 0.65, 3]]) {
      for (let i = 0; i < 12; i++) {
        const a = a0 + i / 12 * Math.PI * 2;
        const cx = Math.round(sx + Math.cos(a) * D), cy = Math.round(sy + Math.sin(a) * D);
        const e = this.findSpawn(cx, cy, 15, half);
        if (!e || Math.hypot(e[0] - sx, e[1] - sy) < 32) continue;
        if (!this.reachable(sx + 3, sy + 3, e[0], e[1])) continue;
        this.enemySpawn = e;
        break outer;
      }
    }
    if (this.enemySpawn) {
      const [ex, ey] = this.enemySpawn;
      this.prepareBase(ex, ey);
      this.addBuilding("townhall", ENEMY, ex - 1, ey - 1, true);
      for (const [bx, by] of [[ex + 3, ey - 1], [ex - 5, ey - 1], [ex - 1, ey + 3], [ex - 1, ey - 5]]) {
        if (this.canPlace("barracks", bx, by)) {
          this.addBuilding("barracks", ENEMY, bx, by, true);
          break;
        }
      }
      this.spawnGroup(ENEMY, ex + 2, ey + 3, [["swordsman", 3], ["crossbowman", 2]]);
      this.spawns.push(this.enemySpawn);
    }
  }
  /** Bazy rozstawione na okręgu wokół punktu, wzajemnie osiągalne. */
  ringSpawns(n, R, minGap) {
    const w = this.world, c = w.size / 2;
    let best = [];
    const N = w.gen.nawia, fair = !!N && n >= 2;
    const edge = (p) => Math.hypot(p[0] - N.x, p[1] - N.y) - N.r;
    const near = N ? Math.min(40, Math.max(18, w.size * 0.09)) : 0;
    const unfair = (f) => {
      const d = f.map(edge);
      return Math.max(0, near - Math.min(...d)) * 4 + (Math.max(...d) - Math.min(...d));
    };
    let bestScore = Infinity;
    const S = w.size, centers = [[c, c, R]];
    if (fair) {
      const fit = (x, y) => Math.min(R, x - 14, y - 14, S - 14 - x, S - 14 - y);
      const rn = fit(N.x, N.y), mx = (c + N.x) / 2, my = (c + N.y) / 2, rm = fit(mx, my);
      if (rn >= N.r + near + 8) centers.push([N.x, N.y, rn]);
      if (rm >= N.r + near + 8 - Math.hypot(mx - N.x, my - N.y)) centers.push([mx, my, rm]);
    }
    for (let attempt = 0; attempt < (fair ? 12 * centers.length : 8) && (fair || best.length < n); attempt++) {
      const rot = this.rnd() * Math.PI * 2;
      const [cx, cy, R0] = centers[attempt % centers.length];
      const k = Math.floor(attempt / centers.length);
      const r = fair ? Math.max(N.r + near + 6 - Math.hypot(cx - N.x, cy - N.y), R0 * [1, 0.85, 0.7, 0.58][k % 4]) : R0 * (k % 8 < 4 ? 1 : 0.75);
      const found = [];
      for (let i = 0; i < n; i++) {
        const a = rot + i / n * Math.PI * 2;
        const p = this.findSpawn(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), Math.round(Math.max(12, R * 0.45)), 3);
        const gap = fair ? Math.min(minGap, Math.max(minGap * 0.4, 1.6 * r * Math.sin(Math.PI / n))) : minGap;
        if (!p || found.some((f) => Math.hypot(f[0] - p[0], f[1] - p[1]) < gap)) break;
        if (found.length && !this.reachable(found[0][0], found[0][1], p[0], p[1])) break;
        found.push(p);
      }
      if (fair && found.length === n) {
        const sc = unfair(found);
        if (best.length < n || sc < bestScore) {
          best = found;
          bestScore = sc;
        }
        if (sc < w.size * 0.03) break;
      } else if (found.length > best.length) best = found;
    }
    for (let i = best.length; i < n; i++) {
      const a = i / n * Math.PI * 2;
      const ix = c + Math.cos(a) * R * 0.75, iy = c + Math.sin(a) * R * 0.75;
      best.push(this.fallbackSpawn(ix, iy, best, minGap) ?? [Math.round(c + Math.cos(a) * R * 0.5), Math.round(c + Math.sin(a) * R * 0.5)]);
    }
    return best;
  }
  fallbackSpawn(ix, iy, taken, minGap) {
    const w = this.world, cand = [];
    for (let y = 12; y < w.size - 12; y += 6) for (let x = 12; x < w.size - 12; x += 6) if (!w.gen.inNawia(x, y, 12)) cand.push([x, y, Math.hypot(x - ix, y - iy)]);
    cand.sort((p, q) => p[2] - q[2]);
    const land = new Uint8Array(w.size * w.size);
    if (taken.length) {
      const n = w.size, q = [taken[0][1] * n + taken[0][0]];
      land[q[0]] = 1;
      for (let h = 0; h < q.length; h++) {
        const k = q[h], x = k % n, y = (k - x) / n;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = x + dx, Y = y + dy, K = Y * n + X;
          if (X < 0 || Y < 0 || X >= n || Y >= n || land[K]) continue;
          if (TERRAIN[w.terrain(X, Y)].cost === 0 || Math.abs(w.height(X, Y) - w.height(x, y)) > 1) continue;
          land[K] = 1;
          q.push(K);
        }
      }
    }
    for (const [gap, half] of [[minGap, 3], [minGap * 0.6, 3], [12, 2], [8, 1]]) {
      for (const [x, y] of cand) {
        if (taken.some((f) => Math.hypot(f[0] - x, f[1] - y) < gap)) continue;
        const p = this.findSpawn(x, y, 3, half);
        if (!p || taken.some((f) => Math.hypot(f[0] - p[0], f[1] - p[1]) < gap)) continue;
        if (taken.length && !land[p[1] * w.size + p[0]]) continue;
        return p;
      }
    }
    return null;
  }
  /** Mecz wieloosobowy: każdy na każdego. */
  setupMatch(n) {
    const w = this.world;
    const R = Math.max(28, Math.min(w.size / 2 - 16, w.size * 0.36));
    this.spawns = this.ringSpawns(n, R, Math.max(28, w.size * 0.2));
    this.spawns.forEach(([x, y], team) => this.startKit(team, x, y, this.mode === "bitwa"));
    for (const p of this.players) if (p.bot === "trudny") for (const r of RES_LIST) p.res[r] += 100;
    if (this.mode === "bitwa") this.players.forEach((p, t) => {
      if (this.contender(t)) {
        p.techs.push(...ERA_TECHS);
        this.applyMods(t);
      }
    });
  }
  /** Najazd Hord: osady graczy blisko siebie w środku mapy, Horda nadchodzi z daleka. */
  setupHorde(humans, waves) {
    const w = this.world;
    const R = humans === 1 ? 0 : Math.max(13, Math.min(24, w.size * 0.08));
    this.spawns = humans === 1 ? [this.findSpawn(w.size / 2, w.size / 2, w.size / 2 - 12) ?? this.fallbackSpawn(w.size / 2, w.size / 2, [], 0) ?? [w.size / 2, w.size / 2]] : this.ringSpawns(humans, R, 14);
    this.spawns.forEach(([x, y], team2) => {
      this.startKit(team2, x, y, false);
      this.players[team2].res.stone += 150;
      this.players[team2].res.wood += 100;
    });
    const team = humans;
    this.horde.team = team;
    this.horde.total = Math.max(1, waves);
    this.horde.next = Math.max(150, this.peaceUntil);
    const cx = this.spawns.reduce((s, p) => s + p[0], 0) / humans, cy = this.spawns.reduce((s, p) => s + p[1], 0) / humans;
    const D = Math.max(55, Math.min(120, w.size * 0.42));
    const a0 = this.rnd() * Math.PI * 2;
    const farFromBases = (p) => this.spawns.every((sp) => Math.hypot(sp[0] - p[0], sp[1] - p[1]) >= 45);
    for (const k of [1, 0.85, 0.7]) {
      for (let i = 0; i < 12 && this.horde.spawns.length < 6; i++) {
        const a = a0 + i / 12 * Math.PI * 2;
        const p = this.findSpawn(Math.round(cx + Math.cos(a) * D * k), Math.round(cy + Math.sin(a) * D * k), 10, 2);
        if (!p || !farFromBases(p) || this.horde.spawns.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 30)) continue;
        const path = findPath(this.world, this.spawns[0][0] + 3, this.spawns[0][1] + 3, p[0], p[1], 8e4);
        if (path.length < 2) continue;
        const ex = path[path.length - 2], ey = path[path.length - 1];
        if (Math.hypot(ex - p[0], ey - p[1]) > 4) continue;
        this.horde.spawns.push([ex, ey]);
      }
      if (this.horde.spawns.length >= 3) break;
    }
    if (!this.horde.spawns.length) this.horde.spawns.push([Math.round(cx + D * 0.5), Math.round(cy)]);
    this.enemySpawn = this.horde.spawns[0];
  }
  createUnit(type, team, tx, ty) {
    const u = {
      id: this.nextId++,
      type,
      team,
      x: tx + 0.5,
      y: ty + 0.5,
      z: this.world.surface(tx + 0.5, ty + 0.5),
      path: [],
      pathIndex: 0,
      pathWait: false,
      dir: 2,
      walk: 0,
      moving: false,
      working: false,
      hp: UNITS[type].hp,
      cd: 0,
      order: IDLE,
      carry: null,
      carryN: 0,
      timer: 0,
      think: this.rnd() * 0.4,
      goal: -1,
      stuck: 0,
      blocked: 0,
      lastX: tx + 0.5,
      lastY: ty + 0.5,
      maxHp: UNITS[type].hp,
      xp: 0,
      rank: 0,
      age: 0,
      stock: UNITS[type].animal?.meat ?? 0,
      trickle: 0,
      home: -1,
      hx: tx,
      hy: ty,
      lvl: UNITS[type].hero ? 1 : 0,
      mana: UNITS[type].caster ? 40 : 0,
      items: [],
      scd: [0, 0, 0, 0],
      bAtk: 0,
      bSlow: 0,
      bHaste: 0,
      life: 0,
      charge: false
    };
    if (u.lvl) u.mana = this.maxManaOf(u);
    u.maxHp = this.maxHpOf(u);
    u.hp = u.maxHp;
    if (UNITS[type].animal) u.stock = Math.round(UNITS[type].animal.meat * this.players[team].mods.animalYield);
    this.units.push(u);
    this.unitById.set(u.id, u);
    return u;
  }
  spawnGroup(team, ax, ay, list) {
    const total = list.reduce((s, [, n]) => s + n, 0);
    const spots = reachableTilesAround(this.world, ax, ay, total, 14, this.passMask(team));
    const out = [];
    let i = 0;
    for (const [type, n] of list) for (let k = 0; k < n && i < spots.length; k++, i++) {
      const u = this.createUnit(type, team, spots[i][0], spots[i][1]);
      u.dir = team ? 6 : 2;
      out.push(u);
    }
    return out;
  }
  addBuilding(kind, team, x, y, done) {
    const def = BUILDINGS[kind];
    const maxHp = bldMaxHp(kind, this.players[team]?.faction);
    const b = {
      id: this.nextId++,
      kind,
      team,
      x,
      y,
      size: def.size,
      maxHp,
      hp: done ? maxHp : Math.ceil(maxHp * 0.1),
      progress: done ? 1 : 0,
      done,
      queue: [],
      qt: 0,
      rally: null,
      stalled: false,
      research: null,
      rt: 0
    };
    if (def.wall || def.gate) {
      b.maxHp = Math.round(b.maxHp * this.players[team].mods.wallHp);
      b.hp = done ? b.maxHp : Math.ceil(b.maxHp * 0.1);
    } else if (FORTS.has(kind) && this.players[team]?.mods.fortHp !== 1) {
      b.maxHp = Math.round(b.maxHp * this.players[team].mods.fortHp);
      b.hp = done ? b.maxHp : Math.ceil(b.maxHp * 0.1);
    }
    const block = def.gate ? team : true;
    if (!def.walkable) for (let dy = 0; dy < def.size; dy++) for (let dx = 0; dx < def.size; dx++) this.world.setBlock(x + dx, y + dy, block);
    this.buildings.push(b);
    this.bldById.set(b.id, b);
    this.gridAddBuilding(b);
    return b;
  }
  removeBuilding(b) {
    this.bldById.delete(b.id);
    if (!BUILDINGS[b.kind].walkable) for (let dy = 0; dy < b.size; dy++) for (let dx = 0; dx < b.size; dx++) this.world.setBlock(b.x + dx, b.y + dy, false);
    for (const k of this.bucketsOf(b)) {
      const a = this.bgrid.get(k);
      if (a) {
        const i = a.indexOf(b);
        if (i >= 0) a.splice(i, 1);
      }
    }
  }
  canPlace(kind, x, y, team = 0) {
    return canPlaceAt(this.world, this.buildings, this.units, kind, x, y, team);
  }
  // ---------- siatka przestrzenna ----------
  bucket(x, y) {
    return Math.floor(y / CELL) * this.gridCols + Math.floor(x / CELL);
  }
  bucketsOf(b) {
    const out = [];
    for (let by = Math.floor(b.y / CELL); by <= Math.floor((b.y + b.size - 1) / CELL); by++)
      for (let bx = Math.floor(b.x / CELL); bx <= Math.floor((b.x + b.size - 1) / CELL); bx++) out.push(by * this.gridCols + bx);
    return out;
  }
  gridAddBuilding(b) {
    for (const k of this.bucketsOf(b)) {
      const a = this.bgrid.get(k);
      if (a) a.push(b);
      else this.bgrid.set(k, [b]);
    }
  }
  rebuildGrid() {
    for (const a of this.ugrid.values()) a.length = 0;
    for (const u of this.units) {
      const k = this.bucket(u.x, u.y);
      const a = this.ugrid.get(k);
      if (a) a.push(u);
      else this.ugrid.set(k, [u]);
    }
  }
  /** Jednostki w promieniu r od punktu (przybliżone kubełkami, dokładny dystans liczy wołający). */
  unitsNear(x, y, r) {
    const c = this.gridCols, out = this.nearBuf;
    out.length = 0;
    for (let by = Math.max(0, Math.floor((y - r) / CELL)); by <= Math.min(c - 1, Math.floor((y + r) / CELL)); by++)
      for (let bx = Math.max(0, Math.floor((x - r) / CELL)); bx <= Math.min(c - 1, Math.floor((x + r) / CELL)); bx++) {
        const a = this.ugrid.get(by * c + bx);
        if (a) for (let i = 0; i < a.length; i++) out.push(a[i]);
      }
    return out;
  }
  nearBuf = [];
  *buildingsNear(x, y, r) {
    const c = this.gridCols, seen = /* @__PURE__ */ new Set();
    for (let by = Math.max(0, Math.floor((y - r) / CELL)); by <= Math.min(c - 1, Math.floor((y + r) / CELL)); by++)
      for (let bx = Math.max(0, Math.floor((x - r) / CELL)); bx <= Math.min(c - 1, Math.floor((x + r) / CELL)); bx++) {
        const a = this.bgrid.get(by * c + bx);
        if (a) {
          for (const b of a) if (!seen.has(b.id)) {
            seen.add(b.id);
            yield b;
          }
        }
      }
  }
  // ---------- komunikaty i ekonomia ----------
  msg(team, text, kind = "info", at) {
    if (this.messages.some((m) => m.team === team && m.text === text && this.time - m.t < 2)) return;
    this.messages.push({ text, t: this.time, kind, team, x: at?.[0], y: at?.[1] });
    if (kind === "story" && !this.chronicle.posting) this.chronicle.news(this, team, text, at);
    if (this.messages.length > 300) this.messages.splice(0, this.messages.length - 150);
  }
  afford(team, c, quiet = false) {
    const p = this.players[team];
    for (const r of RES_LIST) if ((c[r] || 0) > p.res[r]) {
      if (!quiet) this.msg(team, `Za ma\u0142o ${RES_GENITIVE[r]}: potrzeba ${costText(c)}`, "warn");
      return false;
    }
    return true;
  }
  pay(team, c, sign = 1) {
    const p = this.players[team];
    for (const r of RES_LIST) p.res[r] -= sign * (c[r] || 0);
  }
  recountPop() {
    const pop = this.players.map(() => 0), cap = this.players.map(() => 0);
    for (const u of this.units) {
      if (!UNITS[u.type].animal && u.life <= 0) pop[u.team]++;
      if (u.cargo) pop[u.team] += u.cargo.length;
    }
    for (const b of this.buildings) if (b.crew) pop[b.team] += b.crew.length;
    for (const b of this.buildings) if (b.done) cap[b.team] += BUILDINGS[b.kind].pop;
    this.players.forEach((p, t) => {
      if (cap[t] > 0) cap[t] += p.mods.pop;
    });
    this.players.forEach((p, t) => {
      p.pop = pop[t];
      p.popCap = Math.min(POP_LIMIT, cap[t]);
    });
  }
  // ---------- komendy ----------
  command(team, c) {
    if (c.t === "continue") {
      if (this.winners?.includes(team) && !this.endless && this.mode !== "najazd" && !this.missions?.mission) {
        this.endless = true;
        this.msg(-1, "Gra toczy si\u0119 dalej bez rywali: zwiedzaj krainy, oczy\u015B\u0107 Nawi\u0119, poluj na bestie i potwory, rozbudowuj kr\xF3lestwo. Zapis dzia\u0142a jak zwykle.", "story");
      }
      return;
    }
    if (this.over || team < 0 || team >= this.players.length || this.defeated[team]) return;
    const own = (ids) => ids.map((id) => this.unitById.get(id)).filter((u) => !!u && u.team === team && !(u.flee && u.flee > this.time));
    switch (c.t) {
      case "move":
      case "amove":
        this.groupMove(own(c.ids), c.x, c.y, c.t, c.form);
        break;
      case "stop":
        for (const u of own(c.ids)) this.setOrder(u, IDLE);
        break;
      case "garrison": {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.done || !BUILDINGS[b.kind].crew) break;
        for (const u of own(c.ids)) if (this.canCrew(u)) this.setOrder(u, { k: "garrison", bld: b.id });
        break;
      }
      case "ungarrison": {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team) this.releaseCrew(b);
        break;
      }
      case "evening": {
        if (!this.war || this.over) break;
        this.war.update(this);
        this.chronicle.session(this, this.war.s.evening, false, this.war.report(this));
        this.war.s.evening++;
        break;
      }
      case "sortie": {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team && b.crew?.length) this.sortie(b);
        break;
      }
      case "seatrade": {
        const port = this.bldById.get(c.bld);
        const who = port && tradePartner(this, team, port);
        if (!port || !who) {
          this.msg(team, "Tu nie mo\u017Cna handlowa\u0107: potrzebny port ludu, kt\xF3ry nie jest wrogi, albo przysta\u0144 sojusznika", "warn");
          break;
        }
        for (const u of own(c.ids)) {
          if (UNITS[u.type].capacity === void 0) continue;
          if (u.cargo?.length) {
            this.msg(team, `${UNITS[u.type].name}: najpierw wysad\u017A wojsko, potem handluj`, "warn");
            continue;
          }
          const home = this.tradeHome(u);
          if (!home) {
            this.msg(team, "Handel: potrzebna w\u0142asna przysta\u0144 (niezablokowana), z kt\xF3rej koga b\u0119dzie kursowa\u0107", "warn");
            continue;
          }
          const dock = this.dockFor(port, u);
          if (!dock) {
            this.msg(team, `Handel: koga nie dop\u0142ynie do portu (${who.name})`, "warn");
            continue;
          }
          this.setOrder(u, { k: "trade", port: port.id, home: home.id, leg: 0, dx: dock[0], dy: dock[1], trips: 0, earned: 0 });
          this.pathTo(u, dock[0], dock[1]);
        }
        break;
      }
      case "board": {
        const ship = this.unitById.get(c.ship);
        if (!ship || ship.team !== team || !UNITS[ship.type].capacity) break;
        for (const u of own(c.ids)) if (!UNITS[u.type].ship && !UNITS[u.type].animal && u !== ship) this.setOrder(u, { k: "board", ship: ship.id });
        break;
      }
      case "unload":
        for (const u of own(c.ids)) if (UNITS[u.type].capacity) {
          if (c.x < 0) {
            this.unload(u);
            continue;
          }
          for (const v of this.units) if (v.order.k === "board" && v.order.ship === u.id) this.setOrder(v, IDLE);
          const spot = this.landingSpot(u.team, c.x, c.y, u);
          if (!spot) {
            if (!this.players[team].ai) this.msg(team, `${UNITS[u.type].name}: nie dop\u0142ynie do brzegu w tym miejscu (inne morze albo jezioro)`, "warn", [c.x, c.y]);
            continue;
          }
          const [x, y] = spot;
          this.setOrder(u, { k: "unload", x, y });
          this.pathTo(u, x, y);
        }
        break;
      case "attack": {
        const tu = c.unit !== void 0 ? this.unitById.get(c.unit) : void 0;
        const tb = c.bld !== void 0 ? this.bldById.get(c.bld) : void 0;
        if (tu && !this.isEnemy(tu.team, team) || tb && !this.isEnemy(tb.team, team) || !tu && !tb) break;
        if (this.truce(team, (tu ?? tb).team)) {
          this.truceNote(team, (tu ?? tb).team);
          break;
        }
        for (const u of own(c.ids)) if (!UNITS[u.type].civil) this.setOrder(u, { k: "attack", unit: c.unit, bld: c.bld, auto: false });
        break;
      }
      case "assign":
        if (RES_LIST.includes(c.res) && Number.isFinite(c.n)) assign(this, team, c.res, Math.max(-50, Math.min(50, Math.round(c.n))));
        break;
      case "retreat":
        this.players[team].retreat = !!c.on;
        break;
      case "rumour":
        this.legends?.buy(this, team);
        break;
      case "crusade":
        if (Number.isFinite(c.target)) this.legends?.proclaim(this, team, Math.round(c.target));
        break;
      case "pilgrim":
        if ((c.kind === "s" || c.kind === "t") && Number.isFinite(c.dest)) this.legends?.sendPilgrims(this, team, c.kind, Math.round(c.dest));
        break;
      case "learn": {
        const u = this.unitById.get(c.id), ch = u ? HERO_CHOICE[u.type] : void 0;
        if (!u || u.team !== team || !ch || !ch.includes(c.spell) || u.learn || u.lvl < HERO_CHOICE_LEVEL) break;
        u.learn = c.spell;
        this.msg(team, `${UNITS[u.type].name} poznaje czar: ${SPELLS[c.spell].name}`, "info", [Math.floor(u.x), Math.floor(u.y)]);
        break;
      }
      case "rune": {
        const b = this.bldById.get(c.bld), rn = RUNES[c.rune], P = this.players[team];
        if (!b || b.team !== team || b.kind !== "wieza" || !b.done || !rn) break;
        if (!P.techs.includes("runy")) {
          this.msg(team, "Runy: najpierw zbadaj je w wie\u017Cy mag\xF3w", "warn");
          break;
        }
        const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
        const us = this.unitsNear(cx, cy, RUNE_RADIUS + 1).filter((u) => u.team === team && u.hp > 0 && u.rune !== c.rune && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal && !UNITS[u.type].caster && u.life <= 0 && Math.hypot(u.x - cx, u.y - cy) <= RUNE_RADIUS);
        if (!us.length) {
          this.msg(team, `${rn.name}: przyprowad\u017A \u017Co\u0142nierzy pod wie\u017C\u0119 (do ${RUNE_RADIUS} kafelk\xF3w)`, "warn");
          break;
        }
        let n = 0;
        for (const u of us) {
          if (!this.afford(team, rn.cost, true)) break;
          this.pay(team, rn.cost);
          u.rune = c.rune;
          n++;
          this.fx(EFFECT.runa, u.x, u.y, 0.6);
        }
        if (n) this.msg(team, `${rn.name} na broni: ${n} ${n === 1 ? "\u017Co\u0142nierz" : "\u017Co\u0142nierzy"}${n < us.length ? ` (na reszt\u0119 zabrak\u0142o surowc\xF3w: ${costText(rn.cost)} za ka\u017Cdego)` : ""}`, "info");
        else this.msg(team, `${rn.name}: za ma\u0142o surowc\xF3w (${costText(rn.cost)} za ka\u017Cdego \u017Co\u0142nierza)`, "warn");
        break;
      }
      case "useitem": {
        const u = this.unitById.get(c.id);
        if (!u || u.team !== team || !u.lvl || u.hp <= 0) break;
        const it = u.items[c.slot];
        if (!it || !ITEMS[it].use) break;
        u.items.splice(c.slot, 1);
        if (it === "mikstura") {
          u.hp = Math.min(this.maxHpOf(u), u.hp + 350);
          this.fx(EFFECT.leczenie, u.x, u.y, 1);
        } else if (it === "eliksir") {
          u.mana = Math.min(this.maxManaOf(u), u.mana + 100);
          this.fx(EFFECT.poziom, u.x, u.y, 1);
        } else if (it === "zwoj") {
          for (const v of this.unitsNear(u.x, u.y, 4.5)) if (v.hp > 0 && this.isEnemy(v.team, team) && !UNITS[v.type].animal && Math.hypot(v.x - u.x, v.y - u.y) <= 3.5) {
            this.hitUnit(v, damage(90, this.armorOf(v)), u);
            this.stun(v, 2);
          }
          this.fx(EFFECT.grom, u.x, u.y, 3.5);
        }
        this.heroStats(u);
        break;
      }
      case "steward": {
        const want = {};
        for (const r of RES_LIST) want[r] = Math.max(0, Math.min(500, Math.round(Number(c.want?.[r]) || 0)));
        this.players[team].steward = { on: !!c.on, want, rest: c.rest && RES_LIST.includes(c.rest) ? c.rest : null };
        break;
      }
      case "capture": {
        const tb = this.bldById.get(c.bld);
        if (!tb || !this.isEnemy(tb.team, team)) break;
        if (this.truce(team, tb.team)) {
          this.truceNote(team, tb.team);
          break;
        }
        if (!this.capturable(tb, team)) {
          this.msg(team, tb.done ? "Tego budynku nie da si\u0119 przej\u0105\u0107" : "Budowy nie da si\u0119 przej\u0105\u0107, tylko zburzy\u0107", "warn");
          break;
        }
        const us = own(c.ids).filter((u) => canCapture(u.type));
        if (!us.length) {
          this.msg(team, "Budynki przejmuje wojsko (nie ch\u0142opi, mnisi ani zwierz\u0119ta)", "warn");
          break;
        }
        for (const u of us) this.setOrder(u, { k: "attack", bld: tb.id, auto: false, cap: true });
        break;
      }
      case "gather": {
        const us = own(c.ids);
        const fish = this.world.obj(c.x, c.y) === O.FISH;
        const gatherers = us.filter((u) => fish ? UNITS[u.type].fisher : UNITS[u.type].gatherer);
        const others = us.filter((u) => !gatherers.includes(u));
        const an = c.animal !== void 0 ? this.unitById.get(c.animal) : void 0;
        if (an && (an.team === team || an.team === this.beastTeam && an.team >= 0) && UNITS[an.type].animal) {
          if (an.age < UNITS[an.type].animal.grow) {
            this.msg(team, `${UNITS[an.type].name} jeszcze nie doros\u0142a`, "warn");
            break;
          }
          for (const u of gatherers) this.setOrder(u, { k: "gather", x: Math.floor(an.x), y: Math.floor(an.y), res: "food", animal: an.id, phase: "go" });
          break;
        }
        const farm = this.buildings.find((b) => b.kind === "farm" && b.team === team && b.done && c.x >= b.x && c.y >= b.y && c.x < b.x + 3 && c.y < b.y + 3);
        const def = OBJECT_RES[this.world.obj(c.x, c.y)];
        for (const u of gatherers) {
          if (farm) this.setOrder(u, { k: "gather", x: farm.x + 1, y: farm.y + 1, res: "food", farm: farm.id, phase: "go" });
          else if (def) this.setOrder(u, { k: "gather", x: c.x, y: c.y, res: def.res, phase: "go" });
        }
        if (others.length) this.groupMove(others, c.x, c.y, "move");
        break;
      }
      case "build": {
        const workers = own(c.ids).filter((u) => UNITS[u.type].gatherer);
        if (!workers.length || !BUILDINGS[c.kind] || BUILDINGS[c.kind].wall) break;
        const def = BUILDINGS[c.kind];
        if (def.nation) break;
        if (!this.epochOk(team, def.epoch)) {
          this.msg(team, `${def.name}: potrzebna epoka ${EPOCHS[def.epoch].name}`, "warn");
          break;
        }
        if (!this.canPlace(c.kind, c.x, c.y, team)) {
          this.msg(team, "Nie mo\u017Cna tu budowa\u0107", "warn");
          break;
        }
        if (!this.afford(team, def.cost)) break;
        this.pay(team, def.cost);
        if (def.gate) {
          const wall = this.buildings.find((b2) => b2.kind === "wall" && b2.team === team && b2.x === c.x && b2.y === c.y);
          if (wall) {
            wall.hp = 0;
            this.removeBuilding(wall);
            this.buildings = this.buildings.filter((b2) => b2 !== wall);
          }
        }
        const b = this.addBuilding(c.kind, team, c.x, c.y, false);
        for (const u of workers) this.setOrder(u, { k: "build", bld: b.id });
        break;
      }
      case "wall": {
        const workers = own(c.ids).filter((u) => UNITS[u.type].gatherer);
        if (!workers.length) break;
        const cost = BUILDINGS.wall.cost;
        const placed = [];
        let poor = false;
        for (const [x, y] of wallLine(c.x0, c.y0, c.x1, c.y1)) {
          if (!this.canPlace("wall", x, y, team)) continue;
          if (!this.afford(team, cost, true)) {
            poor = true;
            break;
          }
          this.pay(team, cost);
          placed.push(this.addBuilding("wall", team, x, y, false));
        }
        if (poor) this.msg(team, `Za ma\u0142o kamienia na ca\u0142y mur: postawiono ${placed.length} odcink\xF3w`, "warn");
        else if (!placed.length) {
          this.msg(team, "Nie mo\u017Cna tu postawi\u0107 muru", "warn");
          break;
        }
        for (const u of workers) {
          let best = placed[0], bd = Infinity;
          for (const b of placed) {
            const d = (b.x - u.x) ** 2 + (b.y - u.y) ** 2;
            if (d < bd) {
              bd = d;
              best = b;
            }
          }
          if (best) this.setOrder(u, { k: "build", bld: best.id });
        }
        break;
      }
      case "help": {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team) break;
        if (b.done && b.hp >= b.maxHp && !b.fire) break;
        for (const u of own(c.ids)) if (UNITS[u.type].gatherer) this.setOrder(u, { k: "build", bld: b.id, rep: b.done });
        break;
      }
      case "train": {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.done || !BUILDINGS[b.kind].trains?.includes(c.unit)) break;
        const faithUnit = b.kind === "swiatynia" && this.players[team].faith && FAITHS[this.players[team].faith].unit === c.unit;
        if (!faithUnit && !canTrain(c.unit, this.players[team].faction) && !(b.fac && canTrain(c.unit, b.fac))) break;
        if (!this.epochOk(team, UNITS[c.unit].epoch)) {
          this.msg(team, `${UNITS[c.unit].name}: potrzebna epoka ${EPOCHS[UNITS[c.unit].epoch].name}`, "warn");
          break;
        }
        if (UNITS[c.unit].hero && this.hasHero(team)) {
          this.msg(team, "Mo\u017Cesz mie\u0107 tylko jednego bohatera naraz", "warn");
          break;
        }
        if (b.queue.length >= QUEUE_LIMIT) {
          this.msg(team, "Kolejka jest pe\u0142na", "warn");
          break;
        }
        if (!this.unitUnlocked(team, c.unit)) {
          this.msg(team, `${UNITS[c.unit].name}: najpierw zbadaj ${TECHS[UNITS[c.unit].tech].name}`, "warn");
          break;
        }
        const uc = unitCost(c.unit, this.players[team].mods);
        if (!this.afford(team, uc)) break;
        this.pay(team, uc);
        if (!b.qc || b.qc.length !== b.queue.length) b.qc = b.queue.map((t) => unitCost(t, this.players[team].mods));
        b.qc.push(uc);
        b.queue.push(c.unit);
        break;
      }
      case "cancel": {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.queue.length) break;
        const paid = b.qc && b.qc.length === b.queue.length ? b.qc.pop() : null;
        const ut = b.queue.pop();
        this.pay(team, paid ?? unitCost(ut, this.players[team].mods), -1);
        if (!b.queue.length) b.qt = 0;
        break;
      }
      case "rally": {
        const b = this.bldById.get(c.bld);
        if (b && b.team === team) b.rally = [c.x, c.y];
        break;
      }
      case "research": {
        const b = this.bldById.get(c.bld), tech = TECHS[c.tech];
        const P = this.players[team];
        if (!b || b.team !== team || !b.done || !tech || !BUILDINGS[b.kind].research?.includes(c.tech) || b.research) break;
        if (P.techs.includes(c.tech) || this.buildings.some((o) => o.team === team && o.research === c.tech)) break;
        if (tech.req && !P.techs.includes(tech.req)) {
          this.msg(team, `Najpierw: ${TECHS[tech.req].name}`, "warn");
          break;
        }
        if (tech.faith && P.faith !== tech.faith) break;
        if (tech.faction && P.faction !== tech.faction) break;
        if (tech.group && (P.techs.some((x) => TECHS[x].group === tech.group) || this.buildings.some((o) => o.team === team && o.research && TECHS[o.research].group === tech.group))) {
          this.msg(team, `${tech.name}: doktryn\u0119 z tej epoki ju\u017C wybrano`, "warn");
          break;
        }
        if (!this.epochOk(team, tech.epoch)) {
          this.msg(team, `${tech.name}: potrzebna epoka ${EPOCHS[tech.epoch].name}`, "warn");
          break;
        }
        if (tech.era) {
          if (tech.era !== epochOf(P) + 1) break;
          const miss = eraNeeds(this, team, tech.era).filter((n) => !n.ok);
          if (miss.length) {
            this.msg(team, `Jeszcze nie: ${miss.map((n) => n.text).join("; ")}`, "warn");
            break;
          }
        }
        if (!this.afford(team, tech.cost)) break;
        this.pay(team, tech.cost);
        b.research = c.tech;
        b.rt = 0;
        break;
      }
      case "unresearch": {
        const b = this.bldById.get(c.bld);
        if (!b || b.team !== team || !b.research) break;
        this.pay(team, TECHS[b.research].cost, -1);
        b.research = null;
        b.rt = 0;
        break;
      }
      case "diplo": {
        if (this.mode !== "podboj" && this.mode !== "bitwa") break;
        const to = c.to;
        if (to === team || !this.players[to] || this.defeated[to]) break;
        if (this.players[to].bot) {
          if (c.ally) this.msg(team, `${this.names[to]} nie zawiera sojuszy`, "warn");
          break;
        }
        if (this.players[to].ai) break;
        const before = this.friends(team, to);
        this.allied[team][to] = !!c.ally;
        const after = this.friends(team, to);
        if (c.ally && !after) {
          this.msg(to, `${this.names[team]} proponuje sojusz (Dyplomacja: odpowiedz \u201ESojusz\u201D)`, "info");
          this.msg(team, `Zaproponowano sojusz: ${this.names[to]}`);
        } else if (!before && after) this.msg(-1, `Sojusz: ${this.names[team]} i ${this.names[to]}`, "info");
        else if (before && !after) {
          this.allied[to][team] = false;
          this.msg(-1, `${this.names[team]} zrywa sojusz z ${this.names[to]}!`, "alert");
          this.legends?.allianceBroken(this, team, to);
        }
        this.updateVision();
        this.checkVictory();
        break;
      }
      case "tribute": {
        const to = c.to, amount = Math.floor(Number(c.amount));
        const N = this.nations?.of(to);
        if (to === team || !this.players[to] || !N && !this.contender(to) || this.defeated[to] || !RES_LIST.includes(c.res) || !(amount > 0)) break;
        const P = this.players[team];
        const give = Math.min(amount, Math.floor(P.res[c.res]));
        if (give <= 0) {
          this.msg(team, `Za ma\u0142o ${RES_GENITIVE[c.res]}`, "warn");
          break;
        }
        if (N) {
          if (N.gone) break;
          P.res[c.res] -= give;
          this.nations.gift(this, N, team, c.res, give);
          break;
        }
        P.res[c.res] -= give;
        this.players[to].res[c.res] += give;
        if (give >= 100) this.deed(team, "handel", 1);
        this.msg(to, `${this.names[team]} przysy\u0142a trybut: ${give} ${RES_GENITIVE[c.res]}`, "info");
        this.msg(team, `Wys\u0142ano trybut: ${give} ${RES_GENITIVE[c.res]} dla ${this.names[to]}`);
        break;
      }
      case "cast": {
        let u = this.unitById.get(c.id);
        if (c.ids?.length) {
          const tx = Number(c.x ?? u?.x ?? 0), ty = Number(c.y ?? u?.y ?? 0);
          const ok = c.ids.map((id) => this.unitById.get(id)).filter((v) => !!v && v.team === team && v.hp > 0 && this.spellsOf(v).includes(c.spell)).filter((v) => v.mana >= SPELLS[c.spell].mana && v.scd[this.spellsOf(v).indexOf(c.spell)] <= 0).sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty));
          if (ok[0]) u = ok[0];
        }
        const spells = u && u.team === team ? this.spellsOf(u) : void 0;
        const idx = spells ? spells.indexOf(c.spell) : -1;
        if (!u || idx < 0) break;
        const sp = SPELLS[c.spell];
        if (u.scd[idx] > 0) {
          this.msg(team, `${sp.name}: odnowi si\u0119 za ${Math.ceil(u.scd[idx])} s`, "warn");
          break;
        }
        if (u.mana < sp.mana) {
          this.msg(team, `Za ma\u0142o many: ${sp.name} kosztuje ${sp.mana}`, "warn");
          break;
        }
        if (sp.target === "self") {
          this.castNow(u, c.spell, u.x, u.y);
          break;
        }
        if (sp.target === "unit") {
          const t = c.unit !== void 0 ? this.unitById.get(c.unit) : void 0;
          if (!t || t.hp <= 0 || !this.isEnemy(t.team, team) || UNITS[t.type].animal) {
            this.msg(team, `${sp.name}: wska\u017C wroga`, "warn");
            break;
          }
          this.setOrder(u, { k: "cast", spell: c.spell, x: Math.floor(t.x), y: Math.floor(t.y), unit: t.id });
          break;
        }
        const x = Math.floor(Number(c.x)), y = Math.floor(Number(c.y));
        if (!this.world.inBounds(x, y)) break;
        this.setOrder(u, { k: "cast", spell: c.spell, x, y });
        break;
      }
      case "trade": {
        const b = this.bldById.get(c.bld), P = this.players[team];
        if (!b || b.team !== team || b.kind !== "market" || !b.done || !TRADE_RES.includes(c.res)) break;
        const price = this.market[c.res];
        if (c.buy) {
          const cost = this.quote(team, price).buy;
          if (P.res.gold < cost) {
            this.msg(team, `Za ma\u0142o z\u0142ota: ${TRADE_LOT} ${RES_GENITIVE[c.res]} kosztuje ${cost}`, "warn");
            break;
          }
          P.res.gold -= cost;
          P.res[c.res] += TRADE_LOT;
          this.market[c.res] = Math.min(500, price * 1.06);
        } else {
          if (P.res[c.res] < TRADE_LOT) {
            this.msg(team, `Za ma\u0142o ${RES_GENITIVE[c.res]} na sprzeda\u017C (potrzeba ${TRADE_LOT})`, "warn");
            break;
          }
          P.res[c.res] -= TRADE_LOT;
          P.res.gold += this.quote(team, price).sell;
          this.market[c.res] = Math.max(25, price / 1.06);
        }
        this.deed(team, "handel", 1);
        break;
      }
      case "buyitem": {
        const b = this.bldById.get(c.bld), it = ITEMS[c.item];
        const shop = b && (b.kind === "market" ? MARKET_ITEMS : b.kind === "wieza" ? TOWER_ITEMS : []);
        if (!b || b.team !== team || !b.done || !it || !shop?.includes(c.item)) break;
        const h = this.heroOf(team);
        if (!h) {
          this.msg(team, "Przedmiot mo\u017Ce nosi\u0107 tylko bohater: wyszkol go w zamku", "warn");
          break;
        }
        if (h.items.length >= HERO_SLOTS) {
          this.msg(team, `Bohater ma ju\u017C ${HERO_SLOTS} przedmioty`, "warn");
          break;
        }
        const price = this.itemCost(c.item);
        if (!this.afford(team, price)) break;
        this.pay(team, price);
        this.giveItem(h, c.item);
        break;
      }
      case "choose": {
        if (this.nations && this.contender(team)) this.nations.choose(this, team, c.nation, c.option);
        break;
      }
      case "decide": {
        if (this.director && this.contender(team)) this.director.decide(this, team, c.id, c.option);
        break;
      }
      case "path": {
        const P = this.players[team], i = PATH_LIST.indexOf(c.path);
        if (i < 0 || P.dev.pts <= 0 || P.dev.lv[i] >= pathCap(epochOf(P))) break;
        P.dev.pts--;
        P.dev.lv[i]++;
        this.applyMods(team);
        this.recountPop();
        if (!P.bot) this.msg(team, `${PATHS[c.path].name}: poziom ${P.dev.lv[i]}`);
        break;
      }
      case "tournament":
        if (this.contender(team) && this.places && epochOf(this.players[team]) >= 1) this.places.tourney(this, team);
        break;
      case "buymap":
        if (this.contender(team) && this.places) this.places.buyMap(this, team);
        break;
      case "expedition":
        if (this.contender(team) && this.places) this.places.expedition(this, team, c.id, c.dest, c.ids ?? []);
        break;
      case "faith":
        if (this.contender(team) && this.buildings.some((b) => b.team === team && b.kind === "swiatynia" && b.done)) chooseFaith(this, team, c.f);
        break;
      case "patron":
        this.choosePatron(team, c.id);
        break;
      case "pray":
        this.pray(team, Number(c.x), Number(c.y));
        break;
      case "marry":
        if (this.contender(team)) marry(this, team, c.nation);
        break;
      case "heir": {
        const d = this.players[team].dyn;
        if (!d || d.heir === c.id || !d.kids.some((k) => k.id === c.id)) break;
        d.heir = c.id;
        d.heirSince = this.time;
        if (!this.players[team].bot) this.msg(team, `Dziedzic: ${d.kids.find((k) => k.id === c.id).name}. Przygotowanie do rz\u0105d\xF3w potrwa 3 minuty.`);
        break;
      }
      case "volley": {
        const P = this.players[team];
        if (!P.mods.volley || this.time < (P.volleyAt ?? 0)) break;
        const archers = own(c.ids).filter((u) => volleyable(u.type));
        if (!archers.length) break;
        for (const u of archers) {
          u.bAtk = Math.max(u.bAtk, VOLLEY_TIME);
          u.cd = 0;
        }
        P.volleyAt = this.time + VOLLEY_CD;
        this.fx(EFFECT.okrzyk, archers[0].x, archers[0].y, 0);
        break;
      }
      case "stance": {
        const s = c.s === 1 || c.s === 2 ? c.s : 0;
        for (const u of own(c.ids)) {
          u.stance = s;
          u.ax = Math.floor(u.x);
          u.ay = Math.floor(u.y);
        }
        break;
      }
      case "patrol": {
        for (const u of own(c.ids)) if (!UNITS[u.type].civil && !UNITS[u.type].gatherer) {
          this.setOrder(u, { k: "patrol", x: c.x, y: c.y, bx: Math.floor(u.x), by: Math.floor(u.y) });
        }
        break;
      }
      case "guard": {
        const tu = c.unit !== void 0 ? this.unitById.get(c.unit) : void 0;
        const tb = c.bld !== void 0 ? this.bldById.get(c.bld) : void 0;
        if (!tu && !tb || tu && !this.friends(tu.team, team) || tb && !this.friends(tb.team, team)) break;
        for (const u of own(c.ids)) if (!UNITS[u.type].civil && !UNITS[u.type].gatherer && u.id !== c.unit) this.setOrder(u, { k: "guard", unit: c.unit, bld: c.bld });
        break;
      }
      case "war": {
        const N = this.nations?.of(c.nation);
        if (N && !N.gone && this.contender(team) && !this.nations.hostile(N, team)) this.nations.declareWar(this, N, team);
        break;
      }
      case "dropitem": {
        const u = this.unitById.get(c.id);
        if (!u || u.team !== team || !UNITS[u.type].hero || !u.items[c.slot]) break;
        const [kind] = u.items.splice(c.slot, 1);
        this.loot.push({ id: this.nextId++, kind, x: Math.floor(u.x), y: Math.floor(u.y) });
        this.heroStats(u);
        break;
      }
    }
  }
  // ---------- reżyser i wydarzenia: pomocnicy ----------
  newId() {
    return this.nextId++;
  }
  canAfford(team, c) {
    const P = this.players[team];
    return RES_LIST.every((r) => (c[r] ?? 0) <= P.res[r]);
  }
  /** Jarmark: kupno taniej, sprzedaż drożej, przedmioty o 30% tańsze. */
  /** Ceny targu dla drużyny (jarmark i premia handlowa, bez zarobku na kupnie i sprzedaży w kółko). */
  quote(team, price) {
    return tradeQuote(price, !!this.director?.active("jarmark", this.time), this.players[team]?.mods.trade ?? 0);
  }
  fairBuy(team = -1) {
    return (this.director?.active("jarmark", this.time) ? 0.85 : 1) * (1 - (this.players[team]?.mods.trade ?? 0));
  }
  fairSell(team = -1) {
    return (this.director?.active("jarmark", this.time) ? 1.15 : 1) * (1 + (this.players[team]?.mods.trade ?? 0));
  }
  /** Czy drużyna jest już w epoce wymaganej przez budynek, jednostkę albo badanie (obóz, Horda i bestie bez ograniczeń). */
  epochOk(team, need) {
    const P = this.players[team];
    return !need || P.ai && !P.bot || epochOf(P) >= need;
  }
  /** Czyn w ścieżce rozwoju (tylko gracze i komputerowi rywale). */
  deed(team, path, amount) {
    const P = this.players[team];
    if (!P || !this.contender(team)) return;
    if (path === "wiara" && P.dyn?.ruler.traits.includes("pobozny")) amount *= 1.5;
    if (addDeed(P.dev, path, amount) && !P.bot) this.msg(team, `Czyny: ${PATHS[path].name} daje punkt rozwoju (do rozdania: ${P.dev.pts}). Okno \u201ERozw\xF3j\u201D.`, "info");
  }
  itemCost(item) {
    const c = ITEMS[item].cost ?? {}, k = this.director?.active("jarmark", this.time) ? 0.7 : 1;
    return Object.fromEntries(Object.entries(c).map(([r, v]) => [r, Math.round(v * k)]));
  }
  /** Bohater dostaje poziomy według zebranego doświadczenia (wędrowny bohater przychodzi doświadczony). */
  levelHero(u) {
    while (u.lvl < HERO_MAX_LEVEL && u.xp >= HERO_XP[u.lvl]) u.lvl++;
    this.heroStats(u);
    u.hp = u.maxHp;
    u.mana = this.maxManaOf(u);
  }
  // ---------- ludy niezależne: pomocnicy ----------
  /** Wpis kroniki (opowieść) dla gracza (−1: dla wszystkich). */
  story(team, text, nation, kind = "story", at) {
    this.messages.push({ text, t: this.time, kind: kind === "info" ? "story" : kind, team, x: at?.[0], y: at?.[1], n: nation });
    if (!this.chronicle.posting && (kind === "story" || kind === "info")) this.chronicle.news(this, team, text, at);
    if (this.messages.length > 300) this.messages.splice(0, this.messages.length - 150);
  }
  spawnUnits(team, x, y, list) {
    const us = this.spawnGroup(team, x, y, list);
    this.recountPop();
    return us;
  }
  vanish(u) {
    this.vanished.add(u.id);
    u.hp = 0;
  }
  transfer(u, team) {
    u.team = team;
    u.hx = Math.floor(u.x);
    u.hy = Math.floor(u.y);
    this.setOrder(u, IDLE);
    this.recountPop();
  }
  /** Płaskie miejsce na ląd w pobliżu (x, y) albo null. */
  spotFor(x, y, half = 2) {
    return this.findSpawn(x, y, 6, half);
  }
  /** Miejsce w Nawii (dla jej budowli). */
  /** Efekt powstania z martwych. */
  raise(x, y) {
    this.fx(EFFECT.przyzwanie, x, y, 1);
  }
  placeRelic(kind, x, y) {
    this.relics.push({ id: this.nextId++, kind, x, y });
  }
  nawiaSpot(x, y, maxR, half) {
    return this.findSpawn(x, y, maxR, half, true);
  }
  reachableFrom(a, b) {
    return this.reachable(a[0], a[1], b[0], b[1]);
  }
  /** Blokada przystani: wrogi okręt wojenny (galera, okręt z katapultą) w promieniu 9 kafelków. */
  blockaded(b) {
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    return this.unitsNear(cx, cy, 9).some((v) => v.hp > 0 && UNITS[v.type].ship && UNITS[v.type].ranged && this.isEnemy(v.team, b.team) && Math.hypot(v.x - cx, v.y - cy) <= 9);
  }
  /** Otwarte morze w odległości r0..r1 od punktu, połączone wodą z brzegiem przy punkcie (dla piratów). */
  seaSpotNear(x, y, r0, r1) {
    const w = this.world, home = freeTilesAround(w, x, y, 1, 8, NAVAL)[0];
    if (!home) return null;
    for (let tries = 0; tries < 30; tries++) {
      const a = this.rnd() * Math.PI * 2, r = r0 + this.rnd() * (r1 - r0);
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      let open = true;
      for (let dy = -1; dy <= 1 && open; dy++) for (let dx = -1; dx <= 1 && open; dx++) open = w.sailCost(px + dx, py + dy) > 0;
      if (!open) continue;
      const p = findPath(w, px, py, home[0], home[1], 2e4, NAVAL);
      if (p.length && Math.hypot(p[p.length - 2] - home[0], p[p.length - 1] - home[1]) < 2) return [px, py];
    }
    return null;
  }
  /** Czy da się dojść lądem (zgrubna siatka, gdy jest; inaczej A*). */
  landReach(a, b) {
    const r = this.coarse?.reach(Math.floor(a[0]), Math.floor(a[1]), Math.floor(b[0]), Math.floor(b[1]));
    return r === void 0 || r === null ? this.reachable(Math.floor(a[0]), Math.floor(a[1]), Math.floor(b[0]), Math.floor(b[1])) : r;
  }
  /** Usuwa drzewa i kamienie wokół miejsca (oprócz złota). */
  clearAround(x, y, r) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (OBJECT_RES[this.world.obj(x + dx, y + dy)]?.res !== "gold") this.world.setObj(x + dx, y + dy, O.NONE);
  }
  dropItem(kind, x, y) {
    this.loot.push({ id: this.nextId++, kind, x, y });
  }
  /** Uroczystość przy zamku (efekt na ekranie). */
  festive(team) {
    const th = this.buildings.find((b) => b.team === team && b.kind === "townhall" && b.done);
    if (th) this.fx(EFFECT.poziom, th.x + 1.5 + (this.rnd() - 0.5) * 4, th.y + 1.5 + (this.rnd() - 0.5) * 4, 1);
  }
  /** Awans o jeden stopień (turniej). */
  promote(u) {
    if (u.rank >= 3) return;
    u.rank++;
    u.xp = Math.max(u.xp, RANKS[u.rank].kills);
    const nm = this.maxHpOf(u);
    u.hp += nm - u.maxHp;
    u.maxHp = nm;
  }
  /** Powrót z wyprawy: jednostki stają przy zamku. */
  welcomeBack(team, us) {
    const home = this.homeOf(team) ?? this.spawns[team] ?? [this.world.size / 2, this.world.size / 2];
    const spots = reachableTilesAround(this.world, Math.floor(home[0]) + 3, Math.floor(home[1]) + 3, us.length, 12, this.passMask(team));
    us.forEach((u, i) => {
      const [x, y] = spots[i] ?? [Math.floor(home[0]), Math.floor(home[1])];
      u.x = x + 0.5;
      u.y = y + 0.5;
      u.z = this.world.surface(u.x, u.y);
      u.lastX = u.x;
      u.lastY = u.y;
      u.order = IDLE;
      u.path = [];
      u.pathIndex = 0;
      u.goal = -1;
      u.stuck = 0;
      u.blocked = 0;
      if (u.lvl) {
        while (u.lvl < HERO_MAX_LEVEL && u.xp >= HERO_XP[u.lvl]) u.lvl++;
        this.heroStats(u);
      }
      this.units.push(u);
      this.unitById.set(u.id, u);
    });
    this.recountPop();
  }
  /**
   * Tarcza nieobecnych (Korona): budowle drużyn, których władcy od dawna są poza grą, dostają tylko część obrażeń
   * i rzadziej się zapalają. Ustawia serwer świata; nie trafia do zapisu.
   */
  wards = /* @__PURE__ */ new Set();
  /** Kiedy (czas gry) wróg ostatnio uderzył w budowle drużyny: tarcza nie włącza się w trakcie walki. */
  hurtAt = [];
  /** Nacisk innych rodów: obrażenia przy siedzibie i budowlach, wygasające (połowa po ok. minucie): [wartość, czas]. */
  press = [];
  /** Dodaje obrażenia do nacisku drużyny. */
  pressOn(team, dmg) {
    this.press[team] = [this.pressOf(team) + dmg, this.time];
  }
  /** Bieżący nacisk (wygasa wykładniczo, stała 90 s). */
  pressOf(team) {
    const p = this.press[team];
    return p ? p[0] * Math.exp(-(this.time - p[1]) / 90) : 0;
  }
  /**
   * Ród naprawdę atakowany: co najmniej ok. 150 obrażeń od innych rodów w ostatnich minutach przy siedzibie albo budowlach.
   * Jedna rana chłopa w polu nie wystarcza (wcześniej blokowała rozejm nowych władców i wyprawy).
   */
  underAttack(team) {
    return this.pressOf(team) >= PRESS_SIEGE;
  }
  shieldUntil = [];
  /** Kto ostatnio uderzył w budowle drużyny i kiedy (komputer mści się na nim w pierwszej kolejności). */
  raidedBy = [];
  /** Namiestnicy rozłączonych graczy (gra sieciowa; nie trafiają do zapisu). */
  keepers = /* @__PURE__ */ new Map();
  /** lord: pełny przeciwnik komputerowy (Korona: ród bez władcy), nie tylko namiestnik, który się broni. */
  setKeeper(team, on, lord = false) {
    const cur = this.keepers.get(team);
    if (!on || cur && cur.keeper === lord) this.keepers.delete(team);
    if (!on) return;
    if (this.keepers.has(team) || !this.players[team] || this.players[team].bot || this.defeated[team]) return;
    const k = new SkirmishAI(team, "sredni", (this.world.gen.seedNum ^ Math.floor(this.time * 1e3)) >>> 0);
    k.keeper = !lord;
    k.delay(lord ? Math.max(this.peaceUntil, this.time + 240) : 1e9);
    this.keepers.set(team, k);
  }
  /** Drużyna buntowników przy sporze o tron (wroga wszystkim). */
  rebel = -1;
  rebelTeam() {
    return this.rebel >= 0 ? this.rebel : this.beastTeam;
  }
  /** Jednostka przechodzi na stronę innej drużyny (bunt). */
  convert(u, team) {
    u.team = team;
    u.order = IDLE;
    u.path = [];
    u.pathIndex = 0;
    u.moving = false;
    u.stance = 0;
    u.maxHp = this.maxHpOf(u);
    u.hp = Math.min(u.hp, u.maxHp);
    this.recountPop();
  }
  homeOf(team) {
    const th = this.buildings.find((b) => b.team === team && b.kind === "townhall");
    if (th) return [th.x + 1, th.y + th.size + 1];
    const u = this.units.find((v) => v.team === team);
    return u ? [Math.floor(u.x), Math.floor(u.y)] : this.spawns[team] ?? null;
  }
  tryPay(team, c) {
    if (!this.afford(team, c)) return false;
    this.pay(team, c);
    return true;
  }
  grantTech(team, tech) {
    const P = this.players[team];
    if (P.techs.includes(tech)) return;
    P.techs.push(tech);
    this.applyMods(team);
  }
  giveItemTo(team, item) {
    const h = this.heroOf(team);
    if (h && h.items.length < HERO_SLOTS) {
      this.giveItem(h, item);
      return;
    }
    const home = this.homeOf(team);
    if (home) {
      this.loot.push({ id: this.nextId++, kind: item, x: home[0], y: home[1] });
      this.msg(team, `${ITEMS[item].name} czeka przed zamkiem na bohatera`, "info", home);
    }
  }
  /** Odsłania legowiska artefaktów (mapa z kroniki albo od beduinów). */
  revealRelics(team) {
    const v = this.visions[team];
    for (const r of this.relics) {
      if (v) v.exploreDisc(r.x, r.y, 6);
      this.story(team, `Na mapie: ${ARTIFACTS[r.kind].name} (${r.x}, ${r.y})`, -1, "story", [r.x, r.y]);
    }
  }
  /** Czary jednostki: bohater (trzy własne i czwarty z wyboru), czarodziej (zbadane w wieży magów). */
  spellsOf(u) {
    const d = UNITS[u.type];
    if (d.hero) return u.learn ? [...d.hero, u.learn] : d.hero;
    if (d.caster) {
      const T2 = this.players[u.team].techs;
      return TOWER_SPELLS.filter(([t]) => T2.includes(t)).map(([, sp]) => sp);
    }
    return [];
  }
  /** Ogłuszenie albo kamień; bossy otrząsają się trzy razy szybciej. */
  stun(v, s) {
    if (UNITS[v.type].boss) s /= 3;
    v.bStun = Math.max(v.bStun ?? 0, s);
    v.moving = false;
    v.path = [];
    v.pathIndex = 0;
  }
  /** Czarodziej sam rzuca czar, gdy jest okazja (leczenie rannych, ogień w skupisko, kamień na silnego wroga). */
  autoCast(u) {
    const o = u.order;
    if (o.k === "move" || o.k === "cast" || u.bStun) return;
    const spells = this.spellsOf(u);
    if (!spells.length) return;
    const ready = (sp) => u.mana >= SPELLS[sp].mana && u.scd[spells.indexOf(sp)] <= 0;
    const near = this.unitsNear(u.x, u.y, 9).filter((v) => v.hp > 0 && !UNITS[v.type].animal);
    const foes = near.filter((v) => this.isEnemy(v.team, u.team) && !(this.time < this.peaceUntil && this.contender(v.team) && this.contender(u.team)));
    const pick2 = (sp) => {
      const S = SPELLS[sp], inR = (v) => Math.hypot(v.x - u.x, v.y - u.y) <= S.range;
      if (sp === "leczenie") {
        const hurt = near.filter((v) => this.friends(v.team, u.team) && v.hp < v.maxHp * 0.6 && inR(v));
        let best = null, bn = 0;
        for (const v of hurt) {
          const n = hurt.filter((w) => Math.hypot(w.x - v.x, w.y - v.y) <= S.radius).length;
          if (n > bn) {
            bn = n;
            best = v;
          }
        }
        return best && (bn >= 2 || best.lvl > 0 && best.hp < best.maxHp * 0.4) ? [best.x, best.y] : null;
      }
      if (sp === "kula" || sp === "burza") {
        let best = null, bn = 0;
        for (const v of foes) {
          if (!inR(v)) continue;
          const n = foes.filter((w) => Math.hypot(w.x - v.x, w.y - v.y) <= S.radius).length;
          if (n > bn) {
            bn = n;
            best = v;
          }
        }
        return best && bn >= 3 ? [best.x, best.y] : null;
      }
      if (sp === "kamien") {
        const t = foes.filter((v) => inR(v) && !v.bStun && !v.air && (v.maxHp >= 300 || v.lvl > 0)).sort((a, b) => b.maxHp - a.maxHp)[0];
        return t ? [t.x, t.y, t.id] : null;
      }
      return null;
    };
    for (const sp of ["leczenie", "kamien", "burza", "kula"]) {
      if (!spells.includes(sp) || !ready(sp)) continue;
      const t = pick2(sp);
      if (!t) continue;
      const prev = o;
      this.castNow(u, sp, t[0], t[1], t[2]);
      if (prev.k !== "idle" && prev.k !== "attack") this.setOrder(u, prev);
      return;
    }
  }
  /** Miejsca odpoczynku: zamek, koszary, stajnia i świątynia (leczą stojących w pobliżu). */
  static REST = /* @__PURE__ */ new Set(["townhall", "barracks", "stable", "swiatynia"]);
  /** Odwrót rannych: poniżej 30% zdrowia żołnierz wraca do najbliższego miejsca odpoczynku i czeka do 85%. */
  updateRetreat() {
    if (this.steps % 30 !== 11) return;
    for (const u of this.units) {
      if (u.hp <= 0) continue;
      const P = this.players[u.team], d = UNITS[u.type];
      if (u.ret) {
        if (u.hp >= u.maxHp * 0.85 || !P.retreat) u.ret = 0;
        continue;
      }
      if (!P.retreat || d.gatherer || d.civil || d.animal || d.beast || u.life > 0 || u.hp >= u.maxHp * 0.3) continue;
      if (u.order.k !== "attack" && u.order.k !== "amove" && u.order.k !== "patrol" && u.order.k !== "guard") continue;
      let best = null, bd = Infinity;
      for (const b of this.buildings) {
        if (b.team !== u.team || !b.done || !_Game.REST.has(b.kind)) continue;
        const dd = Math.hypot(b.x - u.x, b.y - u.y);
        if (dd < bd) {
          bd = dd;
          best = b;
        }
      }
      if (!best || bd < 4) continue;
      u.ret = 1;
      this.groupMove([u], best.x + Math.floor(best.size / 2), best.y + best.size + 1, "move");
      if (this.time - this.lastRetreatMsg[u.team] > 20) {
        this.lastRetreatMsg[u.team] = this.time;
        this.msg(u.team, `Ranny ${d.name.toLowerCase()} wycofuje si\u0119 na odpoczynek`, "info", [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }
  lastRetreatMsg = [];
  /** Czy u może zaatakować v: w lecącego smoka trafiają tylko strzelcy. */
  /** Komputerowy gracz drużyny (stan ataku: dla pogłosek). */
  botOf(team) {
    const b = this.bots.find((x) => x.team === team);
    return b ? { target: b.targetTeam, attackAt: b.nextAttack } : void 0;
  }
  canHit(u, v) {
    const d = UNITS[u.type];
    return !d.siegeOnly && (!v.air || !!d.ranged) && (!UNITS[v.type].ship || !!d.ranged || !!d.ship);
  }
  /** Najdalsza epoka wśród władców (siła dziczy rośnie razem z nimi). */
  maxEpoch() {
    return Math.max(0, ...this.players.filter((_, t) => this.contender(t)).map((p) => epochOf(p)));
  }
  /** Cel dla ognia smoka: najbliższy wrogi budynek, a gdy go brak, jednostka. */
  flameTarget(u, r) {
    let best = null, bd = r;
    for (const b of this.buildingsNear(u.x, u.y, r)) {
      if (!this.isEnemy(b.team, u.team) || b.hp <= 0) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bd) {
        bd = d;
        best = [b.x + b.size / 2, b.y + b.size / 2];
      }
    }
    if (best) return best;
    for (const v of this.unitsNear(u.x, u.y, r)) {
      if (v.hp <= 0 || !this.isEnemy(v.team, u.team) || UNITS[v.type].animal) continue;
      const d = Math.hypot(v.x - u.x, v.y - u.y);
      if (d < bd) {
        bd = d;
        best = [v.x, v.y];
      }
    }
    return best;
  }
  /** Ognisty oddech smoka w punkt (obrażenia obszarowe, pali budynki). */
  breathe(u, tx, ty) {
    const d = UNITS[u.type], dist = Math.hypot(tx - u.x, ty - u.y);
    this.projectiles.push({ sx: u.x, sy: u.y, sz: u.z + 2.5, tx, ty, tz: this.world.surface(tx, ty), dmg: d.atk, t: 0, dur: 0.2 + dist / 9, team: u.team, from: u.id, kind: 1, splash: d.splash ?? 1.5 });
  }
  /** Wolne, osiągalne miejsce w pierścieniu wokół punktu. */
  spotNear(x, y, r0, r1) {
    for (let tries = 0; tries < 40; tries++) {
      const a = this.rnd() * Math.PI * 2, r = r0 + this.rnd() * (r1 - r0);
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (px < 4 || py < 4 || px >= this.world.size - 4 || py >= this.world.size - 4) continue;
      const p = this.findSpawn(px, py, 4, 1);
      if (p && this.reachable(x, y, p[0], p[1])) return p;
    }
    return null;
  }
  /** Miejsce przy skraju lądu, skąd przyjeżdżają karawany: od brzegu mapy w stronę środka do pierwszego lądu. */
  edgeSpot(r) {
    const S = this.world.size, c = S / 2, a = r * Math.PI * 2;
    const ex = c + Math.cos(a) * (S / 2 - 12), ey = c + Math.sin(a) * (S / 2 - 12);
    for (let k = 0; k < 14; k++) {
      const f = k / 14, x = Math.round(ex + (c - ex) * f), y = Math.round(ey + (c - ey) * f);
      const p = this.findSpawn(x, y, 6, 1);
      if (p && (!this.spawns[0] || this.landReach([this.spawns[0][0] + 3, this.spawns[0][1] + 3], p))) return p;
    }
    return null;
  }
  /** Miejsce na osadę ludu: z dala od baz, legowisk i innych osad. */
  findSettlement(taken) {
    const w = this.world;
    for (let tries = 0; tries < 400; tries++) {
      const x = 16 + Math.floor(this.rnd() * (w.size - 32)), y = 16 + Math.floor(this.rnd() * (w.size - 32));
      const p = this.findSpawn(x, y, 12, tries < 200 ? 5 : 4);
      if (!p) continue;
      const bases = [...this.spawns, ...this.enemySpawn ? [this.enemySpawn] : [], ...this.horde.spawns];
      const far = Math.max(28, Math.min(44, w.size * 0.15));
      if (bases.some((b) => Math.hypot(b[0] - p[0], b[1] - p[1]) < far)) continue;
      if (this.relics.some((r) => Math.hypot(r.x - p[0], r.y - p[1]) < 18) || taken.some((t) => Math.hypot(t[0] - p[0], t[1] - p[1]) < 30)) continue;
      if (this.spawns[0] && !this.reachable(this.spawns[0][0] + 3, this.spawns[0][1] + 3, p[0], p[1] + 4)) continue;
      return p;
    }
    return null;
  }
  clearArea(x, y, n) {
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) if (this.world.inBounds(x + dx, y + dy)) this.world.setObj(x + dx, y + dy, O.NONE);
  }
  // ---------- bohaterowie ----------
  heroOf(team) {
    return this.units.find((u) => u.team === team && UNITS[u.type].hero && u.hp > 0);
  }
  hasHero(team) {
    return !!this.heroOf(team) || this.buildings.some((b) => b.team === team && b.queue.some((q) => UNITS[q].hero)) || !!this.places?.awayOf(team);
  }
  maxManaOf(u) {
    return 100 + 10 * (u.lvl - 1) + u.items.reduce((s, i) => s + (ITEMS[i].mana ?? 0), 0);
  }
  /** Po zmianie poziomu albo przedmiotów: nowe maksymalne zdrowie i mana. */
  heroStats(u) {
    const nm = this.maxHpOf(u);
    u.hp = Math.max(1, Math.min(nm, u.hp + nm - u.maxHp));
    u.maxHp = nm;
    u.mana = Math.min(u.mana, this.maxManaOf(u));
  }
  giveItem(u, kind) {
    u.items.push(kind);
    this.heroStats(u);
    if (!this.players[u.team].ai) this.msg(u.team, `${UNITS[u.type].name} ma nowy przedmiot: ${ITEMS[kind].name} (${ITEMS[kind].info})`, "info", [Math.floor(u.x), Math.floor(u.y)]);
  }
  fx(k, x, y, r = 1) {
    this.effects.push({ k, x, y, r, t: this.time });
  }
  /** Rzucenie czaru (bohater jest już w zasięgu). */
  castNow(u, spell, tx, ty, unit) {
    const spells = this.spellsOf(u), idx = spells.indexOf(spell), sp = SPELLS[spell];
    if (idx < 0 || u.scd[idx] > 0 || u.mana < sp.mana) {
      this.setOrder(u, IDLE);
      return;
    }
    u.mana -= sp.mana;
    u.scd[idx] = sp.cd;
    u.dir = screenDir(tx - u.x, ty - u.y);
    u.working = true;
    u.cd = Math.max(u.cd, 0.6);
    const lv = Math.max(0, u.lvl - 1);
    const pw = UNITS[u.type].hero ? 1 : 0.5;
    const enemiesAt = (x, y, r) => this.unitsNear(x, y, r + 1).filter((v) => v.hp > 0 && this.isEnemy(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - x, v.y - y) <= r).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const bolt = (t, dmg, kind = 0, delay = 0) => {
      const d = Math.hypot(t.x - u.x, t.y - u.y);
      this.projectiles.push({ sx: u.x, sy: u.y, sz: u.z, unit: t.id, tx: t.x, ty: t.y, tz: t.z, dmg, t: -delay, dur: 0.12 + d / 12, team: u.team, from: u.id, kind });
    };
    let next = IDLE;
    switch (spell) {
      case "okrzyk":
        for (const v of this.unitsNear(u.x, u.y, sp.radius + 1)) if (v.hp > 0 && this.friends(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - u.x, v.y - u.y) <= sp.radius) v.bAtk = 12;
        this.fx(EFFECT.okrzyk, u.x, u.y, sp.radius);
        break;
      case "wir": {
        const a = this.atkOf(u) * 2;
        for (const v of enemiesAt(u.x, u.y, sp.radius)) this.hitUnit(v, damage(a, this.armorOf(v)), u);
        this.fx(EFFECT.wir, u.x, u.y, sp.radius);
        break;
      }
      case "szarza":
        u.bHaste = 3;
        u.charge = true;
        this.fx(EFFECT.szarza, u.x, u.y, 1);
        if (unit !== void 0) next = { k: "attack", unit, auto: false };
        break;
      case "kula": {
        const d = Math.hypot(tx - u.x, ty - u.y);
        this.projectiles.push({ sx: u.x, sy: u.y, sz: u.z, tx, ty, tz: this.world.surface(tx, ty), dmg: Math.round((70 + 5 * lv) * pw), t: 0, dur: 0.15 + d / 7, team: u.team, from: u.id, kind: 1, splash: sp.radius, spell: true });
        break;
      }
      case "leczenie":
        for (const v of this.unitsNear(tx, ty, sp.radius + 1)) if (v.hp > 0 && this.friends(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - tx, v.y - ty) <= sp.radius) v.hp = Math.min(v.maxHp, v.hp + Math.round((90 + 5 * lv) * pw));
        this.fx(EFFECT.leczenie, tx, ty, sp.radius);
        break;
      case "burza":
        for (const v of enemiesAt(tx, ty, sp.radius)) {
          this.hitUnit(v, damage(Math.round((45 + 5 * lv) * pw), this.armorOf(v)), u);
          v.bSlow = 6;
        }
        this.fx(EFFECT.burza, tx, ty, sp.radius);
        break;
      case "salwa": {
        const es = enemiesAt(tx, ty, sp.radius).slice(0, 8);
        if (es.length) for (let i = 0; i < 8; i++) {
          const t = es[i % es.length];
          bolt(t, damage(28 + 2 * lv, this.armorOf(t)), 0, i * 0.07);
        }
        break;
      }
      case "celny": {
        const t = unit !== void 0 ? this.unitById.get(unit) : void 0;
        if (t) bolt(t, damage(110 + 10 * lv, this.armorOf(t)));
        break;
      }
      case "tarcza":
        for (const v of this.unitsNear(u.x, u.y, sp.radius + 1)) if (v.hp > 0 && this.friends(v.team, u.team) && !UNITS[v.type].animal && Math.hypot(v.x - u.x, v.y - u.y) <= sp.radius) v.bArm = 15;
        this.fx(EFFECT.tarcza, u.x, u.y, sp.radius);
        break;
      case "grom":
        for (const v of enemiesAt(tx, ty, sp.radius)) {
          this.hitUnit(v, damage(110 + 5 * lv, this.armorOf(v)), u);
          this.stun(v, 3);
        }
        for (const b of this.buildingsNear(tx, ty, sp.radius + 1)) if (this.isEnemy(b.team, u.team) && b.hp > 0 && distRect(tx, ty, b.x, b.y, b.x + b.size, b.y + b.size) <= sp.radius) this.hitBuilding(b, 60, u);
        this.fx(EFFECT.grom, tx, ty, sp.radius);
        break;
      case "kamien": {
        const t = unit !== void 0 ? this.unitById.get(unit) : void 0;
        if (t) {
          this.stun(t, 8);
          this.fx(EFFECT.kamien, t.x, t.y, 0.8);
        }
        break;
      }
      case "golem": {
        const [x, y] = freeTilesAround(this.world, Math.floor(u.x), Math.floor(u.y), 1, 4, this.passOf(u))[0] ?? [Math.floor(u.x), Math.floor(u.y)];
        const gl = this.createUnit("golem", u.team, x, y);
        gl.life = 40;
        gl.home = u.id;
        this.fx(EFFECT.przyzwanie, x + 0.5, y + 0.5, 1.5);
        this.recountPop();
        break;
      }
      case "sidla":
        for (const v of enemiesAt(tx, ty, sp.radius)) this.stun(v, 4);
        this.fx(EFFECT.sidla, tx, ty, sp.radius);
        break;
      case "deszcz": {
        const es = enemiesAt(tx, ty, sp.radius).slice(0, 16);
        if (es.length) for (let i = 0; i < 16; i++) {
          const t = es[i % es.length];
          bolt(t, damage(24 + 2 * lv, this.armorOf(t)), 0, i * 0.05);
        }
        break;
      }
      case "wilki": {
        const spots = freeTilesAround(this.world, Math.floor(u.x), Math.floor(u.y), 2, 4, this.passOf(u));
        for (const [x, y] of spots) {
          const w = this.createUnit("wolf", u.team, x, y);
          w.life = 45;
          w.home = u.id;
        }
        this.fx(EFFECT.przyzwanie, u.x, u.y, 1.5);
        break;
      }
    }
    this.setOrder(u, next);
    u.working = true;
  }
  updateCast(u, o, dt) {
    const sp = SPELLS[o.spell];
    let tx = o.x + 0.5, ty = o.y + 0.5;
    if (o.unit !== void 0) {
      const t = this.unitById.get(o.unit);
      if (!t || t.hp <= 0) {
        this.setOrder(u, IDLE);
        return;
      }
      tx = t.x;
      ty = t.y;
    }
    if (Math.hypot(tx - u.x, ty - u.y) <= sp.range + 0.3) {
      u.path = [];
      u.pathIndex = 0;
      u.pathWait = false;
      u.moving = false;
      this.castNow(u, o.spell, tx, ty, o.unit);
      return;
    }
    if (u.think <= 0 || u.pathIndex >= u.path.length && !u.pathWait) {
      u.think = 0.6;
      this.pathTo(u, Math.floor(tx), Math.floor(ty));
    }
    this.follow(u, dt);
  }
  /** Rozkaz z zewnątrz symulacji (zarządca gospodarki). */
  setOrderOf(u, o) {
    this.setOrder(u, o);
  }
  setOrder(u, o, path = true) {
    u.order = o;
    if (u.form && (o.k === "gather" || o.k === "build")) u.form = void 0;
    u.path = [];
    u.pathIndex = 0;
    u.pathWait = false;
    u.goal = -1;
    u.timer = 0;
    u.think = 0;
    u.working = false;
    u.blocked = 0;
    if (path && (o.k === "move" || o.k === "amove" || o.k === "patrol")) this.pathTo(u, o.x, o.y);
  }
  /** Koniec trasy przy marszu: jeśli to była trasa wspólna, ostatni kawałek do własnego celu. */
  arrived(u, o) {
    const far = Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) > 1.5;
    const gain = u.timer < 1 || !!this.coarse && u.timer < 40 && Math.hypot(u.x - (u.rx ?? -99), u.y - (u.ry ?? -99)) > 6;
    if (far && gain) {
      u.timer++;
      u.goal = -1;
      u.rx = u.x;
      u.ry = u.y;
      this.pathTo(u, o.x, o.y);
      return false;
    }
    return true;
  }
  /** Straż: trzyma się pilnowanej jednostki albo budynku i bije wrogów, którzy podejdą. */
  updateGuard(u, o, dt) {
    const gu = o.unit !== void 0 ? this.unitById.get(o.unit) : void 0;
    const gb = o.bld !== void 0 ? this.bldById.get(o.bld) : void 0;
    if (o.unit !== void 0 && (!gu || gu.hp <= 0) || o.bld !== void 0 && (!gb || gb.hp <= 0) || !gu && !gb) {
      this.setOrder(u, IDLE);
      return;
    }
    const cx = gu ? gu.x : gb.x + gb.size / 2, cy = gu ? gu.y : gb.y + gb.size / 2;
    const near = gb ? gb.size / 2 + 1.6 : 2;
    const d = Math.hypot(cx - u.x, cy - u.y);
    if (u.think <= 0) {
      u.think = 0.4;
      const e = this.findEnemy(u, UNITS[u.type].sight * this.sightK, this.players[u.team].ai);
      if (e) {
        const eu = e.unit !== void 0 ? this.unitById.get(e.unit) : void 0, eb = e.bld !== void 0 ? this.bldById.get(e.bld) : void 0;
        const ex = eu ? eu.x : eb ? eb.x + eb.size / 2 : cx, ey = eu ? eu.y : eb ? eb.y + eb.size / 2 : cy;
        if (Math.hypot(ex - cx, ey - cy) <= 8) {
          this.setOrder(u, { k: "attack", ...e, auto: true, resume: { ...o } });
          return;
        }
      }
      if (d > near + 1.2) this.pathTo(u, Math.floor(cx), Math.floor(cy));
    }
    if (d <= near) {
      u.path = [];
      u.pathIndex = 0;
      u.moving = false;
      return;
    }
    this.follow(u, dt);
  }
  /** Miejsca w szyku: najpierw pierwszy szereg (najbliżej celu), dalej kolejne. */
  formationSlots(us, tx, ty, form) {
    const n = us.length;
    const cx = us.reduce((s, u) => s + u.x, 0) / n, cy = us.reduce((s, u) => s + u.y, 0) / n;
    let dx = tx + 0.5 - cx, dy = ty + 0.5 - cy;
    const L = Math.hypot(dx, dy);
    if (L < 1) {
      dx = 1;
      dy = 0;
    } else {
      dx /= L;
      dy /= L;
    }
    const px = -dy, py = dx;
    const off = [];
    if (form === "klin") {
      for (let r = 0; off.length < n; r++) for (let k = -r; k <= r && off.length < n; k++) off.push([-r * 1.3, k * 1.25]);
    } else if (form === "czworobok") {
      const k = Math.max(2, Math.ceil(Math.sqrt(n)));
      const cells = [];
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) cells.push([-(i - (k - 1) / 2) * 1.15, (j - (k - 1) / 2) * 1.15]);
      const ring = (c) => Math.max(Math.abs(c[0]), Math.abs(c[1]));
      cells.sort((a, b) => ring(b) - ring(a));
      off.push(...cells.slice(0, n));
    } else if (form === "luzem") {
      const w = Math.min(n, Math.max(3, Math.ceil(Math.sqrt(n * 2))));
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / w), col = i % w;
        off.push([-row * 2.4, (col - (w - 1) / 2) * 2.3 + row % 2 * 1.1]);
      }
    } else {
      const w = form === "kolumna" ? Math.min(n, 2) : Math.min(n, Math.max(4, Math.ceil(Math.sqrt(n * 3))));
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / w), col = i % w;
        off.push([-row * 1.3, (col - (w - 1) / 2) * 1.25]);
      }
    }
    return off.map(([a, s]) => [Math.floor(tx + 0.5 + dx * a + px * s), Math.floor(ty + 0.5 + dy * a + py * s)]);
  }
  groupMove(us, tx, ty, k, form) {
    if (!us.length) return;
    const ships = us.filter((u) => UNITS[u.type].ship);
    if (ships.length && ships.length < us.length) {
      this.groupMove(us.filter((u) => !UNITS[u.type].ship), tx, ty, k, form);
      this.groupMove(ships, tx, ty, k);
      return;
    }
    const ally = this.passOf(us[0]);
    const targets2 = reachableTilesAround(this.world, tx, ty, us.length, Math.max(12, Math.ceil(Math.sqrt(us.length)) + 4), ally);
    const free = us.slice();
    const assigned = [];
    for (const u of us) {
      u.form = form && us.length >= 3 && !UNITS[u.type].civil && !UNITS[u.type].gatherer ? form : void 0;
      u.fok = false;
    }
    if (form && us.length >= 2 && FORMS.includes(form)) {
      const rank = (u) => {
        const d = UNITS[u.type];
        return d.ranged ? 2 : d.hero ? 1 : 0;
      };
      const order = us.slice().sort((a, b) => rank(a) - rank(b) || this.armorOf(b) - this.armorOf(a) || a.id - b.id);
      const slots = this.formationSlots(order, tx, ty, form);
      const used = /* @__PURE__ */ new Set();
      order.forEach((u, i) => {
        let [gx, gy] = slots[i];
        if (this.world.walkCost(gx, gy, ally) === 0 || used.has(gy * this.world.size + gx)) {
          const alt = targets2.find(([x, y]) => !used.has(y * this.world.size + x));
          if (alt) [gx, gy] = alt;
        }
        used.add(gy * this.world.size + gx);
        assigned.push([u, gx, gy]);
      });
      free.length = 0;
    }
    for (const [gx, gy] of free.length ? targets2 : []) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < free.length; i++) {
        const d = (free[i].x - gx) ** 2 + (free[i].y - gy) ** 2;
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      assigned.push([free.splice(bi, 1)[0], gx, gy]);
      if (!free.length) break;
    }
    for (const u of free) assigned.push([u, tx, ty]);
    const leaders = [];
    const w = this.world;
    for (const [u, gx, gy] of assigned) {
      this.setOrder(u, { k, x: gx, y: gy }, false);
      const L = leaders.find((l) => Math.hypot(l.x - u.x, l.y - u.y) < 7);
      if (!L) {
        this.pathTo(u, gx, gy, !leaders.length);
        if (u.path.length > 16) leaders.push(u);
        continue;
      }
      const lp = L.path, j = Math.min(lp.length - 2, 8);
      const conn = findPath(w, Math.floor(u.x), Math.floor(u.y), lp[j], lp[j + 1], 400, ally);
      if (conn.length >= 2 && conn[conn.length - 2] === lp[j] && conn[conn.length - 1] === lp[j + 1]) {
        u.path = conn.concat(lp.slice(j + 2));
        u.pathIndex = 0;
        u.goal = lp[lp.length - 1] * w.size + lp[lp.length - 2];
      } else this.pathTo(u, gx, gy);
    }
  }
  // ---------- ruch ----------
  pathTo(u, tx, ty, force = false, budget = 3e4) {
    const key = ty * this.world.size + tx;
    if (u.goal === key && (u.pathIndex < u.path.length || u.pathWait)) return;
    u.goal = key;
    u.path = [];
    u.pathIndex = 0;
    if (this.pathBudget <= 0 && !force) {
      u.pathWait = true;
      return;
    }
    u.pathWait = false;
    const before = pathStats.expanded;
    const sx = Math.floor(u.x), sy = Math.floor(u.y);
    let gx = tx, gy = ty;
    const C2 = UNITS[u.type].ship ? this.seaCoarse : this.coarse;
    const far = !!C2 && Math.abs(tx - sx) + Math.abs(ty - sy) > (this.world.size >= 512 ? 140 : 70);
    if (far) {
      if (C2.reach(sx, sy, tx, ty) === false) budget = 4e3;
      else {
        const wp = C2.waypoint(sx, sy, tx, ty);
        if (wp) {
          gx = wp[0];
          gy = wp[1];
        }
      }
    } else {
      budget = Math.min(budget, 4e3 + ((tx - sx) ** 2 + (ty - sy) ** 2) * 30);
      if (budget > 4e3 && C2?.reach(sx, sy, tx, ty) === false) budget = 4e3;
    }
    u.path = findPath(this.world, sx, sy, gx, gy, gx === tx && gy === ty ? budget : Math.min(budget, 12e3), this.passOf(u));
    pathCounter.n++;
    this.pathBudget -= Math.max(50, pathStats.expanded - before);
  }
  // ---------- umocnienia ----------
  /** Kto może wejść do załogi: piechota, strzelcy i jazda (nie chłopi, nie machiny, nie statki, nie bohaterowie). */
  canCrew(u) {
    const d = UNITS[u.type];
    return !d.gatherer && !d.civil && !d.animal && !d.ship && !d.siegeOnly && !d.hero && !d.boss && !d.beast && u.type !== "katapulta" && u.life <= 0;
  }
  updateGarrison(u, o, dt) {
    const b = this.bldById.get(o.bld);
    if (!b || b.hp <= 0 || b.team !== u.team || !b.done) {
      this.setOrder(u, IDLE);
      return;
    }
    const cap = BUILDINGS[b.kind].crew ?? 0;
    if ((b.crew?.length ?? 0) >= cap) {
      this.setOrder(u, IDLE);
      if (!this.players[u.team].ai) this.msg(u.team, `${BUILDINGS[b.kind].name}: za\u0142oga pe\u0142na (${cap})`, "warn");
      return;
    }
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) <= 1.4) {
      (b.crew ??= []).push(u);
      u.order = IDLE;
      u.path = [];
      u.pathIndex = 0;
      u.moving = false;
      u.form = void 0;
      u.sortie = void 0;
      this.units = this.units.filter((v) => v !== u);
      this.unitById.delete(u.id);
      this.recountPop();
      return;
    }
    if (u.pathIndex >= u.path.length && !u.pathWait && u.think <= 0) {
      u.think = 0.5;
      u.goal = -1;
      this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size);
    }
    this.follow(u, dt);
  }
  // ---------- handel morski ----------
  /** Własna przystań, z której koga kursuje: najbliższa niezablokowana. */
  tradeHome(u) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.team !== u.team || b.kind !== "przystan" || !b.done || this.blockaded(b)) continue;
      const d = (b.x + 1 - u.x) ** 2 + (b.y + 1 - u.y) ** 2;
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }
  /** Kafelek wody przy budynku, do którego statek dopłynie. */
  dockFor(b, ship) {
    const C2 = this.seaCoarse, sx = Math.floor(ship.x), sy = Math.floor(ship.y);
    for (const [wx, wy] of freeTilesAround(this.world, b.x + Math.floor(b.size / 2), b.y + Math.floor(b.size / 2), 60, 7, NAVAL)) {
      if (distRect(wx + 0.5, wy + 0.5, b.x, b.y, b.x + b.size, b.y + b.size) > 3) continue;
      if (C2 && C2.reach(sx, sy, wx, wy) === false) continue;
      if (!C2 && !findPath(this.world, sx, sy, wx, wy, 2e4, NAVAL).length && (sx !== wx || sy !== wy)) continue;
      return [wx, wy];
    }
    return null;
  }
  updateTrade(u, o, dt) {
    const port = this.bldById.get(o.port), home = this.bldById.get(o.home);
    const ai = this.players[u.team].ai;
    const stop = (why) => {
      this.setOrder(u, IDLE);
      if (!ai) this.msg(u.team, why, "warn", [Math.floor(u.x), Math.floor(u.y)]);
    };
    if (!home || home.hp <= 0 || home.team !== u.team) {
      const h = this.tradeHome(u);
      if (!h) {
        stop(`${UNITS[u.type].name}: handel przerwany, nie ma w\u0142asnej przystani`);
        return;
      }
      o.home = h.id;
      if (o.leg === 1) {
        const d = this.dockFor(h, u);
        if (!d) {
          stop(`${UNITS[u.type].name}: handel przerwany, nie da si\u0119 dop\u0142yn\u0105\u0107 do przystani`);
          return;
        }
        o.dx = d[0];
        o.dy = d[1];
        u.goal = -1;
      }
      return;
    }
    const who = port && tradePartner(this, u.team, port);
    if (!port || !who) {
      stop(`${UNITS[u.type].name}: handel przerwany (port znikn\u0105\u0142 albo lud sta\u0142 si\u0119 wrogi)`);
      return;
    }
    const target = o.leg === 0 ? port : home;
    if (distRect(u.x, u.y, target.x, target.y, target.x + target.size, target.y + target.size) <= 3.4) {
      if (o.leg === 0) {
        const pay = tradeLoad(who.kind, Math.hypot(port.x - home.x, port.y - home.y));
        o.pay = pay;
        if (this.rnd() < RARE_CHANCE) o.item = TRADE_GOODS[who.kind].item;
        const N = this.nations?.of(port.team);
        if (N && (N.rep[u.team] ?? 0) < TRADE_REP_CAP) this.nations.change(this, N, u.team, 1, "udany kurs kupiecki", true);
        o.leg = 1;
        const d = this.dockFor(home, u);
        if (!d) {
          stop(`${UNITS[u.type].name}: nie ma drogi powrotnej do przystani`);
          return;
        }
        o.dx = d[0];
        o.dy = d[1];
        u.goal = -1;
        u.path = [];
        u.pathIndex = 0;
      } else {
        const P = this.players[u.team];
        let sum = 0;
        for (const r of RES_LIST) if (o.pay?.[r]) {
          P.res[r] += o.pay[r];
          sum += o.pay[r];
        }
        if (o.item) {
          this.giveItemTo(u.team, o.item);
          if (!ai) this.msg(u.team, `Koga przywioz\u0142a rzadko\u015B\u0107: ${ITEMS[o.item].name} (${who.name})`, "info", [home.x, home.y]);
        }
        if (o.trips === 0) this.chronicle.trade(this, u.team, port, who.name);
        o.trips++;
        o.earned += sum;
        o.pay = void 0;
        o.item = void 0;
        if (!ai && o.trips === 1) this.msg(u.team, `Pierwszy kurs do portu (${who.name}): +${sum} surowc\xF3w. Koga p\u0142ywa dalej sama.`, "info", [home.x, home.y]);
        if (this.blockaded(home)) {
          stop(`${UNITS[u.type].name}: przysta\u0144 zablokowana, handel wstrzymany`);
          return;
        }
        o.leg = 0;
        const d = this.dockFor(port, u);
        if (!d) {
          stop(`${UNITS[u.type].name}: nie da si\u0119 dop\u0142yn\u0105\u0107 do portu (${who.name})`);
          return;
        }
        o.dx = d[0];
        o.dy = d[1];
        u.goal = -1;
        u.path = [];
        u.pathIndex = 0;
      }
      return;
    }
    if (u.pathIndex >= u.path.length && !u.pathWait) {
      if (u.think > 0) {
        u.think -= dt;
        return;
      }
      u.think = 1;
      this.pathTo(u, o.dx, o.dy);
    }
    this.follow(u, dt);
  }
  // ---------- pory roku ----------
  seasonWarn = "";
  /** Co sekundę: pokrywa śnieżna, lód na wodach (zamarzanie i odwilż) i ostrzeżenia dla graczy. */
  ice = null;
  /** Bloki siatki z wodą, która zamarza zimą (liczone raz, przy przygotowaniu gry). */
  iceBlocks() {
    if (this.ice) return this.ice;
    const w = this.world, S = w.size, blocks = /* @__PURE__ */ new Set();
    if (this.coarse) {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (w.freezes(w.terrain(x, y), x, y)) blocks.add(this.coarse.blockOf(x, y));
    }
    return this.ice = [...blocks];
  }
  updateSeason() {
    const s = seasonAt(this.time);
    this.snow = s.snow;
    const warn = (key, text) => {
      if (this.seasonWarn === key) return;
      this.seasonWarn = key;
      for (const t of this.humanTeams()) this.msg(t, text, "alert");
    };
    if (s.kind === "jesien" && s.left <= 60) warn(`${s.year}:zima`, "Nadci\u0105ga zima: za minut\u0119 rzeki i p\u0142ycizny zamarzn\u0105. Po lodzie przejdzie wojsko (tak\u017Ce wroga), a statki stan\u0105.");
    if (s.kind === "zima" && s.left <= FREEZE_LAG + 30 && s.left > FREEZE_LAG) warn(`${s.year}:odwilz`, "Odwil\u017C: za p\xF3\u0142 minuty l\xF3d na rzekach p\u0119knie. Zejd\u017A wojskiem z lodu!");
    if (s.frozen === this.world.frozen) return;
    this.world.frozen = s.frozen;
    const ice = this.iceBlocks(), w = this.world;
    this.coarse?.resetBlocks(ice);
    this.seaCoarse?.resetBlocks(ice);
    for (const u of this.units) {
      if (!u.path.length || s.frozen) continue;
      let wet = false;
      for (let i = u.pathIndex; i + 1 < u.path.length && !wet; i += 2) wet = w.freezes(w.terrain(u.path[i], u.path[i + 1]), u.path[i], u.path[i + 1]);
      if (wet) {
        u.goal = -1;
        u.path = [];
        u.pathIndex = 0;
      }
    }
    if (s.frozen) {
      for (const t of this.humanTeams()) this.msg(t, "Zima sku\u0142a wody lodem: rzeki i p\u0142ycizny mo\u017Cna przej\u015B\u0107 pieszo, statki stoj\u0105 do odwil\u017Cy.", "info");
      return;
    }
    let saved = 0;
    for (const u of this.units) {
      const d = UNITS[u.type];
      if (d.ship || d.flier || u.hp <= 0) continue;
      const tx = Math.floor(u.x), ty = Math.floor(u.y);
      if (this.world.walkCost(tx, ty, this.passOf(u)) > 0) continue;
      const spot = freeTilesAround(this.world, tx, ty, 1, 40, this.passOf(u))[0];
      if (spot) {
        u.x = spot[0] + 0.5;
        u.y = spot[1] + 0.5;
        u.z = this.world.surface(u.x, u.y);
        u.lastX = u.x;
        u.lastY = u.y;
        saved++;
      } else u.hp = 0;
    }
    for (const t of this.humanTeams()) this.msg(t, `Odwil\u017C: l\xF3d pu\u015Bci\u0142, rzeki zn\xF3w p\u0142yn\u0105.${saved ? " Wojsko z lodu wysz\u0142o na brzeg." : ""}`, "info");
  }
  // ---------- ogień ----------
  /** Budynek zaczyna płonąć (albo pożar przybiera na sile). */
  ignite(b, by) {
    if (b.hp <= 0 || !flammable(b.kind) || this.blessed(b.team, "florian")) return;
    const fresh = !b.fire;
    b.fire = Math.min(1, (b.fire ?? 0) + 0.25);
    if (by >= 0) b.by = by;
    if (fresh && !this.players[b.team]?.ai && this.time - (this.lastFire[b.team] ?? -99) > 8) {
      this.lastFire[b.team] = this.time;
      this.msg(b.team, `Po\u017Car: p\u0142onie ${BUILDINGS[b.kind].name.toLowerCase()}! Ch\u0142opi w pobli\u017Cu gasz\u0105 (PPM ch\u0142opami na budynek)`, "alert", [b.x + 1, b.y + 1]);
    }
  }
  lastFire = [];
  /** Co pół sekundy: pożary rosną i niszczą, przerzucają się na sąsiadów; deszcz i chłopi je gaszą. */
  updateFires(dt) {
    const w = weatherAt(this.time, this.world.gen.seedNum, this.seasons), rain = w.kind === "deszcz" ? w.k : 0;
    for (const b of this.buildings) {
      if (!b.fire || b.hp <= 0) continue;
      const fl = flammable(b.kind);
      let crew = 0;
      for (const u of this.unitsNear(b.x + b.size / 2, b.y + b.size / 2, b.size / 2 + 2)) {
        if (u.team !== b.team || u.hp <= 0 || u.order.k !== "build" || u.order.bld !== b.id || !u.working) continue;
        crew++;
      }
      b.fire += (0.05 * fl - 0.08 * crew - 0.06 * rain) * dt * 2;
      if (b.fire <= 0) {
        b.fire = void 0;
        if (!this.players[b.team]?.ai) this.msg(b.team, `Ugaszono po\u017Car: ${BUILDINGS[b.kind].name.toLowerCase()}`, "info", [b.x + 1, b.y + 1]);
        continue;
      }
      b.fire = Math.min(1, b.fire);
      b.hp -= b.maxHp * 0.02 * b.fire * dt;
      if (b.fire > 0.5) for (const n of this.buildingsNear(b.x + b.size / 2, b.y + b.size / 2, b.size / 2 + 3)) {
        if (n === b || n.fire || !n.done || n.hp <= 0) continue;
        if (distRect(b.x + b.size / 2, b.y + b.size / 2, n.x, n.y, n.x + n.size, n.y + n.size) > b.size / 2 + 1.6) continue;
        if (this.rnd() < 0.04 * b.fire * flammable(n.kind) * dt * 2) this.ignite(n, b.by ?? -1);
      }
      if (this.steps % 60 === 4) {
        let n = 0;
        for (const u of this.unitsNear(b.x + b.size / 2, b.y + b.size / 2, 10)) {
          if (n >= 3 || u.team !== b.team || !UNITS[u.type].gatherer || u.hp <= 0 || u.order.k !== "idle") continue;
          this.setOrder(u, { k: "build", bld: b.id, rep: true });
          n++;
        }
      }
    }
  }
  // ---------- wycieczki z umocnień ----------
  /** Załoga wychodzi z umocnienia, bije wrogów w pobliżu i sama wraca (po 40 s, gdy wróg zniknie albo gdy jest ciężko ranna). */
  sortie(b) {
    const crew = [...b.crew ?? []];
    if (!crew.length) return 0;
    const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
    const foe = this.nearestFoe(b.team, cx, cy, 14);
    if (!foe) {
      if (!this.players[b.team].ai) this.msg(b.team, `${BUILDINGS[b.kind].name}: brak wroga w pobli\u017Cu, za\u0142oga zostaje w \u015Brodku`, "warn");
      return 0;
    }
    this.releaseCrew(b);
    for (const u of crew) {
      if (!this.unitById.has(u.id)) continue;
      u.sortie = b.id;
      u.sortieEnd = this.time + 40;
      this.setOrder(u, { k: "amove", x: Math.floor(foe.x), y: Math.floor(foe.y) });
    }
    return crew.length;
  }
  nearestFoe(team, x, y, r) {
    let best = null, bd = r * r;
    for (const v of this.unitsNear(x, y, r)) {
      if (v.hp <= 0 || !this.isEnemy(v.team, team) || UNITS[v.type].animal) continue;
      const d = (v.x - x) ** 2 + (v.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    return best;
  }
  updateSorties() {
    for (const u of this.units) {
      if (u.sortie === void 0 || u.hp <= 0) continue;
      const b = this.bldById.get(u.sortie);
      if (!b || b.hp <= 0 || b.team !== u.team) {
        u.sortie = void 0;
        continue;
      }
      if (u.order.k === "garrison") continue;
      const foe = this.nearestFoe(u.team, b.x + b.size / 2, b.y + b.size / 2, 14);
      if (this.time > (u.sortieEnd ?? 0) || !foe || u.hp < u.maxHp * 0.35) this.setOrder(u, { k: "garrison", bld: b.id });
      else if (u.order.k === "idle") this.setOrder(u, { k: "amove", x: Math.floor(foe.x), y: Math.floor(foe.y) });
    }
  }
  /** Załoga wychodzi na wolne kafelki wokół umocnienia (przy zburzeniu i przejęciu też). */
  releaseCrew(b) {
    const crew = b.crew ?? [];
    if (!crew.length) return;
    const spots = freeTilesAround(this.world, b.x + Math.floor(b.size / 2), b.y + b.size, crew.length, 6, this.passMask(b.team));
    let n = 0;
    while (crew.length && n < spots.length) {
      const u = crew.shift(), [x, y] = spots[n++];
      u.x = x + 0.5;
      u.y = y + 0.5;
      u.z = this.world.surface(u.x, u.y);
      u.lastX = u.x;
      u.lastY = u.y;
      u.order = IDLE;
      u.path = [];
      u.pathIndex = 0;
      u.goal = -1;
      this.units.push(u);
      this.unitById.set(u.id, u);
    }
    b.crew = crew.length ? crew : void 0;
    this.recountPop();
  }
  /** Salwy umocnień: strzały w najbliższych wrogów w zasięgu (załoga dokłada strzał); forteca co trzecią salwę rzuca głaz. */
  updateForts(dt) {
    for (const b of this.buildings) {
      const f = BUILDINGS[b.kind].fort;
      if (!f || !b.done || b.hp <= 0) continue;
      if (b.crew && this.steps % 30 === b.id % 30) for (const u of b.crew) u.hp = Math.min(u.maxHp, u.hp + 2);
      b.fcd = (b.fcd ?? 0) - dt;
      if (b.fcd > 0) continue;
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2, R = f.range + b.size / 2;
      const foes = this.unitsNear(cx, cy, R + 1).filter((v) => v.hp > 0 && this.isEnemy(v.team, b.team) && !this.truce(v.team, b.team) && !UNITS[v.type].animal && Math.hypot(v.x - cx, v.y - cy) <= R && (!this.fog || !this.visions[b.team] || this.visions[b.team].visible(v.x, v.y)));
      if (!foes.length) {
        b.fcd = 0.5;
        continue;
      }
      b.fcd = f.cd;
      b.volley = (b.volley ?? 0) + 1;
      const crew = b.crew ?? [];
      const shots = f.shots + this.players[b.team].mods.fortShots + crew.filter((u) => UNITS[u.type].ranged).length + Math.floor(crew.filter((u) => !UNITS[u.type].ranged).length / 2);
      const P = this.players[b.team], atk = f.atk + P.mods.rangedAtk + P.mods.fortAtk;
      foes.sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy));
      const sz = this.world.footprint(b.x, b.y, b.size).h + 3;
      for (let i = 0; i < shots; i++) {
        const t = foes[i % foes.length], dist = Math.hypot(t.x - cx, t.y - cy);
        this.projectiles.push({ sx: cx + (this.rnd() - 0.5) * b.size * 0.6, sy: cy + (this.rnd() - 0.5) * b.size * 0.6, sz, unit: t.id, tx: t.x, ty: t.y, tz: t.z, dmg: damage(atk, this.armorOf(t)), t: -i * 0.12, dur: 0.15 + dist / 10, team: b.team, from: -1, kind: 2 });
      }
      if (f.stone && b.volley % 3 === 0) {
        const t = foes.reduce((best, v) => {
          const n = foes.filter((w) => Math.hypot(w.x - v.x, w.y - v.y) < 1.6).length;
          return n > best[1] ? [v, n] : best;
        }, [foes[0], 0])[0];
        this.projectiles.push({ sx: cx, sy: cy, sz, tx: t.x, ty: t.y, tz: t.z, dmg: 34, t: 0, dur: 0.3 + Math.hypot(t.x - cx, t.y - cy) / 5, team: b.team, from: -1, kind: 3, splash: 1.4 });
      }
    }
  }
  // ---------- transport ----------
  /** Wsiadanie: oddział idzie na brzeg przy statku; kto jest dość blisko, wchodzi na pokład (gdy jest miejsce). */
  updateBoard(u, o, dt) {
    const s = this.unitById.get(o.ship);
    if (!s || s.hp <= 0 || s.team !== u.team) {
      this.setOrder(u, IDLE);
      return;
    }
    const cap = this.capOf(s), load = s.cargo?.length ?? 0;
    if (load >= cap) {
      this.setOrder(u, IDLE);
      if (!this.players[u.team].ai) this.msg(u.team, `${UNITS[s.type].name}: brak miejsca na pok\u0142adzie (${cap})`, "warn");
      return;
    }
    if (Math.hypot(s.x - u.x, s.y - u.y) <= 3.2) {
      (s.cargo ??= []).push(u);
      u.order = IDLE;
      u.path = [];
      u.pathIndex = 0;
      u.moving = false;
      u.form = void 0;
      this.units = this.units.filter((v) => v !== u);
      this.unitById.delete(u.id);
      this.recountPop();
      return;
    }
    if (u.think <= 0 || u.pathIndex >= u.path.length && !u.pathWait) {
      u.think = 0.6;
      u.goal = -1;
      if (s.order.k === "idle" && !s.moving && u.pathIndex >= u.path.length && Math.hypot(s.x - u.x, s.y - u.y) < 30) {
        const spot = this.landingSpot(s.team, Math.floor(u.x), Math.floor(u.y), s);
        if (spot && Math.hypot(spot[0] - s.x, spot[1] - s.y) > 1) this.setOrder(s, { k: "move", x: spot[0], y: spot[1] });
      }
      this.pathTo(u, Math.floor(s.x), Math.floor(s.y));
    }
    this.follow(u, dt);
  }
  /** Miejsce lądowania: kafelek wody najbliżej (x, y), przy którym jest wolny ląd (do 2 kafelków). */
  landingSpot(team, x, y, ship) {
    const w = this.world, pass = this.passMask(team), C2 = this.seaCoarse;
    let tries = 0;
    for (const [wx, wy] of freeTilesAround(w, x, y, 6e3, 60, NAVAL)) {
      let shore = false;
      for (let dy = -2; dy <= 2 && !shore; dy++) for (let dx = -2; dx <= 2; dx++) if (w.walkCost(wx + dx, wy + dy, pass) > 0) {
        shore = true;
        break;
      }
      if (!shore) continue;
      if (ship && C2) {
        if (tries++ > 300) return null;
        if (C2.reach(Math.floor(ship.x), Math.floor(ship.y), wx, wy) === false) continue;
      }
      return [wx, wy];
    }
    return null;
  }
  /** Wysadzenie: jednostki z pokładu na najbliższe wolne kafelki lądu (do 3 kafelków od statku). */
  unload(s) {
    const cargo = s.cargo ?? [];
    if (!cargo.length) return 0;
    const spots = freeTilesAround(this.world, Math.floor(s.x), Math.floor(s.y), cargo.length, 3, this.passMask(s.team));
    let n = 0;
    while (cargo.length && n < spots.length) {
      const u = cargo.shift(), [x, y] = spots[n++];
      u.x = x + 0.5;
      u.y = y + 0.5;
      u.z = this.world.surface(u.x, u.y);
      u.lastX = u.x;
      u.lastY = u.y;
      u.order = IDLE;
      u.path = [];
      u.pathIndex = 0;
      u.goal = -1;
      if (FACTION_MUL[this.players[s.team]?.faction]?.raid) u.bAtk = Math.max(u.bAtk, 12);
      this.units.push(u);
      this.unitById.set(u.id, u);
    }
    if (n) this.recountPop();
    if (!n && !this.players[s.team].ai) this.msg(s.team, `${UNITS[s.type].name}: za daleko od brzegu, \u017Ceby wysadzi\u0107 wojsko`, "warn", [Math.floor(s.x), Math.floor(s.y)]);
    return n;
  }
  /** Ścieżka do najbliższego wolnego kafelka przy prostokącie (budynek, drzewo, złoże). */
  pathNear(u, x0, y0, x1, y1) {
    const w = this.world, ally = this.passOf(u);
    let best = null, bd = Infinity;
    for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) {
      if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
      if (w.walkCost(x, y, ally) === 0) continue;
      const d = (x + 0.5 - u.x) ** 2 + (y + 0.5 - u.y) ** 2;
      if (d < bd) {
        bd = d;
        best = [x, y];
      }
    }
    if (best) this.pathTo(u, best[0], best[1]);
    else this.pathTo(u, Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2));
  }
  /** Idzie po ścieżce; zwraca true, gdy dotarł do końca. */
  follow(u, dt) {
    if (u.pathWait) {
      if (this.pathBudget <= 0) {
        u.moving = false;
        return false;
      }
      const g = u.goal;
      u.goal = -1;
      this.pathTo(u, g % this.world.size, Math.floor(g / this.world.size));
      if (u.pathWait) {
        u.moving = false;
        return false;
      }
    }
    if (u.pathIndex >= u.path.length) {
      u.moving = false;
      u.stuck = 0;
      return true;
    }
    u.moving = true;
    const def = UNITS[u.type];
    const moved = Math.hypot(u.x - u.lastX, u.y - u.lastY);
    u.lastX = u.x;
    u.lastY = u.y;
    u.stuck = moved < def.speed * dt * 0.2 ? u.stuck + dt : Math.max(0, u.stuck - dt);
    if (u.stuck > 1.2) {
      u.stuck = 0;
      const nx = u.path[u.pathIndex + 2], ny = u.path[u.pathIndex + 3];
      if (u.path.length - u.pathIndex > 2 && this.straightWalk(u.x, u.y, nx + 0.5, ny + 0.5, this.passOf(u))) u.pathIndex += 2;
      else {
        u.path = [];
        u.pathIndex = 0;
        u.goal = -1;
        u.moving = false;
        return true;
      }
    }
    const tx = u.path[u.pathIndex] + 0.5, ty = u.path[u.pathIndex + 1] + 0.5;
    const dx = tx - u.x, dy = ty - u.y;
    const dist = Math.hypot(dx, dy);
    const cost = this.world.walkCost(Math.floor(u.x), Math.floor(u.y), this.passOf(u) & ~AVOID) || 1;
    const spd = this.speedOf(u);
    const step = (cost < 1 ? spd / cost : spd / Math.max(1, cost * 0.8)) * dt;
    if (dist > 1e-4) u.dir = screenDir(dx, dy);
    if (dist <= step) {
      u.x = tx;
      u.y = ty;
      u.pathIndex += 2;
      if (u.pathIndex < u.path.length && this.world.walkCost(u.path[u.pathIndex], u.path[u.pathIndex + 1], this.passOf(u)) === 0) {
        u.path = [];
        u.pathIndex = 0;
        u.goal = -1;
      }
    } else {
      u.x += dx / dist * step;
      u.y += dy / dist * step;
    }
    u.walk += dt * spd * 2.2;
    return u.pathIndex >= u.path.length;
  }
  /** Ostatni kawałek drogi: prosto do najbliższego punktu prostokąta (gdy ścieżka już się skończyła). */
  approach(u, x0, y0, x1, y1, dt) {
    const px = Math.max(x0, Math.min(x1, u.x)), py = Math.max(y0, Math.min(y1, u.y));
    const dx = px - u.x, dy = py - u.y, d = Math.hypot(dx, dy);
    if (d < 1e-3) return;
    const step = Math.min(d, UNITS[u.type].speed * dt);
    u.dir = screenDir(dx, dy);
    u.moving = true;
    u.walk += dt * UNITS[u.type].speed * 2.2;
    this.nudge(u, dx / d * step, dy / d * step);
  }
  // ---------- szukanie celów ----------
  /** Najbliższy wróg w zasięgu. Mury i bramy atakuje sam z siebie tylko komputer (gdy coś go blokuje). */
  findEnemy(u, r, walls = false) {
    if (UNITS[u.type].civil) return null;
    const peace = this.time < this.peaceUntil && this.contender(u.team);
    const calm = (team) => peace && this.contender(team);
    let best = null, bd = r * r;
    const minR = UNITS[u.type].minRange ?? 0;
    for (const v of this.unitsNear(u.x, u.y, r)) {
      if (v.hp <= 0 || !this.isEnemy(v.team, u.team) || UNITS[v.type].animal || calm(v.team) || !this.canHit(u, v)) continue;
      const d = (v.x - u.x) ** 2 + (v.y - u.y) ** 2;
      if (d < minR * minR) continue;
      if (d < bd) {
        bd = d;
        best = v;
      }
    }
    if (best) return { unit: best.id };
    let bb = null, bbd = r;
    for (const b of this.buildingsNear(u.x, u.y, r)) {
      if (!this.isEnemy(b.team, u.team) || b.hp <= 0 || calm(b.team)) continue;
      const isWall = BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate;
      if (isWall && !walls) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bbd) {
        bbd = d;
        bb = b;
      }
    }
    return bb ? { bld: bb.id } : null;
  }
  findResource(res2, x, y, r, fish = false) {
    const w = this.world;
    for (let rr = 1; rr <= r; rr++) {
      let best = null, bd = Infinity;
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;
        const ob = w.obj(x + dx, y + dy), def = OBJECT_RES[ob];
        if (def && def.res === res2 && ob === O.FISH === fish) {
          const d = dx * dx + dy * dy;
          if (d < bd) {
            bd = d;
            best = [x + dx, y + dy];
          }
        }
      }
      if (best) return best;
    }
    return null;
  }
  nearestDropoff(u) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (b.team !== u.team || !b.done || !BUILDINGS[b.kind].dropoff) continue;
      if (UNITS[u.type].ship && (b.kind !== "przystan" || this.blockaded(b))) continue;
      const d = distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best;
  }
  // ---------- krok symulacji ----------
  step(dt) {
    if (this.over) return;
    this.time += dt;
    this.steps++;
    this.wfx = weatherFx(weatherAt(this.time, this.world.gen.seedNum, this.seasons));
    this.sightK = (this.director?.active("zacmienie", this.time) ? Math.min(0.55, sightMul(this.time)) : sightMul(this.time)) * this.wfx.sight;
    if (this.effects.length && this.time - this.effects[0].t > 2) this.effects = this.effects.filter((e) => this.time - e.t <= 2);
    if (this.steps % 30 === 0) for (const r of TRADE_RES) this.market[r] += (marketTarget(this, r) - this.market[r]) * 0.01;
    this.pathBudget = PATH_BUDGET;
    if (this.coarse?.warm(40) === false) this.seaCoarse?.warm(40);
    this.rebuildGrid();
    for (const b of this.buildings) this.updateProduction(b, dt);
    this.updateForts(dt);
    for (const u of this.units) this.updateUnit(u, dt);
    this.updateCapture(dt);
    if (this.steps % 45 === 7) this.travel();
    if (this.steps % 10 === 3) this.updateRanks();
    if (this.steps % 15 === 8) this.updateMorale();
    for (let t = 0; t < this.players.length; t++) {
      const st = this.players[t]?.strike;
      if (st && this.time >= st[2]) this.thunder(t);
    }
    if (this.steps % 60 === 41) this.chronicle.update(this);
    if (this.steps % 15 === 4) this.updateFires(0.5);
    if (this.steps % 30 === 19) this.updateSorties();
    if (this.war && this.steps % 300 === 77) this.war.update(this);
    if (this.seasons && this.steps % 30 === 23) this.updateSeason();
    updateStewards(this);
    this.updateRetreat();
    this.separate(dt);
    this.updateProjectiles(dt);
    this.updateAI();
    for (const b of this.bots) if (!this.defeated[b.team] && this.active[b.team]) b.tick(this);
    for (const k of this.keepers.values()) if (!this.defeated[k.team]) k.tick(this);
    this.nations?.update(this);
    this.director?.update(this);
    this.updateHorde();
    this.updateRelics();
    this.updateLoot();
    this.updateIncome();
    updateDynasty(this);
    this.places?.update(this);
    this.missions?.update(this);
    this.legends?.update(this);
    this.wilds?.update(this, dt);
    if (this.nawia && this.steps % 30 === 11) this.nawia.update(this);
    this.cleanup();
    if (this.over) this.chronicle.update(this);
    if (this.steps % 6 === 0) this.updateVision();
  }
  /** Przelicza mgłę wojny graczy: widzą to, co ich jednostki i budynki oraz sojusznicy; nocą wzrok słabnie. */
  updateVision() {
    if (!this.fog) return;
    const night = this.sightK;
    this.visions.forEach((v, team) => {
      if (!v) return;
      const src = [];
      for (const u of this.units) if (this.friends(team, u.team)) src.push({ x: u.x, y: u.y, r: Math.max(2, UNITS[u.type].sight * night) });
      for (const b of this.buildings) if (this.friends(team, b.team)) src.push({ x: b.x + b.size / 2, y: b.y + b.size / 2, r: b.done ? 4 + b.size : 2 });
      for (const t of this.places?.s.tourneys ?? []) if (t.x !== void 0 && this.friends(team, t.team)) {
        src.push({ x: t.x - 4, y: t.y, r: 6 });
        src.push({ x: t.x + 4, y: t.y, r: 6 });
      }
      v.update(src);
      for (const b of this.buildings) if (!this.friends(team, b.team) && v.visibleRect(b.x, b.y, b.size)) v.seenBuildings.add(b.id);
    });
  }
  updateProduction(b, dt) {
    if (!b.done) return;
    const p = this.players[b.team];
    if (b.research) {
      b.rt += dt * p.mods.work * p.mods.research;
      if (b.rt >= TECHS[b.research].time) {
        const id = b.research;
        b.research = null;
        b.rt = 0;
        if (!p.techs.includes(id)) p.techs.push(id);
        const era2 = TECHS[id].era;
        if (era2) {
          p.dev.pts += ERA_POINTS;
          if (this.contender(b.team)) {
            this.chronicle.epoch(this, b.team, era2);
            this.chronicle.posting = true;
            this.story(b.team, `Nastaje nowa epoka: ${EPOCHS[era2].name}! Odblokowano: ${EPOCHS[era2].info}. Masz ${p.dev.pts} punkty \u015Bcie\u017Cek do rozdania (okno \u201ERozw\xF3j\u201D).`, -1);
            this.chronicle.posting = false;
            for (const t of this.contenders()) if (t !== b.team && !this.players[t].bot) this.msg(t, `${this.names[b.team]} wchodzi w epok\u0119: ${EPOCHS[era2].name}`, "info");
          }
        } else {
          this.msg(b.team, `Zbadano: ${TECHS[id].name}`);
          this.deed(b.team, "wiedza", 1);
        }
        this.applyMods(b.team);
        this.recountPop();
      }
    }
    if (!b.queue.length) return;
    if (isAnimal(b.queue[0])) {
      if (this.units.filter((u2) => u2.home === b.id).length >= PEN_CAPACITY) {
        if (!b.stalled) this.msg(b.team, `Zagroda jest pe\u0142na (${PEN_CAPACITY} zwierz\u0105t)`, "warn");
        b.stalled = true;
        return;
      }
    } else if (b.kind === "przystan" && this.blockaded(b)) {
      if (!b.stalled) this.msg(b.team, "Przysta\u0144 zablokowana: wrogi okr\u0119t stoi u wej\u015Bcia. Odp\u0119d\u017A go galerami albo strzelcami z brzegu.", "alert", [b.x + 1, b.y + 1]);
      b.stalled = true;
      return;
    } else if (p.pop >= p.popCap) {
      if (!b.stalled) this.msg(b.team, p.popCap >= POP_LIMIT ? `Osi\u0105gni\u0119to limit ${POP_LIMIT} jednostek` : "Osi\u0105gni\u0119to limit ludno\u015Bci: zbuduj dom", "warn");
      b.stalled = true;
      return;
    }
    b.stalled = false;
    b.qt += dt * FACTION_MUL[p.faction].train * p.mods.work * (b.kind === "barracks" ? p.mods.drill : 1);
    const type = b.queue[0];
    if (b.qt < UNITS[type].time) return;
    if (b.qc && b.qc.length === b.queue.length) b.qc.shift();
    b.queue.shift();
    b.qt = 0;
    const [ax, ay] = b.rally ?? [b.x + b.size, b.y + b.size];
    const animal = isAnimal(type);
    const ship = !!UNITS[type].ship;
    const spot = animal ? [b.x + 1, b.y + 1] : freeTilesAround(this.world, Math.max(b.x - 1, Math.min(b.x + b.size, ax)), Math.max(b.y - 1, Math.min(b.y + b.size, ay)), 1, ship ? 8 : 6, this.passMask(b.team) | (ship ? NAVAL : 0))[0];
    if (!spot) return;
    const u = this.createUnit(type, b.team, spot[0], spot[1]);
    if (animal) {
      u.home = b.id;
      return;
    }
    p.pop++;
    if (b.rally) {
      const [rx, ry] = b.rally;
      if (UNITS[type].fisher && this.world.obj(rx, ry) === O.FISH) this.command(b.team, { t: "gather", ids: [u.id], x: rx, y: ry });
      else if (UNITS[type].gatherer && (OBJECT_RES[this.world.obj(rx, ry)] || this.buildings.some((f) => f.kind === "farm" && f.team === b.team && rx >= f.x && ry >= f.y && rx < f.x + 3 && ry < f.y + 3))) {
        this.command(b.team, { t: "gather", ids: [u.id], x: rx, y: ry });
      } else this.setOrder(u, { k: "move", x: rx, y: ry });
    }
  }
  updateUnit(u, dt) {
    const def = UNITS[u.type];
    u.cd = Math.max(0, u.cd - dt);
    u.think -= dt;
    u.working = false;
    const o = u.order;
    const ai = this.players[u.team].ai;
    if (def.animal) {
      this.updateAnimal(u, dt);
      return;
    }
    if (u.bAtk > 0) u.bAtk = Math.max(0, u.bAtk - dt);
    if (u.bSlow > 0) u.bSlow = Math.max(0, u.bSlow - dt);
    if (u.bHaste > 0) u.bHaste = Math.max(0, u.bHaste - dt);
    if (u.air) return;
    if (u.bArm) u.bArm = Math.max(0, u.bArm - dt);
    if (u.bStun) {
      u.bStun = Math.max(0, u.bStun - dt);
      u.moving = false;
      u.working = false;
      return;
    }
    if (def.caster) {
      u.mana = Math.min(100, u.mana + dt * 1.2);
      for (let i = 0; i < u.scd.length; i++) if (u.scd[i] > 0) u.scd[i] = Math.max(0, u.scd[i] - dt);
      if ((this.steps + u.id) % 15 === 0) this.autoCast(u);
    }
    if (u.lvl && !u.learn && u.lvl >= HERO_CHOICE_LEVEL && (this.players[u.team].bot || this.players[u.team].ai)) {
      const ch = HERO_CHOICE[u.type];
      if (ch) u.learn = ch[(u.id + this.world.gen.seedNum) % 2];
    }
    if (u.lvl) {
      const regen = 1 + u.items.reduce((s, i) => s + (ITEMS[i].regen ?? 0), 0);
      u.mana = Math.min(this.maxManaOf(u), u.mana + dt * regen);
      for (let i = 0; i < u.scd.length; i++) if (u.scd[i] > 0) u.scd[i] = Math.max(0, u.scd[i] - dt);
    }
    if (u.life > 0) {
      u.life -= dt;
      if (u.life <= 0) {
        u.hp = 0;
        return;
      }
      if (o.k === "idle" && u.think <= 0) {
        const m = this.unitById.get(u.home);
        if (m && Math.hypot(m.x - u.x, m.y - u.y) > 4) {
          u.think = 1;
          this.setOrder(u, { k: "move", x: Math.floor(m.x), y: Math.floor(m.y) });
          return;
        }
      }
    } else if (def.beast && this.updateBeast(u)) return;
    switch (o.k) {
      case "idle":
        u.moving = false;
        if (!def.gatherer && u.think <= 0) {
          u.think = 0.4 + this.rnd() * 0.2;
          const e = this.findEnemy(u, u.stance === 2 ? this.rangeOf(u) + 0.5 : def.sight * this.sightK, ai);
          if (e) {
            u.ax = Math.floor(u.x);
            u.ay = Math.floor(u.y);
            this.setOrder(u, { k: "attack", ...e, auto: true, resume: IDLE });
          }
        }
        break;
      case "patrol":
        if (u.think <= 0) {
          u.think = 0.4;
          const e = this.findEnemy(u, def.sight * this.sightK, ai);
          if (e) {
            this.setOrder(u, { k: "attack", ...e, auto: true, resume: { ...o } });
            break;
          }
        }
        if (this.follow(u, dt) && this.arrived(u, o)) this.setOrder(u, { k: "patrol", x: o.bx, y: o.by, bx: o.x, by: o.y });
        break;
      case "guard":
        this.updateGuard(u, o, dt);
        break;
      case "move":
        if (this.follow(u, dt) && this.arrived(u, o)) this.setOrder(u, IDLE);
        break;
      case "amove":
        if (u.think <= 0) {
          u.think = 0.4;
          const e = this.findEnemy(u, def.sight * this.sightK, ai && u.blocked > 0);
          if (e) {
            this.setOrder(u, { k: "attack", ...e, auto: true, resume: { ...o } });
            break;
          }
        }
        if (this.follow(u, dt) && this.arrived(u, o)) {
          if (ai && Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) > 3) {
            const e = this.findEnemy(u, 4, true);
            if (e) {
              this.setOrder(u, { k: "attack", ...e, auto: true, resume: { ...o } });
              break;
            }
          }
          this.setOrder(u, IDLE);
        }
        break;
      case "attack":
        this.updateAttack(u, o, dt);
        break;
      case "gather":
        this.updateGather(u, o, dt);
        break;
      case "board":
        this.updateBoard(u, o, dt);
        break;
      case "garrison":
        this.updateGarrison(u, o, dt);
        break;
      case "trade":
        this.updateTrade(u, o, dt);
        break;
      case "unload":
        if (this.follow(u, dt)) {
          if (!this.arrived(u, o)) break;
          this.unload(u);
          this.setOrder(u, IDLE);
        }
        break;
      case "build":
        this.updateBuild(u, o, dt);
        break;
      case "cast":
        this.updateCast(u, o, dt);
        break;
    }
    if (u.hp > 0 && u.hp < u.maxHp && this.steps % 30 === u.id % 30) {
      const p = this.players[u.team];
      let heal = o.k !== "attack" ? p.mods.heal : 0;
      if (FACTION_MUL[p.faction].forestHeal && this.nearTrees(u.x, u.y)) heal += 1 + p.mods.forestHeal;
      if (def.beast && o.k === "idle" && u.life <= 0) heal += 6;
      if (u.items.includes("pierscien")) heal += 2;
      if (u.type === "woj") heal += p.mods.wojRegen;
      if (heal) u.hp = Math.min(u.maxHp, u.hp + heal);
    }
    if (def.heals && this.steps % 30 === u.id % 30) {
      for (const v of this.unitsNear(u.x, u.y, 5)) {
        if (v === u || v.hp <= 0 || v.hp >= v.maxHp || UNITS[v.type].animal || this.isEnemy(v.team, u.team)) continue;
        const N = this.nations?.of(u.team);
        if (N && !this.nations.of(v.team) && (N.rep[v.team] ?? 0) < 0) continue;
        if (Math.hypot(v.x - u.x, v.y - u.y) > 4.5) continue;
        v.hp = Math.min(v.maxHp, v.hp + def.heals * this.players[u.team].mods.templeHeal);
        u.working = true;
      }
    }
    const h = this.world.surface(u.x, u.y);
    u.z += (h - u.z) * Math.min(1, dt * 12);
  }
  nearTrees(x, y) {
    const cx = Math.floor(x), cy = Math.floor(y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const o = this.world.obj(cx + dx, cy + dy);
      if (isTree(o)) return true;
    }
    return false;
  }
  /** Zwierzę: dorasta, daje dochód i spaceruje po swojej zagrodzie. */
  updateAnimal(u, dt) {
    const a = UNITS[u.type].animal, p = this.players[u.team];
    u.age += dt * p.mods.animalGrow;
    if (u.age >= a.grow && a.trickle) {
      u.trickle += dt;
      if (u.trickle >= a.trickle[1]) {
        u.trickle = 0;
        p.res[a.trickle[0]] += 1;
      }
    }
    const wild = u.team === this.beastTeam;
    if (wild && u.stock < (a.meat ?? 0) && u.order.k === "move") this.setOrder(u, IDLE);
    if (u.order.k === "move") {
      if (this.follow(u, dt)) this.setOrder(u, IDLE);
    } else {
      u.moving = false;
      if (u.think <= 0 && !(wild && u.stock < a.meat)) {
        u.think = 3 + this.rnd() * 5;
        const pen = u.home >= 0 ? this.bldById.get(u.home) : void 0;
        const [x0, y0, n] = pen ? [pen.x, pen.y, pen.size] : wild ? [u.hx - 3, u.hy - 3, 7] : [u.hx - 1, u.hy - 1, 3];
        const tx = x0 + Math.floor(this.rnd() * n), ty = y0 + Math.floor(this.rnd() * n);
        if (this.world.walkCost(tx, ty) > 0) this.setOrder(u, { k: "move", x: tx, y: ty });
      }
    }
    const h = this.world.surface(u.x, u.y);
    u.z += (h - u.z) * Math.min(1, dt * 12);
  }
  /** Bestia: pilnuje legowiska; za daleko od niego wraca i się leczy. Zwraca true, gdy przejęła sterowanie. */
  updateBeast(u) {
    const d = Math.hypot(u.x - u.hx - 0.5, u.y - u.hy - 0.5);
    if (u.order.k === "attack" && d > 13) {
      this.setOrder(u, { k: "move", x: u.hx, y: u.hy });
      return true;
    }
    if (u.order.k === "idle" && d > 3 && u.think <= 0) {
      u.think = 1;
      this.setOrder(u, { k: "move", x: u.hx, y: u.hy });
      return true;
    }
    if (u.order.k === "move" && d > 3) return false;
    return false;
  }
  updateAttack(u, o, dt) {
    const def = UNITS[u.type];
    const ai = this.players[u.team].ai;
    const t = o.unit !== void 0 ? this.unitById.get(o.unit) : void 0;
    const b = o.bld !== void 0 ? this.bldById.get(o.bld) : void 0;
    if (o.unit !== void 0 && (!t || t.hp <= 0 || !this.canHit(u, t)) || o.bld !== void 0 && (!b || b.hp <= 0)) {
      const next = o.auto || o.resume?.k === "amove" ? this.findEnemy(u, def.sight, ai) : null;
      if (next) this.setOrder(u, { k: "attack", ...next, auto: o.auto, resume: o.resume });
      else this.setOrder(u, o.resume ?? IDLE);
      return;
    }
    let tx, ty, dist, inRange;
    if (t) {
      tx = t.x;
      ty = t.y;
      dist = Math.hypot(t.x - u.x, t.y - u.y);
      inRange = dist <= this.rangeOf(u) + 0.45;
    } else {
      const bb = b;
      tx = bb.x + bb.size / 2;
      ty = bb.y + bb.size / 2;
      dist = distRect(u.x, u.y, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size);
      inRange = dist <= this.rangeOf(u) + 0.25;
    }
    if (o.auto && dist > def.sight * 1.6) {
      this.setOrder(u, o.resume ?? IDLE);
      return;
    }
    if (t && def.minRange && dist < def.minRange) {
      const next = this.findEnemy(u, def.sight, ai);
      this.setOrder(u, next ? { k: "attack", ...next, auto: true, resume: o.resume } : o.resume ?? IDLE);
      return;
    }
    if (o.auto && !inRange && u.stance === 2) {
      this.setOrder(u, o.resume ?? IDLE);
      return;
    }
    if (o.auto && u.stance === 1 && u.ax !== void 0 && Math.hypot(u.x - u.ax - 0.5, u.y - u.ay - 0.5) > 7) {
      this.setOrder(u, o.resume && o.resume.k !== "idle" ? o.resume : { k: "move", x: u.ax, y: u.ay });
      return;
    }
    const capping = !!(o.cap && b && b.hp <= b.maxHp * CAPTURE_HP + 0.5 && this.capturable(b, u.team));
    if (o.cap && b && !this.capturable(b, u.team)) {
      this.setOrder(u, IDLE);
      return;
    }
    if (capping) inRange = dist <= 1.3;
    if (capping && inRange) {
      u.path = [];
      u.pathIndex = 0;
      u.pathWait = false;
      u.goal = -1;
      u.moving = false;
      u.working = true;
      u.blocked = 0;
      u.dir = screenDir(tx - u.x, ty - u.y);
      let by = this.capturers.get(b.id);
      if (!by) this.capturers.set(b.id, by = /* @__PURE__ */ new Map());
      by.set(u.team, (by.get(u.team) ?? 0) + 1);
    } else if (u.kite !== void 0 && this.time < u.kite) {
      this.follow(u, dt);
    } else if (inRange && def.mounted && def.ranged && t && !UNITS[t.type].ranged && dist < 2.2 && u.cd > 0.3 && this.runAway(u, t)) {
      this.follow(u, dt);
    } else if (inRange) {
      u.path = [];
      u.pathIndex = 0;
      u.pathWait = false;
      u.goal = -1;
      u.moving = false;
      u.working = true;
      u.blocked = 0;
      u.dir = screenDir(tx - u.x, ty - u.y);
      if (u.cd <= 0) {
        u.cd = def.cooldown;
        const armor = t ? UNITS[t.type].armor : BUILDINGS[b.kind].armor;
        const arm = t ? this.armorOf(t) : armor;
        let dmg = damage(this.atkOf(u, t ? t.team : b.team), arm, { rangedVsBuilding: !!def.ranged && !!b, mountedVsRanged: !!def.mounted && !!t && !!UNITS[t.type].ranged });
        if (b && def.siege) dmg = Math.round(dmg * def.siege);
        if (t && def.vsMounted && UNITS[t.type].mounted) dmg = Math.round(dmg * def.vsMounted);
        if (u.charge && t) {
          dmg *= 2;
          u.charge = false;
        }
        if (def.ranged) {
          this.projectiles.push({
            sx: u.x,
            sy: u.y,
            sz: u.z,
            unit: t?.id,
            bld: b?.id,
            tx,
            ty,
            tz: t ? t.z : this.world.footprint(b.x, b.y, b.size).h,
            dmg,
            t: 0,
            dur: 0.12 + dist / (def.proj === 3 ? 5 : def.splash ? 7 : 10),
            team: u.team,
            from: u.id,
            kind: def.proj ?? (def.splash ? 1 : 0),
            splash: def.splash
          });
        } else if (t) this.hitUnit(t, dmg, u);
        else this.hitBuilding(b, dmg, u);
      }
    } else {
      if (u.think <= 0 || u.pathIndex >= u.path.length && !u.pathWait && u.path.length > 0) {
        u.think = 0.5;
        if (u.pathIndex >= u.path.length && !u.moving) u.blocked += 0.5;
        else u.blocked = Math.max(0, u.blocked - 0.25);
        if (ai && u.blocked > 2 && !(b && (BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate))) {
          const w = this.findEnemy(u, 4, true);
          if (w?.bld !== void 0 && w.bld !== o.bld) {
            this.setOrder(u, { k: "attack", ...w, auto: true, resume: o.resume });
            return;
          }
        }
        if (t) this.pathTo(u, Math.floor(t.x), Math.floor(t.y), false, Math.min(3e4, 2500 + dist * dist * 30));
        else {
          const bb = b;
          this.pathNear(u, bb.x, bb.y, bb.x + bb.size, bb.y + bb.size);
        }
      }
      this.follow(u, dt);
    }
  }
  /** Odskok od wroga o kilka kafelków (konny łucznik); false, gdy nie ma dokąd. */
  runAway(u, from) {
    const dx = u.x - from.x, dy = u.y - from.y, d = Math.hypot(dx, dy) || 1;
    for (const ang of [0, 0.6, -0.6, 1.2, -1.2]) {
      const c = Math.cos(ang), s = Math.sin(ang);
      const fx = Math.floor(u.x + (dx * c - dy * s) / d * 3.5), fy = Math.floor(u.y + (dx * s + dy * c) / d * 3.5);
      if (!this.world.inBounds(fx, fy) || this.world.walkCost(fx, fy) <= 0) continue;
      this.pathTo(u, fx, fy);
      if (!u.path.length && !u.pathWait) continue;
      u.kite = this.time + 0.9;
      u.working = false;
      return true;
    }
    return false;
  }
  alert(team, x, y) {
    if (this.players[team].ai || this.time - this.lastAlert[team] < 20) return;
    this.lastAlert[team] = this.time;
    this.msg(team, "Jeste\u015Bmy atakowani!", "alert", [Math.floor(x), Math.floor(y)]);
  }
  /** Taktyka: cios z boku i od tyłu, premie i kary szyków. splash: odłamek albo czar obszarowy. */
  tactical(t, dmg, from, splash = false) {
    const fd = UNITS[from.type], td = UNITS[t.type];
    if (td.animal || td.flier || fd.siegeOnly) return dmg;
    const ranged = !!fd.ranged || splash;
    const tf = t.fok ? t.form : void 0, ff = from.fok ? from.form : void 0;
    let mul = 1;
    const ax = from.x - t.x, ay = from.y - t.y, L = Math.hypot(ax, ay);
    let side = 0;
    if (L > 0.05 && !splash) {
      const [fx, fy] = FACE[t.dir & 7], dot = (fx * ax + fy * ay) / L;
      side = dot > 0.5 ? 0 : dot < -0.5 ? 2 : 1;
    }
    if (side && tf !== "czworobok" && !td.boss) {
      const k = side === 2 ? REAR_MUL : FLANK_MUL;
      this.shake(t, side === 2 ? 6 : 3);
      mul *= ranged ? 1 + (k - 1) / 2 : k;
      if (this.time - (t.fl ?? -9) > 1.2) {
        t.fl = this.time;
        this.fx(EFFECT.flanka, t.x, t.y, side);
      }
    }
    const fm = this.players[from.team]?.mods, tm = this.players[t.team]?.mods;
    if (ff === "klin" && !ranged) mul *= fd.mounted && fm?.wedge ? 1.35 : 1.2;
    if (tf === "linia" && side === 0 && !ranged) mul *= 0.8;
    if (ff === "luzem" && !ranged) mul *= 0.9;
    if (ff === "czworobok" && td.mounted) mul *= 1.5;
    if (tf === "luzem") mul *= splash ? 0.5 : ranged ? 0.8 : 1;
    let d = dmg * mul;
    if (tf === "linia" && side === 0 && ranged) d -= 2;
    if (tf === "klin" && !(td.mounted && tm?.wedge)) d += 1;
    if (tf === "kolumna") d += 2;
    return Math.max(1, Math.round(d));
  }
  // ---------- morale ----------
  /** Czy jednostka ma morale (wojsko z krwi i kości; nieumarli, bestie, machiny, statki, bohaterowie i król nie). */
  hasMorale(u) {
    const d = UNITS[u.type];
    return !d.gatherer && !d.civil && !d.animal && !d.beast && !d.horde && !d.boss && !d.ship && !d.siegeOnly && !d.flier && !d.hero && u.lvl === 0 && u.type !== "king" && u.type !== "katapulta" && u.type !== "berserker" && u.life <= 0;
  }
  /** Spadek morale (w zasięgu chorągwi o połowę mniejszy). */
  shake(u, amt) {
    if (!this.hasMorale(u) || u.flee) return;
    u.mor = Math.max(0, (u.mor ?? 100) - amt * (u.insp ? 0.5 : 1));
  }
  lastRout = [];
  /** Co pół sekundy: chorągwie, odzyskiwanie ducha, przewaga wroga i rozsypka (ucieczka na 6 s). */
  updateMorale() {
    const t = this.time, n = this.players.length, c = this.gridCols;
    const cnt = /* @__PURE__ */ new Map();
    for (const [k, a] of this.ugrid) {
      let row;
      for (const v of a) {
        const d = UNITS[v.type];
        if (v.hp <= 0 || d.civil || d.animal || v.team >= n) continue;
        (row ??= new Int16Array(n))[v.team]++;
      }
      if (row) cnt.set(k, row);
    }
    const enemy = this.players.map((_, a) => this.players.map((__, b) => a !== b && this.isEnemy(a, b) && !this.truce(a, b)));
    const aura = this.players.map(() => []);
    for (const v of this.units) if (v.hp > 0 && v.team < n && (UNITS[v.type].banner || v.type === "king" || v.lvl > 0)) aura[v.team].push([v.x, v.y, v.x, v.y, 7]);
    for (const b of this.buildings) if (b.done && b.team < n && (BUILDINGS[b.kind].fort || b.kind === "townhall")) aura[b.team].push([b.x, b.y, b.x + b.size, b.y + b.size, 6]);
    for (const u of this.units) {
      if (!this.hasMorale(u)) continue;
      if (u.flee) {
        if (t < u.flee) continue;
        u.flee = void 0;
        u.mor = 45;
        this.setOrder(u, IDLE);
      }
      let foes = 0, mates = -1;
      const x0 = Math.max(0, Math.floor((u.x - 4) / CELL)), x1 = Math.min(c - 1, Math.floor((u.x + 4) / CELL));
      const y0 = Math.max(0, Math.floor((u.y - 4) / CELL)), y1 = Math.min(c - 1, Math.floor((u.y + 4) / CELL));
      const en = enemy[u.team];
      for (let by = y0; by <= y1; by++) for (let bx = x0; bx <= x1; bx++) {
        const row = cnt.get(by * c + bx);
        if (!row) continue;
        mates += row[u.team];
        for (let k = 0; k < n; k++) if (en?.[k]) foes += row[k];
      }
      let insp = false;
      for (const [ax, ay, bx, by, r] of aura[u.team] ?? []) if (distRect(u.x, u.y, ax, ay, bx, by) <= r) {
        insp = true;
        break;
      }
      u.insp = insp;
      const m = u.mor ?? 100;
      if (!foes) {
        if (m < 100) u.mor = Math.min(100, m + (insp ? 4 : 2));
        continue;
      }
      if (foes > mates * 1.5 + 1) this.shake(u, 1.5);
      if ((u.mor ?? 100) >= 30) continue;
      let fx = 0, fy = 0, nf = 0;
      for (const v of this.unitsNear(u.x, u.y, 7)) if (v.hp > 0 && v.team !== u.team && this.isEnemy(v.team, u.team) && !UNITS[v.type].animal) {
        fx += v.x;
        fy += v.y;
        nf++;
      }
      if (!nf) continue;
      const ex = fx / nf, ey = fy / nf, L = Math.hypot(u.x - ex, u.y - ey) || 1;
      const [gx, gy] = freeTilesAround(this.world, Math.floor(u.x + (u.x - ex) / L * 9), Math.floor(u.y + (u.y - ey) / L * 9), 1, 4, this.passOf(u))[0] ?? [Math.floor(u.x), Math.floor(u.y)];
      this.setOrder(u, { k: "move", x: gx, y: gy });
      u.flee = t + 6;
      if (!this.players[u.team].ai && t - (this.lastRout[u.team] ?? -99) > 20) {
        this.lastRout[u.team] = t;
        this.msg(u.team, "Wojsko w rozsypce! \u017Bo\u0142nierze uciekaj\u0105 z pola walki. Chor\u0105\u017Cy, kr\xF3l, bohater albo umocnienie w pobli\u017Cu podtrzymuj\u0105 ducha.", "alert", [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }
  /** Kto trzyma szereg: żołnierz w szyku z co najmniej dwoma sąsiadami z tego samego szyku w promieniu 2,3 kafelka. */
  updateRanks() {
    for (const u of this.units) {
      if (!u.form) {
        u.fok = false;
        continue;
      }
      let n = 0;
      for (const v of this.unitsNear(u.x, u.y, 2.3)) if (v !== u && v.team === u.team && v.form === u.form && v.hp > 0 && (v.x - u.x) ** 2 + (v.y - u.y) ** 2 <= 2.3 * 2.3 && ++n >= 2) break;
      u.fok = n >= 2;
    }
  }
  /**
   * Pokój na starcie (traktat): gracze i komputerowi rywale nie mogą się ranić aż do końca pokoju — ani zaczepiać,
   * ani atakować na rozkaz (wcześniej rozkaz ataku działał, a zaatakowany komputer stał bezczynnie).
   */
  truce(a, b) {
    if (a === b || !this.contender(a) || !this.contender(b) || this.friends(a, b)) return false;
    return this.time < this.peaceUntil || (this.shieldUntil[a] ?? -1) > this.time || (this.shieldUntil[b] ?? -1) > this.time || !!this.legends?.nawiaAllies(a, b, this.time);
  }
  /**
   * Korona: nowy władca rodu (gracz obejmuje ród po komputerze albo ród się odradza) ma rozejm ze wszystkimi
   * rodami przez `sec` sekund (wcześniej wchodził w środek oblężenia i po kilku minutach był pokonany).
   */
  shield(team, sec) {
    this.shieldUntil[team] = Math.max(this.shieldUntil[team] ?? -1, this.time + sec);
  }
  /** Do kiedy drużyna ma rozejm ze wszystkimi (−1: nie ma). */
  shieldOf(team) {
    return (this.shieldUntil[team] ?? -1) > this.time ? this.shieldUntil[team] : -1;
  }
  truceNote(team, other = -1) {
    const until = Math.max(this.peaceUntil, this.shieldOf(team), other >= 0 ? this.shieldOf(other) : -1);
    const why = this.time < this.peaceUntil ? "Trwa pok\xF3j" : other >= 0 && this.shieldOf(other) > this.time ? `${this.names[other]} ma rozejm nowego w\u0142adcy` : "Masz rozejm nowego w\u0142adcy";
    if (!this.players[team]?.ai) this.msg(team, `${why} jeszcze ${Math.max(1, Math.ceil((until - this.time) / 60))} min: rywali nie mo\u017Cna atakowa\u0107 (bestie, Nawi\u0119 i naje\u017Ad\u017Ac\xF3w tak)`, "warn");
  }
  hitUnit(t, dmg, from, splash = false) {
    if (from && this.truce(from.team, t.team)) return;
    if (from && dmg > 0 && t !== from) {
      dmg = this.tactical(t, dmg, from, splash);
      if (this.blessed(from.team, "jerzy")) dmg *= UNITS[t.type].beast || UNITS[t.type].boss || t.team === this.deadTeam || UNITS[t.type].horde ? 1.45 : 1.3;
      if (from.type === "berserker") dmg *= 1 + 0.5 * Math.max(0, 1 - from.hp / Math.max(1, from.maxHp));
      if (from.mor !== void 0 && from.mor < 50) dmg *= 0.85;
      else if (from.insp && (from.mor ?? 100) > 90 && this.hasMorale(from)) dmg *= 1.05;
    }
    const was = t.hp;
    t.hp -= dmg;
    if (t.hp > 0 && dmg > 0) this.shake(t, dmg / Math.max(1, t.maxHp) * 42 * (from && UNITS[from.type].range > 2 ? 0.6 : 1) * (UNITS[t.type].mounted ? 0.7 : 1));
    if (from) {
      this.alert(t.team, t.x, t.y);
      if (dmg > 0 && from.team !== t.team && this.contender(from.team) && this.contender(t.team) && this.isEnemy(from.team, t.team)) {
        const home = this.spawns[t.team];
        if (home && (t.x - home[0]) ** 2 + (t.y - home[1]) ** 2 <= PRESS_NEAR ** 2) this.pressOn(t.team, dmg);
      }
      if (this.nations?.of(t.team)) this.nations.hit(t.id, from.team);
      if (t.type === "smok") this.director?.hit(t, from.team);
      if (t.type === "eenhedver") this.wilds?.hit(t, from.team);
      t.by = from.team;
      const sh = UNITS[from.type].slowHit ?? (from.rune === "lod" ? 1.5 : 0);
      if (sh && t.hp > 0) t.bSlow = Math.max(t.bSlow, sh);
      if (from.rune === "krew" && from.hp > 0) from.hp = Math.min(from.maxHp, from.hp + dmg * 0.2);
    }
    if (from && was > 0 && t.hp <= 0) this.gainXp(from, t);
    if (!from || t.hp <= 0) return;
    const busy = t.order.k === "attack" || t.order.k === "move";
    if (!UNITS[t.type].gatherer && !UNITS[t.type].civil && !busy && this.isEnemy(from.team, t.team)) this.setOrder(t, { k: "attack", unit: from.id, auto: true, resume: t.order.k === "amove" ? t.order : IDLE });
  }
  hitBuilding(b, dmg, from, fire = false) {
    if (from && this.truce(from.team, b.team)) return;
    if (from?.rune === "ogien") dmg *= 1.5;
    const ward = this.wards.has(b.team);
    if (ward) dmg *= WARD_MUL;
    if (from && b.hp > 0 && b.done) {
      const d = UNITS[from.type];
      const chance = fire ? 0.7 : from.rune === "ogien" ? 0.25 : d.range > 2 && !d.siegeOnly && this.players[from.team]?.techs.includes("plonace") ? 0.12 : d.siege || d.siegeOnly ? 0.06 : 0;
      if (chance && this.rnd() < chance * flammable(b.kind) * (ward ? WARD_MUL : 1)) this.ignite(b, from.team);
    }
    const floor = from && from.order.k === "attack" && from.order.cap && from.order.bld === b.id ? b.maxHp * CAPTURE_HP : -Infinity;
    b.hp = b.hp - dmg >= floor ? b.hp - dmg : Math.min(b.hp, floor);
    if (from) {
      b.by = from.team;
      if (this.isEnemy(from.team, b.team)) {
        this.hurtAt[b.team] = this.time;
        this.raidedBy[b.team] = [from.team, this.time];
        if (this.contender(from.team)) this.pressOn(b.team, dmg);
      }
    }
    if (from?.type === "grambuar") this.wilds?.plunder(this, from, b.team);
    if (from && this.nations?.of(b.team)) this.nations.hit(b.id, from.team);
    if (from && this.nawia) this.nawia.hit(b, from.team);
    if (from) this.alert(b.team, b.x + b.size / 2, b.y + b.size / 2);
  }
  updateGather(u, o, dt) {
    const w = this.world;
    if (o.phase === "return") {
      if (!u.carry || u.carryN <= 0) {
        o.phase = "go";
        return;
      }
      const d = this.nearestDropoff(u);
      if (!d) {
        u.moving = false;
        if (u.think <= 0) {
          u.think = 4;
          this.msg(u.team, UNITS[u.type].ship ? "\u0141odzie nie maj\u0105 gdzie odda\u0107 ryb: zbuduj przysta\u0144" : "Ch\u0142opi nie maj\u0105 gdzie odda\u0107 surowc\xF3w: zbuduj magazyn", "warn");
        }
        return;
      }
      if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) <= 1.25) {
        const P = this.players[u.team];
        P.res[u.carry] += u.carryN;
        (P.got ??= { food: 0, wood: 0, gold: 0, stone: 0, iron: 0 })[u.carry] += u.carryN;
        if (u.carry === "food") this.deed(u.team, "ziemia", u.carryN / 100);
        u.carryN = 0;
        o.phase = "go";
        u.goal = -1;
        u.path = [];
        u.pathIndex = 0;
        u.pathWait = false;
        return;
      }
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) < 2.5) this.approach(u, d.x, d.y, d.x + d.size, d.y + d.size, dt);
        else if (u.think <= 0) {
          u.think = 0.4;
          u.goal = -1;
          this.pathNear(u, d.x, d.y, d.x + d.size, d.y + d.size);
        }
      }
      this.follow(u, dt);
      return;
    }
    if (o.animal !== void 0) {
      this.updateSlaughter(u, o, dt);
      return;
    }
    const farm = o.farm !== void 0 ? this.bldById.get(o.farm) : void 0;
    const def = OBJECT_RES[w.obj(o.x, o.y)];
    const exists = o.farm !== void 0 ? !!farm && farm.done && farm.hp > 0 : !!def && def.res === o.res;
    if (!exists) {
      if (o.farm === void 0) {
        const n = this.findResource(o.res, o.x, o.y, 10, !!UNITS[u.type].fisher);
        if (n) {
          o.x = n[0];
          o.y = n[1];
          o.phase = "go";
          u.goal = -1;
          u.path = [];
          u.pathIndex = 0;
          u.pathWait = false;
          return;
        }
      }
      if (u.carryN > 0) {
        o.phase = "return";
        u.goal = -1;
        u.path = [];
        u.pathIndex = 0;
        u.pathWait = false;
      } else this.setOrder(u, IDLE);
      return;
    }
    if (u.carry !== o.res) {
      u.carry = o.res;
      u.carryN = 0;
    }
    if (u.carryN >= (UNITS[u.type].carry ?? CARRY + this.players[u.team].mods.carry)) {
      o.phase = "return";
      u.goal = -1;
      u.path = [];
      u.pathIndex = 0;
      u.pathWait = false;
      return;
    }
    const blocks = !farm && objectBlocks(w.obj(o.x, o.y));
    const near = blocks ? distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 1.25 : distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) <= 0.15;
    if (near) {
      o.phase = "work";
      u.moving = false;
      u.working = true;
      u.path = [];
      u.pathIndex = 0;
      u.pathWait = false;
      if (blocks) u.dir = screenDir(o.x + 0.5 - u.x, o.y + 0.5 - u.y);
      const P = this.players[u.team];
      const F = FACTION_MUL[P.faction];
      const bl = P.bless && P.bless[1] > this.time ? P.bless[0] : null;
      const holy = bl === "mokosza" && o.res === "food" || bl === "kinga" && (o.res === "stone" || o.res === "gold" || o.res === "iron") ? 1.3 : 1;
      const M = P.mods, ore = o.res === "stone" ? M.stoneGather : o.res === "gold" ? M.goldGather : o.res === "iron" ? M.ironGather : 1;
      const food = farm ? M.farmYield : w.obj(o.x, o.y) === O.FISH ? M.fishGather : 1;
      u.timer += dt * F.gather * M.gather * holy * (o.res === "wood" ? F.wood * M.woodGather : o.res === "food" ? this.wfx.food * M.foodGather * food : F.mine * M.mineGather * ore);
      if (u.timer >= GATHER_TIME[o.res]) {
        u.timer = 0;
        if (!farm) {
          const key = o.y * w.size + o.x;
          const left = (this.resLeft.get(key) ?? def.amount) - 1;
          if (left <= 0) {
            this.resLeft.delete(key);
            w.setObj(o.x, o.y, O.NONE);
          } else this.resLeft.set(key, left);
        }
        u.carryN++;
      }
    } else {
      o.phase = "go";
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, o.x, o.y, o.x + 1, o.y + 1) < 2) this.approach(u, o.x + 0.2, o.y + 0.2, o.x + 0.8, o.y + 0.8, dt);
        else if (u.think <= 0) {
          u.think = 0.3;
          u.goal = -1;
          if (blocks) this.pathNear(u, o.x, o.y, o.x + 1, o.y + 1);
          else this.pathTo(u, o.x, o.y);
        }
      }
      this.follow(u, dt);
    }
  }
  /** Ubój zwierzęcia z zagrody: chłop podchodzi, zwierzę stoi, mięso trafia do magazynu jak każdy surowiec. */
  updateSlaughter(u, o, dt) {
    const a = this.unitById.get(o.animal);
    if (!a || a.hp <= 0 || a.stock <= 0) {
      if (u.carryN > 0) {
        o.phase = "return";
        o.animal = void 0;
        o.farm = void 0;
        u.goal = -1;
        u.path = [];
        u.pathIndex = 0;
      } else this.setOrder(u, IDLE);
      if (o.phase === "return") this.setOrder(u, { k: "gather", x: Math.floor(u.x), y: Math.floor(u.y), res: "food", phase: "return" });
      return;
    }
    if (u.carry !== "food") {
      u.carry = "food";
      u.carryN = 0;
    }
    if (u.carryN >= CARRY + this.players[u.team].mods.carry) {
      const d = this.nearestDropoff(u);
      if (!d) {
        u.moving = false;
        return;
      }
      if (distRect(u.x, u.y, d.x, d.y, d.x + d.size, d.y + d.size) <= 1.25) {
        this.players[u.team].res.food += u.carryN;
        this.deed(u.team, "ziemia", u.carryN / 100);
        u.carryN = 0;
        u.goal = -1;
        u.path = [];
        u.pathIndex = 0;
        return;
      }
      if (u.pathIndex >= u.path.length && !u.pathWait && u.think <= 0) {
        u.think = 0.4;
        u.goal = -1;
        this.pathNear(u, d.x, d.y, d.x + d.size, d.y + d.size);
      }
      this.follow(u, dt);
      return;
    }
    const dist = Math.hypot(a.x - u.x, a.y - u.y);
    if (dist <= 0.95 + (UNITS[a.type].radius ?? 0.55)) {
      u.moving = false;
      u.working = true;
      u.path = [];
      u.pathIndex = 0;
      u.dir = screenDir(a.x - u.x, a.y - u.y);
      a.order = IDLE;
      a.think = 2;
      a.moving = false;
      u.timer += dt;
      if (u.timer >= GATHER_TIME.food) {
        u.timer = 0;
        a.stock--;
        u.carryN++;
        if (a.stock <= 0) a.hp = 0;
      }
    } else {
      if (dist < 2.5) this.approach(u, a.x - 0.3, a.y - 0.3, a.x + 0.3, a.y + 0.3, dt);
      else {
        if (u.think <= 0) {
          u.think = 0.5;
          u.goal = -1;
          this.pathTo(u, Math.floor(a.x), Math.floor(a.y));
        }
        this.follow(u, dt);
      }
    }
  }
  // ---------- statystyki z technologii, artefaktów i awansów ----------
  /** Przelicza modyfikatory drużyny i dopasowuje zdrowie jednostek oraz murów. */
  applyMods(team) {
    const p = this.players[team];
    const m = { ...BASE_MODS, income: {} };
    for (const t of p.techs) TECHS[t].apply(m);
    for (const r of p.relics) ARTIFACTS[r].apply(m);
    applyPathMods(m, p.dev);
    applyFaithMods(m, p.faith ?? null);
    applyDynMods(m, p.dyn);
    if (this.director) {
      const f = this.director.fxFor(team, this.time);
      m.atkMul *= f.atk;
      m.gather *= f.gather;
    }
    const oldWall = p.mods.wallHp, oldFort = p.mods.fortHp;
    p.mods = m;
    for (const u of this.units) if (u.team === team) {
      const nm = this.maxHpOf(u);
      if (nm !== u.maxHp) {
        u.hp = Math.min(nm, u.hp * nm / u.maxHp);
        u.maxHp = nm;
      }
    }
    if (m.wallHp !== oldWall) {
      for (const b of this.buildings) if (b.team === team && (BUILDINGS[b.kind].wall || BUILDINGS[b.kind].gate)) {
        const nm = Math.round(bldMaxHp(b.kind, p.faction) * m.wallHp);
        b.hp = b.hp * nm / b.maxHp;
        b.maxHp = nm;
      }
    }
    if (m.fortHp !== oldFort) {
      for (const b of this.buildings) if (b.team === team && FORTS.has(b.kind)) {
        const nm = Math.round(bldMaxHp(b.kind, p.faction) * m.fortHp);
        b.hp = b.hp * nm / b.maxHp;
        b.maxHp = nm;
      }
    }
  }
  /** Pojemność statku transportowego (taktyka desantu dokłada miejsc). */
  /** Czy drużyna może szkolić tę jednostkę (badanie odblokowujące; w Bitwie wszystko od razu). */
  unitUnlocked(team, type) {
    const t = UNITS[type].tech;
    return !t || this.mode === "bitwa" || this.players[team].techs.includes(t);
  }
  capOf(s) {
    const c = UNITS[s.type].capacity ?? 0;
    return c ? c + (this.players[s.team]?.mods.shipCap ?? 0) : 0;
  }
  maxHpOf(u) {
    const md = this.players[u.team].mods;
    let hp = modHp(u.type, this.players[u.team].faction, md) * (RANKS[u.rank].mul + u.rank * md.rankHp);
    if (u.lvl) hp = hp * heroMul(u.lvl) + u.items.reduce((s, i) => s + (ITEMS[i].hp ?? 0), 0);
    return Math.round(hp);
  }
  /** Atak jednostki; foe: drużyna celu (zapał krucjaty działa tylko przeciw jej celowi). */
  atkOf(u, foe = -1) {
    const d = UNITS[u.type], m = this.players[u.team].mods;
    let a = modAtk(u.type, this.players[u.team].faction, m);
    if (u.rank >= 1) a += m.rankAtk;
    if (u.type === "taran" || u.type === "katapulta") a *= m.siegeAtk;
    a *= RANKS[u.rank].mul;
    if (u.lvl) a = a * heroMul(u.lvl) + u.items.reduce((s, i) => s + (ITEMS[i].atk ?? 0), 0);
    if (u.bAtk > 0) a *= 1.3;
    if (u.team === this.deadTeam) a *= nightMul(this.time);
    if (u.rune === "ogien") a += 2;
    if (this.legends && !d.civil && !d.gatherer) a *= this.legends.atkMul(u.team, foe, this.deadTeam);
    return Math.round(a);
  }
  armorOf(u) {
    const d = UNITS[u.type];
    const md = this.players[u.team].mods;
    const wall = md.shieldwall && u.fok && (u.form === "linia" || u.form === "czworobok") && !d.mounted && !d.ranged && soldierLike(u.type) ? 1 : 0;
    return wall + modArmor(u.type, this.players[u.team].faction, md) + RANKS[u.rank].armor + (u.lvl ? u.items.reduce((s, i) => s + (ITEMS[i].armor ?? 0), 0) : 0) + ((u.bArm ?? 0) > 0 ? 3 : 0) + (!d.gatherer && !d.animal && this.blessed(u.team, "swarog") ? 2 : 0);
  }
  rangeOf(u) {
    const d = UNITS[u.type];
    return d.ranged ? (d.range + this.players[u.team].mods.range) * this.wfx.range : d.range;
  }
  speedOf(u) {
    const d = UNITS[u.type], m = this.players[u.team].mods;
    let s = d.speed * m.speed * (d.mounted ? m.cavSpeed : 1) * this.wfx.speed;
    if (u.bSlow > 0) s *= 0.6;
    if (u.bHaste > 0) s *= 2.2;
    const wall = m.shieldwall && !d.mounted && !d.ranged && soldierLike(u.type);
    if (u.fok) s *= u.form === "linia" ? wall ? 1 : 0.9 : u.form === "kolumna" ? 1.15 : u.form === "czworobok" ? wall ? 0.8 : 0.6 : 1;
    if (u.lvl) s *= 1 + u.items.reduce((a, i) => a + (ITEMS[i].speed ?? 0), 0);
    if (d.ship) s *= (FACTION_MUL[this.players[u.team]?.faction]?.ship ?? 1) * m.shipSpeed;
    if (u.type === FACTION_UNIQUE[this.players[u.team].faction]) s *= m.uniqSpeed;
    if (this.snow > 0 && !d.ship && !d.flier && !(d.mounted && m.shod) && this.world.terrain(Math.floor(u.x), Math.floor(u.y)) !== T.ROAD) s *= 1 - 0.15 * this.snow;
    return s;
  }
  /** Zabity wróg: doświadczenie i awans na kolejny stopień. */
  gainXp(u, victim) {
    const d = UNITS[u.type];
    if (!UNITS[victim.type].animal && !UNITS[victim.type].civil && victim.team !== u.team) this.deed(u.team, "wojna", UNITS[victim.type].hero || UNITS[victim.type].beast ? 3 : 1);
    if (d.gatherer || d.animal || UNITS[victim.type].animal) return;
    if (u.lvl) {
      u.xp += UNITS[victim.type].beast ? 4 : UNITS[victim.type].hero ? 6 : 1;
      let up = false;
      while (u.lvl < HERO_MAX_LEVEL && u.xp >= HERO_XP[u.lvl]) {
        u.lvl++;
        up = true;
      }
      if (!up) return;
      this.heroStats(u);
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25);
      u.mana = Math.min(this.maxManaOf(u), u.mana + 25);
      this.fx(EFFECT.poziom, u.x, u.y, 1);
      if (!this.players[u.team].ai) this.msg(u.team, `${d.name} osi\u0105ga poziom ${u.lvl}!`, "info", [Math.floor(u.x), Math.floor(u.y)]);
      return;
    }
    u.xp++;
    const next = RANKS[u.rank + 1];
    if (!next || u.xp < Math.max(1, Math.round(next.kills * this.players[u.team].mods.xpMul))) return;
    u.rank++;
    const nm = this.maxHpOf(u);
    u.hp += nm - u.maxHp;
    u.maxHp = nm;
    if (!this.players[u.team].ai) this.msg(u.team, `${d.name} awansuje: ${RANKS[u.rank].name}!`, "info", [Math.floor(u.x), Math.floor(u.y)]);
  }
  updateBuild(u, o, dt) {
    const b = this.bldById.get(o.bld);
    if (!b || b.hp <= 0) {
      this.setOrder(u, IDLE);
      return;
    }
    if (o.rep && b.done && (b.hp < b.maxHp || b.fire) && b.team === u.team) {
      this.updateRepair(u, b, dt);
      return;
    }
    if (b.done) {
      if (b.kind === "farm") {
        this.setOrder(u, { k: "gather", x: b.x + 1, y: b.y + 1, res: "food", farm: b.id, phase: "go" });
        return;
      }
      let next = null, nd = 10;
      for (const c of this.buildingsNear(u.x, u.y, 10)) {
        if (c.team !== u.team || c.done) continue;
        const d = distRect(u.x, u.y, c.x, c.y, c.x + c.size, c.y + c.size);
        if (d < nd) {
          nd = d;
          next = c;
        }
      }
      this.setOrder(u, next ? { k: "build", bld: next.id } : IDLE);
      return;
    }
    const def = BUILDINGS[b.kind];
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) <= 1.25) {
      u.moving = false;
      u.working = true;
      u.path = [];
      u.pathIndex = 0;
      u.pathWait = false;
      u.dir = screenDir(b.x + b.size / 2 - u.x, b.y + b.size / 2 - u.y);
      const bm = this.players[u.team].mods.build;
      b.progress += dt * bm / def.buildTime;
      b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.9 * dt * bm / def.buildTime);
      if (b.progress >= 1) {
        b.progress = 1;
        b.done = true;
        this.recountPop();
        if (!def.wall) this.msg(b.team, `Uko\u0144czono: ${def.name}`);
        this.chronicle.built1(this, b);
      }
    } else {
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) < 2.5) this.approach(u, b.x, b.y, b.x + b.size, b.y + b.size, dt);
        else if (u.think <= 0) {
          u.think = 0.4;
          u.goal = -1;
          this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size);
        }
      }
      this.follow(u, dt);
    }
  }
  /** Naprawa: chłop przy budynku przywraca życie; pełna naprawa kosztuje 40% ceny budowy (bez żywności), płacone co 10%. */
  updateRepair(u, b, dt) {
    const def = BUILDINGS[b.kind];
    if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) > 1.25) {
      if (u.pathIndex >= u.path.length && !u.pathWait) {
        if (distRect(u.x, u.y, b.x, b.y, b.x + b.size, b.y + b.size) < 2.5) this.approach(u, b.x, b.y, b.x + b.size, b.y + b.size, dt);
        else if (u.think <= 0) {
          u.think = 0.4;
          u.goal = -1;
          this.pathNear(u, b.x, b.y, b.x + b.size, b.y + b.size);
        }
      }
      this.follow(u, dt);
      return;
    }
    u.moving = false;
    u.path = [];
    u.pathIndex = 0;
    u.pathWait = false;
    u.dir = screenDir(b.x + b.size / 2 - u.x, b.y + b.size / 2 - u.y);
    if (b.fire) {
      u.working = true;
      return;
    }
    const add = Math.min(b.maxHp - b.hp, b.maxHp * REPAIR_SPEED * dt / def.buildTime * this.players[u.team].mods.work * this.players[u.team].mods.build);
    if ((b.rc ?? 0) < add) {
      const cost = repairCost(b);
      if (!this.afford(u.team, cost, true)) {
        u.working = false;
        if (u.think <= 0) {
          u.think = 6;
          this.msg(u.team, `Brak surowc\xF3w na napraw\u0119 (${def.name}): potrzeba ${costText(cost)}`, "warn", [b.x, b.y]);
        }
        return;
      }
      this.pay(u.team, cost);
      b.rc = (b.rc ?? 0) + b.maxHp * 0.1;
    }
    u.working = true;
    b.hp += add;
    b.rc = Math.max(0, (b.rc ?? 0) - add);
    if (b.hp >= b.maxHp - 0.01) {
      b.hp = b.maxHp;
      this.msg(u.team, `Naprawiono: ${def.name}`);
    }
  }
  /** Czy drużyna może przejąć ten budynek (gotowy, nie mur ani brama, nie siedziba ludu). */
  capturable(b, team) {
    const def = BUILDINGS[b.kind];
    return b.done && !def.wall && !def.gate && !def.nation && this.contender(team) && this.isEnemy(b.team, team) && !this.nations?.of(b.team);
  }
  /** Postęp przejmowania: liczy przejmujących przy budynku i obrońców w pobliżu. */
  capturers = /* @__PURE__ */ new Map();
  updateCapture(dt) {
    for (const b of this.buildings) {
      const by = this.capturers.get(b.id);
      if (!by && !b.cap) continue;
      let team = -1, n = 0;
      if (by) {
        for (const [t, k] of by) if (k > n) {
          n = k;
          team = t;
        }
      }
      if (team < 0 || b.hp <= 0) {
        b.cap = Math.max(0, (b.cap ?? 0) - dt * 0.1);
        if (!b.cap) {
          b.cap = void 0;
          b.capTeam = void 0;
        }
        continue;
      }
      if (b.capTeam !== team) {
        b.cap = 0;
        b.capTeam = team;
        this.msg(b.team, `Wr\xF3g przejmuje: ${BUILDINGS[b.kind].name}!`, "alert", [b.x, b.y]);
      }
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
      const guarded = this.unitsNear(cx, cy, CAPTURE_GUARD + b.size / 2).some((v) => v.hp > 0 && this.friends(v.team, b.team) && canCapture(v.type) && Math.hypot(v.x - cx, v.y - cy) <= CAPTURE_GUARD + b.size / 2);
      if (guarded) {
        b.cap = Math.max(0, (b.cap ?? 0) - dt * 0.15);
        continue;
      }
      b.cap = (b.cap ?? 0) + dt * Math.min(n, 5) / (CAPTURE_TIME * Math.max(1, b.size / 2));
      if (b.cap >= 1) this.captureBuilding(b, team);
    }
    this.capturers.clear();
  }
  /** Budynek przechodzi na drużynę zdobywców. */
  captureBuilding(b, team) {
    const old = b.team, def = BUILDINGS[b.kind];
    b.queue = [];
    b.qt = 0;
    b.research = null;
    b.rt = 0;
    b.rally = null;
    b.stalled = false;
    b.cap = void 0;
    b.capTeam = void 0;
    b.rc = 0;
    const of = b.fac ?? this.players[old]?.faction;
    b.fac = of && of !== this.players[team].faction ? of : void 0;
    b.team = team;
    b.heldAt = this.time;
    b.hp = Math.max(b.hp, Math.round(b.maxHp * 0.2));
    for (const u of this.units) {
      if (u.home === b.id && u.team === old) this.convert(u, team);
      const o = u.order;
      if (o.k === "attack" && o.bld === b.id || o.k === "build" && o.bld === b.id || o.k === "guard" && o.bld === b.id || o.k === "gather" && o.farm === b.id && u.team !== team) this.setOrder(u, IDLE);
    }
    this.recountPop();
    this.msg(team, `Zdobyto: ${def.name}${b.fac ? ` (szkoli jednostki: ${FACTIONS[b.fac].name})` : ""}`, "info", [b.x, b.y]);
    this.msg(old, `Utracono: ${def.name}, przej\u0119ty przez: ${this.names[team]}`, "alert", [b.x, b.y]);
    this.deed(team, "wojna", 2 + b.size);
  }
  /** Rozpychanie: jednostki nie stoją jedna w drugiej. Siatka kafelków jako tablica mieszająca z listami (bez alokacji). */
  sepHead = new Int32Array(SEP_TABLE);
  sepNext = new Int32Array(0);
  separate(dt) {
    const size = this.world.size, units = this.units, n = units.length;
    if (this.sepNext.length < n) this.sepNext = new Int32Array(n * 2);
    const head = this.sepHead, next = this.sepNext;
    head.fill(-1);
    for (let i = 0; i < n; i++) {
      const u = units[i];
      const h = Math.floor(u.y) * size + Math.floor(u.x) & SEP_TABLE - 1;
      next[i] = head[h];
      head[h] = i;
    }
    const k = Math.min(1, dt * 10);
    const weight2 = (a) => a.moving ? 0.15 : a.working || a.order.k !== "idle" ? 0.25 : 1;
    for (let i = 0; i < n; i++) {
      const u = units[i];
      const ux = Math.floor(u.x), uy = Math.floor(u.y);
      const ru = (UNITS[u.type].radius ?? 0.55) / 2;
      for (let gy = uy - 1; gy <= uy + 1; gy++) for (let gx = ux - 1; gx <= ux + 1; gx++) {
        for (let j = head[gy * size + gx & SEP_TABLE - 1]; j >= 0; j = next[j]) {
          if (j <= i) continue;
          const v = units[j];
          if (u.air || v.air || !UNITS[u.type].ship !== !UNITS[v.type].ship) continue;
          if (Math.floor(v.x) !== gx || Math.floor(v.y) !== gy) continue;
          if (u.moving && v.moving) continue;
          const R = ru + (UNITS[v.type].radius ?? 0.55) / 2;
          let dx = v.x - u.x, dy = v.y - u.y;
          if (dx > R || dx < -R || dy > R || dy < -R) continue;
          let d = Math.hypot(dx, dy);
          if (d >= R) continue;
          if (d < 1e-3) {
            dx = this.rnd() - 0.5;
            dy = this.rnd() - 0.5;
            d = Math.hypot(dx, dy);
          }
          const push = (R - d) * 0.5 * k;
          const wu = weight2(u), wv = weight2(v), s = wu + wv;
          const nx = dx / d, ny = dy / d;
          this.nudge(u, -nx * push * (2 * wu / s), -ny * push * (2 * wu / s));
          this.nudge(v, nx * push * (2 * wv / s), ny * push * (2 * wv / s));
        }
      }
    }
  }
  /** Czy prosta od (x0, y0) do (x1, y1) biegnie tylko po przechodnich kafelkach (próbki co ćwierć kafelka). */
  straightWalk(x0, y0, x1, y1, pass) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 4));
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      if (this.world.walkCost(Math.floor(x0 + (x1 - x0) * f), Math.floor(y0 + (y1 - y0) * f), pass) === 0) return false;
    }
    return true;
  }
  nudge(u, dx, dy) {
    const nx = u.x + dx, ny = u.y + dy;
    const ox = Math.floor(u.x), oy = Math.floor(u.y), tx = Math.floor(nx), ty = Math.floor(ny);
    if (tx !== ox || ty !== oy) {
      const ally = this.passOf(u), w = this.world;
      if (!w.canStep(ox, oy, tx, ty, ally)) return;
      if (tx !== ox && ty !== oy && (!w.canStep(ox, oy, tx, oy, ally) || !w.canStep(ox, oy, ox, ty, ally))) return;
    }
    u.x = nx;
    u.y = ny;
  }
  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.t += dt;
      if (p.t < 0) continue;
      const tu = p.unit !== void 0 ? this.unitById.get(p.unit) : void 0;
      if (tu && tu.hp > 0) {
        p.tx = tu.x;
        p.ty = tu.y;
        p.tz = tu.z;
      }
      if (p.t >= p.dur) {
        const from = this.unitById.get(p.from) ?? null;
        if (tu && tu.hp > 0) this.hitUnit(tu, p.dmg, from);
        const tb = p.bld !== void 0 ? this.bldById.get(p.bld) : void 0;
        if (tb && tb.hp > 0) this.hitBuilding(tb, p.dmg, from, !!p.spell);
        if (p.splash) {
          for (const v of this.unitsNear(p.tx, p.ty, p.splash + 1).slice()) {
            if (v === tu || v.hp <= 0 || !this.isEnemy(v.team, p.team) || this.truce(v.team, p.team) || UNITS[v.type].animal) continue;
            const base = p.kind === 3 && tb ? p.dmg / (UNITS.katapulta.siege ?? 1) : p.dmg;
            if (Math.hypot(v.x - p.tx, v.y - p.ty) <= p.splash) {
              let dm = p.spell ? damage(p.dmg, this.armorOf(v)) : Math.max(1, Math.round(base * 0.6));
              if (!p.spell && v.fok && v.form === "luzem") dm = Math.max(1, Math.round(dm * 0.5));
              this.hitUnit(v, dm, p.spell ? from : null, true);
            }
          }
          if (p.spell || p.kind === 3) this.fx(EFFECT.wybuch, p.tx, p.ty, p.kind === 3 ? 0.8 : p.splash);
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.t < p.dur);
  }
  updateAI() {
    if (this.mode !== "obrona" || !this.enemySpawn || this.pace === "brak") return;
    const home = this.buildings.find((b) => b.team === ENEMY && b.kind === "barracks") ?? this.buildings.find((b) => b.team === ENEMY);
    if (!home) return;
    if (!this.ai.warned && this.time >= this.ai.next - 30) {
      this.ai.warned = true;
      this.msg(HUMAN, "Zwiadowcy: w obozie wroga zbiera si\u0119 wojsko. Za p\xF3\u0142 minuty ruszy na twoj\u0105 osad\u0119!", "alert", [home.x, home.y]);
    }
    if (this.time < this.ai.next) return;
    this.ai.wave++;
    this.ai.warned = false;
    this.ai.next = this.time + (this.pace === "umiarkowane" ? 210 + this.rnd() * 90 : 360 + this.rnd() * 180);
    const n = 1 + Math.round(this.ai.wave * (this.pace === "umiarkowane" ? 2 : 1.5));
    const archers = Math.floor(n / 3);
    const group = this.spawnGroup(ENEMY, home.x + home.size, home.y + home.size, [["swordsman", n - archers], ["crossbowman", archers]]);
    const target = this.buildings.find((b) => b.team === HUMAN && b.kind === "townhall") ?? this.buildings.find((b) => b.team === HUMAN);
    const hu = this.units.find((u) => u.team === HUMAN);
    const goal = target ? [target.x + 1, target.y + target.size] : hu ? [Math.floor(hu.x), Math.floor(hu.y)] : null;
    if (goal) this.groupMove(group, goal[0], goal[1], "amove");
    this.recountPop();
    this.msg(HUMAN, `Nadci\u0105ga fala wroga: ${group.length} \u017Co\u0142nierzy!`, "alert", [home.x, home.y]);
  }
  /** Cel Hordy: najbliższy budynek obrońców, a gdy ich brak, najbliższa jednostka. */
  hordeTarget(x, y) {
    let best = null, bd = Infinity;
    for (const b of this.buildings) {
      if (this.players[b.team].ai) continue;
      const w = b.kind === "townhall" ? 0.6 : BUILDINGS[b.kind].wall ? 1.5 : 1;
      const d = Math.hypot(b.x - x, b.y - y) * w;
      if (d < bd) {
        bd = d;
        best = [b.x + Math.floor(b.size / 2), b.y + b.size];
      }
    }
    if (best) return best;
    for (const u of this.units) {
      if (this.players[u.team].ai) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bd) {
        bd = d;
        best = [Math.floor(u.x), Math.floor(u.y)];
      }
    }
    return best;
  }
  updateHorde() {
    const h = this.horde;
    if (this.mode !== "najazd" || h.team < 0) return;
    if (h.wave < h.total && !h.warned && this.time >= h.next - 30 && h.wave > 0) {
      h.warned = true;
      this.msg(-1, `Zwiadowcy: Horda zbiera si\u0119 do ${h.wave + 1}. natarcia, uderzy za p\xF3\u0142 minuty!`, "alert");
    }
    if (h.wave < h.total && this.time >= h.next) {
      h.wave++;
      let lure = 0, k = 0;
      if (this.director) for (const t of this.humanTeams()) {
        lure += this.director.measure(this, t).lure;
        k++;
      }
      const tempo = k ? Math.max(0.75, Math.min(1.3, 1.15 - lure / k * 0.15 + (this.rnd() - 0.5) * 0.3)) : 1;
      h.next = this.time + (h.wave % 5 === 4 ? 120 : 100) * tempo * (this.pace === "umiarkowane" ? 1 : 1.4);
      h.warned = false;
      const humans = this.players.filter((p) => !p.ai).length;
      const n = Math.round((4 + h.wave * 2.5) * (0.7 + 0.3 * humans));
      const comp = [];
      const giants = h.wave % 5 === 0 ? Math.max(1, Math.floor(h.wave / 5)) : 0;
      const mages = h.wave >= 5 ? Math.round(n * 0.1) : 0;
      const rogues = h.wave >= 3 ? Math.round(n * 0.15) : 0;
      const warriors = h.wave >= 2 ? Math.round(n * 0.25) : 0;
      comp.push(["skeleton", Math.max(1, n - mages - rogues - warriors)], ["skwarrior", warriors], ["skrogue", rogues], ["skmage", mages], ["skgiant", giants]);
      const dirs = Math.min(h.spawns.length, 1 + Math.floor(h.wave / 4));
      const start = Math.floor(this.rnd() * h.spawns.length);
      for (let d = 0; d < dirs; d++) {
        const [sx, sy] = h.spawns[(start + d) % h.spawns.length];
        const part = comp.map(([t, c]) => [t, Math.ceil(c / dirs)]).filter(([, c]) => c > 0);
        const group = this.spawnGroup(h.team, sx, sy, part);
        const goal = this.hordeTarget(sx, sy);
        if (goal) this.groupMove(group, goal[0], goal[1], "amove");
        this.msg(-1, d === 0 ? `Fala ${h.wave}/${h.total}: nadci\u0105ga Horda${giants && d === 0 ? " z olbrzymem" : ""}!` : "Horda nadci\u0105ga tak\u017Ce z innej strony!", "alert", [sx, sy]);
      }
      if (h.wave === h.total) this.msg(-1, "To ostatnia fala! Wytrzymajcie!", "alert");
      this.recountPop();
    }
    if (this.steps % 60 === 0) {
      for (const u of this.units) {
        if (u.team !== h.team || u.order.k !== "idle") continue;
        const goal = this.hordeTarget(u.x, u.y);
        if (goal) this.setOrder(u, { k: "amove", x: goal[0], y: goal[1] });
      }
    }
    if (h.wave >= h.total && !this.units.some((u) => u.team === h.team) && this.winners === null) {
      this.winners = this.humanTeams().filter((t) => !this.defeated[t]);
      this.msg(-1, "Horda rozbita! Obro\u0144cy zwyci\u0119\u017Cyli.", "info");
    }
  }
  /** Sekundy do następnej fali (dla interfejsu). */
  get nextWaveIn() {
    if (this.mode === "najazd") return this.horde.wave < this.horde.total ? Math.max(0, this.horde.next - this.time) : null;
    if (this.mode !== "obrona" || !this.enemySpawn || !this.buildings.some((b) => b.team === ENEMY)) return null;
    return Math.max(0, this.ai.next - this.time);
  }
  /** Numer fali i ich liczba (Najazd Hord). */
  get waveInfo() {
    return this.mode === "najazd" ? [this.horde.wave, this.horde.total] : this.mode === "obrona" ? [this.ai.wave, 0] : null;
  }
  defeat(t, why) {
    if (this.defeated[t]) return;
    this.defeated[t] = true;
    this.msg(-1, `${this.names[t]}: ${why}`, "alert");
    if (this.contender(t)) this.chronicle.defeat(this, t, why);
    for (const u of this.units) if (u.team === t) u.hp = 0;
    for (const b of this.buildings) if (b.team === t) b.hp = 0;
  }
  cleanup() {
    let changed = false;
    if (this.units.some((u) => u.hp <= 0)) {
      for (const u of this.units) if (u.hp <= 0) {
        this.unitById.delete(u.id);
        if (this.vanished.delete(u.id)) continue;
        this.corpses.push({ x: u.x, y: u.y, z: u.z, type: u.type, team: u.team, dir: u.dir, t: this.time });
        this.dropLoot(u);
        this.nations?.unitDied(this, u);
        this.director?.unitDied(this, u);
        this.wilds?.unitDied(this, u, u.by ?? -1);
        this.legends?.unitDied(this, u);
        this.nawia?.unitDied(this, u);
        this.chronicle.unitDied(this, u);
        if (this.hasMorale(u)) {
          for (const v of this.unitsNear(u.x, u.y, 4.5)) if (v.team === u.team && v.hp > 0 && (v.x - u.x) ** 2 + (v.y - u.y) ** 2 < 20) this.shake(v, 7);
        }
        if (u.cargo?.length) {
          if (!this.players[u.team].ai) this.msg(u.team, `Zaton\u0119\u0142a ${UNITS[u.type].name.toLowerCase()}: na dno posz\u0142o ${u.cargo.length} jednostek`, "alert", [Math.floor(u.x), Math.floor(u.y)]);
          u.cargo = [];
        }
        if (u.type === "king" && this.regicide && this.kings[u.team] === u.id && !this.defeated[u.team]) {
          this.kings[u.team] = null;
          this.defeat(u.team, "kr\xF3l poleg\u0142 \u2013 koniec panowania");
        } else if (!this.defeated[u.team] && !this.players[u.team].ai && !UNITS[u.type].animal) this.msg(u.team, `Poleg\u0142 ${UNITS[u.type].name.toLowerCase()}`, "warn");
      }
      for (const u of this.units) if (u.hp <= 0 && this.unitById.has(u.id)) {
        this.corpses.push({ x: u.x, y: u.y, z: u.z, type: u.type, team: u.team, dir: u.dir, t: this.time });
        this.unitById.delete(u.id);
      }
      this.units = this.units.filter((u) => u.hp > 0);
      changed = true;
    }
    if (this.buildings.some((b) => b.hp <= 0)) {
      for (const b of this.buildings) if (b.hp <= 0) {
        if (b.crew?.length) this.releaseCrew(b);
        this.chronicle.buildingDown(this, b, b.by ?? -1);
        this.removeBuilding(b);
        this.nations?.buildingDestroyed(this, b);
        this.legends?.buildingDestroyed(this, b);
        this.nawia?.buildingDestroyed(this, b);
        if (!this.defeated[b.team] && !BUILDINGS[b.kind].wall) this.msg(b.team, `Stracono: ${BUILDINGS[b.kind].name}`, "alert", [b.x, b.y]);
      }
      this.buildings = this.buildings.filter((b) => b.hp > 0);
      changed = true;
    }
    if (this.corpses.length && this.time - this.corpses[0].t > 3) this.corpses = this.corpses.filter((c) => this.time - c.t <= 3);
    if (changed) {
      this.recountPop();
      const alive = (t) => this.units.some((u) => u.team === t && !UNITS[u.type].animal) || this.buildings.some((b) => b.team === t && !BUILDINGS[b.kind].wall && !BUILDINGS[b.kind].gate);
      for (let t = 0; t < this.players.length; t++) {
        if (!this.active[t] || this.defeated[t] || !this.contender(t) || alive(t)) continue;
        this.defeat(t, "koniec \u2013 brak wojska i budynk\xF3w");
      }
      this.checkVictory();
    }
  }
  // ---------- patroni ----------
  /** Wybór patrona: raz na grę, zgodny z wiarą, przy gotowej świątyni. */
  choosePatron(team, id) {
    const P = this.players[team], d = PATRONS[id];
    if (!d || !P || !this.contender(team) || P.patron || P.faith !== d.faith) return;
    if (!this.buildings.some((b) => b.team === team && b.kind === "swiatynia" && b.done)) return;
    P.patron = id;
    P.patronAt = this.time + 60;
    if (!P.ai) this.msg(team, `Patron: ${d.name}. Moc \u201E${d.power}\u201D (${d.info}) b\u0119dzie gotowa za minut\u0119, potem co ${PATRON_CD / 60} minut.`, "info");
    this.deed(team, "wiara", 2);
  }
  /** Trwające błogosławieństwo patrona drużyny. */
  blessed(team, id) {
    const b = this.players[team]?.bless;
    return !!b && b[0] === id && b[1] > this.time;
  }
  /** Moc patrona. Moce wskazujące miejsce działają tylko tam, gdzie drużyna widzi (nie strzela się na ślepo przez mgłę). */
  pray(team, x, y) {
    const P = this.players[team], id = P?.patron;
    if (!id || this.time < (P.patronAt ?? 0)) return;
    const d = PATRONS[id];
    const say = (t) => {
      if (!P.ai) this.msg(team, t, "warn");
    };
    if (d.target) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !this.world.inBounds(x, y)) return;
      const v = this.visions[team];
      if (this.fog && v && !v.visible(x + 0.5, y + 0.5)) return say(`${d.power}: wska\u017C miejsce, kt\xF3re widzisz`);
    }
    const R = d.radius ?? 0, cx = x + 0.5, cy = y + 0.5;
    const foe = (t) => this.isEnemy(t, team) && !this.truce(t, team);
    let hit = 0;
    if (id === "perun") {
      if (P.strike) return;
      P.strike = [x, y, this.time + PERUN_DELAY];
      P.patronAt = this.time + PATRON_CD * (this.places?.cdMul(this, team) ?? 1);
      this.fx(EFFECT.chmura, cx, cy, R);
      this.deed(team, "wiara", 3);
      return;
    } else if (id === "weles") {
      for (const u of this.unitsNear(cx, cy, R + 1)) if (u.hp > 0 && foe(u.team) && this.hasMorale(u) && Math.hypot(u.x - cx, u.y - cy) <= R) {
        u.mor = u.insp ? Math.max(0, (u.mor ?? 100) - 45) : Math.min(u.mor ?? 100, 20);
        hit++;
      }
      this.fx(EFFECT.okrzyk, cx, cy, R);
    } else if (id === "wojciech") {
      for (const u of this.unitsNear(cx, cy, R + 1)) if (u.hp > 0 && this.friends(u.team, team) && !UNITS[u.type].animal && Math.hypot(u.x - cx, u.y - cy) <= R && (u.hp < u.maxHp || (u.mor ?? 100) < 100)) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.7);
        if (u.mor !== void 0) u.mor = 100;
        u.flee = void 0;
        hit++;
      }
      this.fx(EFFECT.leczenie, cx, cy, R);
    } else if (id === "florian") {
      for (const b of this.buildings) if (b.team === team && b.hp > 0) {
        if (b.fire) {
          b.fire = void 0;
          hit++;
        }
        if (b.done) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.4);
      }
      const th = this.homeOf(team);
      if (th) this.fx(EFFECT.tarcza, th[0], th[1], 4);
    } else if (id === "mokosza" || id === "kinga") {
      const gift = PATRON_GIFT[id] ?? {}, part = this.keepers.get(team)?.keeper ? 0.5 : 1;
      for (const r of Object.keys(gift)) P.res[r] += Math.round(gift[r] * part);
      const th = this.homeOf(team);
      if (th) this.fx(EFFECT.poziom, th[0], th[1], 3);
    }
    if (d.target && !hit) return say(`${d.power}: nikogo tam nie ma; moc czeka`);
    if (d.dur) P.bless = [id, this.time + d.dur];
    P.patronAt = this.time + PATRON_CD * (this.places?.cdMul(this, team) ?? 1);
    this.deed(team, "wiara", 3);
    if (!P.ai) this.msg(team, `${d.power}${d.target ? ` (trafionych: ${hit})` : ""}. Nast\u0119pna za ${PATRON_CD / 60} minut.`, "info", d.target ? [x, y] : void 0);
  }
  /** Uderzenie zapowiedzianego gromu: najbliżsi środka (najwyżej dziesięciu) dostają 50 obrażeń i chwilę ogłuszenia. */
  thunder(team) {
    const P = this.players[team], st = P.strike;
    P.strike = void 0;
    const d = PATRONS.perun, R = d.radius ?? 2, cx = st[0] + 0.5, cy = st[1] + 0.5;
    const foe = (t) => this.isEnemy(t, team) && !this.truce(t, team);
    const near = this.unitsNear(cx, cy, R + 1).filter((u) => u.hp > 0 && foe(u.team) && Math.hypot(u.x - cx, u.y - cy) <= R).sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy) || a.id - b.id).slice(0, PERUN_MAX);
    let hit = 0;
    for (const u of near) {
      u.by = team;
      u.hp -= damage(PERUN_DMG, this.armorOf(u));
      this.stun(u, 1);
      this.shake(u, 15);
      hit++;
    }
    for (const b of this.buildingsNear(st[0], st[1], R + 2)) if (b.hp > 0 && foe(b.team) && distRect(cx, cy, b.x, b.y, b.x + b.size, b.y + b.size) <= R) {
      const ward = this.wards.has(b.team), dmg = 40 * (ward ? WARD_MUL : 1);
      b.hp -= dmg;
      b.by = team;
      this.hurtAt[b.team] = this.time;
      this.raidedBy[b.team] = [team, this.time];
      this.pressOn(b.team, dmg);
      if (this.rnd() < 0.4 * flammable(b.kind) * (ward ? WARD_MUL : 1)) this.ignite(b, team);
      hit++;
    }
    this.fx(EFFECT.grom, cx, cy, R);
    if (!hit) P.patronAt = this.time + PERUN_MISS_CD;
    if (!P.ai) this.msg(team, `${d.power}: ${hit ? `trafionych ${hit}` : "wrogowie zd\u0105\u017Cyli uciec (moc wr\xF3ci za minut\u0119)"}.`, "info", [st[0], st[1]]);
  }
  /**
   * Odrodzenie pokonanego rodu (Korona): nowy gród z kilkoma chłopami i strażą z dala od cudzych budowli.
   * Technologie i rozwój zostają, zasoby jak na starcie. false: brak miejsca albo ród nie jest pokonany.
   */
  revive(team) {
    if (!this.defeated[team] || this.winners || !this.players[team]) return false;
    const w = this.world, far = Math.max(40, Math.min(70, w.size * 0.06));
    const foes = this.buildings.filter((b) => b.team !== team && b.team >= 0);
    let spot = null;
    for (let tries = 0; tries < 500 && !spot; tries++) {
      const x = 20 + Math.floor(this.rnd() * (w.size - 40)), y = 20 + Math.floor(this.rnd() * (w.size - 40));
      const p = this.findSpawn(x, y, 12, tries < 150 ? 5 : tries < 350 ? 4 : 3);
      if (!p) continue;
      const d = tries < 200 ? far : tries < 350 ? far * 0.6 : far * 0.35;
      if (foes.some((b) => Math.hypot(b.x - p[0], b.y - p[1]) < d)) continue;
      if (tries < 350 && this.units.some((u) => u.team !== team && this.isEnemy(u.team, team) && Math.hypot(u.x - p[0], u.y - p[1]) < d * 0.5)) continue;
      spot = p;
    }
    if (!spot) return false;
    this.defeated[team] = false;
    this.active[team] = true;
    this.players[team].res = { ...START_RES };
    this.spawns[team] = spot;
    this.startKit(team, spot[0], spot[1], false);
    this.recountPop();
    this.msg(-1, `${this.names[team]} odradza si\u0119: nowy gr\xF3d stan\u0105\u0142 w innym miejscu`, "story", spot);
    this.msg(team, "Tw\xF3j r\xF3d si\u0119 odrodzi\u0142: nowy gr\xF3d, kilku ch\u0142op\xF3w i stra\u017C. Technologie i rozw\xF3j zosta\u0142y.", "info", spot);
    return true;
  }
  humanTeams() {
    return this.players.map((_, t) => t).filter((t) => !this.players[t].ai && this.active[t]);
  }
  /** Uczestnik walki o zwycięstwo: człowiek albo komputerowy przeciwnik. */
  contender(t) {
    const p = this.players[t];
    return !!p && (!p.ai || !!p.bot);
  }
  /** Zwycięstwo z celu innego niż podbój (Wielka Wojna): wygrani i komunikat. */
  crown(winners, text) {
    if (this.winners || !winners.length) return;
    this.winners = winners;
    this.msg(-1, text, "story");
  }
  contenders() {
    return this.players.map((_, t) => t).filter((t) => this.contender(t) && this.active[t]);
  }
  checkVictory() {
    if (this.winners !== null) return;
    if (this.missions?.mission) return;
    const humansLeft = this.humanTeams().filter((t) => !this.defeated[t]);
    if (this.mode === "najazd" || this.mode === "obrona") {
      const enemy = this.mode === "najazd" ? this.horde.team : ENEMY;
      if (!humansLeft.length) this.winners = [enemy];
      else if (this.mode === "obrona" && this.enemySpawn && !this.units.some((u) => u.team === ENEMY) && !this.buildings.some((b) => b.team === ENEMY)) this.winners = [0];
      return;
    }
    const all = this.contenders(), left = all.filter((t) => !this.defeated[t]);
    if (all.length > 1 && left.length < all.length && left.every((a) => left.every((b) => this.friends(a, b)))) this.winners = left;
    else if (all.length > 1 && !humansLeft.length && this.humanTeams().length) this.winners = left;
  }
  // ---------- bestie i artefakty ----------
  /** Legowiska z bestiami i artefaktami, z dala od baz graczy. */
  setupLairs() {
    const w = this.world, B = this.beastTeam;
    const want = Math.max(2, Math.min(12, Math.round(w.size / 85)));
    const lairs = [];
    for (let tries = 0; tries < want * 30 && lairs.length < want; tries++) {
      const x = 14 + Math.floor(this.rnd() * (w.size - 28)), y = 14 + Math.floor(this.rnd() * (w.size - 28));
      const p = this.findSpawn(x, y, 6, 2);
      if (!p) continue;
      const bases = [...this.spawns, ...this.enemySpawn ? [this.enemySpawn] : [], ...this.horde.spawns];
      if (bases.some((b) => Math.hypot(b[0] - p[0], b[1] - p[1]) < 34) || lairs.some((l) => Math.hypot(l[0] - p[0], l[1] - p[1]) < 30)) continue;
      if (this.spawns[0] && !this.reachable(this.spawns[0][0] + 3, this.spawns[0][1] + 3, p[0], p[1])) continue;
      lairs.push(p);
    }
    lairs.forEach(([x, y], i) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (OBJECT_RES[w.obj(x + dx, y + dy)]?.res !== "gold") w.setObj(x + dx, y + dy, O.NONE);
      const kind = ARTIFACT_LIST[i % ARTIFACT_LIST.length];
      this.relics.push({ id: this.nextId++, kind, x, y });
      const guard = [[["golem", 1]], [["wolf", 4]], [["bear", 2], ["wolf", 1]]][i % 3];
      for (const u of this.spawnGroup(B, x + 1, y + 1, guard)) {
        u.hx = x;
        u.hy = y;
        u.dir = Math.floor(this.rnd() * 8);
      }
    });
  }
  /** Bohater gubi przedmioty, bestia czasem zostawia łup (golem zawsze). */
  dropLoot(u) {
    const drops = [...u.items];
    const d = UNITS[u.type];
    if (d.beast && u.life <= 0 && u.home < 0) {
      const chance = u.type === "golem" ? 1 : u.type === "bear" ? 0.5 : 0.15;
      if (this.rnd() < chance) drops.push(ITEM_LIST[Math.floor(this.rnd() * ITEM_LIST.length)]);
    }
    drops.forEach((kind, i) => this.loot.push({ id: this.nextId++, kind, x: Math.floor(u.x) + i % 2, y: Math.floor(u.y) + (i >> 1) }));
  }
  /** Bohater podnosi przedmiot, przy którym stanie (gdy ma wolne miejsce). */
  updateLoot() {
    if (!this.loot.length || this.steps % 15) return;
    for (const l of this.loot.slice()) {
      const h = this.unitsNear(l.x + 0.5, l.y + 0.5, 2).find((u) => u.lvl > 0 && u.hp > 0 && u.items.length < HERO_SLOTS && Math.hypot(u.x - l.x - 0.5, u.y - l.y - 0.5) < 1.3);
      if (!h) continue;
      this.loot.splice(this.loot.indexOf(l), 1);
      this.giveItem(h, l.kind);
    }
  }
  /** Artefakt przechodzi na drużynę, której jednostka stoi przy nim, gdy w pobliżu nie ma już bestii. */
  updateRelics() {
    if (!this.relics.length || this.steps % 15) return;
    for (const r of this.relics.slice()) {
      const near = this.unitsNear(r.x + 0.5, r.y + 0.5, 7);
      if (near.some((u) => u.team === this.beastTeam && u.hp > 0 && Math.hypot(u.x - r.x - 0.5, u.y - r.y - 0.5) < 7)) continue;
      const taker = near.find((u) => u.team !== this.beastTeam && !UNITS[u.type].animal && this.contender(u.team) && Math.hypot(u.x - r.x - 0.5, u.y - r.y - 0.5) < 1.6);
      if (!taker) continue;
      this.relics.splice(this.relics.indexOf(r), 1);
      const p = this.players[taker.team];
      p.relics.push(r.kind);
      this.applyMods(taker.team);
      this.msg(-1, `${this.names[taker.team]} zdobywa artefakt: ${ARTIFACTS[r.kind].name} (${ARTIFACTS[r.kind].info})`, "info", [r.x, r.y]);
    }
  }
  /** Dochód z artefaktów (co sekundę). */
  updateIncome() {
    if (this.steps % 30) return;
    for (const p of this.players) for (const r of RES_LIST) {
      const v = p.mods.income[r];
      if (v) p.res[r] += v;
    }
    for (const b of this.buildings) {
      if (!b.done || b.kind !== "townhall" && b.kind !== "barracks" && b.kind !== "stable") continue;
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
      for (const u of this.unitsNear(cx, cy, b.size / 2 + 4)) {
        if (u.team !== b.team || u.hp <= 0 || u.hp >= u.maxHp || u.moving || u.order.k === "attack" || UNITS[u.type].animal) continue;
        u.hp = Math.min(u.maxHp, u.hp + (u.ret ? 3 : 1.5));
      }
    }
    for (const b of this.buildings) {
      if (b.kind !== "swiatynia" || !b.done) continue;
      this.deed(b.team, "wiara", 1 / 60);
      const lv = this.players[b.team].dev.lv[2], cx = b.x + 1, cy = b.y + 1;
      for (const u of this.unitsNear(cx, cy, 5)) {
        if (u.hp <= 0 || u.hp >= u.maxHp || !this.friends(u.team, b.team) || UNITS[u.type].animal) continue;
        u.hp = Math.min(u.maxHp, u.hp + (1.5 + lv) * this.players[b.team].mods.templeHeal);
      }
    }
    this.updateUnity();
  }
  /** Zwycięstwo przez zjednoczenie: większość ludów po twojej stronie i przewaga ziem, utrzymane przez UNITY_TIME. */
  updateUnity() {
    if (this.mode !== "podboj" || !this.nations || this.winners !== null || this.steps % 60) return;
    let cand = -1;
    for (const t of this.contenders()) if (!this.defeated[t] && unityFor(this, t).ok) {
      cand = t;
      break;
    }
    const u = this.unity;
    if (cand < 0) {
      if (u) {
        for (const t of this.humanTeams()) this.msg(t, `${this.names[u.team]} traci poparcie lud\xF3w: zjednoczenie przerwane`, "info");
        this.unity = null;
      }
      return;
    }
    if (!u || u.team !== cand) {
      this.unity = { team: cand, since: this.time };
      for (const t of this.contenders()) if (!this.players[t].bot) {
        this.story(t, t === cand ? `Ludy krainy staj\u0105 po twojej stronie! Utrzymaj ich poparcie i przewag\u0119 ziem przez ${UNITY_TIME / 60} minuty, a zjednoczysz krain\u0119 pod swoj\u0105 koron\u0105.` : `${this.names[cand]} jednoczy ludy krainy! Za ${UNITY_TIME / 60} minuty zwyci\u0119\u017Cy, chyba \u017Ce odbierzesz mu poparcie lud\xF3w albo przewag\u0119 ziem.`, -1);
      }
      return;
    }
    if (this.time - u.since >= UNITY_TIME) {
      this.winners = this.contenders().filter((t) => !this.defeated[t] && this.friends(t, u.team));
      for (const t of this.humanTeams()) this.story(t, `${this.names[u.team]} jednoczy wszystkie ludy krainy pod jedn\u0105 koron\u0105!`, -1);
    }
  }
  // ---------- zapis i wczytanie ----------
  /** Stan gry jako zwykły obiekt (JSON): po wczytaniu gra toczy się dokładnie tak samo. */
  toSave() {
    const w = this.world;
    return {
      v: SAVE_VERSION,
      params: this.params,
      opts: { mode: this.mode, players: this.humanTeamsAll().length, names: this.names, factions: this.players.map((p) => p.faction), regicide: this.regicide, fog: this.fog, waves: this.waves, beasts: this.beasts, bots: this.bots.length, difficulty: this.bots[0]?.diff, nations: !!this.nations, events: !!this.director, pace: this.pace, missions: !!this.missions, campaign: this.missions?.mission ? this.missions.s.camp : void 0, war: this.war ? true : void 0, seasons: this.seasons ? void 0 : false },
      time: this.time,
      steps: this.steps,
      nextId: this.nextId,
      rng: this.rng.state,
      players: this.players.map((p) => ({ res: { ...p.res }, techs: [...p.techs], relics: [...p.relics], dev: JSON.parse(JSON.stringify(p.dev)), faith: p.faith ?? null, dyn: p.dyn ? JSON.parse(JSON.stringify(p.dyn)) : void 0, steward: p.steward ? JSON.parse(JSON.stringify(p.steward)) : void 0, retreat: p.retreat || void 0, patron: p.patron, patronAt: p.patronAt, volleyAt: p.volleyAt, bless: p.bless ? [...p.bless] : void 0, strike: p.strike ? [...p.strike] : void 0 })),
      unity: this.unity ? { ...this.unity } : null,
      allied: this.allied.map((r) => [...r]),
      active: [...this.active],
      defeated: [...this.defeated],
      winners: this.winners,
      endless: this.endless || void 0,
      hurtAt: this.hurtAt.length ? [...this.hurtAt] : void 0,
      press: this.press.length ? this.press.map((p) => p ? [...p] : null) : void 0,
      shieldUntil: this.shieldUntil.length ? [...this.shieldUntil] : void 0,
      spawns: this.spawns,
      enemySpawn: this.enemySpawn,
      horde: { ...this.horde, spawns: this.horde.spawns },
      ai: { ...this.ai },
      kings: [...this.kings],
      relics: this.relics.map((r) => ({ ...r })),
      units: this.units.map((u) => ({ ...u, path: [...u.path] })),
      buildings: this.buildings.map((b) => ({ ...b, queue: [...b.queue], qc: b.qc?.map((c) => ({ ...c })) })),
      objs: [...w.changed].map(([k, o]) => [k, o]),
      resLeft: [...this.resLeft],
      explored: this.visions.map((v) => v ? v.exportExplored() : null),
      messages: this.messages.slice(-20),
      lastAlert: [...this.lastAlert],
      loot: this.loot.map((l) => ({ ...l })),
      market: { ...this.market },
      bots: this.bots.map((b) => b.save()),
      nations: this.nations ? JSON.parse(JSON.stringify(this.nations.save())) : void 0,
      director: this.director ? this.director.save() : void 0,
      places: this.places ? this.places.save() : void 0,
      wilds: this.wilds ? this.wilds.save() : void 0,
      missions: this.missions ? this.missions.save() : void 0,
      legends: this.legends ? this.legends.save() : void 0,
      nawia: this.nawia ? this.nawia.save() : void 0,
      realmSeen: this.realmSeen.length ? this.realmSeen.map((s) => [...s]) : void 0,
      chron: this.chronicle.save(),
      war: this.war ? this.war.save() : void 0,
      projectiles: this.projectiles.map((p) => ({ ...p }))
    };
  }
  /** Krainy odwiedzone przez drużyny ludzi: wejście w nową krainę ogłasza jej nazwę i charakter. */
  realmSeen = [];
  /** Powtórka: skąd gra wystartowała i rozkazy graczy (krok, drużyna, komenda). */
  replayBase;
  replayCmds = [];
  /** Zapis rozkazów do powtórki (Korona go wyłącza: świat żyje tygodniami, a powtórki nie ma). */
  recordReplay = true;
  /** Rozkaz gracza z zewnątrz (interfejs, sieć): zapisany do powtórki, potem wykonany. */
  external(team, c) {
    if (this.recordReplay && this.replayCmds.length < 2e5) this.replayCmds.push([this.steps, team, JSON.parse(JSON.stringify(c))]);
    this.command(team, c);
  }
  /** Powtórka do pliku: odtworzenie daje tę samą grę, bo symulacja jest deterministyczna. */
  toReplay() {
    return { kind: "korona-powtorka", v: REPLAY_VERSION, base: this.replayBase, cmds: this.replayCmds, end: this.steps, names: [...this.names], time: Math.round(this.time) };
  }
  /** Kronika królestwa: ważne chwile gry jako dane (zapisywana razem z grą). */
  chronicle = new Chronicle();
  travel() {
    if (this.world.size < REALM_FROM || this.mode === "bitwa") return;
    const R = this.world.gen.realm;
    for (let t = 0; t < this.players.length; t++) {
      const P = this.players[t];
      if (P.ai || this.defeated[t]) continue;
      let seen = this.realmSeen[t];
      if (!seen) {
        seen = this.realmSeen[t] = /* @__PURE__ */ new Set();
        const sp = this.spawns[t];
        if (sp) {
          const r = R.regionAt(sp[0], sp[1]);
          seen.add(r.id);
          this.msg(t, `Twoja osada le\u017Cy w krainie ${r.name} (${kindLabel(r)}). Trakty prowadz\u0105 do s\u0105siednich ziem: marsz po nich jest szybszy.`, "info", sp);
        }
      }
      for (const u of this.units) {
        if (u.team !== t || UNITS[u.type].animal) continue;
        const r = R.regionAt(Math.floor(u.x), Math.floor(u.y));
        if (seen.has(r.id)) continue;
        seen.add(r.id);
        if (r.land) this.msg(t, `Wkraczasz w nowe ziemie: ${r.name} (${kindLabel(r)}). Poznane krainy: ${seen.size} z ${R.regions.filter((q) => q.land).length}.`, "info", [Math.floor(u.x), Math.floor(u.y)]);
      }
    }
  }
  humanTeamsAll() {
    return this.players.map((_, t) => t).filter((t) => !this.players[t].ai);
  }
  restore(d) {
    this.time = d.time;
    this.steps = d.steps;
    this.nextId = d.nextId;
    this.rng.state = d.rng >>> 0;
    d.players.forEach((p, t) => {
      if (!this.players[t]) return;
      this.players[t].res = { ...START_RES, ...p.res };
      this.players[t].techs = p.techs;
      this.players[t].relics = p.relics;
      this.players[t].dev = p.dev ?? newDev();
      this.players[t].faith = p.faith ?? null;
      if (p.dyn) this.players[t].dyn = p.dyn;
      if (p.steward) this.players[t].steward = p.steward;
      if (p.retreat) this.players[t].retreat = true;
      if (p.volleyAt) this.players[t].volleyAt = p.volleyAt;
      if (p.patron) {
        this.players[t].patron = p.patron;
        this.players[t].patronAt = p.patronAt;
        this.players[t].bless = p.bless;
        this.players[t].strike = p.strike;
      }
    });
    this.unity = d.unity ?? null;
    this.allied = d.allied;
    this.active = d.active;
    this.defeated = d.defeated;
    this.winners = d.winners;
    this.endless = !!d.endless;
    this.hurtAt = (d.hurtAt ?? []).map((v) => v ?? -1e9);
    this.press = (d.press ?? []).map((p) => p ?? [0, 0]);
    this.shieldUntil = (d.shieldUntil ?? []).map((v) => v ?? -1);
    this.spawns = d.spawns;
    this.enemySpawn = d.enemySpawn;
    Object.assign(this.horde, d.horde);
    Object.assign(this.ai, d.ai);
    this.kings = d.kings;
    this.relics = d.relics;
    for (const [k, o] of d.objs) this.world.setObj(k % this.world.size, Math.floor(k / this.world.size), o);
    this.resLeft = new Map(d.resLeft);
    this.players.forEach((_, t) => this.applyMods(t));
    for (const b of d.buildings) {
      const def = BUILDINGS[b.kind];
      const block = def.gate ? b.team : true;
      if (!def.walkable) for (let dy = 0; dy < def.size; dy++) for (let dx = 0; dx < def.size; dx++) this.world.setBlock(b.x + dx, b.y + dy, block);
      this.buildings.push(b);
      this.bldById.set(b.id, b);
      this.gridAddBuilding(b);
    }
    for (const u of d.units) {
      const fresh = { lvl: 0, mana: 0, items: [], scd: [0, 0, 0], bAtk: 0, bSlow: 0, bHaste: 0, life: 0, charge: false };
      Object.assign(u, { ...fresh, ...u });
      this.units.push(u);
      this.unitById.set(u.id, u);
    }
    if (d.loot) this.loot = d.loot;
    if (d.market) Object.assign(this.market, d.market);
    d.bots?.forEach((st, i) => this.bots[i]?.load(st));
    this.messages = d.messages;
    if (d.lastAlert) this.lastAlert = d.lastAlert;
  }
};
var pathCounter = { n: 0 };
var SAVE_VERSION = 2;
var REPLAY_VERSION = 1;
var PACE_LIST = ["brak", "spokojne", "umiarkowane"];
function peaceTime(mode, pace) {
  if (mode === "bitwa") return 0;
  if (mode === "najazd") return pace === "umiarkowane" ? 150 : 300;
  return pace === "umiarkowane" ? 480 : pace === "brak" ? 1200 : 900;
}
function loadGame(d, world) {
  if (d.v !== SAVE_VERSION && d.v !== 1) throw new Error("Ten zapis pochodzi z innej wersji gry.");
  return new Game(d.params, d.opts, d, world);
}

// src/net/protocol.ts
var DEFAULT_OPTIONS = { regicide: true, fog: true, waves: 12, beasts: true, bots: 1, difficulty: "sredni", nations: true, events: true, pace: "spokojne", missions: true, nawia: true, seasons: true };
var CHUNK2 = 16e3;
function chunks(text) {
  const out = [];
  for (let i = 0; i < text.length; i += CHUNK2) out.push(text.slice(i, i + CHUNK2));
  return out.length ? out : [""];
}
var r100 = (v) => Math.round(v * 100);
var UNIT_BYTES = 22;
var ClientView = class {
  sent = /* @__PURE__ */ new Map();
  na = "";
  dr = "";
  dv = "";
  ec = "";
  /** Kronika: numer ostatniego wysłanego wpisu (-1: wyślij całą), czy już po końcu gry (wtedy widać wszystko). */
  kr = -1;
  krOver = false;
  reset() {
    this.sent.clear();
    this.na = "";
    this.dr = "";
    this.dv = "";
    this.ec = "";
    this.kr = -1;
    this.krOver = false;
  }
};
function packUnit(u) {
  const flags = u.dir & 7 | (u.moving ? 8 : 0) | (u.working ? 16 : 0) | (u.carry ? RES_LIST.indexOf(u.carry) + 1 : 0) << 5;
  const a = Math.round(u.x * 16) & 65535 | (Math.round(u.y * 16) & 65535) << 16;
  const b = Math.min(255, Math.round(u.z * 25)) & 255 | flags << 8 | (Math.max(0, Math.ceil(u.hp)) & 65535) << 16;
  const mature = UNITS[u.type].animal && u.age >= UNITS[u.type].animal.grow ? 4 : 0;
  const c = UNIT_TYPE_LIST.indexOf(u.type) | u.team << 8 | Math.min(255, u.cargo ? u.cargo.length : u.carryN) << 16 | (u.rank | mature | Math.min(15, u.lvl) << 3) << 24;
  const d = Math.min(65535, Math.round(u.maxHp));
  const e = (u.bAtk > 0 ? 1 : 0) | (u.bSlow > 0 ? 2 : 0) | (u.bHaste > 0 ? 4 : 0) | (u.life > 0 ? 8 : 0) | ((u.stance ?? 0) & 3) << 4 | (u.air ? 64 : 0) | ((u.bStun ?? 0) > 0 ? 256 : 0) | ((u.bArm ?? 0) > 0 ? 512 : 0) | (u.rune ? RUNE_LIST.indexOf(u.rune) + 1 : 0) << 10 | (u.form ? FORMS.indexOf(u.form) + 1 : 0) << 13 | (u.fok ? 1 << 16 : 0) | (u.mor === void 0 ? 127 : Math.round(u.mor)) << 17 | (u.flee ? 1 << 24 : 0) | (u.insp ? 1 << 25 : 0);
  return [a | 0, b | 0, c | 0, d, e];
}
function encodeSnapshot(g, team, since, objKeys, view, spectate = false) {
  const vis = g.over || !g.fog || spectate ? null : g.visionFor(team);
  const seeUnit = (u) => !vis || g.friends(team, u.team) || vis.visible(u.x, u.y);
  const seeBld = (b2) => !vis || g.friends(team, b2.team) || vis.seenBuildings.has(b2.id) || vis.visibleRect(b2.x, b2.y, b2.size);
  const changed = [];
  const present = /* @__PURE__ */ new Set();
  for (const u of g.units) {
    if (!seeUnit(u)) continue;
    present.add(u.id);
    const p2 = packUnit(u), old = view.sent.get(u.id);
    if (old && old[0] === p2[0] && old[1] === p2[1] && old[2] === p2[2] && old[3] === p2[3] && old[4] === p2[4]) continue;
    view.sent.set(u.id, p2);
    changed.push([u.id, p2[0], p2[1], p2[2], p2[3], p2[4]]);
  }
  const gone = [];
  for (const id of view.sent.keys()) if (!present.has(id)) {
    gone.push(id);
    view.sent.delete(id);
  }
  const b = g.buildings.filter(seeBld).map((x) => [
    x.id,
    BUILDING_LIST.indexOf(x.kind),
    x.team,
    x.x,
    x.y,
    Math.ceil(x.hp),
    x.maxHp,
    Math.round(x.progress * 1e3),
    x.done ? 1 : 0,
    x.team === team ? x.queue.map((q) => UNIT_TYPE_LIST.indexOf(q)) : [],
    r100(x.qt),
    x.rally && x.team === team ? x.rally[0] : -1,
    x.rally && x.team === team ? x.rally[1] : -1,
    x.stalled ? 1 : 0,
    x.team === team && x.research ? TECH_LIST.indexOf(x.research) : -1,
    r100(x.rt),
    x.cap ? Math.round(x.cap * 100) : 0,
    x.capTeam ?? -1,
    x.fac ? FACTION_LIST.indexOf(x.fac) : -1,
    x.crew?.length ?? 0,
    x.fire ? Math.max(1, Math.round(x.fire * 100)) : 0
  ]);
  const p = [];
  for (const q of g.projectiles) {
    if (vis && !vis.visible(q.sx, q.sy) && !vis.visible(q.tx, q.ty)) continue;
    p.push(r100(q.sx), r100(q.sy), r100(q.sz), r100(q.tx), r100(q.ty), r100(q.tz), Math.round(q.t * 1e3), Math.round(q.dur * 1e3), q.kind);
  }
  const d = [];
  for (const c of g.corpses) if (c.t > since && (!vis || vis.visible(c.x, c.y))) d.push(r100(c.x), r100(c.y), r100(c.z), UNIT_TYPE_LIST.indexOf(c.type), c.team, c.dir);
  const o = [];
  for (const k of objKeys) o.push(k % g.world.size, Math.floor(k / g.world.size), g.world.changed.get(k) ?? 0);
  const P = g.players[team];
  const info = {
    time: g.time,
    b,
    p,
    d,
    o,
    res: RES_LIST.map((r) => Math.floor(P.res[r])),
    pop: [P.pop, P.popCap],
    m: g.messages.filter((x) => x.t > since && (x.team === team || x.team === -1)).map((x) => [x.text, x.kind, x.x ?? -1, x.y ?? -1, x.n ?? -1]),
    def: g.defeated.map((x) => x ? 1 : 0),
    win: g.endless ? null : g.winners,
    wave: g.nextWaveIn ?? -1,
    wv: g.waveInfo,
    al: g.players.map((_, a) => g.players.reduce((m, __, b2) => g.wantsAlly(a, b2) ? m | 1 << b2 : m, 0)),
    er: g.players.map((p2) => epochOf(p2)),
    tech: P.techs.map((t) => TECH_LIST.indexOf(t)),
    rel: P.relics.map((r) => ARTIFACT_KEYS.indexOf(r)),
    rl: g.relics.filter((r) => !vis || vis.isExplored(r.x, r.y)).map((r) => [r.id, ARTIFACT_KEYS.indexOf(r.kind), r.x, r.y]),
    mk: TRADE_RES.map((r) => Math.round(g.market[r])),
    lt: g.loot.filter((l) => !vis || vis.isExplored(l.x, l.y)).map((l) => [l.id, ITEM_LIST.indexOf(l.kind), l.x, l.y]),
    fx: g.effects.filter((e) => e.t > since && (!vis || vis.visible(e.x, e.y))).map((e) => [e.k, r100(e.x), r100(e.y), Math.round(e.r * 10), r100(e.t)]),
    hr: null
  };
  {
    const d2 = devView(g, team), key = JSON.stringify(d2);
    if (key !== view.dv) {
      view.dv = key;
      info.dv = d2;
    }
  }
  {
    const e = econView(g, team), key = JSON.stringify(e);
    if (key !== view.ec) {
      view.ec = key;
      info.ec = e;
    }
  }
  {
    const C2 = g.chronicle.entries, last = C2.length ? C2[C2.length - 1].id : 0;
    const all = g.over || spectate;
    if (all && !view.krOver) {
      view.krOver = true;
      view.kr = -1;
    }
    if (view.kr < 0) {
      info.kr = [1, g.chronicle.view(team, all)];
      view.kr = last;
    } else if (last > view.kr) {
      const from = view.kr;
      info.kr = [0, C2.filter((x) => x.id > from && (all || !x.vis || x.vis.includes(team)))];
      view.kr = last;
    }
  }
  if (g.director) {
    const dv2 = directorView(g, team), key = JSON.stringify(dv2);
    if (key !== view.dr) {
      view.dr = key;
      info.dr = dv2;
    }
  }
  if (g.nations) {
    const nv = nationsView(g, team), key = JSON.stringify(nv);
    if (key !== view.na) {
      view.na = key;
      info.na = nv;
    }
  }
  const h = g.heroOf(team);
  if (h) info.hr = [h.id, Math.floor(h.mana), g.maxManaOf(h), h.xp, h.items.map((i) => ITEM_LIST.indexOf(i)), h.scd.map((x) => Math.ceil(x * 10)), h.learn ? SPELL_LIST.indexOf(h.learn) : -1];
  const json = new TextEncoder().encode(JSON.stringify(info));
  const buf = new ArrayBuffer(4 + json.length + 2 + changed.length * UNIT_BYTES + 2 + gone.length * 4);
  const dv = new DataView(buf), bytes = new Uint8Array(buf);
  dv.setUint32(0, json.length, true);
  bytes.set(json, 4);
  let o2 = 4 + json.length;
  dv.setUint16(o2, changed.length, true);
  o2 += 2;
  for (const [id, a, bb, c, d4, e] of changed) {
    dv.setUint32(o2, id, true);
    dv.setUint8(o2 + 4, c & 255);
    dv.setUint8(o2 + 5, c >> 8 & 255);
    dv.setUint16(o2 + 6, a & 65535, true);
    dv.setUint16(o2 + 8, a >>> 16 & 65535, true);
    dv.setUint8(o2 + 10, bb & 255);
    dv.setUint8(o2 + 11, bb >> 8 & 255);
    dv.setUint16(o2 + 12, bb >>> 16 & 65535, true);
    dv.setUint8(o2 + 14, c >> 16 & 255);
    dv.setUint8(o2 + 15, c >>> 24 & 255);
    dv.setUint16(o2 + 16, d4 & 65535, true);
    dv.setUint32(o2 + 18, e >>> 0, true);
    o2 += UNIT_BYTES;
  }
  dv.setUint16(o2, gone.length, true);
  o2 += 2;
  for (const id of gone) {
    dv.setUint32(o2, id, true);
    o2 += 4;
  }
  return bytes;
}

// src/net/rooms.ts
var TICK = 1 / 30;
var SNAPSHOT_EVERY = 2;
var AUTOSAVE_EVERY = 120;
var MAX_PARTS = 400;
var MAX_SAVE = MAX_PARTS * CHUNK2;
var SILENT_MS = 2e4;
var MODES = ["podboj", "najazd"];
var faction = (f) => FACTION_LIST.includes(f) ? f : "europa";
function sanitizeOpts(o) {
  return {
    regicide: o?.regicide ?? DEFAULT_OPTIONS.regicide,
    fog: o?.fog ?? DEFAULT_OPTIONS.fog,
    waves: Math.max(3, Math.min(30, Math.round(Number(o?.waves) || DEFAULT_OPTIONS.waves))),
    beasts: o?.beasts ?? DEFAULT_OPTIONS.beasts,
    nations: o?.nations ?? DEFAULT_OPTIONS.nations,
    events: o?.events ?? DEFAULT_OPTIONS.events,
    missions: o?.missions ?? DEFAULT_OPTIONS.missions,
    nawia: o?.nawia ?? DEFAULT_OPTIONS.nawia,
    war: !!o?.war,
    seasons: o?.seasons ?? DEFAULT_OPTIONS.seasons,
    pace: PACE_LIST.includes(o?.pace) ? o.pace : DEFAULT_OPTIONS.pace,
    bots: Math.max(0, Math.min(MAX_PLAYERS - 1, Math.round(Number(o?.bots ?? 0)) || 0)),
    difficulty: DIFFICULTY_LIST.includes(o?.difficulty) ? o.difficulty : DEFAULT_OPTIONS.difficulty
  };
}
var minPlayers = (m, o) => m === "najazd" || m !== "obrona" && o.bots > 0 ? 1 : 2;
function sanitizeParams(p) {
  const size = MAP_SIZES.some((s) => s.size === p?.size) ? p.size : 256;
  const type = ["kontynent", "wyspy", "lad"].includes(p?.type) ? p.type : "kontynent";
  const seed = String(p?.seed ?? "gniezno-966").slice(0, 40) || "gniezno-966";
  return { seed, size, type, ...p?.nawia ? { nawia: true } : {} };
}
var RoomServer = class {
  constructor(o = {}) {
    this.o = o;
    this.log = o.log ?? (() => {
    });
  }
  rooms = /* @__PURE__ */ new Map();
  clients = /* @__PURE__ */ new Map();
  watchers = /* @__PURE__ */ new Map();
  log;
  newCode() {
    if (this.o.fixedCode) return this.o.fixedCode;
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let c = "";
    do {
      c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join("");
    } while (this.rooms.has(c));
    return c;
  }
  send(conn, m) {
    if (conn && conn.isOpen()) conn.send(JSON.stringify(m));
  }
  /** Migawka jako ramka binarna; gdy łącze nie nadąża, pomijamy ją (następna i tak niesie różnice). */
  sendSnapshot(room, i, keys) {
    const p = room.players[i];
    if (!p.conn || !p.conn.isOpen() || p.conn.buffered() > 2e6) return;
    p.conn.send(encodeSnapshot(room.game, i, room.since, keys, p.view));
  }
  broadcastLobby(room) {
    room.players.forEach((p, i) => this.send(p.conn, {
      t: "lobby",
      code: room.code,
      you: i,
      host: room.host,
      params: room.params,
      mode: room.mode,
      opts: room.opts,
      load: room.info,
      players: room.players.map((q) => ({ name: q.name, connected: !!q.conn, faction: q.faction }))
    }));
  }
  sendStart(room, i) {
    const g = room.game;
    this.send(room.players[i].conn, {
      t: "start",
      params: g.params,
      mode: room.mode,
      opts: room.opts,
      team: i,
      names: g.names,
      spawns: g.spawns,
      objs: g.objectChanges(),
      factions: g.players.map((p) => p.faction),
      allies: g.players.map((p) => p.ally),
      ai: g.players.map((p) => p.ai),
      colors: g.players.map((_, t) => g.colorOf(t))
    });
    room.players[i].view.reset();
    const since = room.since;
    room.since = Math.max(-1, g.time - 3);
    this.sendSnapshot(room, i, []);
    room.since = since;
  }
  /** Widz: start jak u gracza (drużyna, którą ogląda), potem migawki bez mgły. */
  sendWatchStart(room, w) {
    const g = room.game;
    w.team = Math.max(0, Math.min(g.players.length - 1, w.team));
    this.send(w.conn, {
      t: "start",
      params: g.params,
      mode: room.mode,
      opts: room.opts,
      team: w.team,
      watch: true,
      names: g.names,
      spawns: g.spawns,
      objs: g.objectChanges(),
      factions: g.players.map((p) => p.faction),
      allies: g.players.map((p) => p.ally),
      ai: g.players.map((p) => p.ai),
      colors: g.players.map((_, t) => g.colorOf(t))
    });
    w.view.reset();
    if (w.conn.isOpen() && w.conn.buffered() < 2e6) w.conn.send(encodeSnapshot(g, w.team, Math.max(-1, g.time - 3), [], w.view, true));
  }
  /** Plik powtórki w kawałkach. */
  sendReplay(room, conn) {
    if (!room.game) return;
    const parts = chunks(JSON.stringify(room.game.toReplay()));
    parts.forEach((part, i) => this.send(conn, { t: "replaypart", i, n: parts.length, part }));
  }
  startGame(room) {
    if (room.load) this.startFromSave(room, room.load);
    else room.game = new Game(room.params, {
      mode: room.mode,
      players: room.players.length,
      names: room.players.map((p) => p.name),
      factions: room.players.map((p) => p.faction),
      regicide: room.opts.regicide,
      fog: room.opts.fog,
      waves: room.opts.waves,
      beasts: room.opts.beasts,
      nations: room.opts.nations,
      events: room.opts.events,
      pace: room.opts.pace,
      missions: room.opts.missions !== false,
      nawia: room.opts.nawia !== false,
      war: !!room.opts.war,
      seasons: room.opts.seasons !== false,
      bots: room.opts.bots,
      difficulty: room.opts.difficulty
    });
    room.saveAt = room.game.time + AUTOSAVE_EVERY;
    room.game.world.dirty = [];
    room.since = room.game.time;
    room.players.forEach((_, i) => this.sendStart(room, i));
    room.last = Date.now();
    room.acc = 0;
    room.ticks = 0;
    room.timer = setInterval(() => this.tick(room), 1e3 * TICK);
    this.log(`pok\xF3j ${room.code}: start (${MODE_NAMES[room.mode]}, mapa ${room.params.size}, graczy ${room.players.length})`);
  }
  /**
   * Kontynuacja z zapisu: drużyny ludzi z zapisu dostają graczy o tych samych imionach, pozostali zajmują wolne
   * miejsca po kolei. Miejsca bez gracza czekają na powrót (do tego czasu osadą zarządza namiestnik).
   */
  startFromSave(room, save) {
    const g = loadGame(save);
    const humans = save.opts.players ?? 1;
    const names = g.names.slice(0, humans);
    const free = [...room.players];
    const seats = names.map((n) => {
      const i = free.findIndex((p) => p.name === n);
      return i >= 0 ? free.splice(i, 1)[0] : null;
    });
    for (let t = 0; t < humans; t++) if (!seats[t]) seats[t] = free.shift() ?? { name: names[t], conn: null, faction: g.players[t].faction, view: new ClientView(), lastChat: 0 };
    for (const p of free) this.send(p.conn, { t: "error", text: `Zapis ma tylko ${humans} miejsc dla ludzi` });
    room.players = seats;
    for (const [conn, c] of this.clients) if (c.room === room) {
      const i = seats.findIndex((p) => p.conn === conn);
      if (i < 0) this.clients.delete(conn);
      else c.index = i;
    }
    room.host = Math.max(0, seats.findIndex((p) => !!p.conn));
    seats.forEach((p, t) => {
      g.names[t] = p.name;
      p.faction = g.players[t].faction;
      if (!p.conn) g.setKeeper(t, true);
    });
    room.params = save.params;
    room.mode = save.opts.mode;
    room.opts = sanitizeOpts({ ...room.opts, ...save.opts });
    room.game = g;
    room.load = void 0;
    room.info = void 0;
  }
  /** Zapis gry sieciowej wysłany w kawałkach do jednego albo do wszystkich graczy. */
  sendSave(room, to, auto) {
    const g = room.game;
    if (!g) return;
    const text = JSON.stringify(g.toSave());
    const id = room.saveId = (room.saveId ?? 0) + 1;
    const parts = chunks(text);
    room.players.forEach((p, i) => {
      if (to !== null && i !== to) return;
      parts.forEach((part, k) => this.send(p.conn, { t: "savepart", id, i: k, n: parts.length, part, auto }));
    });
  }
  system(room, text) {
    room.players.forEach((p) => this.send(p.conn, { t: "chat", from: "Gra", team: -1, text, allies: false }));
    room.watchers.forEach((w) => this.send(w.conn, { t: "chat", from: "Gra", team: -1, text, allies: false }));
  }
  tick(room) {
    const g = room.game;
    const now = Date.now();
    if (room.paused) {
      room.last = now;
      return;
    }
    room.acc += Math.min(0.25, (now - room.last) / 1e3);
    room.last = now;
    if (room.saveAt !== void 0 && g.time >= room.saveAt && !g.over) {
      room.saveAt = g.time + AUTOSAVE_EVERY;
      this.sendSave(room, null, true);
    }
    while (room.acc >= TICK) {
      g.step(TICK);
      room.acc -= TICK;
      room.ticks++;
      if (room.ticks % SNAPSHOT_EVERY === 0) {
        const keys = g.world.dirty;
        g.world.dirty = [];
        room.players.forEach((_, i) => this.sendSnapshot(room, i, keys));
        for (const w of room.watchers) if (w.conn.isOpen() && w.conn.buffered() < 2e6) w.conn.send(encodeSnapshot(g, w.team, room.since, keys, w.view, true));
        room.since = g.time;
      }
    }
    if (room.ticks % 30 === 0 && room.lastPresence !== room.ticks) {
      room.lastPresence = room.ticks;
      for (const p of room.players) if (p.conn && now - (p.heard ?? now) > (this.o.silentMs ?? SILENT_MS)) {
        this.log(`pok\xF3j ${room.code}: ${p.name} milczy, od\u0142\u0105czam`);
        this.leave(p.conn);
      }
      const players = room.players.map((p) => ({ name: p.name, on: !!p.conn, ago: Math.round((now - (p.heard ?? now)) / 1e3) }));
      room.players.forEach((p) => this.send(p.conn, { t: "presence", players }));
    }
    if (!g.over) room.endT = void 0;
    if (g.over && room.timer) {
      room.endT ??= now;
      if (now - room.endT > 6e4) {
        const keys = g.world.dirty;
        g.world.dirty = [];
        room.players.forEach((_, i) => this.sendSnapshot(room, i, keys));
        clearInterval(room.timer);
        room.timer = null;
        this.log(`pok\xF3j ${room.code}: koniec, wygrywa ${g.winnerName ?? "nikt"}`);
      }
    }
  }
  leave(conn) {
    const wc = this.watchers.get(conn);
    if (wc) {
      this.watchers.delete(conn);
      wc.room.watchers = wc.room.watchers.filter((w) => w !== wc.w);
      return;
    }
    const c = this.clients.get(conn);
    if (!c) return;
    this.clients.delete(conn);
    const { room, index } = c;
    const p = room.players[index];
    if (!p || p.conn !== conn) return;
    if (!room.game) {
      room.players.splice(index, 1);
      for (const cc of this.clients.values()) if (cc.room === room && cc.index > index) cc.index--;
      if (room.host >= room.players.length || room.host === index) room.host = 0;
    } else {
      p.conn = null;
      this.log(`pok\xF3j ${room.code}: ${p.name} roz\u0142\u0105czony`);
      if (!room.game.over) {
        room.game.setKeeper(index, true);
        this.system(room, `${p.name} roz\u0142\u0105czony: jego osad\u0105 zarz\u0105dza namiestnik (zbiera, buduje, broni si\u0119, nie atakuje). Gdy wr\xF3ci z tym samym imieniem, przejmie j\u0105 z powrotem.`);
        this.sendSave(room, null, true);
      }
    }
    if (!room.players.some((q) => q.conn)) {
      this.closeRoom(room);
      return;
    }
    if (!room.game) this.broadcastLobby(room);
  }
  closeRoom(room) {
    if (room.timer) clearInterval(room.timer);
    room.timer = null;
    this.rooms.delete(room.code);
    this.log(`pok\xF3j ${room.code}: zamkni\u0119ty`);
  }
  /** Zatrzymuje wszystkie mecze (gospodarz w przeglądarce kończy grę). */
  stop() {
    for (const r of [...this.rooms.values()]) this.closeRoom(r);
    this.clients.clear();
    this.watchers.clear();
  }
  handle(conn, m) {
    const c = this.clients.get(conn);
    if (c) {
      const p = c.room.players[c.index];
      if (p && p.conn === conn) p.heard = Date.now();
    }
    if (m.t === "ping") {
      this.send(conn, { t: "pong", ts: Number(m.ts) || 0 });
      return;
    }
    const wc = this.watchers.get(conn);
    if (wc) {
      if (m.t === "watch" && wc.room.game) {
        wc.w.team = Number(m.team) | 0;
        this.sendWatchStart(wc.room, wc.w);
      } else if (m.t === "replay") this.sendReplay(wc.room, conn);
      else if (m.t === "leave") this.leave(conn);
      else if (m.t === "chat") {
        const text = String(m.text ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
        if (text) {
          const msg = { t: "chat", from: `${wc.w.name} (widz)`, team: -1, text, allies: false };
          wc.room.players.forEach((p) => this.send(p.conn, msg));
          wc.room.watchers.forEach((w) => this.send(w.conn, msg));
        }
      }
      return;
    }
    switch (m.t) {
      case "create": {
        if (c) this.leave(conn);
        if (this.o.fixedCode && this.rooms.size) return this.send(conn, { t: "error", text: "Ta przegl\u0105darka prowadzi ju\u017C gr\u0119" });
        const mode = MODES.includes(m.mode) ? m.mode : "podboj";
        const room = {
          code: this.newCode(),
          host: 0,
          players: [{ name: String(m.name || "Gracz").slice(0, 20), conn, faction: faction(m.faction), view: new ClientView(), lastChat: 0 }],
          params: sanitizeParams(m.params),
          mode,
          opts: sanitizeOpts(m.opts),
          game: null,
          timer: null,
          since: 0,
          ticks: 0,
          last: 0,
          acc: 0,
          watchers: []
        };
        this.rooms.set(room.code, room);
        this.clients.set(conn, { room, index: 0 });
        this.log(`pok\xF3j ${room.code}: utworzony przez ${room.players[0].name}`);
        this.broadcastLobby(room);
        break;
      }
      case "join": {
        if (c) this.leave(conn);
        const room = this.rooms.get(String(m.code || "").toUpperCase().trim()) ?? (this.o.fixedCode ? this.rooms.get(this.o.fixedCode) : void 0);
        const name = String(m.name || "Gracz").slice(0, 20);
        if (!room) return this.send(conn, { t: "error", text: "Nie ma pokoju o takim kodzie" });
        if (room.game) {
          const i = room.players.findIndex((p) => !p.conn && p.name === name);
          if (i < 0) {
            if (room.watchers.length >= 8) return this.send(conn, { t: "error", text: "Ta gra ju\u017C trwa, a miejsca dla widz\xF3w s\u0105 zaj\u0119te" });
            const w = { name, conn, view: new ClientView(), team: 0 };
            room.watchers.push(w);
            this.watchers.set(conn, { room, w });
            this.log(`pok\xF3j ${room.code}: ${name} ogl\u0105da`);
            this.system(room, `${name} ogl\u0105da gr\u0119 jako widz`);
            return this.sendWatchStart(room, w);
          }
          room.players[i].conn = conn;
          room.players[i].heard = Date.now();
          this.clients.set(conn, { room, index: i });
          this.log(`pok\xF3j ${room.code}: ${name} wr\xF3ci\u0142`);
          room.game.setKeeper(i, false);
          this.system(room, `${name} wraca do gry i przejmuje swoj\u0105 osad\u0119`);
          return this.sendStart(room, i);
        }
        if (room.players.length >= MAX_PLAYERS) return this.send(conn, { t: "error", text: `Pok\xF3j jest pe\u0142ny (najwy\u017Cej ${MAX_PLAYERS} graczy)` });
        room.players.push({ name: room.players.some((p) => p.name === name) ? `${name} ${room.players.length + 1}` : name, conn, faction: faction(m.faction), view: new ClientView(), lastChat: 0, heard: Date.now() });
        this.clients.set(conn, { room, index: room.players.length - 1 });
        this.broadcastLobby(room);
        break;
      }
      case "start": {
        if (!c || c.room.game || c.index !== c.room.host) return;
        if (!c.room.load && c.room.players.length < minPlayers(c.room.mode, c.room.opts)) return this.send(conn, { t: "error", text: "Do tego trybu potrzeba co najmniej dw\xF3ch graczy albo komputerowego przeciwnika" });
        this.startGame(c.room);
        break;
      }
      case "setup": {
        if (!c || c.room.game || c.index !== c.room.host) return;
        if (m.params) c.room.params = sanitizeParams(m.params);
        if (m.mode && MODES.includes(m.mode)) c.room.mode = m.mode;
        if (m.opts) c.room.opts = sanitizeOpts(m.opts);
        this.broadcastLobby(c.room);
        break;
      }
      case "faction": {
        if (!c || c.room.game) return;
        c.room.players[c.index].faction = faction(m.faction);
        this.broadcastLobby(c.room);
        break;
      }
      case "chat": {
        if (!c) return;
        const p = c.room.players[c.index];
        const text = String(m.text ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
        const now = Date.now();
        if (!text || now - p.lastChat < 400) return;
        p.lastChat = now;
        const g = c.room.game;
        const allies = !!m.allies && !!g;
        c.room.players.forEach((q, i) => {
          if (allies && !g.friends(i, c.index)) return;
          this.send(q.conn, { t: "chat", from: p.name, team: c.index, text, allies });
        });
        if (!allies) c.room.watchers.forEach((w) => this.send(w.conn, { t: "chat", from: p.name, team: c.index, text, allies }));
        break;
      }
      case "leave":
        this.leave(conn);
        break;
      case "save": {
        if (!c?.room.game) return;
        this.sendSave(c.room, null, false);
        this.system(c.room, `${c.room.players[c.index].name} zapisa\u0142 gr\u0119. Zapis jest u ka\u017Cdego gracza (Menu \u2192 Kontynuuj gr\u0119 sieciow\u0105).`);
        break;
      }
      case "pause": {
        if (!c?.room.game || c.room.game.over) return;
        c.room.paused = !!m.on;
        const by = c.room.players[c.index].name;
        c.room.players.forEach((p) => this.send(p.conn, { t: "paused", on: !!m.on, by }));
        break;
      }
      case "loadpart": {
        if (!c || c.room.game || c.index !== c.room.host) return;
        const room = c.room, n = Math.min(MAX_PARTS, Math.max(1, m.n | 0)), i = m.i | 0;
        if (i === 0 || !room.parts || room.parts.length !== n) room.parts = Array(n).fill("");
        if (i < 0 || i >= n) return;
        room.parts[i] = String(m.part ?? "");
        if (room.parts.some((x) => !x) && n > 1) return;
        const text = room.parts.join("");
        room.parts = void 0;
        if (text.length > MAX_SAVE) return this.send(conn, { t: "error", text: "Zapis jest za du\u017Cy" });
        try {
          const save = JSON.parse(text);
          const test = loadGame(save);
          const humans = save.opts.players ?? 1;
          room.load = save;
          room.info = { time: Math.round(test.time), names: test.names.slice(0, humans), mode: save.opts.mode, size: save.params.size };
          room.params = save.params;
          room.mode = save.opts.mode;
        } catch (e) {
          this.log("z\u0142y zapis", e);
          return this.send(conn, { t: "error", text: "Nie uda\u0142o si\u0119 wczyta\u0107 zapisu" });
        }
        this.broadcastLobby(room);
        break;
      }
      case "unload":
        if (c && !c.room.game && c.index === c.room.host) {
          c.room.load = void 0;
          c.room.info = void 0;
          this.broadcastLobby(c.room);
        }
        break;
      case "replay":
        if (c?.room.game) this.sendReplay(c.room, conn);
        break;
      case "cmd": {
        if (!c || !c.room.game || !m.c || typeof m.c !== "object") return;
        if (m.c.t === "evening") {
          const g = c.room.game;
          if (c.index !== c.room.host || !g.war || g.over) return;
          const ev = g.war.s.evening;
          g.external(c.index, m.c);
          this.sendSave(c.room, null, false);
          c.room.paused = true;
          c.room.players.forEach((p) => this.send(p.conn, { t: "paused", on: true, by: c.room.players[c.index].name }));
          this.system(c.room, `Koniec wieczoru ${ev} Wielkiej Wojny. Zapis jest u ka\u017Cdego gracza: nast\u0119pnym razem gospodarz wczyta go w poczekalni (Menu \u2192 Zapisy), a ka\u017Cdy do\u0142\u0105czy pod swoim imieniem. Nieobecnych poprowadzi namiestnik.`);
          return;
        }
        try {
          c.room.game.external(c.index, m.c);
        } catch (e) {
          this.log("z\u0142a komenda", e);
        }
        break;
      }
    }
  }
};

// server/korona.ts
var import_node_crypto = require("node:crypto");
var import_node_zlib = require("node:zlib");
var HOUSES = ["R\xF3d Or\u0142a", "R\xF3d Wilka", "R\xF3d Nied\u017Awiedzia", "R\xF3d Jelenia", "R\xF3d Soko\u0142a", "R\xF3d Tura", "R\xF3d Smoka", "R\xF3d Dzika"];
var TICK2 = 1 / 30;
var SNAPSHOT_EVERY2 = 2;
var SAVE_EVERY = 120;
var GLORY_EVERY = 300;
var INFO_EVERY = 10;
var PLACE_BONUS = [300, 150, 75];
var MIN_ACTIVE = 1800;
var DEFAULT_KORONA = {
  size: 1024,
  type: "kontynent",
  days: 14,
  holdHours: 12,
  breakMin: 30,
  wardMin: 10,
  calmMin: 15,
  share: 0.45,
  reviveMin: 20,
  maxMembers: 16,
  silentMs: 3e4,
  now: () => Date.now(),
  log: () => {
  }
};
var ELDER_ONLY = /* @__PURE__ */ new Set(["diplo", "tribute", "war", "trade", "dropitem", "pilgrim", "faith", "marry", "heir", "path", "buymap", "crusade", "tournament", "steward", "assign", "choose", "decide", "patron", "pray"]);
var ACTIVE_CMDS = /* @__PURE__ */ new Set(["stop", "move", "amove", "attack", "capture", "gather", "build", "wall", "help", "train", "research", "rally", "patrol", "guard", "garrison", "ungarrison", "sortie", "board", "unload", "seatrade", "cast", "expedition", "retreat", "stance", "volley"]);
var WINDOWS_PER_DAY = 36;
var MEMBER_TTL = 48 * 36e5;
var memberTtl = (m) => m.active < 900 ? 2 * 36e5 : m.active < 3600 ? 24 * 36e5 : m.active >= 3 * 3600 ? 96 * 36e5 : MEMBER_TTL;
var expired = (m, now) => m.active < 900 ? now - m.joined > 2 * 36e5 : now - m.seen > memberTtl(m);
function ipKey(ip) {
  const a = ip.replace(/^::ffff:/i, "");
  if (!a.includes(":")) return a;
  const parts = a.split("%")[0].split("::");
  const head = parts[0] ? parts[0].split(":") : [], tail = parts.length > 1 && parts[1] ? parts[1].split(":") : [];
  const full = parts.length > 1 ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  const q = full.slice(0, 4).map((x) => (x || "0").toLowerCase().padStart(4, "0"));
  q[3] = q[3].slice(0, 2) + "00";
  return q.map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/56";
}
var CODE_FAILS_PER_HOUR = 30;
var TRIBUTE_CAP = 200;
var NEW_LORD_SHIELD = 600;
var SIEGE_LORD_SHIELD = 180;
var ACCOUNTS_PER_HOUR = 5;
var ACCOUNTS_PER_HOUR_V6 = 6;
var ENTERS_PER_MIN = 6;
var BATTLE_GLORY = 4;
var hashKey = (key) => (0, import_node_crypto.createHash)("sha256").update("korona:" + key).digest("hex");
var NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,19}$/u;
var KoronaServer = class {
  constructor(store, cfg = {}) {
    this.store = store;
    this.cfg = { ...DEFAULT_KORONA, ...cfg };
  }
  cfg;
  game = null;
  season = null;
  /** Przerwa między sezonami: kiedy zacznie się następny (ms). */
  nextAt = 0;
  members = /* @__PURE__ */ new Map();
  sessions = /* @__PURE__ */ new Map();
  pending = /* @__PURE__ */ new Set();
  since = 0;
  ticks = 0;
  timer = null;
  last = 0;
  acc = 0;
  /** Czas gry, od którego ród nie ma nikogo w grze; kiedy pokonany ród się odrodzi. */
  offSince = [];
  reviveAt = [];
  saving = null;
  ending = false;
  nextSave = 0;
  nextGlory = 0;
  nextInfo = 0;
  infoCache = null;
  /** Zmienia się przy wejściu i wyjściu graczy (stan Korony liczony od nowa). */
  ver = 0;
  rank = [];
  lastSeason = null;
  endT = 0;
  /** Kody zaproszeń rodów (sezon). */
  invites = {};
  /** Zapis świata nie dał się wczytać (np. niezgodna aktualizacja): Korona wstrzymana, dane nietknięte. */
  broken = "";
  created = /* @__PURE__ */ new Map();
  codeFails = /* @__PURE__ */ new Map();
  /** Daniny wysłane przez starszych bez założyciela (limit na godzinę). */
  tributes = /* @__PURE__ */ new Map();
  enters = /* @__PURE__ */ new Map();
  /** Sezon, za który rozdano już premie (błąd zapisu końca sezonu nie może ich podwoić). */
  awarded = -1;
  /** Ostatni wpis kroniki uwzględniony przy chwale za bitwy. */
  chronSeen = 0;
  // ---------- start, zapis, sezony ----------
  /** Wczytuje trwający sezon z bazy (ostatnia migawka świata) albo zakłada nowy. */
  async start(realtime = true) {
    await this.store.init();
    this.lastSeason = await this.store.lastSeason();
    this.rank = await this.store.ranking(10);
    const cur = await this.store.currentSeason();
    try {
      if (cur) await this.resume(cur);
      else await this.newSeason();
    } catch (e) {
      this.broken = "\u015Awiat Korony jest chwilowo wstrzymany (aktualizacja gry nie wczyta\u0142a zapisu). \u017Badne dane nie przepad\u0142y; wracamy wkr\xF3tce.";
      this.game = null;
      this.cfg.log("Korona: \u015Bwiat wstrzymany, zapis si\u0119 nie wczyta\u0142", e);
    }
    if (realtime) {
      this.last = Date.now();
      this.timer = setInterval(() => this.realTick(), 1e3 * TICK2);
    }
  }
  worldOpts() {
    return { ...DEFAULT_OPTIONS, korona: true, regicide: false, fog: true, beasts: true, nations: true, events: true, missions: true, nawia: true, war: true, seasons: true, pace: "spokojne", bots: 0, difficulty: "sredni" };
  }
  factions(seasonNo) {
    return HOUSES.map((_, i) => FACTION_LIST[(i + seasonNo) % FACTION_LIST.length]);
  }
  async newSeason() {
    const now = this.cfg.now();
    const no = (this.lastSeason?.id ?? 0) + 1;
    const seed = `korona-${no}-${(0, import_node_crypto.randomBytes)(3).toString("hex")}`;
    const g = this.createWorld(seed, no);
    const ends = now + this.cfg.days * 864e5;
    this.season = await this.store.createSeason(seed, this.cfg.size, now, ends);
    this.members.clear();
    this.invites = {};
    this.adopt(g);
    this.cfg.log(`Korona: sezon ${this.season.id} (${seed}), mapa ${this.cfg.size}, koniec ${new Date(ends).toISOString()}`);
    await this.saveNow();
  }
  createWorld(seed, no) {
    const o = this.worldOpts();
    return new Game({ seed, size: this.cfg.size, type: this.cfg.type }, {
      mode: "podboj",
      players: HOUSES.length,
      names: [...HOUSES],
      factions: this.factions(no),
      regicide: false,
      fog: true,
      waves: o.waves,
      beasts: true,
      nations: true,
      events: true,
      pace: "spokojne",
      missions: true,
      nawia: true,
      war: true,
      seasons: true,
      bots: 0
    });
  }
  async resume(cur) {
    this.season = cur;
    const snap = await this.store.loadSnapshot(cur.id);
    let g;
    if (snap) {
      g = loadGame(JSON.parse((0, import_node_zlib.gunzipSync)(snap.data).toString("utf8")));
      this.cfg.log(`Korona: sezon ${cur.id} wczytany (czas \u015Bwiata ${Math.round(g.time / 60)} min)`);
    } else {
      g = this.createWorld(cur.seed, cur.id);
      this.cfg.log(`Korona: sezon ${cur.id} bez migawki, \u015Bwiat od nowa`);
    }
    this.members.clear();
    for (const m of await this.store.members(cur.id)) this.members.set(m.account, { account: m.account, name: m.name, team: m.team, glory: m.glory, active: m.active, lastCmd: -1e9, joined: m.joined, seen: m.seen ?? this.cfg.now(), day: "", windows: 0 });
    this.invites = await this.store.invites(cur.id);
    this.adopt(g);
  }
  /** Nowa albo wczytana gra: ustawienia Korony, których nie ma w zapisie. */
  adopt(g) {
    this.game = g;
    g.recordReplay = false;
    g.replayCmds = [];
    if (g.war) {
      g.war.hold = this.cfg.holdHours * 3600;
      g.war.rules = { solo: true, share: this.cfg.share, reach: 24, decay: 0.25, claim: 600 };
    }
    this.chronSeen = g.chronicle.entries.reduce((m, e) => Math.max(m, e.id), 0);
    g.world.dirty = [];
    this.since = g.time;
    this.offSince = HOUSES.map(() => g.time);
    this.reviveAt = HOUSES.map(() => -1);
    this.nextSave = g.time + SAVE_EVERY;
    this.nextGlory = g.time + GLORY_EVERY;
    this.nextInfo = g.time;
    this.endT = 0;
    this.infoCache = null;
    this.control();
  }
  /** Zapis świata do bazy (skompresowany zapis gry). Trwający zapis najpierw się kończy: ostatni zawsze ma stan z chwili wywołania. */
  async saveNow() {
    while (this.saving) await this.saving;
    const g = this.game, s = this.season;
    if (!g || !s) return;
    const data = (0, import_node_zlib.gzipSync)(JSON.stringify(g.toSave())), time = g.time;
    this.saving = this.store.saveSnapshot(s.id, time, data).catch((e) => this.cfg.log("Korona: zapis nieudany", e)).finally(() => {
      this.saving = null;
    });
    await this.saving;
  }
  /** Zatrzymanie serwera (aktualizacja, restart): zapis i rozłączenie graczy. */
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await this.saveNow();
    for (const s of this.sessions.values()) this.send(s.conn, { t: "error", text: "Serwer Korony uruchamia si\u0119 ponownie (aktualizacja). Wejd\u017A za minut\u0119: \u015Bwiat czeka." });
    await this.store.close();
  }
  async endSeason() {
    const g = this.game, s = this.season;
    if (!g || !s || this.ending) return;
    this.ending = true;
    try {
      const v = g.war?.view(g);
      const lands = HOUSES.map((_, t) => v?.own.find(([u]) => u === t)?.[1] ?? 0);
      const winners = g.winners?.filter((t) => t < HOUSES.length) ?? [];
      const score = (t) => (winners.includes(t) ? 1e6 : 0) + (g.defeated[t] ? 0 : 1e3) + lands[t] * 10 + g.buildings.filter((b) => b.team === t).length / 1e3;
      const order = HOUSES.map((_, t) => t).sort((a, b) => score(b) - score(a));
      const place = HOUSES.map((_, t) => order.indexOf(t));
      const why = winners.length ? g.winnerName ? `${g.winnerName} zdobywa koron\u0119` : "podb\xF3j" : `koniec sezonu: najwi\u0119cej ziem (${lands[order[0]]})`;
      const all = [...this.members.values()];
      const bonus = [];
      const crowns = [];
      for (const m of all) {
        const p = place[m.team];
        if (m.active < MIN_ACTIVE) continue;
        if (p < PLACE_BONUS.length) bonus.push({ account: m.account, glory: PLACE_BONUS[p], active: 0 });
        if (p === 0) crowns.push(m.account);
      }
      if (this.awarded !== s.id) {
        await this.store.award(s.id, bonus);
        for (const b of bonus) {
          const m = this.members.get(b.account);
          if (m) m.glory += b.glory;
        }
        this.awarded = s.id;
      }
      const summary = {
        winner: HOUSES[order[0]],
        why,
        houses: order.map((t) => ({ name: HOUSES[t], faction: g.players[t].faction, lands: lands[t], members: all.filter((m) => m.team === t).length, place: place[t] + 1 })),
        top: all.sort((a, b) => b.glory - a.glory).slice(0, 10).map((m) => ({ name: m.name, glory: m.glory, house: HOUSES[m.team] }))
      };
      await this.saveNow();
      const ended = this.cfg.now();
      await this.store.endSeason(s.id, ended, summary, crowns);
      this.lastSeason = { ...s, ended, summary };
      this.rank = await this.store.ranking(10);
      this.cfg.log(`Korona: koniec sezonu ${s.id}: ${summary.winner} (${why})`);
      const text = `Koniec sezonu ${s.id} Korony: ${summary.winner} na pierwszym miejscu (${why}). Nast\u0119pny sezon za ${this.cfg.breakMin} minut, na nowej mapie.`;
      for (const x of this.sessions.values()) {
        this.chat(x.conn, text);
        this.send(x.conn, { t: "error", text });
      }
      this.sessions.clear();
      this.game = null;
      this.season = null;
      this.nextAt = ended + this.cfg.breakMin * 6e4;
      this.infoCache = null;
    } finally {
      this.ending = false;
    }
  }
  // ---------- pętla ----------
  realTick() {
    const now = Date.now();
    this.acc += Math.min(0.25, (now - this.last) / 1e3);
    this.last = now;
    if (!this.game) {
      if (!this.broken && this.nextAt && this.cfg.now() >= this.nextAt && !this.ending) {
        this.nextAt = 0;
        void this.newSeason().catch((e) => {
          this.cfg.log("Korona: nowy sezon nieudany, ponowi\u0119 za minut\u0119", e);
          this.nextAt = this.cfg.now() + 6e4;
        });
      }
      this.acc = 0;
      return;
    }
    while (this.acc >= TICK2 && this.game) {
      this.stepOnce();
      this.acc -= TICK2;
    }
  }
  /** Testy: `seconds` sekund gry naraz (bez zegara). */
  advance(seconds) {
    for (let i = 0; i < Math.round(seconds / TICK2) && this.game; i++) this.stepOnce();
  }
  stepOnce() {
    const g = this.game;
    g.step(TICK2);
    this.ticks++;
    if (this.ticks % SNAPSHOT_EVERY2 === 0) {
      const keys = g.world.dirty;
      g.world.dirty = [];
      for (const s of this.sessions.values()) {
        if (!s.conn.isOpen() || s.conn.buffered() > 2e6) continue;
        s.conn.send(encodeSnapshot(g, s.team, this.since, keys, s.view));
      }
      this.since = g.time;
    }
    if (this.ticks % 30 === 0) this.control();
    if (g.time >= this.nextGlory) {
      this.nextGlory = g.time + GLORY_EVERY;
      void this.glory();
    }
    if (g.time >= this.nextSave) {
      this.nextSave = g.time + SAVE_EVERY;
      void this.saveNow();
    }
    if (g.time >= this.nextInfo) {
      this.nextInfo = g.time + INFO_EVERY;
      this.broadcastInfo();
    }
    const due = this.season && this.cfg.now() >= this.season.ends;
    if (g.over || due) {
      this.endT ||= this.ticks;
      if (due || this.ticks - this.endT > 20 * 30) void this.endSeason();
    }
  }
  /** Co sekundę: kto rządzi rodami (gracze, namiestnik, komputer), tarcze, odrodzenia, milczące łącza. */
  control() {
    const g = this.game;
    if (!g) return;
    const now = Date.now();
    for (const s of [...this.sessions.values()]) if (now - s.heard > this.cfg.silentMs) {
      this.cfg.log(`Korona: ${s.name} milczy, od\u0142\u0105czam`);
      this.leave(s.conn);
    }
    for (let t = 0; t < HOUSES.length; t++) {
      const members = this.memberCount(t), online = this.onlineCount(t);
      if (online) this.offSince[t] = g.time;
      if (g.defeated[t]) {
        g.wards.delete(t);
        if (this.reviveAt[t] < 0) this.reviveAt[t] = g.time + this.cfg.reviveMin * 60 * (members ? 1 : 2);
        else if (g.time >= this.reviveAt[t]) {
          const ok = g.revive(t);
          if (ok) g.shield(t, NEW_LORD_SHIELD);
          this.reviveAt[t] = ok ? -1 : g.time + 60;
        }
        continue;
      }
      this.reviveAt[t] = -1;
      if (online) {
        g.setKeeper(t, false);
        g.wards.delete(t);
        continue;
      }
      g.setKeeper(t, true, !members);
      const k = g.keepers.get(t);
      if (k) k.grow = true;
      const calm = g.time - (g.hurtAt[t] ?? -1e9) >= this.cfg.calmMin * 60;
      if (members && g.time - this.offSince[t] >= this.cfg.wardMin * 60 && (calm || g.wards.has(t))) g.wards.add(t);
      else g.wards.delete(t);
    }
  }
  /** Chwała: członkowie, którzy w ostatnich 5 minutach wydali rozkaz, dostają 1 + liczbę ziem rodu. */
  async glory() {
    const g = this.game, s = this.season;
    if (!g || !s) return;
    const v = g.war?.view(g);
    const lands = (t) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    const won = new Array(HOUSES.length).fill(0);
    for (const e of g.chronicle.entries) {
      if (e.id <= this.chronSeen) continue;
      this.chronSeen = Math.max(this.chronSeen, e.id);
      if (e.k !== "battle" || !e.tm || !e.n) continue;
      const side = e.tm.map((t, i) => [t, e.n[i]]).filter(([t]) => t >= 0 && t < HOUSES.length);
      for (const [t, lost] of side) if (e.tm.some((u, i) => u !== t && u >= 0 && u < HOUSES.length && !g.friends(t, u) && e.n[i] > lost)) won[t] += BATTLE_GLORY * e.w;
    }
    const list = [];
    const now = this.cfg.now(), today = new Date(now).toISOString().slice(0, 10);
    const online = new Set([...this.sessions.values()].map((x) => x.account));
    for (const m of [...this.members.values()]) {
      if (online.has(m.account)) m.seen = now;
      else if (expired(m, now)) {
        await this.dropMember(m, `${m.name} ${m.active ? "d\u0142ugo nie by\u0142 w \u015Bwiecie" : "wszed\u0142 i nic nie zrobi\u0142"}: miejsce w rodzie ${HOUSES[m.team]} wolne`);
        continue;
      }
      if (g.time - m.lastCmd > GLORY_EVERY || g.defeated[m.team]) continue;
      if (m.day !== today) {
        m.day = today;
        m.windows = 0;
      }
      if (m.windows >= WINDOWS_PER_DAY) continue;
      m.windows++;
      const gain = 1 + lands(m.team) + won[m.team];
      m.glory += gain;
      m.active += GLORY_EVERY;
      list.push({ account: m.account, glory: gain, active: GLORY_EVERY });
    }
    try {
      await this.store.award(s.id, list);
      this.rank = await this.store.ranking(10);
    } catch (e) {
      this.cfg.log("Korona: chwa\u0142a nie zapisana", e);
    }
  }
  // ---------- gracze ----------
  send(conn, m) {
    if (conn && conn.isOpen()) conn.send(JSON.stringify(m));
  }
  chat(conn, text) {
    this.send(conn, { t: "chat", from: "Korona", team: -1, text, allies: false });
  }
  broadcast(text) {
    for (const s of this.sessions.values()) this.chat(s.conn, text);
  }
  memberCount(t) {
    let n = 0;
    for (const m of this.members.values()) if (m.team === t) n++;
    return n;
  }
  onlineCount(t) {
    let n = 0;
    for (const s of this.sessions.values()) if (s.team === t) n++;
    return n;
  }
  /** Czy to łącze należy do Korony (rozkazy z niego obsługuje ten serwer, nie pokoje). */
  owns(conn) {
    return this.sessions.has(conn) || this.pending.has(conn);
  }
  /** Wiadomość od gracza. Zwraca false, gdy to nie sprawa Korony (obsłużą ją pokoje). */
  handle(conn, m) {
    if (m.t === "kenter") {
      void this.enter(conn, m).catch((e) => {
        this.cfg.log("Korona: wej\u015Bcie nieudane", e);
        this.pending.delete(conn);
        this.send(conn, { t: "error", text: "Nie uda\u0142o si\u0119 wej\u015B\u0107 do Korony. Spr\xF3buj za chwil\u0119." });
      });
      return true;
    }
    const s = this.sessions.get(conn);
    if (!s) return this.pending.has(conn);
    s.heard = Date.now();
    const g = this.game;
    switch (m.t) {
      case "ping":
        this.send(conn, { t: "pong", ts: Number(m.ts) || 0 });
        break;
      case "leave":
        this.leave(conn);
        break;
      case "cmd": {
        if (!g || !m.c || typeof m.c !== "object" || m.c.t === "evening") break;
        {
          const c2 = m.c;
          const rb = c2.t === "unresearch" ? this.game?.building(c2.bld) : void 0;
          if ((c2.t === "research" && TECHS[c2.tech]?.group || rb?.research && TECHS[rb.research]?.group) && this.elder(s.team) !== s.account) {
            this.chat(conn, "Doktryn\u0119 rodu wybiera i przerywa starszy rodu.");
            break;
          }
        }
        if (ELDER_ONLY.has(m.c.t) && this.elder(s.team) !== s.account) {
          const e = this.members.get(this.elder(s.team));
          this.chat(conn, `Skarbiec, dyplomacj\u0119, wiar\u0119 i dynasti\u0119 prowadzi starszy rodu${e ? `: ${e.name}` : ""}. Starszym jest najdawniejszy cz\u0142onek rodu, kt\xF3ry jest w grze.`);
          break;
        }
        if (ELDER_ONLY.has(m.c.t) && s.account !== this.founder(s.team)) {
          const c2 = m.c;
          if (c2.t === "trade") {
            const now = this.cfg.now(), log2 = (this.tributes.get(s.team) ?? []).filter(([t]) => now - t < 36e5);
            if (log2.reduce((a, [, n]) => a + n, 0) + 100 > TRIBUTE_CAP * 3) {
              this.chat(conn, "Targ: bez za\u0142o\u017Cyciela rodu najwy\u017Cej kilka transakcji na godzin\u0119 (limit wyczerpany).");
              break;
            }
            log2.push([now, 100]);
            this.tributes.set(s.team, log2);
          }
          if (c2.t === "tribute") {
            const now = this.cfg.now(), log2 = (this.tributes.get(s.team) ?? []).filter(([t]) => now - t < 36e5);
            const used = log2.reduce((a, [, n]) => a + n, 0), amount = Math.max(0, Math.min(Number(c2.amount) || 0, TRIBUTE_CAP - used));
            if (amount <= 0) {
              this.chat(conn, Number(c2.amount) > 0 ? `Danina: bez za\u0142o\u017Cyciela rodu najwy\u017Cej ${TRIBUTE_CAP} na godzin\u0119 (limit wyczerpany).` : "Danina: podaj dodatni\u0105 kwot\u0119.");
              break;
            }
            log2.push([now, amount]);
            this.tributes.set(s.team, log2);
            c2.amount = amount;
          }
          if (c2.t === "tribute" || c2.t === "diplo" || c2.t === "war") {
            const what = c2.t === "tribute" ? `danina ${c2.amount} dla: ${g.names[c2.to] ?? "?"}` : c2.t === "diplo" ? `${c2.ally ? "sojusz z" : "zerwanie z"}: ${g.names[c2.to] ?? "?"}` : "wojna z ludem";
            for (const x of this.sessions.values()) if (x.team === s.team) this.chat(x.conn, `Sprawy rodu (${s.name}): ${what}`);
          }
        }
        try {
          g.external(s.team, m.c);
        } catch (e) {
          this.cfg.log("Korona: z\u0142a komenda", e);
        }
        const c = m.c;
        const own = Array.isArray(c.ids) ? c.ids.some((id) => typeof id === "number" && g.ownsUnit(s.team, id)) : typeof c.bld === "number" ? g.building(c.bld)?.team === s.team : typeof c.id === "number" ? g.ownsUnit(s.team, c.id) : false;
        const mem = this.members.get(s.account);
        if (mem && ACTIVE_CMDS.has(c.t) && own) mem.lastCmd = g.time;
        break;
      }
      case "khouse":
        void this.houseCmd(s, m).catch((e) => this.cfg.log("Korona: sprawa rodu nieudana", e));
        break;
      case "chat": {
        const text = String(m.text ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
        const now = Date.now();
        if (!text || now - s.lastChat < 600 || !g) break;
        s.lastChat = now;
        const allies = !!m.allies;
        const from = `${s.name} (${HOUSES[s.team].replace("R\xF3d ", "")})`;
        for (const x of this.sessions.values()) if (!allies || g.friends(x.team, s.team)) this.send(x.conn, { t: "chat", from, team: s.team, text, allies });
        break;
      }
      // zapis, pauza, powtórka, widz: w trwałym świecie ich nie ma
      default:
        break;
    }
    return true;
  }
  async enter(conn, m) {
    if (this.pending.has(conn)) return;
    this.pending.add(conn);
    try {
      const name = String(m.name ?? "").replace(/\s+/g, " ").trim();
      if (!NAME_RE.test(name)) return this.send(conn, { t: "error", text: "Imi\u0119 w Koronie: 2\u201320 znak\xF3w (litery, cyfry, spacja, - _ .), zaczyna si\u0119 od litery albo cyfry." });
      const tries = (this.enters.get(conn) ?? []).filter((t) => Date.now() - t < 6e4);
      tries.push(Date.now());
      this.enters.set(conn, tries);
      if (tries.length > ENTERS_PER_MIN) return this.send(conn, { t: "error", text: "Za du\u017Co pr\xF3b wej\u015Bcia. Odczekaj minut\u0119." });
      if (this.broken) return this.send(conn, { t: "error", text: this.broken });
      if (!this.game || !this.season) {
        this.send(conn, { t: "kinfo", info: await this.info() });
        return this.send(conn, { t: "error", text: `Trwa przerwa mi\u0119dzy sezonami Korony. Nowy \u015Bwiat ruszy ${this.nextAt ? `o ${new Date(this.nextAt).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" })}` : "za chwil\u0119"}.` });
      }
      let acc = await this.store.account(name);
      let key;
      const ip = ipKey(conn.ip ?? "?");
      let pick2;
      const choose = () => {
        const p = this.pickHouse(m.house, m.invite);
        if (typeof p !== "string" || !m.invite) return p;
        const fails = (this.codeFails.get(ip) ?? []).filter((t) => this.cfg.now() - t < 36e5);
        fails.push(this.cfg.now());
        this.codeFails.set(ip, fails);
        return fails.length > CODE_FAILS_PER_HOUR ? "Za du\u017Co b\u0142\u0119dnych kod\xF3w zaproszenia z tej sieci. Spr\xF3buj za godzin\u0119." : p;
      };
      if (!acc || !this.members.has(acc.id)) {
        if (acc && (!m.key || hashKey(String(m.key)) !== acc.keyHash)) return this.send(conn, { t: "error", text: `Imi\u0119 \u201E${acc.name}\u201D ma ju\u017C w\u0142a\u015Bciciela. Wejd\u017A z przegl\u0105darki, w kt\xF3rej je za\u0142o\u017Cy\u0142e\u015B (albo wczytaj klucz w menu Korony), lub wybierz inne imi\u0119.` });
        pick2 = choose();
        if (typeof pick2 === "string") return this.send(conn, { t: "error", text: pick2 });
      }
      if (!acc) {
        const now = this.cfg.now();
        const made = (this.created.get(ip) ?? []).filter((t) => now - t < 36e5);
        if (made.length >= (ip.includes(":") ? ACCOUNTS_PER_HOUR_V6 : ACCOUNTS_PER_HOUR)) return this.send(conn, { t: "error", text: "Z tego adresu za\u0142o\u017Cono ju\u017C kilka kont w ostatniej godzinie. Wejd\u017A na istniej\u0105ce albo spr\xF3buj p\xF3\u017Aniej." });
        key = (0, import_node_crypto.randomBytes)(18).toString("base64url");
        try {
          acc = await this.store.createAccount(name, hashKey(key), now);
        } catch (e) {
          if (await this.store.account(name).catch(() => null)) return this.send(conn, { t: "error", text: "To imi\u0119 w\u0142a\u015Bnie kto\u015B zaj\u0105\u0142. Wybierz inne." });
          this.cfg.log("Korona: konto nie zapisane", e);
          return this.send(conn, { t: "error", text: "Serwer nie m\xF3g\u0142 zapisa\u0107 konta. Spr\xF3buj za chwil\u0119." });
        }
        made.push(now);
        this.created.set(ip, made);
      } else if (!m.key || hashKey(String(m.key)) !== acc.keyHash) {
        return this.send(conn, { t: "error", text: `Imi\u0119 \u201E${acc.name}\u201D ma ju\u017C w\u0142a\u015Bciciela. Wejd\u017A z przegl\u0105darki, w kt\xF3rej je za\u0142o\u017Cy\u0142e\u015B (albo wczytaj klucz w menu Korony), lub wybierz inne imi\u0119.` });
      }
      if (!conn.isOpen()) return;
      const g = this.game, s = this.season;
      let mem = this.members.get(acc.id);
      let text;
      if (!mem) {
        if (pick2 === void 0 || this.memberCount(pick2) >= this.cfg.maxMembers || this.memberCount(pick2) && !m.invite) pick2 = this.pickHouse(m.house, m.invite);
        if (typeof pick2 === "string") return this.send(conn, { t: "error", text: key ? `${pick2} Twoje konto \u201E${acc.name}\u201D jest ju\u017C zapisane w tej przegl\u0105darce.` : pick2 });
        const t = pick2, before = this.memberCount(t);
        mem = { account: acc.id, name: acc.name, team: t, glory: 0, active: 0, lastCmd: -1e9, joined: this.cfg.now(), seen: this.cfg.now(), day: "", windows: 0 };
        this.members.set(acc.id, mem);
        await this.store.setMember({ season: s.id, account: acc.id, team: t, glory: 0, active: 0, joined: this.cfg.now() });
        if (before) text = `Do\u0142\u0105czasz do rodu: ${HOUSES[t]} (cz\u0142onk\xF3w: ${before + 1}). Dowodzicie wsp\xF3lnie: rozkazy ka\u017Cdego z was trafiaj\u0105 do tego samego wojska; skarbiec i dyplomacj\u0119 prowadzi starszy rodu.`;
        else {
          const siege = g.underAttack(t);
          const army2 = g.units.filter((u) => u.team === t).length;
          g.shield(t, siege ? SIEGE_LORD_SHIELD : NEW_LORD_SHIELD);
          if (!siege && army2 < 12) for (const r of ["food", "wood", "stone", "gold"]) g.players[t].res[r] += 250;
          await this.newInvite(t);
          text = `Obejmujesz w\u0142adz\u0119: ${HOUSES[t]}. Do tej pory rz\u0105dzi\u0142 nim komputer. ` + (siege ? `R\xF3d jest w\u0142a\u015Bnie oblegany: masz tylko ${SIEGE_LORD_SHIELD / 60} minuty rozejmu na przygotowanie obrony, bez zapasu w skarbcu.` : `Przez ${NEW_LORD_SHIELD / 60} minut masz rozejm ze wszystkimi rodami${army2 < 12 ? ", a skarbiec dosta\u0142 zapas na odbudow\u0119" : ""}.`) + " Jeste\u015B starszym rodu: znajomych zaprosisz kodem z okna \u201EKorona\u201D.";
        }
        this.broadcast(`${acc.name} wst\u0119puje do rodu: ${HOUSES[t]}`);
      } else text = `Witaj z powrotem w rodzie: ${HOUSES[mem.team]}.`;
      const report = mem.joined < this.cfg.now() - 1e3 ? this.report(g, mem.team, (this.cfg.now() - mem.seen) / 1e3) : void 0;
      mem.seen = this.cfg.now();
      void this.store.memberSeen(s.id, acc.id, mem.seen).catch(() => {
      });
      if (g.defeated[mem.team]) text += ` Tw\xF3j r\xF3d zosta\u0142 pokonany; odrodzi si\u0119 w nowym miejscu za ${Math.max(1, Math.ceil(((this.reviveAt[mem.team] < 0 ? g.time + this.cfg.reviveMin * 60 : this.reviveAt[mem.team]) - g.time) / 60))} min.`;
      for (const x of [...this.sessions.values()]) if (x.account === acc.id && x.conn !== conn) {
        this.send(x.conn, { t: "error", text: "Wszed\u0142e\u015B do Korony z innego urz\u0105dzenia." });
        this.leave(x.conn);
      }
      if (this.sessions.has(conn)) this.leave(conn);
      const sess = { conn, account: acc.id, name: acc.name, team: mem.team, view: new ClientView(), heard: Date.now(), lastChat: 0 };
      this.sessions.set(conn, sess);
      this.ver++;
      void this.store.seen(acc.id, this.cfg.now()).catch(() => {
      });
      this.send(conn, { t: "kwelcome", name: acc.name, key, house: mem.team, glory: mem.glory, text, report });
      this.sendStart(sess);
      this.control();
      this.send(conn, { t: "kinfo", info: await this.info() });
      this.sendMe(mem.team);
      this.cfg.log(`Korona: ${acc.name} wchodzi (${HOUSES[mem.team]})`);
    } finally {
      this.pending.delete(conn);
    }
  }
  /**
   * Starszy rodu: najstarszy stażem członek w grze (założyciel, potem kolejni). Do rodu wchodzi się tylko z zaproszenia,
   * więc staż wystarcza; −1: nikogo z rodu nie ma w grze.
   */
  elder(t) {
    const on = [...this.sessions.values()].filter((x) => x.team === t).map((x) => this.members.get(x.account)).filter(Boolean);
    on.sort((a, b) => a.joined - b.joined || a.account - b.account);
    return on[0]?.account ?? -1;
  }
  /** Starszy rodu w ogóle (także poza grą): założyciel; do niego należą kod zaproszenia i wyrzucanie. */
  founder(t) {
    const all = [...this.members.values()].filter((m) => m.team === t).sort((a, b) => a.joined - b.joined || a.account - b.account);
    return all[0]?.account ?? -1;
  }
  /**
   * Ród dla nowego członka. Ród bez graczy (prowadzony przez komputer) może objąć każdy; do rodu z graczami
   * wchodzi się tylko z kodem zaproszenia od starszego (wcześniej każdy mógł wejść i szkodzić od środka).
   * Bez wyboru: wolny ród, najlepiej nie oblegany i niepokonany, a z nich najsłabszy. Napis: powód odmowy.
   */
  pickHouse(want, invite) {
    const g = this.game;
    const full = (t) => this.memberCount(t) >= this.cfg.maxMembers;
    const code = String(invite ?? "").trim().toUpperCase();
    if (want !== void 0 && Number.isInteger(want) && want >= 0 && want < HOUSES.length) {
      if (full(want)) return `${HOUSES[want]} jest pe\u0142ny (najwy\u017Cej ${this.cfg.maxMembers} cz\u0142onk\xF3w).`;
      if (!this.memberCount(want) || code && this.invites[want] === code) return want;
      return `${HOUSES[want]} ma ju\u017C w\u0142adc\u0119: wejdziesz z kodem zaproszenia od starszego rodu. Mo\u017Cesz te\u017C obj\u0105\u0107 r\xF3d prowadzony przez komputer.`;
    }
    if (code) {
      const t = Object.entries(this.invites).find(([, c]) => c === code)?.[0];
      if (t === void 0) return "Nie ma rodu z takim kodem zaproszenia.";
      return full(+t) ? `${HOUSES[+t]} jest pe\u0142ny.` : +t;
    }
    const v = g.war?.view(g);
    const lands = (t) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    const siege = (t) => g.underAttack(t);
    const free = HOUSES.map((_, t) => t).filter((t) => !this.memberCount(t));
    if (!free.length) return "Wszystkie rody maj\u0105 ju\u017C w\u0142adc\xF3w. Popro\u015B starszego kt\xF3rego\u015B rodu o kod zaproszenia albo poczekaj na nast\u0119pny sezon.";
    free.sort((a, b) => Number(g.defeated[a]) - Number(g.defeated[b]) || Number(siege(a)) - Number(siege(b)) || lands(a) - lands(b) || a - b);
    return free[0];
  }
  async newInvite(t) {
    const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    do {
      code = Array.from((0, import_node_crypto.randomBytes)(10), (b) => A[b % A.length]).join("");
    } while (Object.values(this.invites).includes(code));
    this.invites[t] = code;
    if (this.season) await this.store.setInvite(this.season.id, t, code);
  }
  /** Stan rodu dla jego członków w grze: lista członków, a starszemu także kod zaproszenia. */
  sendMe(t) {
    const online = new Set([...this.sessions.values()].map((x) => x.account));
    const founder = this.founder(t), elder = this.elder(t);
    const members = [...this.members.values()].filter((m) => m.team === t).sort((a, b) => a.joined - b.joined).map((m) => ({ name: m.name, on: online.has(m.account), glory: m.glory, elder: m.account === founder }));
    for (const x of this.sessions.values()) {
      if (x.team !== t) continue;
      const lead = x.account === founder;
      const me = { house: t, elder: lead || x.account === elder, invite: lead ? this.invites[t] : void 0, members };
      this.send(x.conn, { t: "kme", me });
    }
  }
  /** Starszy rodu: wyrzucenie członka albo nowy kod zaproszenia (stary przestaje działać). */
  async houseCmd(s, m) {
    const t = s.team;
    if (s.account !== this.founder(t)) return this.chat(s.conn, "Cz\u0142onk\xF3w wyrzuca i kod zaproszenia zmienia tylko za\u0142o\u017Cyciel rodu.");
    if (m.newInvite) {
      await this.newInvite(t);
      this.chat(s.conn, "Nowy kod zaproszenia gotowy; stary ju\u017C nie dzia\u0142a.");
    }
    if (m.kick) {
      const who = [...this.members.values()].find((x) => x.team === t && x.name.toLowerCase() === String(m.kick).toLowerCase());
      if (!who || who.account === s.account) return this.chat(s.conn, "Nie ma takiego cz\u0142onka rodu.");
      await this.dropMember(who, `Cz\u0142onek rodu ${who.name} opuszcza ${HOUSES[t]} (wyrzucenie przez za\u0142o\u017Cyciela)`);
      await this.newInvite(t);
    }
    this.sendMe(t);
  }
  /** Członek opuszcza ród: z pamięci i bazy; gdy jest w grze, wraca do menu. */
  async dropMember(m, text) {
    this.members.delete(m.account);
    if (this.season) await this.store.removeMember(this.season.id, m.account).catch((e) => this.cfg.log("Korona: usuni\u0119cie cz\u0142onka nieudane", e));
    for (const x of [...this.sessions.values()]) if (x.account === m.account) {
      this.send(x.conn, { t: "error", text: `Nie nale\u017Cysz ju\u017C do rodu ${HOUSES[m.team]}. Mo\u017Cesz obj\u0105\u0107 wolny r\xF3d albo wej\u015B\u0107 z kodem zaproszenia.` });
      this.leave(x.conn);
    }
    for (const x of this.sessions.values()) if (x.team === m.team) this.chat(x.conn, text);
    this.ver++;
    this.sendMe(m.team);
  }
  sendStart(s) {
    const g = this.game;
    this.send(s.conn, {
      t: "start",
      params: g.params,
      mode: "podboj",
      opts: this.worldOpts(),
      team: s.team,
      names: g.names,
      spawns: g.spawns,
      objs: g.objectChanges(),
      factions: g.players.map((p) => p.faction),
      allies: g.players.map((p) => p.ally),
      ai: g.players.map((p) => p.ai),
      colors: g.players.map((_, t) => g.colorOf(t))
    });
    s.view.reset();
    if (s.conn.isOpen()) s.conn.send(encodeSnapshot(g, s.team, Math.max(-1, g.time - 3), [], s.view));
  }
  leave(conn) {
    this.pending.delete(conn);
    const s = this.sessions.get(conn);
    if (!s) return;
    this.sessions.delete(conn);
    this.ver++;
    const g = this.game;
    if (g && !this.onlineCount(s.team)) this.offSince[s.team] = g.time;
    void this.store.seen(s.account, this.cfg.now()).catch(() => {
    });
    const mem = this.members.get(s.account);
    if (mem && this.season) {
      mem.seen = this.cfg.now();
      void this.store.memberSeen(this.season.id, s.account, mem.seen).catch(() => {
      });
    }
    this.enters.delete(conn);
    this.control();
    this.sendMe(s.team);
    this.cfg.log(`Korona: ${s.name} wychodzi`);
  }
  // ---------- stan dla menu i rankingu ----------
  broadcastInfo() {
    if (!this.sessions.size) return;
    void this.info().then((info) => {
      for (const s of this.sessions.values()) this.send(s.conn, { t: "kinfo", info });
    });
  }
  /** Stan Korony (HTTP /api/korona, menu, panel w grze); liczony najwyżej raz na sekundę. */
  async info() {
    const now = this.cfg.now();
    const g = this.game, s = this.season;
    const c = this.infoCache;
    if (c && now - c.at < 1e3 && c.ver === this.ver && Math.abs(c.gt - (g?.time ?? -1)) < 1) return c.info;
    const v = g?.war?.view(g);
    const lands = (t) => v?.own.find(([u]) => u === t)?.[1] ?? 0;
    const online = new Set([...this.sessions.values()].map((x) => x.account));
    const houses = g ? HOUSES.map((name, t) => {
      const members = this.memberCount(t), on = this.onlineCount(t);
      return {
        team: t,
        name,
        faction: g.players[t].faction,
        color: g.colorOf(t),
        members,
        online: on,
        lands: lands(t),
        alive: !g.defeated[t],
        lord: on ? "gracze" : members ? "namiestnik" : "komputer",
        ward: g.wards.has(t),
        revive: g.defeated[t] && this.reviveAt[t] >= 0 ? Math.max(0, Math.round(this.reviveAt[t] - g.time)) : -1,
        elder: this.members.get(this.elder(t))?.name ?? "",
        open: !members,
        shield: g.shieldOf(t) > 0 ? Math.round(g.shieldOf(t) - g.time) : -1,
        siege: g.underAttack(t)
      };
    }) : [];
    const info = {
      on: true,
      state: g ? "trwa" : "przerwa",
      season: s?.id ?? (this.lastSeason?.id ?? 0) + 1,
      started: s?.started ?? 0,
      ends: s?.ends ?? 0,
      now,
      next: this.nextAt,
      size: this.cfg.size,
      time: Math.round(g?.time ?? 0),
      houses,
      total: v?.total ?? 0,
      need: v?.need ?? 0,
      holder: v?.holder ?? -1,
      holdLeft: v?.left ?? -1,
      hold: this.cfg.holdHours * 3600,
      maxMembers: this.cfg.maxMembers,
      share: this.cfg.share,
      seasonTop: [...this.members.values()].sort((a, b) => b.glory - a.glory).slice(0, 10).map((m) => ({ name: m.name, glory: m.glory, house: m.team, on: online.has(m.account) })),
      top: this.rank,
      news: g ? this.news(g) : [],
      note: this.broken || void 0,
      last: this.lastSeason?.summary ? { season: this.lastSeason.id, winner: this.lastSeason.summary.winner, why: this.lastSeason.summary.why, ended: this.lastSeason.ended ?? 0 } : null
    };
    this.infoCache = { at: now, gt: g?.time ?? -1, ver: this.ver, info };
    return info;
  }
  /**
   * Wieści z ostatniej doby: najważniejsze wpisy kroniki świata (wielkie bitwy, upadki grodów, odrodzenia, korona)
   * jako krótkie zdania z godziną (czas rzeczywisty), najnowsze pierwsze.
   */
  news(g) {
    const now = this.cfg.now(), from = g.time - 86400;
    const big = g.chronicle.entries.filter((e) => e.t >= from && e.k !== "news" && e.k !== "trade" && e.k !== "session" && e.k !== "start" && (e.w >= 2 || e.k === "defeat" || e.k === "win") && (!e.tm || e.tm.some((t) => t >= 0 && t < HOUSES.length)));
    return big.slice(-6).reverse().map((e) => ({ at: Math.round(now - (g.time - e.t) * 1e3), text: chronText(e, g.names) }));
  }
  /**
   * List od namiestnika: co działo się z rodem przez `away` sekund nieobecności (bitwy, straty, budowy, najazdy, ziemie).
   * Tylko po dłuższej nieobecności (od 10 minut); liczone z kroniki i stanu świata, bez osobnego zapisu.
   */
  report(g, team, away) {
    if (away < 600) return void 0;
    const from = g.time - away, mine = (e) => !!e.tm?.includes(team);
    const es = g.chronicle.entries.filter((e) => e.t >= from && mine(e));
    const out = [];
    const h = Math.floor(away / 3600), mn = Math.round(away % 3600 / 60);
    out.push(`Nie by\u0142o ci\u0119 ${h ? `${h} h ` : ""}${mn} min. Rodem kierowa\u0142 namiestnik.`);
    const battles = es.filter((e) => e.k === "battle").length;
    const lost = es.filter((e) => e.k === "fall" && e.tm[0] === team), razed = es.filter((e) => e.k === "fall" && e.tm[0] !== team);
    const built = es.filter((e) => e.k === "build").length;
    out.push(battles ? `Bitwy z udzia\u0142em rodu: ${battles}.` : "\u017Badnej wi\u0119kszej bitwy.");
    if (lost.length) out.push(`Utracone budowle: ${lost.length}${lost.some((e) => e.s === "townhall") ? " (w tym gr\xF3d!)" : ""}.`);
    if (razed.length) out.push(`Zburzone budowle wroga: ${razed.length}.`);
    if (built) out.push(`Nowe wa\u017Cne budowle: ${built}.`);
    const raid = g.raidedBy[team];
    const known = raid && es.some((e) => (e.k === "battle" || e.k === "fall") && e.tm.includes(raid[0]));
    if (raid && raid[1] >= from && raid[0] >= 0) out.push(`Ostatni najazd: ${known ? g.names[raid[0]] ?? "?" : "nieznany wr\xF3g"} (${Math.max(1, Math.round((g.time - raid[1]) / 60))} min temu).`);
    const wv = g.war?.view(g, team);
    if (wv) {
      const own = wv.own.find(([t]) => t === team)?.[1] ?? 0;
      out.push(`Ziemie rodu: ${own} z ${wv.total} (korona wymaga ${wv.need}).${wv.chain && wv.chain.moveIn >= 0 ? " Stolica pad\u0142a!" : ""}`);
    }
    const P = g.players[team];
    out.push(`Skarbiec: ${Math.floor(P.res.food)} \u017Cywno\u015Bci, ${Math.floor(P.res.wood)} drewna, ${Math.floor(P.res.stone)} kamienia, ${Math.floor(P.res.gold)} z\u0142ota. Wojsko: ${g.units.filter((u) => u.team === team && !UNITS[u.type].gatherer && !UNITS[u.type].civil && !UNITS[u.type].animal).length}.`);
    for (const e of es.filter((e2) => e2.w >= 3 && e2.k !== "session").slice(-2)) out.push(chronText(e, g.names));
    return out;
  }
  /** Testy i podgląd: członkowie rodów. */
  memberList() {
    return [...this.members.values()].map((m) => ({ ...m }));
  }
  /** Tarcza: taka część obrażeń trafia w budowle nieobecnych. */
  static WARD = WARD_MUL;
};

// server/store.ts
var import_node_fs = require("node:fs");
var MemStore = class {
  constructor(file) {
    this.file = file;
  }
  d = { accounts: [], seasons: [], members: [], snaps: {}, invites: {} };
  async init() {
    if (this.file && (0, import_node_fs.existsSync)(this.file)) this.d = { ...this.d, ...JSON.parse((0, import_node_fs.readFileSync)(this.file, "utf8")) };
    this.d.invites ??= {};
  }
  flush() {
    if (!this.file) return;
    (0, import_node_fs.writeFileSync)(this.file + ".tmp", JSON.stringify(this.d));
    (0, import_node_fs.renameSync)(this.file + ".tmp", this.file);
  }
  async account(name) {
    const k = name.toLowerCase();
    return this.d.accounts.find((a) => a.name.toLowerCase() === k) ?? null;
  }
  async createAccount(name, keyHash) {
    if (await this.account(name)) throw new Error("imi\u0119 zaj\u0119te");
    const a = { id: this.d.accounts.length + 1, name, keyHash, glory: 0, crowns: 0 };
    this.d.accounts.push(a);
    this.flush();
    return a;
  }
  async seen() {
  }
  async currentSeason() {
    return this.d.seasons.find((s) => s.ended === null) ?? null;
  }
  async lastSeason() {
    return [...this.d.seasons].reverse().find((s) => s.ended !== null) ?? null;
  }
  async createSeason(seed, size, started, ends) {
    const s = { id: this.d.seasons.length + 1, seed, size, started, ends, ended: null, summary: null };
    this.d.seasons.push(s);
    this.flush();
    return s;
  }
  async endSeason(id, ended, summary, crowns) {
    const s = this.d.seasons.find((x) => x.id === id);
    if (s) {
      s.ended = ended;
      s.summary = summary;
    }
    for (const a of this.d.accounts) if (crowns.includes(a.id)) a.crowns++;
    delete this.d.snaps[id];
    this.flush();
  }
  async members(season) {
    return this.d.members.filter((m) => m.season === season).map((m) => ({ ...m, name: this.d.accounts.find((a) => a.id === m.account)?.name ?? "?" }));
  }
  async setMember(m) {
    const i = this.d.members.findIndex((x) => x.season === m.season && x.account === m.account);
    if (i >= 0) this.d.members[i] = { ...m };
    else this.d.members.push({ ...m });
    this.flush();
  }
  async removeMember(season, account) {
    this.d.members = this.d.members.filter((m) => !(m.season === season && m.account === account));
    this.flush();
  }
  async memberSeen(season, account, now) {
    const m = this.d.members.find((x) => x.season === season && x.account === account);
    if (m) {
      m.seen = now;
      this.flush();
    }
  }
  async invites(season) {
    const out = {};
    for (const [k, v] of Object.entries(this.d.invites)) {
      const [s2, t] = k.split(":").map(Number);
      if (s2 === season) out[t] = v;
    }
    return out;
  }
  async setInvite(season, team, code) {
    this.d.invites[`${season}:${team}`] = code;
    this.flush();
  }
  async award(season, list) {
    for (const e of list) {
      const m = this.d.members.find((x) => x.season === season && x.account === e.account);
      if (m) {
        m.glory += e.glory;
        m.active += e.active;
      }
      const a = this.d.accounts.find((x) => x.id === e.account);
      if (a) a.glory += e.glory;
    }
    this.flush();
  }
  async saveSnapshot(season, time, data) {
    this.d.snaps[season] = { time, data: data.toString("base64") };
    this.flush();
  }
  async loadSnapshot(season) {
    const s = this.d.snaps[season];
    return s ? { time: s.time, data: Buffer.from(s.data, "base64") } : null;
  }
  async ranking(limit) {
    return [...this.d.accounts].filter((a) => a.glory > 0 || a.crowns > 0).sort((a, b) => b.glory - a.glory || b.crowns - a.crowns).slice(0, limit).map((a) => ({ name: a.name, glory: a.glory, crowns: a.crowns }));
  }
  async close() {
    this.flush();
  }
};
var SCHEMA = `
CREATE TABLE IF NOT EXISTS accounts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  glory BIGINT NOT NULL DEFAULT 0,
  crowns INT NOT NULL DEFAULT 0,
  created TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS accounts_name ON accounts (lower(name));
CREATE TABLE IF NOT EXISTS seasons (
  id SERIAL PRIMARY KEY,
  seed TEXT NOT NULL,
  size INT NOT NULL,
  started TIMESTAMPTZ NOT NULL,
  ends TIMESTAMPTZ NOT NULL,
  ended TIMESTAMPTZ,
  summary JSONB
);
CREATE TABLE IF NOT EXISTS members (
  season INT NOT NULL REFERENCES seasons(id),
  account INT NOT NULL REFERENCES accounts(id),
  team INT NOT NULL,
  glory BIGINT NOT NULL DEFAULT 0,
  active INT NOT NULL DEFAULT 0,
  joined TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (season, account)
);
CREATE TABLE IF NOT EXISTS snapshots (
  id SERIAL PRIMARY KEY,
  season INT NOT NULL REFERENCES seasons(id),
  at TIMESTAMPTZ NOT NULL DEFAULT now(),
  time DOUBLE PRECISION NOT NULL,
  data BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS snapshots_season ON snapshots (season, id DESC);
ALTER TABLE members ADD COLUMN IF NOT EXISTS seen TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS invites (
  season INT NOT NULL REFERENCES seasons(id),
  team INT NOT NULL,
  code TEXT NOT NULL,
  PRIMARY KEY (season, team)
);
`;
var KEEP_SNAPSHOTS = 15;
var ms = (v) => v === null ? null : new Date(v).getTime();
var PgStore = class {
  constructor(url) {
    this.url = url;
  }
  pool;
  async init() {
    const { Pool: Pool2 } = await Promise.resolve().then(() => (init_esm(), esm_exports));
    this.pool = new Pool2({ connectionString: this.url, max: 4 });
    for (let i = 0; ; i++) {
      try {
        await this.pool.query(SCHEMA);
        return;
      } catch (e) {
        if (i >= 30) throw e;
        await new Promise((r) => setTimeout(r, 2e3));
      }
    }
  }
  acc(r) {
    return { id: r.id, name: r.name, keyHash: r.key_hash, glory: Number(r.glory), crowns: r.crowns };
  }
  season(r) {
    return { id: r.id, seed: r.seed, size: r.size, started: ms(r.started), ends: ms(r.ends), ended: ms(r.ended), summary: r.summary };
  }
  async account(name) {
    const r = await this.pool.query("SELECT * FROM accounts WHERE lower(name) = lower($1)", [name]);
    return r.rows[0] ? this.acc(r.rows[0]) : null;
  }
  async createAccount(name, keyHash, now) {
    const r = await this.pool.query("INSERT INTO accounts (name, key_hash, last_seen) VALUES ($1, $2, $3) RETURNING *", [name, keyHash, new Date(now)]);
    return this.acc(r.rows[0]);
  }
  async seen(account, now) {
    await this.pool.query("UPDATE accounts SET last_seen = $2 WHERE id = $1", [account, new Date(now)]);
  }
  async currentSeason() {
    const r = await this.pool.query("SELECT * FROM seasons WHERE ended IS NULL ORDER BY id DESC LIMIT 1");
    return r.rows[0] ? this.season(r.rows[0]) : null;
  }
  async lastSeason() {
    const r = await this.pool.query("SELECT * FROM seasons WHERE ended IS NOT NULL ORDER BY id DESC LIMIT 1");
    return r.rows[0] ? this.season(r.rows[0]) : null;
  }
  async createSeason(seed, size, started, ends) {
    const r = await this.pool.query("INSERT INTO seasons (seed, size, started, ends) VALUES ($1, $2, $3, $4) RETURNING *", [seed, size, new Date(started), new Date(ends)]);
    return this.season(r.rows[0]);
  }
  async endSeason(id, ended, summary, crowns) {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      await c.query("UPDATE seasons SET ended = $2, summary = $3 WHERE id = $1", [id, new Date(ended), summary]);
      if (crowns.length) await c.query("UPDATE accounts SET crowns = crowns + 1 WHERE id = ANY($1)", [crowns]);
      await c.query("DELETE FROM snapshots WHERE season = $1 AND id < (SELECT max(id) FROM snapshots WHERE season = $1)", [id]);
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  async members(season) {
    const r = await this.pool.query("SELECT m.*, a.name FROM members m JOIN accounts a ON a.id = m.account WHERE m.season = $1", [season]);
    return r.rows.map((x) => ({ season: x.season, account: x.account, team: x.team, glory: Number(x.glory), active: x.active, joined: ms(x.joined), seen: ms(x.seen) ?? void 0, name: x.name }));
  }
  async setMember(m) {
    await this.pool.query(
      `INSERT INTO members (season, account, team, glory, active, joined) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (season, account) DO UPDATE SET team = EXCLUDED.team`,
      [m.season, m.account, m.team, m.glory, m.active, new Date(m.joined)]
    );
  }
  async removeMember(season, account) {
    await this.pool.query("DELETE FROM members WHERE season = $1 AND account = $2", [season, account]);
  }
  async memberSeen(season, account, now) {
    await this.pool.query("UPDATE members SET seen = $3 WHERE season = $1 AND account = $2", [season, account, new Date(now)]);
  }
  async invites(season) {
    const r = await this.pool.query("SELECT team, code FROM invites WHERE season = $1", [season]);
    return Object.fromEntries(r.rows.map((x) => [x.team, x.code]));
  }
  async setInvite(season, team, code) {
    await this.pool.query("INSERT INTO invites (season, team, code) VALUES ($1, $2, $3) ON CONFLICT (season, team) DO UPDATE SET code = EXCLUDED.code", [season, team, code]);
  }
  async award(season, list) {
    if (!list.length) return;
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      for (const e of list) {
        await c.query("UPDATE members SET glory = glory + $3, active = active + $4 WHERE season = $1 AND account = $2", [season, e.account, e.glory, e.active]);
        if (e.glory) await c.query("UPDATE accounts SET glory = glory + $2 WHERE id = $1", [e.account, e.glory]);
      }
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK");
      throw e;
    } finally {
      c.release();
    }
  }
  async saveSnapshot(season, time, data) {
    await this.pool.query("INSERT INTO snapshots (season, time, data) VALUES ($1, $2, $3)", [season, time, data]);
    await this.pool.query(`DELETE FROM snapshots WHERE season = $1 AND id NOT IN (SELECT id FROM snapshots WHERE season = $1 ORDER BY id DESC LIMIT ${KEEP_SNAPSHOTS})`, [season]);
  }
  async loadSnapshot(season) {
    const r = await this.pool.query("SELECT time, data FROM snapshots WHERE season = $1 ORDER BY id DESC LIMIT 1", [season]);
    return r.rows[0] ? { time: r.rows[0].time, data: r.rows[0].data } : null;
  }
  async ranking(limit) {
    const r = await this.pool.query("SELECT name, glory, crowns FROM accounts WHERE glory > 0 OR crowns > 0 ORDER BY glory DESC, crowns DESC LIMIT $1", [limit]);
    return r.rows.map((x) => ({ name: x.name, glory: Number(x.glory), crowns: x.crowns }));
  }
  async close() {
    await this.pool?.end();
  }
};

// server/main.ts
var PORT = Number(process.env.PORT || 8080);
var HTML_PATH = (0, import_node_path.join)((0, import_node_path.dirname)(__filename), "index.html");
function log(...a) {
  console.log((/* @__PURE__ */ new Date()).toISOString().slice(11, 19), ...a);
}
var server = new RoomServer({ log, silentMs: Number(process.env.SILENT_MS) || void 0 });
var conns = /* @__PURE__ */ new Map();
var rooms = server.rooms;
var env = process.env;
var koronaOn = !!env.DATABASE_URL || env.KORONA === "1";
var korona = koronaOn ? new KoronaServer(env.DATABASE_URL ? new PgStore(env.DATABASE_URL) : new MemStore(env.KORONA_FILE || (0, import_node_path.join)(process.cwd(), "korona.json")), {
  log,
  size: Number(env.KORONA_SIZE) || 1024,
  type: ["kontynent", "lad", "wyspy"].includes(env.KORONA_TYPE ?? "") ? env.KORONA_TYPE : "kontynent",
  days: Number(env.KORONA_DAYS) || 14,
  holdHours: Number(env.KORONA_HOLD_H) || 12,
  breakMin: Number(env.KORONA_BREAK_MIN) || 30
}) : null;
var http = (0, import_node_http.createServer)((req, res2) => {
  if (req.url === "/" || req.url?.startsWith("/?") || req.url === "/index.html") {
    try {
      res2.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res2.end((0, import_node_fs2.readFileSync)(HTML_PATH));
    } catch {
      res2.writeHead(500);
      res2.end("Brak dist/index.html: uruchom npm run build");
    }
    return;
  }
  const pwaFile = req.url?.match(/^\/(manifest\.webmanifest|sw\.js|(?:apple-touch-icon|icon(?:-maskable)?-\d+)\.png)$/)?.[1];
  if (pwaFile) {
    try {
      const type = pwaFile.endsWith(".png") ? "image/png" : pwaFile.endsWith(".js") ? "text/javascript" : "application/manifest+json";
      res2.writeHead(200, { "content-type": type, "cache-control": pwaFile === "sw.js" ? "no-cache" : "max-age=86400" });
      res2.end((0, import_node_fs2.readFileSync)((0, import_node_path.join)((0, import_node_path.dirname)(__filename), pwaFile)));
    } catch {
      res2.writeHead(404);
      res2.end();
    }
    return;
  }
  if (req.url === "/health") {
    res2.writeHead(200);
    res2.end(`ok, pokoje: ${rooms.size}${korona ? `, korona: ${korona.game ? "trwa" : "przerwa"}` : ""}`);
    return;
  }
  if (req.url === "/api/korona") {
    const head = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "no-cache" };
    if (!korona) {
      res2.writeHead(200, head);
      res2.end('{"on":false}');
      return;
    }
    korona.info().then((i) => {
      res2.writeHead(200, head);
      res2.end(JSON.stringify(i));
    }, () => {
      res2.writeHead(500, head);
      res2.end('{"on":false}');
    });
    return;
  }
  res2.writeHead(404);
  res2.end();
});
var wss = new import_websocket_server.default({ server: http, path: "/ws", maxPayload: 64 * 1024 });
wss.on("connection", (ws, req) => {
  const remote = req.socket.remoteAddress ?? "?";
  const trusted = process.env.TRUST_PROXY === "1" || /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$|^f[cd]/i.test(remote);
  const cf = String(req.headers["cf-connecting-ip"] ?? "").trim();
  const fwd = String(req.headers["x-forwarded-for"] ?? "").split(",").map((x) => x.trim()).filter(Boolean).pop() ?? "";
  const conn = { send: (d) => ws.send(d), isOpen: () => ws.readyState === import_websocket.default.OPEN, buffered: () => ws.bufferedAmount, ip: trusted && (cf || fwd) || remote };
  conns.set(ws, conn);
  ws.on("message", (data) => {
    let m;
    try {
      m = JSON.parse(String(data));
    } catch {
      return;
    }
    if (korona && (m.t === "kenter" || korona.owns(conn))) {
      if (korona.handle(conn, m)) return;
    }
    server.handle(conn, m);
  });
  ws.on("close", () => {
    korona?.leave(conn);
    server.leave(conn);
    conns.delete(ws);
  });
});
var stopping = false;
async function shutdown(sig) {
  if (stopping) return;
  stopping = true;
  log(`${sig}: zapisuj\u0119 i ko\u0144cz\u0119`);
  try {
    await korona?.stop();
  } catch (e) {
    log("zapis przy zamkni\u0119ciu nieudany", e);
  }
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
if (korona) korona.start().then(() => log(korona.broken ? "Korona wstrzymana (zapis \u015Bwiata si\u0119 nie wczyta\u0142)" : `Korona dzia\u0142a (${env.DATABASE_URL ? "PostgreSQL" : "plik"})`), (e) => {
  korona.broken = "Korona jest chwilowo niedost\u0119pna (baza danych). Zwyk\u0142e mecze dzia\u0142aj\u0105.";
  log("Korona nie wystartowa\u0142a", e);
});
http.listen(PORT, () => {
  log(`Serwer gry dzia\u0142a: http://localhost:${PORT}`);
  log("Znajomi w tej samej sieci: http://<adres-IP-tego-komputera>:" + PORT);
});
