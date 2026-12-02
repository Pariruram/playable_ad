uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uAlpha;
uniform float uTime;
uniform float uDash;

varying float vT;

void main() {
  if (uDash > 0.0) {
    float pattern = fract(vT * 8.0 - uTime * 0.9);
    if (pattern > 0.5) {
      discard;
    }
  }
  vec3 color = mix(uColorA, uColorB, clamp(vT, 0.0, 1.0));
  gl_FragColor = vec4(color, uAlpha);
}
