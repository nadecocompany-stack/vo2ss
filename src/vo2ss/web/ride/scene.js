// The picture: land, road, trees, sky and riders, on WebGL 2 and without other libraries.

import { HALF, STEP, spot } from "./route.js";
import { SIZES, TREE, TUFT } from "./land.js";
import { chance, layers } from "./noise.js";
import { bike, put } from "./cyclist.js";
import { LAYOUT } from "./person.js";
import { BONES, moved, pose } from "./skeleton.js";
import { MATERIALS, MATERIAL_SIZE, weave } from "./materials.js";
import { scatter, soften, sunlight, surround } from "./air.js";
import * as shaders from "./shaders.js";

const SHADE = 2048;
const MOST_TUBES = 3000;
const GRASS_REACH = 90;
const LENS = [0.15, 14000]; // the closest and the furthest that is drawn
const ENOUGH = 2.6e6; // points in one picture. More costs speed, and nobody sees it
const SHUTTER = 1 / 90; // seconds that the camera looks at each picture
// The place of each picture on the graphics chip.
const PLACES = ["grain", "shades", "leaves", "picture", "air", "soft", "shine", "paints", "shapes", "depths", "depth", "gap", "around"];
const NUMBERS = ["hole", "show", "layer", "look", "light", "lens", "stand", "last", "shutter", "full", "moves", "side", "rough", "kind", "sun", "sunlight", "land", "high", "dust", "moved", "kit"];

/** Where the sun is, how much dust hangs in the air, and how open the lens is. The rest follows from that. */
export const LIGHT = {
  morning: { name: "Morning", sun: [0.75, 0.24, -0.42], dust: 2.2, light: 1.15 },
  noon: { name: "Midday", sun: [0.45, 0.78, 0.3], dust: 1.2, light: 0.72 },
  evening: { name: "Evening", sun: [-0.72, 0.135, 0.5], dust: 2.4, light: 1.75 },
};

// --- a little arithmetic

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => a.map((v) => v / (Math.hypot(...a) || 1));
const times = (a, b) => {
  const to = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) to[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return to;
};
function watch(eye, to, up = [0, 1, 0]) {
  const back = unit(minus(eye, to));
  const right = unit(cross(up, back));
  const top = cross(back, right);
  return { right, top, back, view: [right[0], top[0], back[0], 0, right[1], top[1], back[1], 0, right[2], top[2], back[2], 0, -dot(right, eye), -dot(top, eye), -dot(back, eye), 1] };
}
const lens = (tall, wide, near, far) => [1 / (tall * wide), 0, 0, 0, 0, 1 / tall, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
const box = (r, deep) => [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -1 / deep, 0, 0, 0, 0, 1];

// --- shapes that are always the same

/** A ball cut in two halves, that the graphics chip pulls apart into a tube. */
function tubeShape() {
  const [points, index] = [[], []];
  const [round, half] = [18, 3];
  for (const [end, from] of [[0, -1], [1, 0]])
    for (let r = 0; r <= half; r++) {
      const a = (from + r / half) * (Math.PI / 2);
      for (let i = 0; i <= round; i++) {
        const b = (i / round) * Math.PI * 2;
        points.push(Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a), end);
      }
    }
  const w = round + 1;
  for (let r = 0; r <= half * 2; r++) for (let i = 0; i < round; i++) index.push(r * w + i, r * w + i + 1, (r + 1) * w + i, r * w + i + 1, (r + 1) * w + i + 1, (r + 1) * w + i);
  return { points, index };
}

/** A tree of many small pictures of leaves around a trunk. "few" is for far away. */
function treeShape(kind, few) {
  const [points, index] = [[], []];
  const card = (middle, right, up, normalAt, area) => {
    const start = points.length / 8;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = middle.map((v, i) => v + right[i] * a + up[i] * b);
      points.push(...p, ...normalAt(p), area[0] + (area[1] * (a + 1)) / 2, area[2] + area[3] * (1 - (b + 1) / 2));
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  };
  const trunk = (tall, wide) => {
    const start = points.length / 8;
    const sides = few ? 3 : 7;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      for (const [y, r] of [[-0.6, wide * 1.35], [0.6, wide], [tall, wide * 0.3]]) points.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), 2 + i / sides, 0);
      if (i) for (const k of [0, 1]) index.push(start + i * 3 + k, start + i * 3 - 3 + k, start + i * 3 + 1 + k, start + i * 3 + 1 + k, start + i * 3 - 3 + k, start + i * 3 - 2 + k);
    }
  };
  let seed = kind * 1000 + 5;
  const luck = () => chance(seed++, 77);
  if (kind === 0) {
    trunk(5.2, 0.2);
    // Leaves sit in a few round groups, as on real branches.
    const groups = [[0, 6.5, 0, 1.95], [1.3, 5.3, 0.5, 1.7], [-1.2, 5.5, 0.7, 1.7], [0.2, 5.3, -1.35, 1.7], [-0.6, 4.5, -0.5, 1.75], [0.75, 4.4, 1.1, 1.5], [-0.8, 4.3, 1.2, 1.3]];
    for (const [gx, gy, gz, gr] of groups)
      for (let i = 0, n = few ? 2 : 15; i < n; i++) {
        const [a, h] = [luck() * 6.28, luck() * 2 - 1];
        const r = gr * (few ? 0.25 : 0.55 + 0.35 * luck());
        const flat = Math.sqrt(1 - h * h);
        const middle = [gx + Math.cos(a) * flat * r, gy + h * r * 0.8, gz + Math.sin(a) * flat * r];
        const size = few ? gr * 0.98 : 0.62 + 0.35 * luck();
        const face = unit([Math.cos(a) * flat + luck() - 0.5, h * 0.6 + luck() - 0.4, Math.sin(a) * flat + luck() - 0.5]);
        const right = unit(cross(few ? [0, 1, 0] : unit([luck() - 0.5, 1, luck() - 0.5]), face));
        const up = cross(face, right);
        card(middle, right.map((v) => v * size), up.map((v) => v * size), (p) => unit([p[0] - gx * 0.4, (p[1] - 4.6) * 0.9 + 0.4, p[2] - gz * 0.4]), [0.005, 0.49, 0.01, 0.98]);
      }
  } else {
    trunk(few ? 7.5 : 9.4, few ? 0.1 : 0.17);
    const floors = few ? 5 : 19;
    for (let f = 0; f < floors; f++) {
      const t = f / (floors - 1);
      const [y, r] = [1.1 + t * 8.3, (1 - t) ** 0.85 * 2.35 + 0.22];
      const arms = few ? 4 : Math.round(8 - t * 4);
      for (let i = 0; i < arms; i++) {
        const a = ((i + luck() * 0.6) / arms) * 6.28 + f * 2.4;
        const [c, s, drop] = [Math.cos(a), Math.sin(a), 0.22 + 0.38 * luck()];
        const long = r * (0.7 + 0.5 * luck());
        const half = [(c * long) / 2, (-drop * long) / 2, (s * long) / 2];
        const w = long * (few ? 1.05 : 0.42);
        const side = [-s * w, few ? 0 : 0.12 * (luck() - 0.5), c * w];
        // The picture lies with its stem at the trunk.
        card([half[0], y + half[1], half[2]], side, half.map((v) => v * -1), (p) => unit([p[0], 0.7 + (few ? 0.2 : 0), p[2]]), [0.505, 0.243, 0.01, 0.98]);
        card([half[0], y + half[1] - 0.05, half[2]], [0, w * (few ? 0.7 : 0.45), 0], half.map((v) => v * -1), (p) => unit([p[0], 0.4, p[2]]), [0.505, 0.243, 0.01, 0.98]);
      }
    }
  }
  return { points, index };
}

function grassShape() {
  const [points, index] = [[], []];
  for (let i = 0; i < 3; i++) {
    const [c, s, start] = [Math.cos(i * 1.047) * 0.26, Math.sin(i * 1.047) * 0.26, points.length / 5];
    points.push(-c, -0.03, -s, 0.755, 0.98, c, -0.03, s, 0.995, 0.98, c, 0.4, s, 0.995, 0.02, -c, 0.4, -s, 0.755, 0.02);
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  return { points, index };
}

/** Leaves, needles and grass, drawn with a pencil on one picture. */
function leafPicture() {
  const size = 1024;
  const canvas = new OffscreenCanvas(size, size / 2);
  const g = canvas.getContext("2d");
  let seed = 3;
  const luck = () => chance(seed++, 5);
  const leaf = (x, y, long, wide, angle, colour) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(long * 0.5, wide, long, 0);
    g.quadraticCurveTo(long * 0.5, -wide, 0, 0);
    g.fill();
    g.restore();
  };
  const green = (h, l) => `hsl(${h + luck() * 16}, ${27 + luck() * 14}%, ${l + luck() * 11}%)`;
  for (let i = 0; i < 620; i++) {
    const [a, r] = [luck() * 6.28, Math.sqrt(luck()) * 212 * (0.78 + 0.22 * Math.sin(luck() * 40))];
    leaf(252 + Math.cos(a) * r, 256 + Math.sin(a) * r, 26 + luck() * 20, 8 + luck() * 6, luck() * 6.28, green(82, 18 + 12 * (i / 620)));
  }
  g.lineCap = "round";
  const needles = (x0, y0, x1, y1, long, dark) => {
    const n = Math.hypot(x1 - x0, y1 - y0) / 2.2;
    const a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1]) {
        const [x, y] = [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n];
        const b = a + side * (0.75 + luck() * 0.4);
        g.strokeStyle = `hsl(${100 + luck() * 34}, ${22 + luck() * 14}%, ${dark + luck() * 12}%)`;
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(b) * long, y + Math.sin(b) * long);
        g.stroke();
      }
  };
  // The branch comes from below in the picture: that is where the trunk is.
  for (let i = 0; i < 26; i++) {
    const [t, side] = [i / 26, i % 2 ? 1 : -1];
    const long = ((1 - t) * 74 + 16) * (0.75 + 0.4 * luck());
    needles(640, 485 - t * 430, 640 + side * long, 485 - t * 430 - long * (0.5 + 0.5 * luck()), 20, 13);
  }
  needles(640, 505, 640, 22, 22, 15);
  for (let i = 0; i < 85; i++) {
    const x = 790 + luck() * 210;
    const tall = 190 + luck() * 290;
    g.fillStyle = i % 9 ? green(70, 25) : `hsl(46, 32%, ${36 + luck() * 14}%)`;
    const over = (luck() - 0.5) * 95;
    g.beginPath();
    g.moveTo(x - 5, 512);
    g.quadraticCurveTo(x - 2, 512 - tall * 0.6, x + over, 512 - tall);
    g.quadraticCurveTo(x + 5, 512 - tall * 0.55, x + 5, 512);
    g.fill();
  }
  return canvas;
}

/** Four kinds of chance in one picture that repeats without a seam. */
function grainPicture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const wrap = (x, z, scale, from) => {
    // Mixes four copies, so left meets right and top meets bottom.
    const [u, v] = [x / size, z / size];
    const at = (a, b) => layers((a * scale) / size + from, (b * scale) / size + from * 1.7, 5);
    return (at(x, z) * (1 - u) + at(x - size, z) * u) * (1 - v) + (at(x, z - size) * (1 - u) + at(x - size, z - size) * u) * v;
  };
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++)
      [[7, 3], [11, 50], [17, 120], [40, 200]].forEach(([scale, from], i) => {
        data[(z * size + x) * 4 + i] = Math.max(0, Math.min(255, ((wrap(x, z, scale, from) - 0.5) * 2 + 0.5) * 255));
      });
  return { data, size };
}

export class Scene {
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("This browser cannot draw the road");
    this.canvas = canvas;
    this.gl = gl;
    this.fine = Boolean(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    this.programs = Object.fromEntries(Object.entries(shaders).filter(([, code]) => Array.isArray(code)).map(([name, code]) => [name, this.program(code, name)]));
    this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.full = true; // ambient occlusion and the softest shadows, as long as the computer keeps up
    this.frame = gl.createBuffer();
    this.numbers = new Float32Array(16 * 3 + 4 * 4);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frame);
    gl.bufferData(gl.UNIFORM_BUFFER, this.numbers.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.frame);

    const grain = grainPicture();
    this.grain = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.grain);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, grain.size, grain.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, grain.data);
    this.leaves = gl.createTexture();
    const many = sharp ? Math.min(8, gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1;
    const settle = () => {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, many);
    };
    settle();
    gl.bindTexture(gl.TEXTURE_2D, this.leaves);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, leafPicture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    settle();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.shades = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shades);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE, 2);
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
    // Soft shadows also need the plain distances in the same picture.
    this.plain = gl.createSampler();
    for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.NONE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(this.plain, k, v);
    gl.bindSampler(PLACES.indexOf("depths"), this.plain);
    this.shadeFrames = [0, 1].map((layer) => {
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.shades, 0, layer);
      return frame;
    });

    this.empty = gl.createVertexArray();
    this.makeMaterials(sharp && [sharp.TEXTURE_MAX_ANISOTROPY_EXT, many]);

    this.tubes = { ...this.shape(tubeShape(), [4]), many: gl.createBuffer(), data: new Float32Array(MOST_TUBES * 16), count: 0 };
    gl.bindVertexArray(this.tubes.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.tubes.many);
    gl.bufferData(gl.ARRAY_BUFFER, this.tubes.data.byteLength, gl.DYNAMIC_DRAW);
    this.each([4, 4, 4, 4], 1);
    this.trees = [0, 1].map((kind) => [false, true].map((few) => this.buffers(treeShape(kind, few))));
    this.tuft = this.buffers(grassShape());
    this.squares = SIZES.map(({ cells }) => this.grid(cells));
    this.pieces = new Map();
    this.scale = 1;
  }

  // --- small helpers around the graphics chip

  program([vertex, fragment], name) {
    const { gl } = this;
    const made = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(made)}`);
    const block = gl.getUniformBlockIndex(made, "Frame");
    if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(made, block, 0);
    gl.useProgram(made);
    const at = (what) => gl.getUniformLocation(made, what);
    PLACES.forEach((what, i) => gl.uniform1i(at(what), i));
    return { made, at: Object.fromEntries(NUMBERS.map((what) => [what, at(what)])) };
  }

  set(place, kind, texture) {
    this.gl.activeTexture(this.gl.TEXTURE0 + PLACES.indexOf(place));
    this.gl.bindTexture(kind, texture);
  }

  use(name) {
    this.gl.useProgram(this.programs[name].made);
    return this.programs[name].at;
  }

  /** Fill a whole picture: the frame is where it goes. */
  fill(frame, w, h = w) {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, w, h);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Asphalt, grass, stone and more, made once at the start on the graphics chip. */
  makeMaterials(sharp) {
    const { gl } = this;
    const levels = Math.log2(MATERIAL_SIZE) + 1;
    const [paints, shapes] = ["paints", "shapes"].map((place) => {
      const texture = gl.createTexture();
      this.set(place, gl.TEXTURE_2D_ARRAY, texture);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, MATERIAL_SIZE, MATERIAL_SIZE, MATERIALS.length);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ...sharp);
      return texture;
    });
    const { made, at } = this.program(weave, "weave");
    const frame = gl.createFramebuffer();
    MATERIALS.forEach((_, layer) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, paints, 0, layer);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, shapes, 0, layer);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      gl.uniform1i(at.kind, layer);
      this.fill(frame, MATERIAL_SIZE);
    });
    for (const [place, texture] of [["paints", paints], ["shapes", shapes]]) {
      this.set(place, gl.TEXTURE_2D_ARRAY, texture);
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    }
    gl.deleteFramebuffer(frame);
    gl.deleteProgram(made);
    Object.assign(this, { paints, shapes });
  }

  /** The sky for this light, and from it what every surface receives and mirrors. */
  makeSky(height) {
    const { gl, light, road } = this;
    const kind = this.fine ? gl.RGBA16F : gl.RGBA8;
    const sun = unit(light.sun);
    this.sunlight = sunlight(sun, height, light.dust);
    const frame = gl.createFramebuffer();
    const texture = (place, target, size, levels) => {
      const made = gl.createTexture();
      this.set(place, target, made);
      gl.texStorage2D(target, levels, kind, size, target === gl.TEXTURE_2D ? size / 2 : size);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return made;
    };
    const draw = (made, face, level, size, tall) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, face, made, level);
      this.fill(frame, size, tall);
    };
    const sides = (made, at, level, size) => {
      for (let i = 0; i < 6; i++) {
        gl.uniform1i(at.side, i);
        draw(made, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, level, size);
      }
    };
    const programs = [this.program(scatter, "scatter"), this.program(surround(shaders.CLOUDS), "surround"), this.program(soften, "soften")];
    const start = (i) => {
      gl.useProgram(programs[i].made);
      return programs[i].at;
    };
    gl.disable(gl.DEPTH_TEST);

    this.air = texture("air", gl.TEXTURE_2D, 512, 1);
    let at = start(0);
    gl.uniform3fv(at.sun, sun);
    gl.uniform1f(at.high, height);
    gl.uniform1f(at.dust, light.dust);
    this.set("air", gl.TEXTURE_2D, null);
    draw(this.air, gl.TEXTURE_2D, 0, 512, 256);
    this.set("air", gl.TEXTURE_2D, this.air);

    this.set("grain", gl.TEXTURE_2D, this.grain);
    const around = texture("around", gl.TEXTURE_CUBE_MAP, 128, 8);
    at = start(1);
    gl.uniform3fv(at.sun, sun);
    gl.uniform3fv(at.sunlight, this.sunlight);
    gl.uniform3fv(at.land, road.land.sea ? [0.05, 0.07, 0.07] : [0.075, 0.08, 0.045]);
    sides(around, at, 0, 128);
    this.set("around", gl.TEXTURE_CUBE_MAP, around);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);

    at = start(2);
    this.soft = texture("soft", gl.TEXTURE_CUBE_MAP, 16, 1);
    gl.uniform1f(at.rough, -1);
    sides(this.soft, at, 0, 16);
    this.shine = texture("shine", gl.TEXTURE_CUBE_MAP, 64, 6);
    for (let level = 0; level < 6; level++) {
      gl.uniform1f(at.rough, level / 5);
      sides(this.shine, at, level, 64 >> level);
    }
    this.set("around", gl.TEXTURE_CUBE_MAP, null);
    gl.deleteTexture(around);
    gl.deleteFramebuffer(frame);
    programs.forEach(({ made }) => gl.deleteProgram(made));
  }

  buffers({ points, index }) {
    const { gl } = this;
    gl.bindVertexArray(null);
    const [vertex, order] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, vertex);
    gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(points), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from(index), gl.STATIC_DRAW);
    return { vertex, order, size: index.length };
  }

  /** How the numbers lie in the buffer. After the first ones, they are the same for a whole tree or tube. */
  each(sizes, first) {
    const { gl } = this;
    const stride = sizes.reduce((sum, n) => sum + n, 0) * 4;
    let at = 0;
    sizes.forEach((size, i) => {
      gl.enableVertexAttribArray(first + i);
      gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride, at);
      gl.vertexAttribDivisor(first + i, first ? 1 : 0);
      at += size * 4;
    });
  }

  shape(what, sizes) {
    const { gl } = this;
    const made = what.vertex ? what : this.buffers(what);
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, made.vertex);
    this.each(sizes, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, made.order);
    return { array, size: made.size };
  }

  grid(cells) {
    const { gl } = this;
    const index = new Uint16Array(cells * cells * 6);
    for (let k = 0, o = 0; k < cells; k++)
      for (let i = 0; i < cells; i++, o += 6) {
        const a = k * (cells + 1) + i;
        index.set([a, a + cells + 1, a + 1, a + 1, a + cells + 1, a + cells + 2], o);
      }
    const order = gl.createBuffer();
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    return { order, size: index.length };
  }

  // --- the road and the land

  /** Start on a road. Ready when the land around the first metres is there. */
  open(road, light) {
    this.road = road;
    this.light = LIGHT[light] ?? LIGHT.noon;
    this.makeRoad();
    this.worker = new Worker(new URL("./land.js", import.meta.url), { type: "module" });
    const { x, y, z, n, loop, land } = road;
    this.worker.postMessage({ road: { x, y, z, n, loop, land } });
    this.asked = new Set();
    this.arrived = [];
    this.wearSkin();
    const begin = spot(road, 0);
    this.makeSky(Math.max(0, begin.y));
    return new Promise((done, fail) => {
      this.worker.onerror = (event) => fail(new Error(event.message || "The land could not be made"));
      this.worker.onmessage = ({ data }) => {
        if (data) this.arrived.push(data);
        if (this.started) return;
        this.settle(Infinity);
        this.want(begin);
        if (!this.asked.size && this.bodies) {
          this.started = true;
          done();
        }
      };
      this.want(begin);
    });
  }

  /** The body of the riders, made while the land is made: one with all details, and one for far away and for shadows. */
  wearSkin() {
    const { gl } = this;
    this.model = new Worker(new URL("./person.js", import.meta.url), { type: "module" });
    const failed = (event) => {
      console.warn("No riders:", event.message);
      this.bodies = [];
      this.worker?.onmessage?.({ data: null });
    };
    this.model.onerror = failed;
    this.model.onmessage = ({ data }) => {
      this.bodies = data.map(({ numbers, index, parts }) => {
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.STATIC_DRAW);
        this.each(LAYOUT, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        return { array, size: index.length, parts };
      });
      this.model.terminate();
      this.worker?.onmessage?.({ data: null });
    };
  }

  /** Ask for the closest pieces that are not here yet, a few at a time. */
  want({ x, z }) {
    if (this.asked.size > 2) return;
    const missing = [];
    SIZES.forEach(({ size, reach }, level) => {
      const far = reach + (level ? size * 0.2 : 110);
      const span = Math.ceil(far / size);
      const [cx, cz] = [Math.floor(x / size), Math.floor(z / size)];
      for (let i = -span; i <= span; i++)
        for (let k = -span; k <= span; k++) {
          const [ix, iz] = [cx + i, cz + k];
          const d = Math.hypot(Math.max(ix * size - x, 0, x - (ix + 1) * size), Math.max(iz * size - z, 0, z - (iz + 1) * size));
          const name = `${level}/${ix}/${iz}`;
          if (d < far && !this.pieces.has(name) && !this.asked.has(name)) missing.push([d / reach, name, level, ix, iz]);
        }
    });
    missing.sort((a, b) => a[0] - b[0]);
    for (const [, name, ...want] of missing.slice(0, 4 - this.asked.size)) {
      this.asked.add(name);
      this.worker.postMessage({ want });
    }
    // Forget what is far behind.
    for (const [name, piece] of this.pieces) if (this.away(piece, x, z) > SIZES[piece.level].reach * 1.5 + 200) this.drop(name, piece);
  }

  away({ level, ix, iz }, x, z) {
    const { size } = SIZES[level];
    return Math.hypot(Math.max(ix * size - x, 0, x - (ix + 1) * size), Math.max(iz * size - z, 0, z - (iz + 1) * size));
  }

  /** Give new land to the graphics chip. One piece each time, so no picture comes late. */
  settle(most = 1) {
    const { gl } = this;
    for (let i = 0; i < most && this.arrived.length; i++) {
      const { points, trees, grass, ...piece } = this.arrived.shift();
      const name = `${piece.level}/${piece.ix}/${piece.iz}`;
      this.asked.delete(name);
      const own = [];
      const buffer = (data) => {
        const made = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, made);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        own.push(made);
        return made;
      };
      piece.array = gl.createVertexArray();
      gl.bindVertexArray(piece.array);
      buffer(points);
      this.each([3, 3, 1], 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.squares[piece.level].order);
      piece.trees = [];
      if (trees?.data.length) {
        gl.bindVertexArray(null);
        const many = buffer(trees.data);
        [trees.leafy, trees.needles].forEach((count, kind) => {
          if (!count) return;
          const shape = this.shape(this.trees[kind][piece.level], [3, 3, 2]);
          gl.bindBuffer(gl.ARRAY_BUFFER, many);
          const from = kind ? trees.leafy * TREE * 4 : 0;
          [[3, 4, 0], [4, 2, 16]].forEach(([at, size, offset]) => {
            gl.enableVertexAttribArray(at);
            gl.vertexAttribPointer(at, size, gl.FLOAT, false, TREE * 4, from + offset);
            gl.vertexAttribDivisor(at, 1);
          });
          piece.trees.push({ ...shape, count });
        });
      }
      if (grass?.length) {
        gl.bindVertexArray(null);
        const many = buffer(grass);
        const shape = this.shape(this.tuft, [3, 2]);
        gl.bindBuffer(gl.ARRAY_BUFFER, many);
        this.each([4, 1], 2);
        piece.grass = { ...shape, count: grass.length / TUFT };
      }
      gl.bindVertexArray(null);
      piece.own = own;
      this.pieces.set(name, piece);
    }
  }

  drop(name, piece) {
    const { gl } = this;
    piece.own.forEach((buffer) => gl.deleteBuffer(buffer));
    [piece, ...piece.trees, ...(piece.grass ? [piece.grass] : [])].forEach(({ array }) => gl.deleteVertexArray(array));
    this.pieces.delete(name);
  }

  makeRoad() {
    const { gl, road } = this;
    const { n, loop } = road;
    const rows = loop ? n + 1 : n;
    // A little wider and lower at the sides, so the edge goes into the land.
    const across = [[-HALF - 0.55, -0.42], [-HALF, 0], [0, 0.035], [HALF, 0], [HALF + 0.55, -0.42]];
    const points = new Float32Array(rows * across.length * 8);
    let o = 0;
    for (let r = 0; r < rows; r++) {
      const i = r % n;
      const [a, b] = loop ? [(i - 1 + n) % n, (i + 1) % n] : [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
      const [dx, dy, dz] = [road.x[b] - road.x[a], road.y[b] - road.y[a], road.z[b] - road.z[a]];
      const long = Math.hypot(dx, dz) || 1;
      const [rx, rz] = [-dz / long, dx / long];
      const up = unit([(-dx * dy) / (long * long), 1, (-dz * dy) / (long * long)]);
      for (const [side, drop] of across) {
        points.set([road.x[i] + rx * side, road.y[i] + drop, road.z[i] + rz * side, ...up, side, r * STEP], o);
        o += 8;
      }
    }
    const w = across.length;
    const index = new Uint32Array((rows - 1) * (w - 1) * 6);
    for (let r = 0, k = 0; r < rows - 1; r++)
      for (let i = 0; i < w - 1; i++, k += 6) {
        const a = r * w + i;
        index.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], k);
      }
    this.way = { array: gl.createVertexArray(), rows, each: (w - 1) * 6 };
    gl.bindVertexArray(this.way.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    this.each([3, 3, 2], 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    if (road.land.sea) {
      // Rings that get wider further away: enough points for each wave close by.
      const [ring, order, round] = [[], [], 140];
      for (let r = 1, k = 0; r < 12000; r *= 1.047, k++)
        for (let i = 0; i <= round; i++) {
          ring.push(Math.cos((i / round) * 6.2832) * (k && r), Math.sin((i / round) * 6.2832) * (k && r));
          const at = k * (round + 1) + i;
          if (k && i) order.push(at, at - 1, at - round - 1, at - 1, at - round - 2, at - round - 1);
        }
      this.water = this.shape({ points: ring, index: order }, [2]);
    }
    this.furniture = this.placePosts();
  }

  /** Posts along the road, a rail where it turns sharply, and an arch at the start. */
  placePosts() {
    const { road } = this;
    const groups = new Map();
    const add = (s, ...tube) => {
      const key = Math.floor(s / 100);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(tube);
    };
    const at = (i, side, up) => {
      const n = road.n;
      const [a, b] = road.loop ? [(i - 1 + n) % n, (i + 1) % n] : [Math.max(0, i - 1), Math.min(n - 1, i + 1)];
      const [dx, dz] = [road.x[b] - road.x[a], road.z[b] - road.z[a]];
      const long = Math.hypot(dx, dz) || 1;
      const k = ((i % n) + n) % n;
      return [road.x[k] - (dz / long) * side, road.y[k] + up, road.z[k] + (dx / long) * side];
    };
    const [WHITE, DARK, STEEL] = [[0.62, 0.62, 0.6], [0.03, 0.03, 0.03], [0.5, 0.51, 0.53]];
    for (let i = 0; i < road.n; i++) {
      const s = i * STEP;
      // Outside of a sharp corner: that is where the hill drops away.
      const sharp = Math.abs(road.turn[i]) > 1 / 55 ? -Math.sign(road.turn[i]) : 0;
      if (sharp && i < road.n - 1) {
        const side = sharp * (HALF + 0.75);
        add(s, at(i, side, 0.62), at(i + 1, side, 0.62), 0.05, 0.05, STEEL, 2.42, [0, 1, 0], 3);
        if (i % 2) add(s, at(i, side, -0.4), at(i, side, 0.66), 0.045, 0.045, STEEL, 2.5, [0, 0, 1], 1);
      } else if (i % 20 === 0)
        for (const side of [-HALF - 0.8, HALF + 0.8]) {
          add(s, at(i, side, -0.3), at(i, side, 0.82), 0.055, 0.05, WHITE, 1.6, [0, 0, 1], 1);
          add(s, at(i, side, 0.66), at(i, side, 0.74), 0.056, 0.055, DARK, 1.5, [0, 0, 1], 1);
        }
    }
    const top = 4.6;
    for (const side of [-HALF - 0.9, HALF + 0.9]) add(0, at(1, side, -0.3), at(1, side, top), 0.13, 0.13, DARK, 1.5, [0, 0, 1], 1);
    add(0, at(1, -HALF - 0.9, top - 0.35), at(1, HALF + 0.9, top - 0.35), 0.16, 0.16, [0.75, 0.76, 0.74], 1.5, [0, 1, 0], 2.4);
    return groups;
  }

  // --- one picture

  size() {
    const { gl, canvas } = this;
    const most = Math.sqrt(ENOUGH / Math.max(1, canvas.clientWidth * canvas.clientHeight));
    const ratio = Math.min(2, devicePixelRatio || 1, most) * this.scale;
    const [w, h] = [Math.max(320, Math.round(canvas.clientWidth * ratio)), Math.max(180, Math.round(canvas.clientHeight * ratio))];
    if (canvas.width === w && canvas.height === h && this.target) return;
    [canvas.width, canvas.height] = [w, h];
    if (this.target) {
      const { renders, pictures, many, one, halves } = this.target;
      renders.forEach((old) => gl.deleteRenderbuffer(old));
      pictures.forEach((old) => gl.deleteTexture(old));
      [many, one, ...halves].forEach((old) => gl.deleteFramebuffer(old));
    }
    const kind = this.fine ? gl.RGBA16F : gl.RGBA8;
    const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, kind, gl.SAMPLES)[0] ?? 0);
    const [many, one, raw, calm] = [0, 0, 0, 0].map(() => gl.createFramebuffer());
    const renders = [[kind, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, place]) => {
      const made = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, made);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, many);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, place, gl.RENDERBUFFER, made);
      return made;
    });
    const half = [w >> 1, h >> 1];
    const pictures = [
      ["picture", kind, w, h, gl.NEAREST, one, gl.COLOR_ATTACHMENT0],
      ["depth", gl.DEPTH_COMPONENT24, w, h, gl.NEAREST, one, gl.DEPTH_ATTACHMENT],
      ["gap", gl.R8, ...half, gl.LINEAR, raw, gl.COLOR_ATTACHMENT0],
      ["gap", gl.R8, ...half, gl.LINEAR, calm, gl.COLOR_ATTACHMENT0],
    ].map(([place, format, wide, tall, filter, frame, part]) => {
      const made = gl.createTexture();
      this.set(place, gl.TEXTURE_2D, made);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, wide, tall);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, part, gl.TEXTURE_2D, made, 0);
      return made;
    });
    this.target = { renders, pictures, many, one, halves: [raw, calm], half };
  }

  /** Around the rider, and in steps of whole shadow points, so shadows do not crawl. */
  shadeBox(middle, reach, ahead, front) {
    const sun = unit(this.light.sun);
    const at = middle.map((v, i) => v + front[i] * ahead);
    const { right, top } = watch(sun, [0, 0, 0]);
    const step = (2 * reach) / SHADE;
    const snap = (axis) => {
      const d = dot(axis, at);
      return Math.round(d / step) * step - d;
    };
    const [a, b] = [snap(right), snap(top)];
    const to = at.map((v, i) => v + right[i] * a + top[i] * b);
    const eye = to.map((v, i) => v + sun[i]);
    // "watch" looks along the sun, and the box goes the same way to both sides of the middle.
    const { view } = watch(eye, to);
    view[14] += 1;
    return times(box(reach, reach * 3 + 60), view);
  }

  draw({ riders, camera, time }) {
    const { gl, road, light, programs } = this;
    if (gl.isContextLost()) return;
    this.size();
    const you = riders[0];
    this.want(you);
    this.settle();

    // everything that moves, and the posts close by
    const { tubes } = this;
    let count = 0;
    const people = [];
    for (const rider of riders) {
      if (Math.hypot(rider.x - you.x, rider.z - you.z) > 400) continue;
      const parts = bike(rider);
      if (count + parts.length < MOST_TUBES) count = put(parts, rider, tubes.data, count);
      const eyes = camera.eyes && rider === you;
      const far = Math.hypot(rider.x - camera.eye[0], rider.y - camera.eye[1], rider.z - camera.eye[2]);
      const bones = (about) => moved(pose(about), rider, new Float32Array(BONES.length * 12));
      const whole = bones(rider);
      people.push({ eyes, model: this.bodies[far > 14 ? 1 : 0], whole, bones: eyes ? bones({ ...rider, eyes }) : whole, kit: rider.kit });
    }
    const moves = count;
    const here = Math.floor(you.along / 100);
    const groups = Math.ceil(road.length / 100);
    for (let k = -2; k <= 4; k++) {
      const key = road.loop ? (here + k * (you.way ?? 1) + groups) % groups : here + k * (you.way ?? 1);
      for (const [a, b, ra, rb, colour, shine, side, wide] of this.furniture.get(key) ?? []) {
        if (count >= MOST_TUBES) break;
        tubes.data.set([...a, ra, ...b, rb, ...colour, shine, ...side, wide], count++ * 16);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, tubes.many);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, tubes.data, 0, count * 16);

    // where we look
    const wide = this.canvas.width / this.canvas.height;
    const tall = Math.tan(((camera.angle ?? 55) * Math.PI) / 360) * Math.max(1, Math.min(1.5, 1.2 / wide));
    const { right, top, back, view } = watch(camera.eye, camera.to, camera.up);
    const seen = times(lens(tall, wide, ...LENS), view);
    const front = [you.fx, 0, you.fz];
    const middle = [you.x, you.y, you.z];
    const sun = unit(light.sun);
    this.numbers.set(seen, 0);
    this.numbers.set(this.shadeBox(middle, 14, 6, front), 16);
    this.numbers.set(this.shadeBox(middle, 150, 95, front), 32);
    this.numbers.set([...camera.eye, time, ...sun, light.dust, ...this.sunlight, 0, road.land.snow ?? 9999, road.land.sea ? 1 : 0, camera.wind ?? 1, this.full ? 1 : 0], 48);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frame);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.numbers);

    // Is a ball around this piece in view? The land rises and falls, so take it large.
    const visible = ({ level, ix, iz, low, high }) => {
      const { size } = SIZES[level];
      const m = [(ix + 0.5) * size, (low + high) / 2 + 3, (iz + 0.5) * size];
      const r = Math.hypot(size * 0.71, (high - low) / 2 + 8);
      const v = minus(m, camera.eye);
      const deep = -dot(v, back);
      if (deep < -r) return false;
      const [w, h] = [tall * wide, tall];
      return Math.abs(dot(v, right)) - r * Math.hypot(1, w) < Math.max(0, deep) * w && Math.abs(dot(v, top)) - r * Math.hypot(1, h) < Math.max(0, deep) * h;
    };
    const near = [...this.pieces.values()].map((piece) => ({ piece, d: this.away(piece, camera.eye[0], camera.eye[2]) })).sort((a, b) => a.d - b.d);
    const inView = near.filter(({ piece, d }) => d < SIZES[piece.level].reach && visible(piece));

    const use = (name) => this.use(name);
    const { target, canvas } = this;
    const [picture, depth, raw, calm] = target.pictures;
    this.set("grain", gl.TEXTURE_2D, this.grain);
    this.set("leaves", gl.TEXTURE_2D, this.leaves);
    this.set("air", gl.TEXTURE_2D, this.air);
    this.set("soft", gl.TEXTURE_CUBE_MAP, this.soft);
    this.set("shine", gl.TEXTURE_CUBE_MAP, this.shine);
    this.set("paints", gl.TEXTURE_2D_ARRAY, this.paints);
    this.set("shapes", gl.TEXTURE_2D_ARRAY, this.shapes);
    this.set("depth", gl.TEXTURE_2D, null);
    const paint = ({ array, size, count: many }) => {
      gl.bindVertexArray(array);
      gl.drawElementsInstanced(gl.TRIANGLES, size, gl.UNSIGNED_SHORT, 0, many);
    };

    // shadows
    for (const place of ["shades", "depths"]) this.set(place, gl.TEXTURE_2D_ARRAY, null);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6, 3);
    gl.viewport(0, 0, SHADE, SHADE);
    this.shadeFrames.forEach((frame, layer) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1i(use("tubeShade").layer, layer);
      paint({ ...tubes, count });
      const shade = use("bodyShade");
      gl.uniform1i(shade.layer, layer);
      if (this.bodies[1]) {
        gl.bindVertexArray(this.bodies[1].array);
        for (const { whole } of people) {
          gl.uniform4fv(shade.moved, whole);
          gl.drawElements(gl.TRIANGLES, this.bodies[1].size, gl.UNSIGNED_INT, 0);
        }
      }
      gl.uniform1i(use("treeShade").layer, layer);
      for (const { piece, d } of near) if (piece.level === 0 && d < (layer ? 230 : 45)) piece.trees.forEach(paint);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
    for (const place of ["shades", "depths"]) this.set(place, gl.TEXTURE_2D_ARRAY, this.shades);

    // the picture itself, from close by to far away
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.many);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(use("tube").moves, moves);
    paint({ ...tubes, count });
    const skin = use("body");
    for (const { model, bones, kit, eyes } of people) {
      if (!model) continue;
      gl.bindVertexArray(model.array);
      gl.uniform4fv(skin.moved, bones);
      gl.uniform3fv(skin.kit, ["jersey", "band", "shorts", "helmet", "shoes", "hair", "skin"].flatMap((what) => kit[what]));
      // Through your own eyes you only see your arms.
      for (const [from, size] of eyes ? [model.parts.arms, model.parts.hand] : [[0, model.size]]) gl.drawElements(gl.TRIANGLES, size, gl.UNSIGNED_INT, from * 4);
    }
    use("road");
    gl.bindVertexArray(this.way.array);
    this.roadParts(you, (from, rows) => gl.drawElements(gl.TRIANGLES, rows * this.way.each, gl.UNSIGNED_INT, from * this.way.each * 4));

    const hole = use("land").hole;
    gl.enable(gl.CULL_FACE);
    for (const { piece } of inView) {
      const inner = piece.level ? SIZES[piece.level - 1].reach - 6 : 0;
      gl.uniform2f(hole, inner, SIZES[piece.level].reach);
      gl.bindVertexArray(piece.array);
      gl.drawElements(gl.TRIANGLES, this.squares[piece.level].size, gl.UNSIGNED_SHORT, 0);
    }
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    const show = use("tree").show;
    for (const { piece } of inView) {
      if (piece.level > 1) continue;
      gl.uniform2f(show, piece.level ? SIZES[0].reach - 40 : 0, piece.level ? 1500 : SIZES[0].reach - 40);
      piece.trees.forEach(paint);
    }
    use("grass");
    for (const { piece, d } of inView) if (piece.grass && d < GRASS_REACH) paint(piece.grass);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

    const all = [0, 0, canvas.width, canvas.height];
    /** From four points for each spot on the screen to one, so it can be read. */
    const flatten = (what) => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.many);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target.one);
      gl.blitFramebuffer(...all, ...all, what, gl.NEAREST);
    };
    if (this.water) {
      flatten(gl.DEPTH_BUFFER_BIT); // the water has to know how deep the bottom is
      this.set("depth", gl.TEXTURE_2D, depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.many);
      gl.uniform2fv(use("sea").lens, LENS);
      paint({ ...this.water, count: 1 });
      this.set("depth", gl.TEXTURE_2D, null);
    }
    const look = [...right.map((v) => v * tall * wide), ...top.map((v) => v * tall), ...back.map((v) => -v)];
    gl.uniformMatrix3fv(use("sky").look, false, look);
    gl.bindVertexArray(this.empty);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    flatten(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // from here on only whole pictures
    gl.disable(gl.DEPTH_TEST);
    this.set("depth", gl.TEXTURE_2D, depth);
    if (this.full) {
      for (const [name, frame] of [["gaps", target.halves[0]], ["calm", target.halves[1]]]) {
        const at = use(name);
        gl.uniform2fv(at.lens, LENS);
        gl.uniformMatrix3fv(at.look, false, look);
        this.set("gap", gl.TEXTURE_2D, name === "calm" ? raw : null);
        this.fill(frame, ...target.half);
      }
      this.set("gap", gl.TEXTURE_2D, calm);
    }
    this.set("picture", gl.TEXTURE_2D, picture);
    // Nothing smears when you turn to another camera or come back after a while.
    const { last } = this;
    const passed = last ? time - last.time : 0;
    const smooth = !this.still && passed > 0.001 && passed < 0.12 && last.angle === camera.angle && Math.hypot(...minus(last.eye, camera.eye)) < 3;
    const at = use("finish");
    gl.uniform1f(at.light, light.light);
    gl.uniform2fv(at.lens, LENS);
    gl.uniformMatrix3fv(at.look, false, look);
    gl.uniform3fv(at.stand, camera.eye);
    gl.uniform1f(at.full, this.full ? 1 : 0);
    gl.uniform1f(at.shutter, smooth ? SHUTTER / passed : 0);
    gl.uniformMatrix4fv(at.last, false, last?.seen ?? seen);
    this.fill(null, canvas.width, canvas.height);
    this.last = { seen, time, eye: camera.eye, angle: camera.angle };
    gl.bindVertexArray(null);
  }

  /** The parts of the road that can be seen from here. On a pass that is also the road above you. */
  roadParts({ x, z }, paint) {
    const { road, way } = this;
    const each = 40;
    let from = -1;
    for (let r = 0; r < way.rows - 1; r += each) {
      const i = Math.min(r + each / 2, way.rows - 1) % road.n;
      const close = Math.hypot(road.x[i] - x, road.z[i] - z) < 2200;
      if (close && from < 0) from = r;
      if (!close && from >= 0) {
        paint(from, r - from);
        from = -1;
      }
    }
    if (from >= 0) paint(from, way.rows - 1 - from);
  }

  close() {
    this.worker?.terminate();
    this.model?.terminate();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
