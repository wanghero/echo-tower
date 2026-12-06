import * as THREE from 'three';
import { BRIDGE_PIVOT, GATE_PIVOT } from './levelData';
import {
  createGlowTexture,
  createSideTexture,
  createSkyBackgroundTexture,
  createTileTopTexture,
} from './textures';

export interface SceneRefs {
  scene: THREE.Scene;
  walkableMeshes: THREE.Object3D[];
  bridgeInteractables: THREE.Object3D[];
  gateInteractables: THREE.Object3D[];
  bridgeGroup: THREE.Group;
  bridgeHandleWorldAnchor: THREE.Object3D;
  gateGroup: THREE.Group;
  gateKnobWorldAnchor: THREE.Object3D;
  keeperGroup: THREE.Group;
  keeperBody: THREE.Group;
  keeperLantern: THREE.Group;
  keeperCarriedCrystal: THREE.Group;
  worldCrystalGroup: THREE.Group;
  flyingCrystal: THREE.Group;
  altarPedestalTop: THREE.Vector3;
  altarBeamGroup: THREE.Group;
  altarBeamSparks: THREE.Points;
  clickRipple: THREE.Mesh;
  hintRing: THREE.Mesh;
  hintDiamond: THREE.Group;
  flagMesh: THREE.Mesh;
  dustMotes: THREE.Points;
  updateVisuals: (elapsed: number, dt: number, altarLitProgress: number) => void;
}

const PALETTE = {
  lavender: 0xd0bcf2,
  dustyRose: 0xeccdc1,
  amberPivot: 0xe8b768,
  amberArm: 0xf6d58b,
  bronzeMast: 0xc88d65,
  sandstone: 0xfbe5dc,
  sandstoneWall: 0xf2d6cc,
  windowDark: 0x86595b,
  windowLit: 0xfff5b2,
  mintTeal: 0xb1e5db,
  creamAltar: 0xfcf2d8,
  goldRune: 0xddb760,
  goldCrystal: 0xf6ca54,
  coralKnob: 0xf06d60,
  knobStem: 0xfffaf4,
  flagCoral: 0xef7464,
  cloakNavy: 0x2b3362,
  cloakGold: 0xedc668,
  skinPorcelain: 0xfff3e9,
  hatCoral: 0xeb6c5e,
};

function createArchWindowGeometry(width = 0.25, rectH = 0.24): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const hw = width / 2;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.absarc(0, rectH, hw, 0, Math.PI, false);
  shape.closePath();

  return new THREE.ShapeGeometry(shape, 18);
}

function createStarCrystalGroup(glowTex: THREE.CanvasTexture, scale = 1): THREE.Group {
  const g = new THREE.Group();

  const crystalGeo = new THREE.OctahedronGeometry(0.18 * scale, 0);
  crystalGeo.scale(0.82, 1.35, 0.82);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: PALETTE.goldCrystal,
    emissive: 0xe59f28,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.15,
  });
  const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
  g.add(crystalMesh);

  const haloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.scale.set(1.15 * scale, 1.15 * scale, 1);
  g.add(halo);

  return g;
}

export function buildEchoTowerScene(): SceneRefs {
  const scene = new THREE.Scene();
  scene.background = createSkyBackgroundTexture();

  // Calibrated 3-tone Monument Valley pastel lighting rig (Three.js r155+ PI-scaled Lambert)
  const hemi = new THREE.HemisphereLight(0xfffefb, 0xddd0d8, 1.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfffaf2, 1.55);
  sun.position.set(7.5, 12, 1.8);
  scene.add(sun);

  const fill = new THREE.DirectionalLight(0xd9ecff, 0.34);
  fill.position.set(-3, 2, 8);
  scene.add(fill);

  const tileTopTex = createTileTopTexture();
  const sideTex = createSideTexture();
  const glowTex = createGlowTexture('#ffffff', '#ffe9a8');
  const dustTex = createGlowTexture('#ffffff', 'rgba(255, 250, 238, 0.55)');

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);

  const materialCache = new Map<number, THREE.Material[]>();
  const getCubeMaterials = (hex: number): THREE.Material[] => {
    const cached = materialCache.get(hex);
    if (cached) return cached;

    const topMat = new THREE.MeshLambertMaterial({
      color: hex,
      map: tileTopTex,
    });
    const sideMat = new THREE.MeshLambertMaterial({
      color: hex,
      map: sideTex,
    });
    // BoxGeometry face order: +x, -x, +y, -y, +z, -z
    const mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
    materialCache.set(hex, mats);
    return mats;
  };

  const walkableMeshes: THREE.Object3D[] = [];
  const bridgeInteractables: THREE.Object3D[] = [];
  const gateInteractables: THREE.Object3D[] = [];

  const addTileCube = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    colorHex: number,
    nodeId?: string,
    extraUserData?: Record<string, unknown>
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(unitBoxGeo, getCubeMaterials(colorHex));
    mesh.position.set(x, y, z);
    if (nodeId) {
      mesh.userData.nodeId = nodeId;
      walkableMeshes.push(mesh);
    }
    if (extraUserData) {
      Object.assign(mesh.userData, extraUserData);
    }
    parent.add(mesh);
    return mesh;
  };

  // =========================================================================
  // 1. Start Lavender 2x2 Platform + Dusty-Rose Approach
  // =========================================================================
  addTileCube(scene, -1, 0, 5, PALETTE.lavender, 'start_00');
  addTileCube(scene, 0, 0, 5, PALETTE.lavender, 'start_10');
  addTileCube(scene, -1, 0, 6, PALETTE.lavender, 'start_01');
  addTileCube(scene, 0, 0, 6, PALETTE.lavender, 'start_11');

  addTileCube(scene, 0, 0, 4, PALETTE.dustyRose, 'app_1');
  addTileCube(scene, 0, 0, 3, PALETTE.dustyRose, 'app_2');

  // =========================================================================
  // 2. Rotating Amber Bridge Arm (Pivots around BRIDGE_PIVOT = (0,0,0))
  // =========================================================================
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.copy(BRIDGE_PIVOT);
  scene.add(bridgeGroup);

  // Pivot block (holds the vertical bronze axle mast, clicking routes to bridge_mid or turns)
  const bridgePivotCube = addTileCube(bridgeGroup, 0, 0, 0, PALETTE.amberPivot, undefined, {
    interactive: 'bridge',
    fallbackNodeId: 'bridge_mid',
  });
  bridgeInteractables.push(bridgePivotCube);

  // Decorative collar ring around mast base
  const collarGeo = new THREE.CylinderGeometry(0.17, 0.2, 0.08, 20);
  const collarMat = new THREE.MeshLambertMaterial({ color: 0xc28857 });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.set(0, 0.52, 0);
  bridgeGroup.add(collar);

  // Walkable bridge arm cubes (local -1 and -2 along X)
  const bridgeMidCube = addTileCube(bridgeGroup, -1, 0, 0, PALETTE.amberArm, 'bridge_mid', {
    interactive: 'bridge',
  });
  const bridgeTipCube = addTileCube(bridgeGroup, -2, 0, 0, PALETTE.amberArm, 'bridge_tip', {
    interactive: 'bridge',
  });
  bridgeInteractables.push(bridgeMidCube, bridgeTipCube);

  // Coral-red interactive drag handle on the outer end (-x) of bridgeTipCube
  const bridgeHandleGroup = new THREE.Group();
  bridgeHandleGroup.position.set(-2.5, 0.24, 0);
  bridgeGroup.add(bridgeHandleGroup);

  const stemMat = new THREE.MeshLambertMaterial({ color: PALETTE.knobStem });
  const knobMat = new THREE.MeshLambertMaterial({ color: PALETTE.coralKnob });

  const bridgeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), stemMat);
  bridgeStem.rotation.z = Math.PI / 2;
  bridgeStem.position.set(-0.06, 0, 0);
  bridgeHandleGroup.add(bridgeStem);

  const bridgeKnob = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), knobMat);
  bridgeKnob.position.set(-0.2, 0, 0);
  bridgeKnob.userData.interactive = 'bridgeHandle';
  bridgeHandleGroup.add(bridgeKnob);
  bridgeInteractables.push(bridgeKnob);

  // Generous invisible hitbox for comfortable dragging/touching
  const bridgeHandleHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bridgeHandleHit.position.set(-0.22, 0, 0);
  bridgeHandleHit.userData.interactive = 'bridgeHandle';
  bridgeHandleGroup.add(bridgeHandleHit);
  bridgeInteractables.push(bridgeHandleHit);

  const bridgeHandleWorldAnchor = new THREE.Object3D();
  bridgeHandleWorldAnchor.position.set(-0.2, 0.42, 0);
  bridgeHandleGroup.add(bridgeHandleWorldAnchor);

  // Vertical bronze axle mast connecting (0, 0.5, 0) up to underside of sky_m (0, 3.5, 0)
  const mastGeo = new THREE.CylinderGeometry(0.082, 0.082, 3.04, 18);
  const mastMat = new THREE.MeshLambertMaterial({ color: PALETTE.bronzeMast });
  const mastMesh = new THREE.Mesh(mastGeo, mastMat);
  mastMesh.position.set(0, 2.0, 0);
  scene.add(mastMesh);

  // =========================================================================
  // 3. Dusty-Rose Stair Landing + 16-Step Grand Staircase
  // =========================================================================
  addTileCube(scene, 3, 0, 0, PALETTE.dustyRose, 'land_0');
  addTileCube(scene, 3, 0, 1, PALETTE.dustyRose, 'land_1');

  // 16 individual steps from x=3.5..7.5, rising from y=0.5..4.5, skirt down to y=-0.5
  const stairGroup = new THREE.Group();
  scene.add(stairGroup);
  const stairTopMat = new THREE.MeshLambertMaterial({ color: PALETTE.sandstone });
  const stairSideMat = new THREE.MeshLambertMaterial({ color: PALETTE.sandstoneWall });

  for (let i = 0; i < 16; i++) {
    const stepW = 0.25;
    const stepTop = 0.5 + (i + 1) * 0.25;
    const stepBottom = -0.5;
    const stepH = stepTop - stepBottom;
    const geo = new THREE.BoxGeometry(stepW + 0.004, stepH, 1.0);
    const mats = [stairSideMat, stairSideMat, stairTopMat, stairSideMat, stairSideMat, stairSideMat];
    const stepMesh = new THREE.Mesh(geo, mats);
    stepMesh.position.set(3.5 + (i + 0.5) * stepW, stepBottom + stepH / 2, 0);
    stairGroup.add(stepMesh);
  }

  // Subtle architectural vertical sheen panels on the +z staircase facade (4 exact right-trapezoids)
  for (let col = 0; col < 4; col++) {
    const x0 = 3.5 + col;
    const x1 = x0 + 1.0;
    const yBottom = -0.5;
    const yLeftTop = 0.5 + col;
    const yRightTop = 1.5 + col;
    const panelShape = new THREE.Shape();
    panelShape.moveTo(x0, yBottom);
    panelShape.lineTo(x1, yBottom);
    panelShape.lineTo(x1, yRightTop);
    panelShape.lineTo(x0, yLeftTop);
    panelShape.closePath();

    const sheenMat = new THREE.MeshBasicMaterial({
      color: col % 2 === 0 ? 0xffffff : 0xf9e9e2,
      transparent: true,
      opacity: col % 2 === 0 ? 0.14 : 0.04,
      depthWrite: false,
    });
    const sheenPlane = new THREE.Mesh(new THREE.ShapeGeometry(panelShape), sheenMat);
    sheenPlane.position.set(0, 0, 0.506);
    stairGroup.add(sheenPlane);
  }

  // Invisible click targets for the 4 stair ramp segments
  const stairIds = ['stair_1', 'stair_2', 'stair_3', 'stair_4'];
  stairIds.forEach((id, idx) => {
    const hit = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 1.2, 1.0),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.position.set(4 + idx, 0.8 + idx, 0);
    hit.userData.nodeId = id;
    scene.add(hit);
    walkableMeshes.push(hit);
  });

  // =========================================================================
  // 4. 4-Story Echo Tower with Arched Windows & Fluttering Flag
  // =========================================================================
  addTileCube(scene, 8, 4, 0, PALETTE.sandstone, 'tower_00');
  addTileCube(scene, 9, 4, 0, PALETTE.sandstone, 'tower_10');
  addTileCube(scene, 8, 4, -1, PALETTE.sandstone, 'tower_01');
  addTileCube(scene, 9, 4, -1, PALETTE.sandstone, 'tower_11');

  // Solid 2x4x2 tower body below terrace (y = -0.5 to 3.5)
  const towerBodyGeo = new THREE.BoxGeometry(2, 4, 2);
  const towerBodyMat = new THREE.MeshLambertMaterial({ color: PALETTE.sandstoneWall });
  const towerBody = new THREE.Mesh(towerBodyGeo, towerBodyMat);
  towerBody.position.set(8.5, 1.5, -0.5);
  scene.add(towerBody);

  // Subtle horizontal masonry story bands around tower
  const trimMat = new THREE.MeshLambertMaterial({ color: 0xe6c4bb });
  for (let row = 0; row < 4; row++) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.03, 0.045, 2.03), trimMat);
    trim.position.set(8.5, 0.5 + row, -0.5);
    scene.add(trim);
  }

  // Arched windows: 4 rows x 2 columns on front-left (+z) and front-right (+x) walls
  const archGeo = createArchWindowGeometry(0.25, 0.26);
  const winDarkMat = new THREE.MeshBasicMaterial({ color: PALETTE.windowDark });
  const winLitMat = new THREE.MeshBasicMaterial({ color: PALETTE.windowLit });

  // +z wall (x = 8 and 9, rows y = 0, 1, 2, 3)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      // Warm glowing windows on row 2 col 0 and row 1 col 1 (matches reference!)
      const isLit = (row === 2 && col === 0) || (row === 1 && col === 1);
      const win = new THREE.Mesh(archGeo, isLit ? winLitMat : winDarkMat);
      win.position.set(8.0 + col, -0.22 + row, 0.508);
      scene.add(win);
    }
  }

  // +x wall (z = 0 and -1, rows y = 0, 1, 2, 3)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 2; col++) {
      const win = new THREE.Mesh(archGeo, winDarkMat);
      win.rotation.y = Math.PI / 2;
      win.position.set(9.508, -0.22 + row, -col);
      scene.add(win);
    }
  }

  // Coral-red triangular flag on far-right tower corner (9.42, 4.5, -1.42)
  const flagGroup = new THREE.Group();
  flagGroup.position.set(9.42, 4.5, -1.42);
  scene.add(flagGroup);

  const flagPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.036, 1.15, 10),
    new THREE.MeshLambertMaterial({ color: PALETTE.bronzeMast })
  );
  flagPole.position.y = 0.575;
  flagGroup.add(flagPole);

  const flagGeo = new THREE.BufferGeometry();
  const flagPositions = new Float32Array([
    0.0, 1.12, 0.0,
    0.0, 0.72, 0.0,
    0.48, 0.92, -0.18,
  ]);
  flagGeo.setAttribute('position', new THREE.BufferAttribute(flagPositions, 3));
  flagGeo.computeVertexNormals();
  const flagMesh = new THREE.Mesh(
    flagGeo,
    new THREE.MeshLambertMaterial({
      color: PALETTE.flagCoral,
      side: THREE.DoubleSide,
    })
  );
  flagGroup.add(flagMesh);

  // =========================================================================
  // 5. Upper Pink Sky-Bridge (6 tiles) + Junction J, Corner K, Mast-top M
  // =========================================================================
  for (let i = 1; i <= 6; i++) {
    addTileCube(scene, 8 - i, 4, -1, PALETTE.sandstone, `sky_${i}`);
  }
  addTileCube(scene, 1, 4, -1, PALETTE.sandstone, 'sky_j');
  addTileCube(scene, 1, 4, 0, PALETTE.sandstone, 'sky_k');
  addTileCube(scene, 0, 4, 0, PALETTE.sandstone, 'sky_m');

  // =========================================================================
  // 6. Hinged Mint-Teal Gate Arm (Pivots around GATE_PIVOT = (-1, 4, 0) on X)
  // =========================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.copy(GATE_PIVOT);
  scene.add(gateGroup);

  const gate0 = addTileCube(gateGroup, 0, 0, 0, PALETTE.mintTeal, 'gate_0', {
    isGateTile: true,
  });
  const gate1 = addTileCube(gateGroup, 0, 1, 0, PALETTE.mintTeal, 'gate_1', {
    isGateTile: true,
  });
  const gate2 = addTileCube(gateGroup, 0, 2, 0, PALETTE.mintTeal, 'gate_2', {
    isGateTile: true,
  });
  gateInteractables.push(gate0, gate1, gate2);

  // Iconic coral-red square knob at the top tip of the teal gate arm
  const gateTipKnobGroup = new THREE.Group();
  gateTipKnobGroup.position.set(0, 2.5, 0);
  gateGroup.add(gateTipKnobGroup);

  const gateStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 12), stemMat);
  gateStem.position.set(0, 0.08, 0);
  gateTipKnobGroup.add(gateStem);

  const gateTipKnob = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), knobMat);
  gateTipKnob.position.set(0, 0.22, 0);
  gateTipKnob.userData.interactive = 'gateKnob';
  gateTipKnobGroup.add(gateTipKnob);
  gateInteractables.push(gateTipKnob);

  const gateTipHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  gateTipHit.position.set(0, 0.22, 0);
  gateTipHit.userData.interactive = 'gateKnob';
  gateTipKnobGroup.add(gateTipHit);
  gateInteractables.push(gateTipHit);

  // Static coral-red circular hinge button on the NW edge of GATE_PIVOT (visible & clickable in all 3 states!)
  const pivotBtnGroup = new THREE.Group();
  pivotBtnGroup.position.set(GATE_PIVOT.x - 0.5, GATE_PIVOT.y + 0.34, GATE_PIVOT.z);
  scene.add(pivotBtnGroup);

  const pivotBtnRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.08, 20),
    stemMat
  );
  pivotBtnRing.rotation.z = Math.PI / 2;
  pivotBtnRing.position.set(-0.04, 0, 0);
  pivotBtnGroup.add(pivotBtnRing);

  const pivotBtnCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.14, 20),
    knobMat
  );
  pivotBtnCap.rotation.z = Math.PI / 2;
  pivotBtnCap.position.set(-0.14, 0, 0);
  pivotBtnCap.userData.interactive = 'gateKnob';
  pivotBtnGroup.add(pivotBtnCap);
  gateInteractables.push(pivotBtnCap);

  const pivotBtnHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  pivotBtnHit.position.set(-0.14, 0, 0);
  pivotBtnHit.userData.interactive = 'gateKnob';
  pivotBtnGroup.add(pivotBtnHit);
  gateInteractables.push(pivotBtnHit);

  const gateKnobWorldAnchor = new THREE.Object3D();
  gateKnobWorldAnchor.position.set(-0.18, 0.35, 0);
  pivotBtnGroup.add(gateKnobWorldAnchor);

  // =========================================================================
  // 7. Floating Lavender Star-Crystal Ledge + Star Crystal
  // =========================================================================
  addTileCube(scene, -1, 4, 3, PALETTE.lavender, 'ledge_0');
  addTileCube(scene, -1, 4, 4, PALETTE.lavender, 'ledge_1');
  addTileCube(scene, -1, 4, 5, PALETTE.lavender, 'ledge_2');

  // Subtle decorative architectural pendant/corbel beneath the floating ledge
  const corbelGeo = new THREE.ConeGeometry(0.28, 0.36, 4);
  const corbelMat = new THREE.MeshLambertMaterial({ color: PALETTE.lavender });
  const corbel = new THREE.Mesh(corbelGeo, corbelMat);
  corbel.rotation.x = Math.PI;
  corbel.rotation.y = Math.PI / 4;
  corbel.position.set(-1, 3.35, 4);
  scene.add(corbel);

  const worldCrystalGroup = createStarCrystalGroup(glowTex, 1.0);
  worldCrystalGroup.position.set(-1, 5.05, 5);
  scene.add(worldCrystalGroup);

  // =========================================================================
  // 8. Butter-Cream Altar Platform + Golden Rune + Pedestal + Victory Beam
  // =========================================================================
  addTileCube(scene, -1, 4, -3, PALETTE.creamAltar, 'altar_0');
  addTileCube(scene, 0, 4, -3, PALETTE.creamAltar, 'altar_rune');
  // Pedestal block routes clicks gracefully to altar_rune
  addTileCube(scene, 0, 4, -4, PALETTE.creamAltar, 'altar_rune');

  // Golden circular rune ring inlaid on altar_rune (0, 4.5, -3)
  const runeRingGeo = new THREE.RingGeometry(0.18, 0.26, 36);
  const runeRingMat = new THREE.MeshBasicMaterial({
    color: PALETTE.goldRune,
    side: THREE.DoubleSide,
  });
  const runeRing = new THREE.Mesh(runeRingGeo, runeRingMat);
  runeRing.rotation.x = -Math.PI / 2;
  runeRing.position.set(0, 4.515, -3);
  scene.add(runeRing);

  // Stepped shrine pedestal on (0, 4.5, -4)
  const pedGroup = new THREE.Group();
  pedGroup.position.set(0, 4.5, -4);
  scene.add(pedGroup);

  const pedMat = new THREE.MeshLambertMaterial({ color: PALETTE.creamAltar });
  const pedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xecc45c,
    emissive: 0xd99b2a,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });

  const pedBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), pedMat);
  pedBase.position.y = 0.07;
  pedGroup.add(pedBase);

  const pedCol = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), pedMat);
  pedCol.position.y = 0.36;
  pedGroup.add(pedCol);

  const pedCap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.64), pedMat);
  pedCap.position.y = 0.65;
  pedGroup.add(pedCap);

  const pedDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.08, 24), pedGoldMat);
  pedDisc.position.y = 0.76;
  pedGroup.add(pedDisc);

  const altarPedestalTop = new THREE.Vector3(0, 5.45, -4);

  // Flying crystal used during the altar-lighting cutscene
  const flyingCrystal = createStarCrystalGroup(glowTex, 0.72);
  flyingCrystal.visible = false;
  scene.add(flyingCrystal);

  // Luminous skyward victory beam on pedestal top
  const altarBeamGroup = new THREE.Group();
  altarBeamGroup.position.set(0, 5.26, -4);
  altarBeamGroup.visible = false;
  scene.add(altarBeamGroup);

  const outerBeamGeo = new THREE.CylinderGeometry(0.48, 0.22, 13, 24, 1, true);
  outerBeamGeo.translate(0, 6.5, 0);
  const outerBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfff8dc,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const outerBeam = new THREE.Mesh(outerBeamGeo, outerBeamMat);
  altarBeamGroup.add(outerBeam);

  const innerBeamGeo = new THREE.CylinderGeometry(0.22, 0.12, 13, 20, 1, true);
  innerBeamGeo.translate(0, 6.5, 0);
  const innerBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const innerBeam = new THREE.Mesh(innerBeamGeo, innerBeamMat);
  altarBeamGroup.add(innerBeam);

  const beamBaseFlare = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xfff8d6,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  beamBaseFlare.scale.set(2.0, 2.0, 1);
  beamBaseFlare.position.y = 0.2;
  altarBeamGroup.add(beamBaseFlare);

  // Rising golden sparks inside the victory beam
  const sparkCount = 48;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkMeta: Array<{ radius: number; angle: number; speed: number; offset: number }> = [];
  for (let i = 0; i < sparkCount; i++) {
    const angle = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.5;
    const radius = 0.1 + Math.random() * 0.55;
    const offset = Math.random();
    sparkMeta.push({ radius, angle, speed: 0.22 + Math.random() * 0.26, offset });
    sparkPos[i * 3] = Math.cos(angle) * radius;
    sparkPos[i * 3 + 1] = offset * 8;
    sparkPos[i * 3 + 2] = Math.sin(angle) * radius;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const altarBeamSparks = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({
      map: dustTex,
      color: 0xfff2b2,
      size: 11,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  altarBeamGroup.add(altarBeamSparks);

  // =========================================================================
  // 9. The Lantern Keeper ("守灯人") Character
  // =========================================================================
  const keeperGroup = new THREE.Group();
  scene.add(keeperGroup);

  // Soft ground contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 20),
    new THREE.MeshBasicMaterial({
      color: 0x2b2f55,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  keeperGroup.add(shadowDisc);

  const keeperBody = new THREE.Group();
  keeperGroup.add(keeperBody);

  // Conical dark-navy cloak
  const cloakMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.215, 0.52, 24),
    new THREE.MeshLambertMaterial({ color: PALETTE.cloakNavy })
  );
  cloakMesh.position.y = 0.28;
  keeperBody.add(cloakMesh);

  // Golden hem trim ring
  const hemRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.212, 0.018, 10, 28),
    new THREE.MeshBasicMaterial({ color: PALETTE.cloakGold })
  );
  hemRing.rotation.x = Math.PI / 2;
  hemRing.position.y = 0.035;
  keeperBody.add(hemRing);

  // Porcelain head
  const headMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.108, 20, 16),
    new THREE.MeshLambertMaterial({ color: PALETTE.skinPorcelain })
  );
  headMesh.position.y = 0.62;
  keeperBody.add(headMesh);

  // Coral-terracotta conical hat
  const hatMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.145, 0.2, 22),
    new THREE.MeshLambertMaterial({ color: PALETTE.hatCoral })
  );
  hatMesh.position.y = 0.74;
  keeperBody.add(hatMesh);

  const hatTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.025, 10, 10),
    new THREE.MeshBasicMaterial({ color: PALETTE.goldCrystal })
  );
  hatTip.position.y = 0.85;
  keeperBody.add(hatTip);

  // Floating warm golden lantern orb beside keeper
  const keeperLantern = new THREE.Group();
  keeperLantern.position.set(-0.28, 0.44, 0.14);
  keeperBody.add(keeperLantern);

  const lanternCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.06, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
  );
  keeperLantern.add(lanternCore);

  const lanternHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe99d,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  lanternHalo.scale.set(0.55, 0.55, 1);
  keeperLantern.add(lanternHalo);

  // Carried star crystal companion (visible after picking up crystal)
  const keeperCarriedCrystal = createStarCrystalGroup(glowTex, 0.58);
  keeperCarriedCrystal.position.set(0.28, 0.82, -0.18);
  keeperCarriedCrystal.visible = false;
  keeperBody.add(keeperCarriedCrystal);

  // =========================================================================
  // 10. Visual Feedback Rings & Floating Hint Diamond
  // =========================================================================
  const clickRipple = new THREE.Mesh(
    new THREE.RingGeometry(0.2, 0.28, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  clickRipple.rotation.x = -Math.PI / 2;
  clickRipple.visible = false;
  scene.add(clickRipple);

  const hintRing = new THREE.Mesh(
    new THREE.RingGeometry(0.26, 0.34, 36),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  hintRing.rotation.x = -Math.PI / 2;
  hintRing.visible = false;
  scene.add(hintRing);

  const hintDiamond = new THREE.Group();
  const hdGeo = new THREE.OctahedronGeometry(0.13, 0);
  hdGeo.scale(0.85, 1.35, 0.85);
  const hdMesh = new THREE.Mesh(
    hdGeo,
    new THREE.MeshBasicMaterial({ color: 0xf7cf65 })
  );
  hintDiamond.add(hdMesh);
  const hdGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xfff4c2,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  hdGlow.scale.set(0.65, 0.65, 1);
  hintDiamond.add(hdGlow);
  hintDiamond.visible = false;
  scene.add(hintDiamond);

  // =========================================================================
  // 11. Floating Luminous Sky Dust Motes
  // =========================================================================
  const dustCount = 72;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustBase: Array<{ x: number; y: number; z: number; phase: number; speed: number }> = [];
  for (let i = 0; i < dustCount; i++) {
    const x = -5 + Math.random() * 19;
    const y = -2 + Math.random() * 12;
    const z = -7 + Math.random() * 16;
    dustBase.push({
      x,
      y,
      z,
      phase: Math.random() * Math.PI * 2,
      speed: 0.35 + Math.random() * 0.55,
    });
    dustPositions[i * 3] = x;
    dustPositions[i * 3 + 1] = y;
    dustPositions[i * 3 + 2] = z;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMotes = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      map: dustTex,
      color: 0xfffef8,
      size: 7.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(dustMotes);

  // =========================================================================
  // 12. Per-Frame Ambient Visual Animations
  // =========================================================================
  const updateVisuals = (elapsed: number, _dt: number, altarLitProgress: number) => {
    // World star crystal gentle hover & spin
    if (worldCrystalGroup.visible) {
      worldCrystalGroup.position.y = 5.05 + Math.sin(elapsed * 2.4) * 0.08;
      worldCrystalGroup.children[0].rotation.y = elapsed * 1.1;
      const haloScale = 1.12 + Math.sin(elapsed * 3.0) * 0.1;
      worldCrystalGroup.children[1].scale.set(haloScale, haloScale, 1);
    }

    // Keeper floating lantern & carried crystal gentle bob
    keeperLantern.position.y = 0.44 + Math.sin(elapsed * 3.1) * 0.045;
    keeperLantern.children[0].rotation.y = elapsed * 1.8;

    if (keeperCarriedCrystal.visible) {
      keeperCarriedCrystal.position.y = 0.84 + Math.sin(elapsed * 2.8 + 1.0) * 0.06;
      keeperCarriedCrystal.children[0].rotation.y = elapsed * 1.6;
    }

    // Gentle triangular flag wave
    const posAttr = flagMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const wave = Math.sin(elapsed * 3.6) * 0.06;
    const flutter = Math.cos(elapsed * 5.2) * 0.025;
    posAttr.setXYZ(2, 0.48 + flutter, 0.92 + wave, -0.18 + wave * 0.8);
    posAttr.needsUpdate = true;

    // Drifting atmospheric sky dust motes
    const dAttr = dustMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      const b = dustBase[i];
      dAttr.setXYZ(
        i,
        b.x + Math.sin(elapsed * b.speed + b.phase) * 0.22,
        b.y + Math.cos(elapsed * b.speed * 0.8 + b.phase) * 0.18,
        b.z
      );
    }
    dAttr.needsUpdate = true;

    // Hint ring pulse
    if (hintRing.visible) {
      const s = 0.94 + Math.sin(elapsed * 4.2) * 0.12;
      hintRing.scale.set(s, s, 1);
      (hintRing.material as THREE.MeshBasicMaterial).opacity =
        0.55 + Math.sin(elapsed * 4.2) * 0.35;
    }

    if (hintDiamond.visible) {
      hintDiamond.children[0].rotation.y = elapsed * 2.4;
    }

    // Victory skyward light beam + rising sparks
    if (altarLitProgress > 0) {
      altarBeamGroup.visible = true;
      const eased = 1 - Math.pow(1 - Math.min(1, altarLitProgress), 3);
      const pulse = 1 + Math.sin(elapsed * 4.5) * 0.06;
      outerBeam.scale.set(eased * pulse, eased, eased * pulse);
      innerBeam.scale.set(eased * pulse, eased, eased * pulse);
      beamBaseFlare.scale.set(2.1 * eased * pulse, 2.1 * eased * pulse, 1);
      pedGoldMat.emissiveIntensity = 0.25 + eased * 0.95;

      const sAttr = altarBeamSparks.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkCount; i++) {
        const sm = sparkMeta[i];
        const yNorm = (sm.offset + elapsed * sm.speed) % 1;
        const a = sm.angle + elapsed * 0.7;
        const r = sm.radius * (0.6 + yNorm * 0.8);
        sAttr.setXYZ(i, Math.cos(a) * r, yNorm * 9.5 * eased, Math.sin(a) * r);
      }
      sAttr.needsUpdate = true;
    } else {
      altarBeamGroup.visible = false;
      pedGoldMat.emissiveIntensity = 0.25;
    }
  };

  return {
    scene,
    walkableMeshes,
    bridgeInteractables,
    gateInteractables,
    bridgeGroup,
    bridgeHandleWorldAnchor,
    gateGroup,
    gateKnobWorldAnchor,
    keeperGroup,
    keeperBody,
    keeperLantern,
    keeperCarriedCrystal,
    worldCrystalGroup,
    flyingCrystal,
    altarPedestalTop,
    altarBeamGroup,
    altarBeamSparks,
    clickRipple,
    hintRing,
    hintDiamond,
    flagMesh,
    dustMotes,
    updateVisuals,
  };
}
