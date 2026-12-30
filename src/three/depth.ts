/**
 * Ekran kartı derinlik karşılaştırmasını (sampler2DShadow) doğru yapıyor mu? Bir noktalık çizimle sınar.
 * iOS simülatörünün kartı hep "gölgede" der ve fenerin ışığı kaybolur; öyle bir kartta sahne karşılaştırmayı gölgelendiricide yapan BasicShadowMap'e geçer.
 */
export function comparesDepth(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2"); if (!gl) return true;
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, "void main() { gl_Position = vec4(0., 0., 0., 1.); gl_PointSize = 9.; }"],
    [gl.FRAGMENT_SHADER, "precision highp float; precision highp sampler2DShadow; uniform sampler2DShadow map; out vec4 color; void main() { color = vec4(texture(map, vec3(.5))); }"],
  ] as const) { const shader = gl.createShader(type)!; gl.shaderSource(shader, "#version 300 es\n" + source); gl.compileShader(shader); gl.attachShader(program, shader); }
  gl.linkProgram(program); gl.useProgram(program);
  // En uzak derinlik (1) yüklenir; yarı derinlikteki bir nokta aydınlık çıkmalı.
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT16, 1, 1, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, new Uint16Array([65535]));
  for (const [name, value] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  gl.viewport(0, 0, 1, 1); gl.drawArrays(gl.POINTS, 0, 1);
  const pixel = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return pixel[0]! > 127;
}
