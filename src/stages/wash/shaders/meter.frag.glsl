uniform vec2 uSize;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uProgress;
uniform float uVisible;

varying vec2 vUv;

void main() {
  vec2 p = vec2(vUv.x * uSize.x, (1.0 - vUv.y) * uSize.y);
  vec2 q = (p - uCenter) / max(uRadius, 1.0);
  float r = length(q);
  if (r > 1.06 || uVisible <= 0.001) {
    discard;
  }

  float angle = fract((atan(q.y, q.x) + 3.14159265 * 0.5) / (2.0 * 3.14159265));
  float progress = clamp(uProgress / 100.0, 0.0, 1.0);

  float glow = (1.0 - smoothstep(0.98, 1.06, r)) * 0.22;
  float rim = smoothstep(0.78, 0.80, r) * (1.0 - smoothstep(0.98, 1.0, r));
  float face = 1.0 - smoothstep(0.78, 0.80, r);
  float ticks = smoothstep(0.82, 0.83, r) * (1.0 - smoothstep(0.95, 0.96, r)) *
    step(0.5, fract(angle * 52.0));
  float arc = smoothstep(0.86, 0.87, r) * (1.0 - smoothstep(0.96, 0.97, r)) *
    step(angle, progress);

  vec3 color = vec3(0.025, 0.09, 0.13);
  color = mix(color, vec3(0.11, 0.28, 0.35), face);
  color = mix(color, vec3(0.35, 0.83, 0.9), rim);
  color = mix(color, vec3(0.55, 0.92, 0.96), ticks * 0.45);
  color = mix(color, vec3(0.32, 0.98, 1.0), arc);
  color += vec3(0.02, 0.11, 0.15) * glow;

  float alpha = max(max(face * 0.94, rim * 0.95), max(ticks * 0.5, arc));
  gl_FragColor = vec4(color, alpha * uVisible);
}
