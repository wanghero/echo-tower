import * as THREE from 'three';

export type BridgeState = 0 | 1 | 2 | 3; // 0=NW(-x), 1=SW(+z), 2=SE(+x), 3=NE(-z)
export type GateState = 0 | 1 | 2; // 0=UP(+y), 1=SW(+z toward crystal), 2=NE(-z toward altar)

export type NodeZone =
  | 'start'
  | 'approach'
  | 'bridge'
  | 'landing'
  | 'stair'
  | 'tower'
  | 'sky'
  | 'gate'
  | 'ledge'
  | 'altar';

export interface WalkNode {
  id: string;
  zone: NodeZone;
  /** World walk surface position (for static nodes; dynamic nodes compute dynamically) */
  pos: THREE.Vector3;
  /** Optional local position relative to bridge/gate pivot */
  localPos?: THREE.Vector3;
  /** Whether this node is on the steep stair ramp */
  isStair?: boolean;
  /** Whether this is the star crystal pickup tile */
  isCrystal?: boolean;
  /** Whether this is the altar goal rune tile */
  isAltarRune?: boolean;
}

export type HintTarget =
  | { kind: 'node'; nodeId: string }
  | { kind: 'bridge' }
  | { kind: 'gate' };

export interface HintSuggestion {
  message: string;
  target: HintTarget;
}
