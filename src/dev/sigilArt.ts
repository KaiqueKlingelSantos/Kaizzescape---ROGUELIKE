import { BRUSH } from './sigilPaint';
import { PALETTES, SIGIL_SCENES } from './sigilScenes';

/**
 * Dev page `sigil-art.html`: paints one sigil per call and hands it back as a data URL (`e2e/sigil-art.mjs` writes the
 * files). Every pixel averages `AA × AA` samples of a frame that is itself twice the output size.
 */
const AA = 3;
const VERT = `#version 300 es
in vec2 a; out vec2 vUv; void main() { vUv = a; gl_Position = vec4(a, 0.0, 1.0); }`;

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'compile failed');
  return s;
}

function paint(id: string, size: number): string {
  const scene = SIGIL_SCENES[id];
  if (!scene) throw new Error(`no scene for ${id}`);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, alpha: false })!;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, `${BRUSH}\nvoid main() { vec2 p = vUv + uJitter; vec3 col = vec3(0.0); ${scene.body}\n finish(col, p); }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link failed');
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0);
  const v3 = (n: string, v: number[]) => gl.uniform3f(gl.getUniformLocation(prog, n), v[0], v[1], v[2]);
  const a = PALETTES[scene.pal];
  const b = PALETTES[scene.pal2 ?? scene.pal];
  v3('uDeep', a.deep); v3('uMid', a.mid); v3('uHot', a.hot); v3('uCore', [1.25, 1.22, 1.15]);
  v3('uBack', a.back ?? a.mid); v3('uMid2', b.mid); v3('uHot2', b.hot);
  gl.viewport(0, 0, size, size);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
  const jitter = gl.getUniformLocation(prog, 'uJitter');
  for (let i = 0; i < AA * AA; i++) {
    gl.blendColor(0, 0, 0, 1 / (i + 1)); // running average of the samples
    gl.uniform2f(jitter, ((i % AA) + 0.5 - AA / 2) / AA * (2 / size), (Math.floor(i / AA) + 0.5 - AA / 2) / AA * (2 / size));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const url = canvas.toDataURL('image/webp', 0.9);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return url;
}

(window as unknown as { __kzsArt: unknown }).__kzsArt = { ids: Object.keys(SIGIL_SCENES), paint };
