// A single stream of (x, y, radius, opacity) for the wave and the white car dots.
// Static artwork lives in separate layers and never crosses the GPU bus per frame.
const vertex = `#version 300 es
layout(location=0) in vec4 point;
uniform vec2 viewport;
uniform float scale;
uniform vec3 leftColor, rightColor;
uniform int waveCount;
out vec4 tint;
out float radius;
void main() {
  vec2 uv = point.xy / viewport;
  gl_Position = vec4(uv * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
  radius = point.z * scale;
  gl_PointSize = 2. * radius + 1.;
  vec3 color = gl_VertexID < waveCount
    ? mix(leftColor, rightColor, clamp(uv.x, 0., 1.)) : vec3(1.);
  tint = vec4(color, point.w);
}`;

const fragment = `#version 300 es
precision highp float;
in vec4 tint;
in float radius;
out vec4 pixel;
void main() {
  float distancePx = length(gl_PointCoord - .5) * (2. * radius + 1.);
  float coverage = clamp(radius + .5 - distancePx, 0., 1.);
  pixel = vec4(tint.rgb, tint.a * coverage);
}`;

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function accelerated(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", {
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const count = uniform("waveCount");
  const buffer = gl.createBuffer();
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );

  return {
    resize(w: number, h: number, capacity: number) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniform("viewport"), w, h);
      gl.uniform1f(uniform("scale"), canvas.width / w);
      gl.bufferData(gl.ARRAY_BUFFER, capacity, gl.DYNAMIC_DRAW);
    },
    colors(left: string, right: string) {
      gl.uniform3fv(uniform("leftColor"), rgb(left));
      gl.uniform3fv(uniform("rightColor"), rgb(right));
    },
    draw(data: Float32Array, used: number, waves: number) {
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!used) return;
      gl.uniform1i(count, waves / 4);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, used);
      gl.drawArrays(gl.POINTS, 0, used / 4);
    },
    destroy() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}

// WebGL can be disabled or unavailable. Keep the fallback free of path tessellation.
function basic(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let gradient: CanvasGradient | string, width: number, height: number;
  return {
    resize(w: number, h: number) {
      width = w;
      height = h;
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    },
    colors(left: string, right: string) {
      if (left === right) gradient = left;
      else {
        gradient = ctx.createLinearGradient(0, 0, width, 0);
        gradient.addColorStop(0, left);
        gradient.addColorStop(1, right);
      }
    },
    draw(data: Float32Array, used: number, waves: number) {
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = gradient;
      for (let i = 0; i < used; i += 4) {
        if (i === waves) ctx.fillStyle = "#fff";
        const r = data[i + 2] * 0.88;
        ctx.globalAlpha = data[i + 3];
        ctx.fillRect(data[i] - r, data[i + 1] - r, r * 2, r * 2);
      }
    },
    destroy() {
      canvas.width = 0;
    },
  };
}

export function dotRenderer(onLoss: () => void, forceBasic = false) {
  let canvas = document.createElement("canvas");
  const gpu = !forceBasic && accelerated(canvas);
  if (!gpu) canvas = document.createElement("canvas");
  const renderer = gpu || basic(canvas);
  if (gpu) canvas.addEventListener("webglcontextlost", onLoss);
  return {
    ...renderer,
    canvas,
    accelerated: !!gpu,
    destroy() {
      canvas.removeEventListener("webglcontextlost", onLoss);
      renderer.destroy();
    },
  };
}
