/** Loads the fishing boat. It was modelled in Blender at 7.6 m by 1.98 m. */
import * as THREE from "../../vendor/three/three.module.min.js";
import { GLTFLoader } from "../../vendor/three/GLTFLoader.js";

export async function loadBoat(sea, url = new URL("../../assets/boat.glb", import.meta.url).href) {
  const { scene } = await new GLTFLoader().loadAsync(url);
  scene.traverse((part) => {
    if (!part.isMesh) return;
    part.material.side = THREE.DoubleSide;
    part.castShadow = part.receiveShadow = true;
    part.material.map.anisotropy = 8;
  });
  const boat = new THREE.Group();
  boat.add(scene);
  scene.position.y = -0.10; // how deep she sits
  sea.addBoat(boat, { length: 7.6, beam: 1.98, lamp: new THREE.Vector3(-2.4, 1.92, -0.41) });
  return boat;
}
