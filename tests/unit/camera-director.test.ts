import { describe, expect, it } from "vitest";
import { CAMERA } from "../../src/config";
import { CameraDirector } from "../../src/camera/director";

const finiteCamera = (director: CameraDirector): void => {
  const { camera } = director;
  for (const value of [
    camera.position.x,
    camera.position.y,
    camera.position.z,
    camera.quaternion.x,
    camera.quaternion.y,
    camera.quaternion.z,
    camera.quaternion.w,
    director.look.x,
    director.look.y,
    director.look.z,
  ]) {
    expect(Number.isFinite(value)).toBe(true);
  }
};

describe("CameraDirector", () => {
  it("constructs the configured camera and a finite look target", () => {
    const director = new CameraDirector();
    expect(director.camera.isPerspectiveCamera).toBe(true);
    expect(director.camera.fov).toBe(CAMERA.fov);
    expect(director.camera.near).toBe(CAMERA.near);
    expect(director.camera.far).toBe(CAMERA.far);
    finiteCamera(director);
    director.dispose();
  });

  it("applies an authored pose instantly under reduced motion", () => {
    const director = new CameraDirector();
    director.play("turn", { reducedMotion: true });
    finiteCamera(director);
    director.dispose();
  });

  it("moves the camera while an authored pose is playing", () => {
    const director = new CameraDirector();
    const before = director.camera.position.clone();
    director.play("turn");
    director.update(0.2, 200);
    director.update(0.2, 400);
    expect(director.camera.position.distanceTo(before)).toBeGreaterThan(0.001);
    finiteCamera(director);
    director.dispose();
  });

  it("freezes the camera after stop() (finale takes direct control)", () => {
    const director = new CameraDirector();
    director.play("turn");
    director.update(0.2, 200);
    director.stop();
    const position = director.camera.position.clone();
    const quaternion = director.camera.quaternion.clone();

    director.update(0.5, 500);

    expect(director.camera.position.equals(position)).toBe(true);
    expect(director.camera.quaternion.equals(quaternion)).toBe(true);
    director.dispose();
  });

  it("updates aspect on setViewport without jumping a stopped pose", () => {
    const director = new CameraDirector();
    director.stop();
    const position = director.camera.position.clone();

    director.setViewport(1000, 500);

    expect(director.camera.aspect).toBe(2);
    expect(director.camera.position.equals(position)).toBe(true);
    director.dispose();
  });

  it("animates the idle orbit as time advances", () => {
    const director = new CameraDirector();
    director.startIdle(0);
    const before = director.camera.position.clone();

    director.update(0, 5000);

    expect(director.camera.position.distanceTo(before)).toBeGreaterThan(0.01);
    finiteCamera(director);
    director.dispose();
  });

  it("keeps the portrait camera below the garage roof", () => {
    const director = new CameraDirector();
    director.setViewport(390, 844);
    director.play("turn", { reducedMotion: true });
    expect(director.camera.position.y).toBeGreaterThan(1);
    expect(director.camera.position.y).toBeLessThan(7.5);
    director.dispose();
  });

  it("ignores repeated setViewport calls with the same aspect", () => {
    const director = new CameraDirector();
    director.setViewport(390, 844);
    director.play("turn");
    director.update(0.2, 200);
    const position = director.camera.position.clone();
    const quaternion = director.camera.quaternion.clone();

    director.setViewport(390, 844);

    expect(director.camera.position.equals(position)).toBe(true);
    expect(director.camera.quaternion.equals(quaternion)).toBe(true);
    director.dispose();
  });

  it("dispose is safe to call twice", () => {
    const director = new CameraDirector();
    director.dispose();
    expect(() => director.dispose()).not.toThrow();
  });
});
