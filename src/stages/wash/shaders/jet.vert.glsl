varying float vT;

void main() {
  vT = uv.x;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
