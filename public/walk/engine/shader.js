// Pieces of graphics code that more than one material needs.

// Tells the pixel shader where on campus each pixel is, as vP. It still has to say `varying vec3 vP;` itself.
export function passPlace(shader) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (modelMatrix * vec4(position, 1.)).xyz;')
}
