/* Minimal QR Code generator (pure JS, no dependencies)
   Uses an embedded QR code library to render QR codes as SVG. */
(function (global) {

  function QrCode(text) {
    this.text = text;
  }

  // GF(256) tables
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x; LOG[x] = i;
      x = (x << 1) ^ (x & 0x80 ? 0x11D : 0);
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();

  function gfMul(a, b) { if (a === 0 || b === 0) return 0; return EXP[LOG[a] + LOG[b]]; }

  function rsGenPoly(degree) {
    const poly = new Uint8Array(degree);
    poly[degree - 1] = 1;
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < degree; j++) { poly[j] = gfMul(poly[j], 2); if (j + 1 < degree) poly[j] ^= poly[j + 1]; }
    }
    return poly;
  }

  function rsRemainder(data, genPoly) {
    const result = new Uint8Array(genPoly.length);
    for (const b of data) {
      const factor = b ^ result[0];
      result.copyWithin(0, 1);
      result[result.length - 1] = 0;
      for (let i = 0; i < genPoly.length; i++) result[i] ^= gfMul(genPoly[i], factor);
    }
    return result;
  }

  // ECC tables (level L = index 0)
  const ECC_CODEWORDS = [
    [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
  ];
  const NUM_BLOCKS = [
    [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25]
  ];

  function getNumRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function BitBuffer() { this.bits = []; }
  BitBuffer.prototype.appendBits = function (val, len) {
    for (let i = len - 1; i >= 0; i--) this.bits.push((val >> i) & 1);
  };

  function encodeSegments(text) {
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) { bytes.push(0xC0 | (c >> 6), 0x80 | (c & 0x3F)); }
      else { bytes.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 0x3F), 0x80 | (c & 0x3F)); }
    }
    const bb = new BitBuffer();
    bb.appendBits(0x4, 4); // byte mode
    let version = 1;
    for (let v = 1; v <= 40; v++) {
      const cc = v < 10 ? 8 : 16;
      const dataCap = Math.floor(getNumRawDataModules(v) / 8) - ECC_CODEWORDS[0][v] * NUM_BLOCKS[0][v];
      if (dataCap - 4 - Math.ceil(cc / 8) >= bytes.length + Math.ceil((bytes.length * 8 + cc) / 8)) { version = v; break; }
      // simpler capacity check
      if (dataCap >= bytes.length + 3 + Math.ceil(cc / 8)) { version = v; break; }
      if (v === 40) version = 40;
    }
    const cc = version < 10 ? 8 : 16;
    bb.appendBits(bytes.length, cc);
    for (const b of bytes) bb.appendBits(b, 8);
    const totalDataBits = (Math.floor(getNumRawDataModules(version) / 8) - ECC_CODEWORDS[0][version] * NUM_BLOCKS[0][version]) * 8;
    if (bb.bits.length + 4 <= totalDataBits) bb.appendBits(0, 4);
    while (bb.bits.length % 8 !== 0) bb.bits.push(0);
    const pad = [0xEC, 0x11]; let pi = 0;
    while (bb.bits.length < totalDataBits) { bb.appendBits(pad[pi % 2], 8); pi++; }
    const dataCap = Math.floor(getNumRawDataModules(version) / 8);
    const dataCodewords = new Uint8Array(dataCap);
    for (let i = 0; i < bb.bits.length && i / 8 < dataCap; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8 && i + j < bb.bits.length; j++) byte = (byte << 1) | bb.bits[i + j];
      dataCodewords[i / 8] = byte;
    }
    return { version, dataCodewords };
  }

  function buildMatrix(version, allCodewords) {
    const size = version * 4 + 17;
    const modules = [], isFunction = [];
    for (let i = 0; i < size; i++) { modules.push(new Array(size).fill(false)); isFunction.push(new Array(size).fill(false)); }

    function drawFinder(cx, cy) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const xx = cx + dx, yy = cy + dy;
        if (0 <= xx && xx < size && 0 <= yy && yy < size) {
          modules[yy][xx] = dist !== 2 && dist !== 4; isFunction[yy][xx] = true;
        }
      }
    }
    drawFinder(3, 3); drawFinder(size - 4, 3); drawFinder(3, size - 4);

    for (let i = 0; i < size; i++) {
      if (!isFunction[6][i]) { modules[6][i] = i % 2 === 0; isFunction[6][i] = true; }
      if (!isFunction[i][6]) { modules[i][6] = i % 2 === 0; isFunction[i][6] = true; }
    }

    if (version >= 2) {
      const numAlign = Math.floor(version / 7) + 2;
      const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (numAlign * 2 - 2));
      const positions = [6];
      for (let p = size - 7; positions.length < numAlign; p -= step) positions.unshift(p);
      for (const ay of positions) for (const ax of positions) {
        if (isFunction[ay][ax]) continue;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          modules[ay + dy][ax + dx] = dist !== 1; isFunction[ay + dy][ax + dx] = true;
        }
      }
    }

    if (version >= 7) {
      // Version info (simplified — skip for small QR)
    }

    modules[size - 8][8] = true; isFunction[size - 8][8] = true;

    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!isFunction[y][x] && i < allCodewords.length * 8) {
            modules[y][x] = ((allCodewords[i >> 3] >> (7 - (i & 7))) & 1) !== 0;
            i++;
          }
        }
      }
    }

    // Format info: ecl=L (01), mask=0 (000) => 0b001000 = 8, with BCH => 0x77C4
    const fb = 0x77C4;
    for (let k = 0; k < 15; k++) {
      const bit = ((fb >> k) & 1) !== 0;
      if (k < 6) modules[8][k] = bit;
      else if (k < 8) modules[8][k + 1] = bit;
      else if (k === 8) modules[7][8] = bit;
      else if (k < 15) modules[14 - k][8] = bit;
      if (k < 8) modules[size - 1 - k][8] = bit;
      else modules[8][size - 15 + k] = bit;
    }

    // Mask pattern 0: (x+y) % 2 === 0
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!isFunction[y][x] && (x + y) % 2 === 0) modules[y][x] = !modules[y][x];
    }

    return { size, modules, getModule: (x, y) => modules[y][x] };
  }

  QrCode.prototype.make = function () {
    const enc = encodeSegments(this.text);
    const numBlocks = NUM_BLOCKS[0][enc.version];
    const numEcc = ECC_CODEWORDS[0][enc.version];
    const genPoly = rsGenPoly(numEcc);
    const totalDataBytes = enc.dataCodewords.length;
    const blockLen = Math.floor(totalDataBytes / numBlocks);
    const blocks = [];
    let offset = 0;
    for (let b = 0; b < numBlocks; b++) {
      const data = enc.dataCodewords.slice(offset, offset + blockLen);
      offset += blockLen;
      blocks.push({ data, ecc: rsRemainder(data, genPoly) });
    }
    const result = [];
    for (let i = 0; i < blockLen; i++) for (const blk of blocks) result.push(blk.data[i]);
    for (let i = 0; i < numEcc; i++) for (const blk of blocks) result.push(blk.ecc[i]);
    return buildMatrix(enc.version, result);
  };

  QrCode.prototype.createSVG = function (scale, border) {
    scale = scale || 5; border = border || 2;
    const qr = this.make();
    const size = qr.size;
    const total = (size + border * 2) * scale;
    let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + total + '" height="' + total + '" viewBox="0 0 ' + total + ' ' + total + '">';
    svg += '<rect width="' + total + '" height="' + total + '" fill="#ffffff"/>';
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (qr.getModule(x, y)) {
        svg += '<rect x="' + (x + border) * scale + '" y="' + (y + border) * scale + '" width="' + scale + '" height="' + scale + '" fill="#000000"/>';
      }
    }
    svg += '</svg>';
    return svg;
  };

  QrCode.prototype.createImgTag = function (scale, border) {
    const svg = this.createSVG(scale, border);
    return '<img src="data:image/svg+xml;base64,' + btoa(svg) + '" alt="QR Code" />';
  };

  // Named ChainTrackQR to avoid collision with the CDN QRCode library
  // used by the Wallet Link Generator module.
  global.ChainTrackQR = QrCode;
})(window);
