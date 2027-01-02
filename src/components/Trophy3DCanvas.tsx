import React, { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';

interface Trophy3DCanvasProps {
  size?: number;
  enabled?: boolean;
  interactive?: boolean;
}

/**
 * Lightweight procedural golden 3D trophy rendered with lazy-loaded Three.js.
 * Gracefully falls back to a crisp animated 2D icon if WebGL is unavailable or disabled.
 */
export const Trophy3DCanvas: React.FC<Trophy3DCanvasProps> = ({
  size = 92,
  enabled = true,
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fallback, setFallback] = useState(!enabled);

  useEffect(() => {
    if (!enabled) {
      setFallback(true);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let rafId = 0;
    let disposeAll: (() => void) | null = null;

    setFallback(false);

    void import('three')
      .then((THREE) => {
        if (cancelled || !canvasRef.current) return;

        let renderer: InstanceType<typeof THREE.WebGLRenderer>;
        try {
          renderer = new THREE.WebGLRenderer({
            canvas: canvasRef.current,
            alpha: true,
            antialias: true,
            powerPreference: 'low-power',
          });
        } catch {
          setFallback(true);
          return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(dpr);
        renderer.setSize(size, size, false);
        renderer.setClearColor(0x000000, 0);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
        camera.position.set(0, 1.05, 4.9);
        camera.lookAt(0, 0.15, 0);

        const hemi = new THREE.HemisphereLight(0xfffbeb, 0x92400e, 1.15);
        scene.add(hemi);

        const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
        keyLight.position.set(3, 5, 4);
        scene.add(keyLight);

        const rimLight = new THREE.PointLight(0xfde047, 2.4, 12);
        rimLight.position.set(-2.5, 2.2, 2.5);
        scene.add(rimLight);

        const goldMat = new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          metalness: 0.78,
          roughness: 0.22,
          emissive: 0x78350f,
          emissiveIntensity: 0.14,
        });
        const trimMat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          metalness: 0.85,
          roughness: 0.18,
        });
        const baseMat = new THREE.MeshStandardMaterial({
          color: 0x7c2d12,
          metalness: 0.25,
          roughness: 0.45,
        });

        const trophyGroup = new THREE.Group();
        const geometries: Array<{ dispose: () => void }> = [];

        // Sculpted cup bowl using LatheGeometry
        const cupProfile = [
          new THREE.Vector2(0.0, -0.18),
          new THREE.Vector2(0.28, -0.14),
          new THREE.Vector2(0.56, 0.12),
          new THREE.Vector2(0.7, 0.56),
          new THREE.Vector2(0.74, 0.92),
          new THREE.Vector2(0.68, 0.96),
          new THREE.Vector2(0.62, 0.9),
          new THREE.Vector2(0.54, 0.48),
          new THREE.Vector2(0.32, 0.08),
          new THREE.Vector2(0.0, 0.0),
        ];
        const cupGeo = new THREE.LatheGeometry(cupProfile, 28);
        geometries.push(cupGeo);
        const cupMesh = new THREE.Mesh(cupGeo, goldMat);
        trophyGroup.add(cupMesh);

        // Rim ring
        const rimGeo = new THREE.TorusGeometry(0.71, 0.055, 10, 28);
        geometries.push(rimGeo);
        const rimMesh = new THREE.Mesh(rimGeo, trimMat);
        rimMesh.rotation.x = Math.PI / 2;
        rimMesh.position.y = 0.92;
        trophyGroup.add(rimMesh);

        // Stem & collar
        const stemGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.62, 20);
        geometries.push(stemGeo);
        const stemMesh = new THREE.Mesh(stemGeo, goldMat);
        stemMesh.position.y = -0.45;
        trophyGroup.add(stemMesh);

        const collarGeo = new THREE.TorusGeometry(0.2, 0.05, 8, 18);
        geometries.push(collarGeo);
        const collarMesh = new THREE.Mesh(collarGeo, trimMat);
        collarMesh.rotation.x = Math.PI / 2;
        collarMesh.position.y = -0.22;
        trophyGroup.add(collarMesh);

        // Plinth & wood pedestal
        const plinthGeo = new THREE.CylinderGeometry(0.46, 0.52, 0.18, 22);
        geometries.push(plinthGeo);
        const plinthMesh = new THREE.Mesh(plinthGeo, goldMat);
        plinthMesh.position.y = -0.82;
        trophyGroup.add(plinthMesh);

        const baseGeo = new THREE.CylinderGeometry(0.56, 0.62, 0.34, 22);
        geometries.push(baseGeo);
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.y = -1.06;
        trophyGroup.add(baseMesh);

        // Handles (left & right)
        const handleGeo = new THREE.TorusGeometry(0.32, 0.055, 10, 20, Math.PI * 1.15);
        geometries.push(handleGeo);
        const leftHandle = new THREE.Mesh(handleGeo, goldMat);
        leftHandle.position.set(-0.62, 0.48, 0);
        leftHandle.rotation.z = Math.PI * 0.46;
        trophyGroup.add(leftHandle);

        const rightHandle = new THREE.Mesh(handleGeo, goldMat);
        rightHandle.position.set(0.62, 0.48, 0);
        rightHandle.rotation.z = -Math.PI * 0.46;
        rightHandle.rotation.y = Math.PI;
        trophyGroup.add(rightHandle);

        // Front floating emblem star
        const emblemGeo = new THREE.OctahedronGeometry(0.16, 0);
        geometries.push(emblemGeo);
        const emblem = new THREE.Mesh(emblemGeo, trimMat);
        emblem.position.set(0, 0.48, 0.72);
        emblem.scale.set(1, 1.2, 0.45);
        trophyGroup.add(emblem);

        // Orbiting sparkles
        const sparkGroup = new THREE.Group();
        const sparkGeo = new THREE.OctahedronGeometry(0.085, 0);
        geometries.push(sparkGeo);
        const sparkCount = 4;
        for (let i = 0; i < sparkCount; i++) {
          const angle = (i / sparkCount) * Math.PI * 2;
          const spark = new THREE.Mesh(sparkGeo, trimMat);
          spark.position.set(
            Math.cos(angle) * 1.22,
            0.2 + Math.sin(angle * 2) * 0.35,
            Math.sin(angle) * 1.22
          );
          sparkGroup.add(spark);
        }
        trophyGroup.add(sparkGroup);

        trophyGroup.position.y = 0.14;
        scene.add(trophyGroup);

        // Optional pointer-drag extra spin
        let dragBoost = 0;
        let dragging = false;
        let lastX = 0;
        const onPointerDown = (e: PointerEvent) => {
          if (!interactive) return;
          dragging = true;
          lastX = e.clientX;
        };
        const onPointerMove = (e: PointerEvent) => {
          if (!dragging) return;
          const dx = e.clientX - lastX;
          lastX = e.clientX;
          dragBoost += dx * 0.015;
        };
        const onPointerUp = () => {
          dragging = false;
        };

        const el = canvasRef.current;
        if (interactive) {
          el.addEventListener('pointerdown', onPointerDown);
          window.addEventListener('pointermove', onPointerMove);
          window.addEventListener('pointerup', onPointerUp);
        }

        const startTime = performance.now();
        const animate = (now: number) => {
          if (cancelled) return;
          const elapsed = (now - startTime) * 0.001;
          trophyGroup.rotation.y = elapsed * 1.1 + dragBoost;
          trophyGroup.rotation.z = Math.sin(elapsed * 2.2) * 0.06;
          trophyGroup.position.y = 0.14 + Math.sin(elapsed * 2.8) * 0.08;
          sparkGroup.rotation.y = -elapsed * 1.8;
          renderer.render(scene, camera);
          rafId = window.requestAnimationFrame(animate);
        };
        rafId = window.requestAnimationFrame(animate);

        disposeAll = () => {
          window.cancelAnimationFrame(rafId);
          if (interactive && el) {
            el.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
          }
          geometries.forEach((g) => g.dispose());
          goldMat.dispose();
          trimMat.dispose();
          baseMat.dispose();
          renderer.dispose();
        };
      })
      .catch(() => {
        if (!cancelled) setFallback(true);
      });

    return () => {
      cancelled = true;
      disposeAll?.();
    };
  }, [size, enabled, interactive]);

  if (fallback) {
    return (
      <div
        className="trophy-celebration-icon-ring"
        style={{ width: size * 0.72, height: size * 0.72 }}
      >
        <Trophy size={Math.round(size * 0.4)} />
      </div>
    );
  }

  return (
    <div
      className="trophy-3d-canvas-wrap"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        className="trophy-3d-canvas"
        style={{ width: size, height: size }}
      />
    </div>
  );
};
