import * as THREE from 'three';
import { APP_VERSION } from '../version';
import { SoundEngine } from './audio';
import {
  BRIDGE_PIVOT,
  buildAdjacency,
  computeHint,
  createLevelNodes,
  findPath,
  getNodeWorldPos,
} from './levelData';
import { buildEchoTowerScene, type SceneRefs } from './sceneBuilder';
import type { BridgeState, GateState, HintSuggestion, WalkNode } from './types';

const CAM_TARGET = new THREE.Vector3(3.4, 2.55, 0.85);
const CAM_OFFSET = new THREE.Vector3(24, 24, 24);
const DRAG_THRESHOLD_PX = 8;
const WALK_SPEED = 4.0; // tiles per second

function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function gateStateToAngleX(state: GateState): number {
  if (state === 1) return Math.PI / 2;
  if (state === 2) return -Math.PI / 2;
  return 0;
}

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export class EchoTowerEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.OrthographicCamera;
  private readonly refs: SceneRefs;
  private readonly sound = new SoundEngine();
  private readonly nodes: Map<string, WalkNode>;

  // Raycasting helpers
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly horizontalPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();

  // Game state
  private started = false;
  private won = false;
  private hasCrystal = false;
  private elapsedPlayTime = 0;
  private actionCount = 0;

  // Keeper movement state
  private currentNodeId = 'start_10';
  private walkPath: string[] = [];
  private walkSegIndex = 0;
  private walkSegProgress = 0;
  private keeperYaw = Math.PI;
  private stepSoundPlayedForSeg = -1;

  // Amber bridge state (continuous angle + snapped 90° target)
  private bridgeState: BridgeState = 0;
  private bridgeAngleY = 0;
  private bridgeTargetAngleY = 0;
  private bridgeDragging = false;
  private bridgePointerDown = false;
  private bridgeDownIsHandle = false;
  private bridgeDownNodeId: string | null = null;
  private pointerDownClient = { x: 0, y: 0 };
  private dragLastWorldAngle = 0;
  private bridgeAngleBeforeDrag = 0;

  // Mint-teal gate state (3-state hinge: 0=UP, 1=SW, 2=NE)
  private gateState: GateState = 0;
  private gateAngleX = 0;
  private gateTargetAngleX = 0;

  // Cutscene / FX timers
  private victoryElapsed = 0;
  private victoryStartCrystalPos = new THREE.Vector3();
  private winCardShown = false;
  private clickRippleTime = -1;
  private activeHint: HintSuggestion | null = null;
  private toastTimeout: number | null = null;

  // DOM Elements
  private readonly elIntro: HTMLElement;
  private readonly elWin: HTMLElement;
  private readonly elWinStats: HTMLElement;
  private readonly elObjective: HTMLElement;
  private readonly elToast: HTMLElement;
  private readonly elTimer: HTMLElement;
  private readonly elVersion: HTMLElement;
  private readonly btnStart: HTMLButtonElement;
  private readonly btnAgain: HTMLButtonElement;
  private readonly btnHint: HTMLButtonElement;
  private readonly btnRestart: HTMLButtonElement;
  private readonly btnMute: HTMLButtonElement;

  private lastFrameTime = 0;
  private totalTime = 0;
  private rafId = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.nodes = createLevelNodes();
    this.refs = buildEchoTowerScene();

    // Initialize renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    // Initialize true orthographic isometric camera
    this.camera = new THREE.OrthographicCamera(-10, 10, 7, -7, 0.1, 100);
    this.camera.position.copy(CAM_TARGET).add(CAM_OFFSET);
    this.camera.lookAt(CAM_TARGET);

    // Grab HUD references
    this.elIntro = document.getElementById('intro')!;
    this.elWin = document.getElementById('win')!;
    this.elWinStats = document.getElementById('win-stats')!;
    this.elObjective = document.getElementById('objective')!;
    this.elToast = document.getElementById('toast')!;
    this.elTimer = document.getElementById('timer-value')!;
    this.elVersion = document.getElementById('version-badge')!;
    this.btnStart = document.getElementById('btn-start') as HTMLButtonElement;
    this.btnAgain = document.getElementById('btn-again') as HTMLButtonElement;
    this.btnHint = document.getElementById('btn-hint') as HTMLButtonElement;
    this.btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
    this.btnMute = document.getElementById('btn-mute') as HTMLButtonElement;

    this.elVersion.textContent = `v${APP_VERSION}`;

    this.handleResize();
    this.syncKeeperToCurrentNode();
    this.bindEvents();
    this.exposeDebugHook();

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private exposeDebugHook(): void {
    (window as unknown as Record<string, unknown>).__ECHO_TOWER__ = {
      version: APP_VERSION,
      getState: () => ({
        started: this.started,
        won: this.won,
        hasCrystal: this.hasCrystal,
        currentNodeId: this.currentNodeId,
        isWalking: this.isWalking(),
        bridgeState: this.bridgeState,
        gateState: this.gateState,
        actions: this.actionCount,
        elapsed: Math.floor(this.elapsedPlayTime),
      }),
    };
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    this.btnStart.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiTick();
      this.startGame();
    });

    this.btnAgain.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiTick();
      this.restart(true);
    });

    this.btnHint.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiTick();
      this.showHint();
    });

    this.btnRestart.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.playUiTick();
      this.restart(true);
    });

    this.btnMute.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      this.btnMute.textContent = muted ? '静音' : '声音';
      this.btnMute.setAttribute('aria-pressed', String(muted));
    });
  }

  private handleResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;

    const minHalfH = 7.15;
    const minHalfW = 8.65;
    const halfH = Math.max(minHalfH, minHalfW / aspect);
    const halfW = halfH * aspect;

    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();

    this.renderer.setSize(w, h, false);
  };

  public startGame(): void {
    this.started = true;
    this.elIntro.classList.add('hidden');
  }

  public restart(keepStarted = true): void {
    this.started = keepStarted;
    this.won = false;
    this.hasCrystal = false;
    this.elapsedPlayTime = 0;
    this.actionCount = 0;

    this.currentNodeId = 'start_10';
    this.walkPath = [];
    this.walkSegIndex = 0;
    this.walkSegProgress = 0;
    this.keeperYaw = Math.PI;
    this.stepSoundPlayedForSeg = -1;

    this.bridgeState = 0;
    this.bridgeAngleY = 0;
    this.bridgeTargetAngleY = 0;
    this.bridgeDragging = false;
    this.bridgePointerDown = false;
    this.refs.bridgeGroup.rotation.y = 0;

    this.gateState = 0;
    this.gateAngleX = 0;
    this.gateTargetAngleX = 0;
    this.refs.gateGroup.rotation.x = 0;

    this.victoryElapsed = 0;
    this.winCardShown = false;
    this.clickRippleTime = -1;
    this.refs.clickRipple.visible = false;

    this.refs.worldCrystalGroup.visible = true;
    this.refs.keeperCarriedCrystal.visible = false;
    this.refs.flyingCrystal.visible = false;
    this.refs.altarBeamGroup.visible = false;

    this.clearHint();
    this.hideToast();

    this.elObjective.textContent = '目标：取回星晶，点亮祭坛';
    this.elTimer.textContent = '00:00';
    this.elWin.classList.add('hidden');
    if (keepStarted) {
      this.elIntro.classList.add('hidden');
    } else {
      this.elIntro.classList.remove('hidden');
    }

    this.syncKeeperToCurrentNode();
  }

  private isWalking(): boolean {
    return this.walkPath.length > 1 && this.walkSegIndex < this.walkPath.length - 1;
  }

  private isBridgeMoving(): boolean {
    return (
      this.bridgeDragging ||
      Math.abs(normalizeAngle(this.bridgeTargetAngleY - this.bridgeAngleY)) > 0.02
    );
  }

  private isGateMoving(): boolean {
    return Math.abs(this.gateTargetAngleX - this.gateAngleX) > 0.02;
  }

  private isKeeperOnBridge(): boolean {
    return this.nodes.get(this.currentNodeId)?.zone === 'bridge';
  }

  private isKeeperOnGate(): boolean {
    if (this.nodes.get(this.currentNodeId)?.zone === 'gate') return true;
    if (this.isWalking()) {
      const nextId = this.walkPath[this.walkSegIndex + 1];
      if (this.nodes.get(nextId)?.zone === 'gate') return true;
    }
    return false;
  }

  private syncKeeperToCurrentNode(): void {
    const node = this.nodes.get(this.currentNodeId);
    if (!node) return;
    getNodeWorldPos(node, this.bridgeAngleY, this.gateState, this.tmpVec);
    this.refs.keeperGroup.position.copy(this.tmpVec);
    this.refs.keeperBody.position.y = 0;
    this.refs.keeperBody.rotation.y = this.keeperYaw;
  }

  // =========================================================================
  // Mechanisms: Amber Rotating Bridge & Mint-Teal Hinged Gate
  // =========================================================================
  private rotateBridgeByStep(deltaStep: 1 | -1): void {
    if (!this.started || this.won) return;
    if (this.isWalking()) {
      this.sound.playBlocked();
      this.showToast('等守灯人停稳后再转桥。', 1800);
      return;
    }

    this.bridgeState = (((this.bridgeState + deltaStep) % 4) + 4) % 4 as BridgeState;
    this.bridgeTargetAngleY += deltaStep * (Math.PI / 2);
    this.actionCount += 1;
    this.sound.playBridgeTurn();

    if (this.activeHint?.target.kind === 'bridge') {
      this.clearHint();
    }
  }

  private toggleGate(): void {
    if (!this.started || this.won) return;
    if (this.isKeeperOnGate()) {
      this.sound.playBlocked();
      this.showToast('先离开青色闸臂再摆动它。', 2000);
      return;
    }
    if (this.isWalking()) {
      // Check if remaining walk path crosses the gate; if so cancel walk safely at current node
      const crossesGate = this.walkPath
        .slice(this.walkSegIndex)
        .some((id) => this.nodes.get(id)?.zone === 'gate');
      if (crossesGate) {
        this.sound.playBlocked();
        this.showToast('等守灯人停稳后再扳闸。', 1800);
        return;
      }
    }

    this.gateState = ((this.gateState + 1) % 3) as GateState;
    this.gateTargetAngleX = gateStateToAngleX(this.gateState);
    this.actionCount += 1;
    this.sound.playGateSwing();

    if (this.activeHint?.target.kind === 'gate') {
      this.clearHint();
    }
  }

  // =========================================================================
  // Walk Pathfinding & Navigation
  // =========================================================================
  private tryWalkTo(goalNodeId: string): boolean {
    if (!this.started || this.won) return false;
    if (this.isBridgeMoving() || this.isGateMoving()) return false;

    // If currently walking, reroute cleanly from the node we are arriving at
    const startId = this.isWalking()
      ? this.walkPath[this.walkSegIndex + 1]
      : this.currentNodeId;

    const adj = buildAdjacency(
      this.bridgeState,
      this.gateState,
      this.isBridgeMoving(),
      this.isGateMoving()
    );
    const path = findPath(startId, goalNodeId, adj);
    if (!path) return false;

    if (path.length === 1 && !this.isWalking()) {
      return true;
    }

    if (this.isWalking()) {
      // Keep current segment in progress, append new path after next node
      const curFrom = this.walkPath[this.walkSegIndex];
      this.walkPath = [curFrom, ...path];
      this.walkSegIndex = 0;
    } else {
      this.walkPath = path;
      this.walkSegIndex = 0;
      this.walkSegProgress = 0;
      this.stepSoundPlayedForSeg = -1;
    }

    this.actionCount += 1;
    this.sound.playTileSelect();

    // Show expanding ripple ring on destination tile
    const destNode = this.nodes.get(goalNodeId);
    if (destNode) {
      getNodeWorldPos(destNode, this.bridgeAngleY, this.gateState, this.tmpVec);
      this.refs.clickRipple.position.set(this.tmpVec.x, this.tmpVec.y + 0.025, this.tmpVec.z);
      this.refs.clickRipple.visible = true;
      this.clickRippleTime = 0;
    }

    if (this.activeHint?.target.kind === 'node') {
      this.clearHint();
    }
    return true;
  }

  // =========================================================================
  // Hints & Toast Notifications
  // =========================================================================
  private showHint(): void {
    if (!this.started) {
      this.startGame();
    }
    if (this.won) return;

    const hint = computeHint(
      this.currentNodeId,
      this.nodes,
      this.bridgeState,
      this.gateState,
      this.hasCrystal
    );
    this.activeHint = hint;
    this.showToast(hint.message, 4600);
    this.updateHintVisuals();
  }

  private clearHint(): void {
    this.activeHint = null;
    this.refs.hintRing.visible = false;
    this.refs.hintDiamond.visible = false;
  }

  private updateHintVisuals(): void {
    if (!this.activeHint || this.won) {
      this.refs.hintRing.visible = false;
      this.refs.hintDiamond.visible = false;
      return;
    }

    const t = this.activeHint.target;
    if (t.kind === 'node') {
      const node = this.nodes.get(t.nodeId);
      if (node) {
        getNodeWorldPos(node, this.bridgeAngleY, this.gateState, this.tmpVec);
        this.refs.hintRing.position.set(this.tmpVec.x, this.tmpVec.y + 0.03, this.tmpVec.z);
        this.refs.hintRing.visible = true;
        this.refs.hintDiamond.visible = false;
      }
    } else if (t.kind === 'bridge') {
      this.refs.hintRing.visible = false;
      this.refs.bridgeHandleWorldAnchor.getWorldPosition(this.tmpVec);
      this.refs.hintDiamond.position.set(
        this.tmpVec.x,
        this.tmpVec.y + 0.35 + Math.sin(this.totalTime * 3.8) * 0.1,
        this.tmpVec.z
      );
      this.refs.hintDiamond.visible = true;
    } else if (t.kind === 'gate') {
      this.refs.hintRing.visible = false;
      this.refs.gateKnobWorldAnchor.getWorldPosition(this.tmpVec);
      this.refs.hintDiamond.position.set(
        this.tmpVec.x,
        this.tmpVec.y + 0.65 + Math.sin(this.totalTime * 3.8) * 0.1,
        this.tmpVec.z
      );
      this.refs.hintDiamond.visible = true;
    }
  }

  private showToast(text: string, durationMs = 3200): void {
    this.elToast.textContent = text;
    this.elToast.classList.add('visible');
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.elToast.classList.remove('visible');
      this.toastTimeout = null;
    }, durationMs);
  }

  private hideToast(): void {
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
      this.toastTimeout = null;
    }
    this.elToast.classList.remove('visible');
  }

  // =========================================================================
  // Input Handling (Keyboard + Pointer Raycasting + Bridge Drag)
  // =========================================================================
  private updateRaycasterFromClient(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
  }

  private getBridgePlaneAngle(clientX: number, clientY: number): number | null {
    this.updateRaycasterFromClient(clientX, clientY);
    const hit = this.raycaster.ray.intersectPlane(this.horizontalPlane, this.tmpVec);
    if (!hit) return null;
    const dx = hit.x - BRIDGE_PIVOT.x;
    const dz = hit.z - BRIDGE_PIVOT.z;
    if (dx * dx + dz * dz < 0.04) return null;
    // Exact Y-rotation angle matching local (-x) arm pointing toward (dx, dz)
    return Math.atan2(dz, -dx);
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.toLowerCase();

    if (!this.started && (key === 'enter' || key === ' ')) {
      e.preventDefault();
      this.sound.unlock();
      this.sound.playUiTick();
      this.startGame();
      return;
    }

    if (key === 'h') {
      e.preventDefault();
      this.sound.unlock();
      this.sound.playUiTick();
      this.showHint();
    } else if (key === 'r') {
      e.preventDefault();
      this.sound.unlock();
      this.sound.playUiTick();
      this.restart(true);
    } else if (key === 'm') {
      e.preventDefault();
      const muted = this.sound.toggleMute();
      this.btnMute.textContent = muted ? '静音' : '声音';
      this.btnMute.setAttribute('aria-pressed', String(muted));
    } else if (key === 'q') {
      e.preventDefault();
      this.sound.unlock();
      this.rotateBridgeByStep(1);
    } else if (key === 'e') {
      e.preventDefault();
      this.sound.unlock();
      this.rotateBridgeByStep(-1);
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.sound.unlock();
      this.toggleGate();
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    this.sound.unlock();
    if (!this.started || this.won) return;

    this.updateRaycasterFromClient(e.clientX, e.clientY);

    // 1. Check dedicated coral gate knobs first (tip knob + always-visible hinge button)
    const gateHits = this.raycaster.intersectObjects(this.refs.gateInteractables, false);
    if (gateHits.length > 0) {
      const topGateObj = gateHits[0].object;
      if (topGateObj.userData.interactive === 'gateKnob') {
        this.toggleGate();
        return;
      }
      // If gate is currently vertical (UP), clicking any teal block swings it down!
      if (this.gateState === 0 && !this.isGateMoving()) {
        this.toggleGate();
        return;
      }
    }

    // 2. Check amber bridge handle / bridge arm (supports both drag-to-rotate AND click-to-walk)
    const bridgeHits = this.raycaster.intersectObjects(this.refs.bridgeInteractables, false);
    if (bridgeHits.length > 0) {
      const hitObj = bridgeHits[0].object;
      this.bridgePointerDown = true;
      this.bridgeDragging = false;
      this.bridgeDownIsHandle = hitObj.userData.interactive === 'bridgeHandle';
      this.bridgeDownNodeId =
        (hitObj.userData.nodeId as string | undefined) ??
        (hitObj.userData.fallbackNodeId as string | undefined) ??
        null;
      this.pointerDownClient = { x: e.clientX, y: e.clientY };
      this.bridgeAngleBeforeDrag = this.bridgeAngleY;
      const planeAngle = this.getBridgePlaneAngle(e.clientX, e.clientY);
      this.dragLastWorldAngle = planeAngle ?? this.bridgeAngleY;
      return;
    }

    // 3. Check all walkable tiles (including lowered teal gate tiles!)
    const walkHits = this.raycaster.intersectObjects(this.refs.walkableMeshes, false);
    if (walkHits.length > 0) {
      const hitObj = walkHits[0].object;
      const nodeId = hitObj.userData.nodeId as string | undefined;
      if (nodeId) {
        const walked = this.tryWalkTo(nodeId);
        if (!walked) {
          // If clicking an unreachable lowered gate tile while gate isn't needed for walking, let it toggle!
          if (hitObj.userData.isGateTile) {
            this.toggleGate();
          } else {
            this.sound.playBlocked();
          }
        }
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.started || this.won) {
      this.canvas.style.cursor = 'default';
      return;
    }

    if (this.bridgePointerDown) {
      const dx = e.clientX - this.pointerDownClient.x;
      const dy = e.clientY - this.pointerDownClient.y;
      if (!this.bridgeDragging && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        if (this.isWalking()) {
          // Don't start rotating mid-stride
          return;
        }
        this.bridgeDragging = true;
        this.canvas.style.cursor = 'grabbing';
      }

      if (this.bridgeDragging) {
        const planeAngle = this.getBridgePlaneAngle(e.clientX, e.clientY);
        if (planeAngle !== null) {
          const delta = normalizeAngle(planeAngle - this.dragLastWorldAngle);
          this.dragLastWorldAngle = planeAngle;
          this.bridgeAngleY += delta;
          this.bridgeTargetAngleY = this.bridgeAngleY;
          this.refs.bridgeGroup.rotation.y = this.bridgeAngleY;

          // Keep keeper smoothly riding on the bridge while dragging!
          if (this.isKeeperOnBridge()) {
            this.syncKeeperToCurrentNode();
          }
        }
      }
      return;
    }

    // Hover cursor feedback
    this.updateRaycasterFromClient(e.clientX, e.clientY);
    const gateHits = this.raycaster.intersectObjects(this.refs.gateInteractables, false);
    if (
      gateHits.length > 0 &&
      (gateHits[0].object.userData.interactive === 'gateKnob' || this.gateState === 0)
    ) {
      this.canvas.style.cursor = 'pointer';
      return;
    }

    const bridgeHits = this.raycaster.intersectObjects(this.refs.bridgeInteractables, false);
    if (bridgeHits.length > 0) {
      this.canvas.style.cursor =
        bridgeHits[0].object.userData.interactive === 'bridgeHandle' ? 'grab' : 'pointer';
      return;
    }

    const walkHits = this.raycaster.intersectObjects(this.refs.walkableMeshes, false);
    if (walkHits.length > 0) {
      const nodeId = walkHits[0].object.userData.nodeId as string | undefined;
      if (nodeId) {
        const adj = buildAdjacency(
          this.bridgeState,
          this.gateState,
          this.isBridgeMoving(),
          this.isGateMoving()
        );
        const startId = this.isWalking()
          ? this.walkPath[this.walkSegIndex + 1]
          : this.currentNodeId;
        const reachable = findPath(startId, nodeId, adj) !== null;
        this.canvas.style.cursor = reachable ? 'pointer' : 'default';
        return;
      }
    }

    this.canvas.style.cursor = 'default';
  };

  private handlePointerUp = (): void => {
    if (!this.bridgePointerDown) return;

    const wasDragging = this.bridgeDragging;
    const wasHandle = this.bridgeDownIsHandle;
    const clickedNodeId = this.bridgeDownNodeId;

    this.bridgePointerDown = false;
    this.bridgeDragging = false;
    this.canvas.style.cursor = 'default';

    if (wasDragging) {
      // Snap to nearest 90° increment
      const snappedSteps = Math.round(this.bridgeAngleY / (Math.PI / 2));
      this.bridgeTargetAngleY = snappedSteps * (Math.PI / 2);
      const newState = (((snappedSteps % 4) + 4) % 4) as BridgeState;
      const changed =
        newState !== this.bridgeState ||
        Math.abs(this.bridgeTargetAngleY - this.bridgeAngleBeforeDrag) > 0.35;
      this.bridgeState = newState;

      if (changed) {
        this.actionCount += 1;
        this.sound.playBridgeSnap();
        if (this.activeHint?.target.kind === 'bridge') {
          this.clearHint();
        }
      }
      return;
    }

    // Short click on bridge or bridge handle
    if (wasHandle) {
      this.rotateBridgeByStep(1);
      return;
    }

    if (clickedNodeId) {
      const walked = this.tryWalkTo(clickedNodeId);
      if (!walked) {
        // Smart fallback: clicking unreachable amber bridge rotates it 90°!
        this.rotateBridgeByStep(1);
      }
    }
  };

  // =========================================================================
  // Main Animation Loop
  // =========================================================================
  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.totalTime += dt;

    // 1. Update elapsed play timer
    if (this.started && !this.won) {
      this.elapsedPlayTime += dt;
      this.elTimer.textContent = formatTime(this.elapsedPlayTime);
    }

    // 2. Smoothly animate amber bridge rotation toward snapped target
    if (!this.bridgeDragging) {
      const diff = this.bridgeTargetAngleY - this.bridgeAngleY;
      if (Math.abs(diff) > 0.001) {
        const prevDiff = diff;
        this.bridgeAngleY += diff * Math.min(1, dt * 11);
        if (Math.abs(this.bridgeTargetAngleY - this.bridgeAngleY) < 0.002) {
          this.bridgeAngleY = this.bridgeTargetAngleY;
          if (Math.abs(prevDiff) > 0.02) {
            this.sound.playBridgeSnap();
          }
        }
        this.refs.bridgeGroup.rotation.y = this.bridgeAngleY;
        if (this.isKeeperOnBridge() && !this.isWalking()) {
          this.syncKeeperToCurrentNode();
        }
      }
    }

    // 3. Smoothly animate mint-teal gate swing toward target angle
    const gateDiff = this.gateTargetAngleX - this.gateAngleX;
    if (Math.abs(gateDiff) > 0.001) {
      this.gateAngleX += gateDiff * Math.min(1, dt * 9.5);
      if (Math.abs(this.gateTargetAngleX - this.gateAngleX) < 0.002) {
        this.gateAngleX = this.gateTargetAngleX;
      }
      this.refs.gateGroup.rotation.x = this.gateAngleX;
    }

    // 4. Advance keeper walking along active BFS path
    if (this.isWalking()) {
      this.advanceKeeperWalk(dt);
    }

    // 5. Update click destination ripple
    if (this.clickRippleTime >= 0) {
      this.clickRippleTime += dt;
      const dur = 0.55;
      if (this.clickRippleTime >= dur) {
        this.clickRippleTime = -1;
        this.refs.clickRipple.visible = false;
      } else {
        const p = this.clickRippleTime / dur;
        const scale = 0.75 + p * 0.95;
        this.refs.clickRipple.scale.set(scale, scale, 1);
        (this.refs.clickRipple.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
      }
    }

    // 6. Update floating hint visuals
    if (this.activeHint) {
      this.updateHintVisuals();
    }

    // 7. Victory sequence: crystal parabolic flight -> altar skyward light beam -> win card
    let altarLitProgress = 0;
    if (this.won) {
      this.victoryElapsed += dt;
      const flyDur = 0.68;

      if (this.victoryElapsed < flyDur) {
        const t = this.victoryElapsed / flyDur;
        const eased = 1 - Math.pow(1 - t, 3);
        this.refs.flyingCrystal.visible = true;
        this.refs.flyingCrystal.position.lerpVectors(
          this.victoryStartCrystalPos,
          this.refs.altarPedestalTop,
          eased
        );
        this.refs.flyingCrystal.position.y += Math.sin(t * Math.PI) * 0.65;
        this.refs.flyingCrystal.children[0].rotation.y = this.totalTime * 5.0;
      } else {
        this.refs.flyingCrystal.visible = true;
        this.refs.flyingCrystal.position.set(
          this.refs.altarPedestalTop.x,
          this.refs.altarPedestalTop.y + Math.sin(this.totalTime * 2.8) * 0.05,
          this.refs.altarPedestalTop.z
        );
        this.refs.flyingCrystal.children[0].rotation.y = this.totalTime * 2.0;

        altarLitProgress = Math.min(1, (this.victoryElapsed - flyDur) / 0.95);
      }

      if (!this.winCardShown && this.victoryElapsed >= 1.95) {
        this.winCardShown = true;
        this.elWinStats.textContent = `用时 ${formatTime(this.elapsedPlayTime)} · 行动 ${this.actionCount} 次`;
        this.elWin.classList.remove('hidden');
      }
    }

    // 8. Ambient animations & render
    this.refs.updateVisuals(this.totalTime, dt, altarLitProgress);
    this.renderer.render(this.refs.scene, this.camera);
  };

  private advanceKeeperWalk(dt: number): void {
    const fromNode = this.nodes.get(this.walkPath[this.walkSegIndex]);
    const toNode = this.nodes.get(this.walkPath[this.walkSegIndex + 1]);
    if (!fromNode || !toNode) {
      this.walkPath = [];
      return;
    }

    const fromPos = getNodeWorldPos(fromNode, this.bridgeAngleY, this.gateState, this.tmpVec);
    const toPos = getNodeWorldPos(toNode, this.bridgeAngleY, this.gateState, this.tmpVec2);

    const segDist = Math.max(0.5, fromPos.distanceTo(toPos));
    this.walkSegProgress += (WALK_SPEED * dt) / segDist;

    if (this.stepSoundPlayedForSeg !== this.walkSegIndex && this.walkSegProgress >= 0.25) {
      this.stepSoundPlayedForSeg = this.walkSegIndex;
      this.sound.playStep();
    }

    if (this.walkSegProgress >= 1) {
      this.walkSegProgress -= 1;
      this.walkSegIndex += 1;
      this.currentNodeId = toNode.id;

      // Trigger crystal pickup as soon as keeper steps onto star crystal tile
      this.checkTileTriggers(toNode);

      if (this.walkSegIndex >= this.walkPath.length - 1 || this.won) {
        this.walkPath = [];
        this.walkSegIndex = 0;
        this.walkSegProgress = 0;
        this.syncKeeperToCurrentNode();
        return;
      }

      // Continue cleanly on the next segment
      this.advanceKeeperWalk(0);
      return;
    }

    // Smoothly interpolate keeper position + cute Monument Valley step hop
    const t = this.walkSegProgress;
    this.refs.keeperGroup.position.lerpVectors(fromPos, toPos, t);

    // Subtle stair bounce vs flat stride hop
    const hopAmp = fromNode.isStair || toNode.isStair ? 0.11 : 0.075;
    this.refs.keeperBody.position.y = Math.sin(t * Math.PI) * hopAmp;

    // Smooth facing rotation toward movement direction
    const moveX = toPos.x - fromPos.x;
    const moveZ = toPos.z - fromPos.z;
    if (moveX * moveX + moveZ * moveZ > 0.0001) {
      const targetYaw = Math.atan2(moveX, moveZ);
      const yawDiff = normalizeAngle(targetYaw - this.keeperYaw);
      this.keeperYaw = normalizeAngle(this.keeperYaw + yawDiff * Math.min(1, dt * 16));
      this.refs.keeperBody.rotation.y = this.keeperYaw;
    }
  }

  private checkTileTriggers(node: WalkNode): void {
    // 1. Collect Star Crystal
    if (node.isCrystal && !this.hasCrystal) {
      this.hasCrystal = true;
      this.refs.worldCrystalGroup.visible = false;
      this.refs.keeperCarriedCrystal.visible = true;
      this.sound.playCrystalPickup();
      this.elObjective.textContent = '目标：把星晶带上祭坛';
      this.showToast('星晶到手。带它去祭坛。', 3600);
      this.clearHint();
    }

    // 2. Light Altar -> Victory!
    if (node.isAltarRune && this.hasCrystal && !this.won) {
      this.won = true;
      this.victoryElapsed = 0;
      this.winCardShown = false;
      this.refs.keeperCarriedCrystal.getWorldPosition(this.victoryStartCrystalPos);
      this.refs.keeperCarriedCrystal.visible = false;
      this.clearHint();
      this.hideToast();
      this.elObjective.textContent = '祭坛亮了';
      this.sound.playVictory();
    }
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.dispose();
  }
}
