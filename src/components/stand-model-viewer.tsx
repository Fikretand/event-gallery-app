"use client";

import { useEffect, useRef, useState } from "react";

import type { StandModel } from "@/lib/shop-models";

/**
 * The stand in 3D, in the product's gallery: drag to turn it, pinch or scroll
 * to zoom. three.js is loaded only when this slide is opened, the poster (a
 * still of the same model) shows until the GLB is ready and stays if WebGL is
 * missing. It turns slowly by itself until touched, never with reduced motion.
 */
export function StandModelViewer({ model, label, hint }: { model: StandModel; label: string; hint: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const [THREE, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }] = await Promise.all([
        import("three"),
        import("three/addons/loaders/GLTFLoader.js"),
        import("three/addons/controls/OrbitControls.js"),
        import("three/addons/environments/RoomEnvironment.js"),
      ]);
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return; // no WebGL: the poster stays
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 0.95;
      renderer.domElement.className = "absolute inset-0 h-full w-full touch-none";
      host.insertBefore(renderer.domElement, host.firstChild); // under the poster and the chip

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      scene.environmentIntensity = 0.65;
      const key = new THREE.DirectionalLight(0xfff4e6, 0.9);
      key.position.set(-1, 2, 2);
      scene.add(key);
      // The card is printed on both sides: light the back as much as the
      // front, or it turns grey when the stand is turned round. The room
      // environment is brighter on one side, so matte materials (paper,
      // wood) take little of it and get an even all-round light instead.
      const back = new THREE.DirectionalLight(0xfff4e6, 0.9);
      back.position.set(1, 2, -2);
      scene.add(back);
      scene.add(new THREE.HemisphereLight(0xfffaf2, 0xd8d2c8, 1.4));

      const camera = new THREE.PerspectiveCamera(30, 1, 0.005, 20);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.enablePan = false;
      controls.minPolarAngle = Math.PI * 0.12;
      controls.maxPolarAngle = Math.PI * 0.53; // never below the table
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      controls.autoRotate = !reduced;
      controls.autoRotateSpeed = 1.2;
      const stopTurning = () => (controls.autoRotate = false);
      controls.addEventListener("start", stopTurning);

      const resize = () => {
        const { width, height } = host.getBoundingClientRect();
        if (!width || !height) return;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(host);
      resize();

      let frame = 0;
      const loop = () => {
        frame = requestAnimationFrame(loop);
        controls.update();
        renderer.render(scene, camera);
      };

      new GLTFLoader().load(
        model.src,
        (gltf) => {
          if (disposed) return;
          const root = gltf.scene;
          // Real transmission blurs the card behind the acrylic (three renders
          // it from a low-res copy); thin clear glass reads better as a faint,
          // reflective layer that keeps the card sharp.
          root.traverse((object) => {
            const mesh = object as import("three").Mesh;
            const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
            for (const material of materials) {
              const glass = material as import("three").MeshPhysicalMaterial;
              if (!(glass.transmission > 0) && glass.metalness < 0.5) glass.envMapIntensity = 0.25;
              if (glass.transmission > 0) {
                glass.transmission = 0;
                glass.transparent = true;
                glass.opacity = 0.06;
                glass.depthWrite = false;
                glass.roughness = 0.04;
                glass.needsUpdate = true;
              }
            }
          });
          const box = new THREE.Box3().setFromObject(root);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          scene.add(root);
          // Frame the whole stand from the front, a little from the left and above.
          const radius = size.length() / 2;
          const distance = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.05;
          controls.target.copy(center);
          camera.position.copy(center).add(new THREE.Vector3(-0.42, 0.28, 1).normalize().multiplyScalar(distance));
          controls.minDistance = distance * 0.35;
          controls.maxDistance = distance * 1.6;
          camera.near = distance / 100;
          camera.far = distance * 10;
          camera.updateProjectionMatrix();
          controls.update();
          setReady(true);
          loop();
        },
        undefined,
        () => {
          /* the poster stays */
        },
      );

      cleanup = () => {
        cancelAnimationFrame(frame);
        observer.disconnect();
        controls.removeEventListener("start", stopTurning);
        controls.dispose();
        scene.traverse((object) => {
          const mesh = object as import("three").Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
          for (const material of materials) {
            for (const value of Object.values(material)) {
              if (value && typeof value === "object" && "isTexture" in value) (value as import("three").Texture).dispose();
            }
            material.dispose();
          }
        });
        envTexture.dispose();
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [model.src]);

  return (
    <div ref={hostRef} role="img" aria-label={label} className="absolute inset-0">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={model.poster}
        alt=""
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${ready ? "opacity-0" : ""}`}
      />
      <span className="chip pointer-events-none absolute bottom-3 left-3 bg-card">{hint}</span>
    </div>
  );
}
