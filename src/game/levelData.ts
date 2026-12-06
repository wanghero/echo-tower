import * as THREE from 'three';
import type { BridgeState, GateState, HintSuggestion, WalkNode } from './types';

export const BRIDGE_PIVOT = new THREE.Vector3(0, 0, 0);
export const GATE_PIVOT = new THREE.Vector3(-1, 4, 0);

/**
 * Exact architectural walk graph of Chapter 1 · 回声塔 (Echo Tower).
 * Every cube centered at (x, y, z) has its walkable top surface at (x, y + 0.5, z).
 */
export function createLevelNodes(): Map<string, WalkNode> {
  const nodes = new Map<string, WalkNode>();
  const add = (node: WalkNode) => nodes.set(node.id, node);

  // 1. Start Lavender 2x2 platform (y = 0, top = 0.5)
  add({ id: 'start_00', zone: 'start', pos: new THREE.Vector3(-1, 0.5, 5) });
  add({ id: 'start_10', zone: 'start', pos: new THREE.Vector3(0, 0.5, 5) });
  add({ id: 'start_01', zone: 'start', pos: new THREE.Vector3(-1, 0.5, 6) });
  add({ id: 'start_11', zone: 'start', pos: new THREE.Vector3(0, 0.5, 6) });

  // 2. Dusty-rose bridge approach (2 tiles going NE toward pivot)
  add({ id: 'app_1', zone: 'approach', pos: new THREE.Vector3(0, 0.5, 4) });
  add({ id: 'app_2', zone: 'approach', pos: new THREE.Vector3(0, 0.5, 3) });

  // 3. Rotating Amber Bridge walkable tiles (pivot (0,0,0) holds vertical bronze mast)
  add({
    id: 'bridge_mid',
    zone: 'bridge',
    pos: new THREE.Vector3(-1, 0.5, 0),
    localPos: new THREE.Vector3(-1, 0.5, 0),
  });
  add({
    id: 'bridge_tip',
    zone: 'bridge',
    pos: new THREE.Vector3(-2, 0.5, 0),
    localPos: new THREE.Vector3(-2, 0.5, 0),
  });

  // 4. Dusty-rose stair landing (2 tiles at bottom of grand staircase)
  add({ id: 'land_0', zone: 'landing', pos: new THREE.Vector3(3, 0.5, 0) });
  add({ id: 'land_1', zone: 'landing', pos: new THREE.Vector3(3, 0.5, 1) });

  // 5. Blush-sandstone Grand Staircase (4 units in +x, rising +4 in +y across 16 steps)
  add({ id: 'stair_1', zone: 'stair', pos: new THREE.Vector3(4, 1.0, 0), isStair: true });
  add({ id: 'stair_2', zone: 'stair', pos: new THREE.Vector3(5, 2.0, 0), isStair: true });
  add({ id: 'stair_3', zone: 'stair', pos: new THREE.Vector3(6, 3.0, 0), isStair: true });
  add({ id: 'stair_4', zone: 'stair', pos: new THREE.Vector3(7, 4.0, 0), isStair: true });

  // 6. 2x2 Tower Terrace (y = 4, top = 4.5)
  add({ id: 'tower_00', zone: 'tower', pos: new THREE.Vector3(8, 4.5, 0) });
  add({ id: 'tower_10', zone: 'tower', pos: new THREE.Vector3(9, 4.5, 0) });
  add({ id: 'tower_01', zone: 'tower', pos: new THREE.Vector3(8, 4.5, -1) });
  add({ id: 'tower_11', zone: 'tower', pos: new THREE.Vector3(9, 4.5, -1) });

  // 7. Upper Pink Sky-Bridge (6 tiles) + Junction J, Corner K, Mast-top M
  add({ id: 'sky_1', zone: 'sky', pos: new THREE.Vector3(7, 4.5, -1) });
  add({ id: 'sky_2', zone: 'sky', pos: new THREE.Vector3(6, 4.5, -1) });
  add({ id: 'sky_3', zone: 'sky', pos: new THREE.Vector3(5, 4.5, -1) });
  add({ id: 'sky_4', zone: 'sky', pos: new THREE.Vector3(4, 4.5, -1) });
  add({ id: 'sky_5', zone: 'sky', pos: new THREE.Vector3(3, 4.5, -1) });
  add({ id: 'sky_6', zone: 'sky', pos: new THREE.Vector3(2, 4.5, -1) });
  add({ id: 'sky_j', zone: 'sky', pos: new THREE.Vector3(1, 4.5, -1) });
  add({ id: 'sky_k', zone: 'sky', pos: new THREE.Vector3(1, 4.5, 0) });
  add({ id: 'sky_m', zone: 'sky', pos: new THREE.Vector3(0, 4.5, 0) });

  // 8. Hinged Mint-Teal Gate Arm (walkable only when lowered SW or NE)
  add({ id: 'gate_0', zone: 'gate', pos: new THREE.Vector3(-1, 4.5, 0) });
  add({ id: 'gate_1', zone: 'gate', pos: new THREE.Vector3(-1, 4.5, 1) });
  add({ id: 'gate_2', zone: 'gate', pos: new THREE.Vector3(-1, 4.5, 2) });

  // 9. Floating Lavender Star-Crystal Ledge (y = 4, top = 4.5)
  add({ id: 'ledge_0', zone: 'ledge', pos: new THREE.Vector3(-1, 4.5, 3) });
  add({ id: 'ledge_1', zone: 'ledge', pos: new THREE.Vector3(-1, 4.5, 4) });
  add({
    id: 'ledge_2',
    zone: 'ledge',
    pos: new THREE.Vector3(-1, 4.5, 5),
    isCrystal: true,
  });

  // 10. Butter-Cream Altar Platform (visually perched above sky_j via isometric illusion!)
  add({ id: 'altar_0', zone: 'altar', pos: new THREE.Vector3(-1, 4.5, -3) });
  add({
    id: 'altar_rune',
    zone: 'altar',
    pos: new THREE.Vector3(0, 4.5, -3),
    isAltarRune: true,
  });

  return nodes;
}

/**
 * Computes current world walk surface position for any node given exact
 * mechanism angles (supports smooth riding while rotating the bridge!).
 */
export function getNodeWorldPos(
  node: WalkNode,
  bridgeAngleY: number,
  gateState: GateState,
  target = new THREE.Vector3()
): THREE.Vector3 {
  if (node.zone === 'bridge' && node.localPos) {
    const cos = Math.cos(bridgeAngleY);
    const sin = Math.sin(bridgeAngleY);
    const lx = node.localPos.x;
    const lz = node.localPos.z;
    // Right-handed Y rotation around BRIDGE_PIVOT
    const wx = BRIDGE_PIVOT.x + lx * cos + lz * sin;
    const wz = BRIDGE_PIVOT.z - lx * sin + lz * cos;
    return target.set(wx, BRIDGE_PIVOT.y + node.localPos.y, wz);
  }
  if (node.zone === 'gate') {
    const idx = node.id === 'gate_0' ? 0 : node.id === 'gate_1' ? 1 : 2;
    const dirZ = gateState === 1 ? 1 : gateState === 2 ? -1 : 0;
    return target.set(GATE_PIVOT.x, GATE_PIVOT.y + 0.5, GATE_PIVOT.z + idx * dirZ);
  }
  return target.copy(node.pos);
}

const STATIC_EDGES: ReadonlyArray<readonly [string, string]> = [
  // Start platform 2x2
  ['start_00', 'start_10'],
  ['start_00', 'start_01'],
  ['start_10', 'start_11'],
  ['start_01', 'start_11'],
  // Approach
  ['start_10', 'app_1'],
  ['app_1', 'app_2'],
  // Bridge internal
  ['bridge_mid', 'bridge_tip'],
  // Landing + Stairs
  ['land_0', 'land_1'],
  ['land_0', 'stair_1'],
  ['stair_1', 'stair_2'],
  ['stair_2', 'stair_3'],
  ['stair_3', 'stair_4'],
  ['stair_4', 'tower_00'],
  // Tower 2x2
  ['tower_00', 'tower_10'],
  ['tower_00', 'tower_01'],
  ['tower_10', 'tower_11'],
  ['tower_01', 'tower_11'],
  // Upper Sky-Bridge
  ['tower_01', 'sky_1'],
  ['sky_1', 'sky_2'],
  ['sky_2', 'sky_3'],
  ['sky_3', 'sky_4'],
  ['sky_4', 'sky_5'],
  ['sky_5', 'sky_6'],
  ['sky_6', 'sky_j'],
  ['sky_j', 'sky_k'],
  ['sky_k', 'sky_m'],
  // Floating lavender ledge
  ['ledge_0', 'ledge_1'],
  ['ledge_1', 'ledge_2'],
  // Cream altar platform
  ['altar_0', 'altar_rune'],
];

/**
 * Builds the active bidirectional adjacency map based on current snapped
 * bridge & gate configurations.
 */
export function buildAdjacency(
  bridgeState: BridgeState,
  gateState: GateState,
  bridgeMoving: boolean,
  gateMoving: boolean
): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  const connect = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  };

  for (const [a, b] of STATIC_EDGES) {
    connect(a, b);
  }

  // Dynamic bridge connections when settled
  if (!bridgeMoving) {
    if (bridgeState === 1) {
      connect('app_2', 'bridge_tip');
    } else if (bridgeState === 2) {
      connect('bridge_tip', 'land_0');
    }
  }

  // Dynamic gate connections when lowered and settled
  if (!gateMoving && (gateState === 1 || gateState === 2)) {
    connect('sky_m', 'gate_0');
    connect('gate_0', 'gate_1');
    connect('gate_1', 'gate_2');
    if (gateState === 1) {
      connect('gate_2', 'ledge_0');
    } else {
      connect('gate_2', 'altar_0');
    }
  }

  return adj;
}

/**
 * Shortest-path BFS from startId to goalId on the current walk graph.
 * Returns array of node IDs starting with startId and ending with goalId, or null.
 */
export function findPath(
  startId: string,
  goalId: string,
  adj: Map<string, string[]>
): string[] | null {
  if (startId === goalId) return [startId];
  const queue: string[] = [startId];
  const prev = new Map<string, string | null>([[startId, null]]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const neighbors = adj.get(cur);
    if (!neighbors) continue;
    for (const next of neighbors) {
      if (prev.has(next)) continue;
      prev.set(next, cur);
      if (next === goalId) {
        const path: string[] = [];
        let p: string | null = goalId;
        while (p !== null) {
          path.push(p);
          p = prev.get(p) ?? null;
        }
        path.reverse();
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * Contextual next-step hint solver covering every reachable game state.
 */
export function computeHint(
  currentNodeId: string,
  nodes: Map<string, WalkNode>,
  bridgeState: BridgeState,
  gateState: GateState,
  hasCrystal: boolean
): HintSuggestion {
  const cur = nodes.get(currentNodeId);
  const zone = cur?.zone ?? 'start';

  if (!hasCrystal) {
    if (zone === 'start' || zone === 'approach') {
      if (bridgeState !== 1) {
        if (currentNodeId !== 'app_2') {
          return {
            message: '沿步道走到桥边。',
            target: { kind: 'node', nodeId: 'app_2' },
          };
        }
        return {
          message: '拖动桥臂的把手（或按 Q / E），把琥珀桥转过来接上步道。',
          target: { kind: 'bridge' },
        };
      }
      return {
        message: '走上琥珀桥臂。',
        target: { kind: 'node', nodeId: 'bridge_mid' },
      };
    }

    if (zone === 'bridge') {
      if (bridgeState !== 2) {
        return {
          message: '拖动桥臂（或按 Q / E），把守灯人摆渡到石阶那一侧。',
          target: { kind: 'bridge' },
        };
      }
      return {
        message: '沿着长阶登上回声塔顶。',
        target: { kind: 'node', nodeId: 'sky_m' },
      };
    }

    if (zone === 'landing' || zone === 'stair' || zone === 'tower' || zone === 'sky') {
      if (gateState !== 1) {
        return {
          message: '点击青色闸臂的圆钮（或按空格），让它向星晶平台垂下。',
          target: { kind: 'gate' },
        };
      }
      return {
        message: '穿过青色闸臂，取回浮空台上的星晶。',
        target: { kind: 'node', nodeId: 'ledge_2' },
      };
    }

    if (zone === 'gate' || zone === 'ledge') {
      return {
        message: '走向浮空台尽头，取回星晶。',
        target: { kind: 'node', nodeId: 'ledge_2' },
      };
    }

    // If somehow on altar without crystal
    if (gateState !== 2) {
      return {
        message: '先摆动闸臂接回祭坛，返回去取星晶。',
        target: { kind: 'gate' },
      };
    }
    return {
      message: '先回到桅杆顶的小平台，再去取星晶。',
      target: { kind: 'node', nodeId: 'sky_m' },
    };
  }

  // Has crystal -> guide to altar!
  if (zone === 'ledge' || zone === 'gate') {
    if (zone === 'ledge' && gateState !== 1) {
      return {
        message: '点击青色闸臂的圆钮（或按空格），接回浮空台。',
        target: { kind: 'gate' },
      };
    }
    if (zone === 'gate' && gateState === 2) {
      return {
        message: '带着星晶走上祭坛。',
        target: { kind: 'node', nodeId: 'altar_rune' },
      };
    }
    return {
      message: '走到桅杆顶的小平台。',
      target: { kind: 'node', nodeId: 'sky_m' },
    };
  }

  if (zone === 'start' || zone === 'approach') {
    if (bridgeState !== 1) {
      return {
        message: '先把琥珀桥转过来接上步道。',
        target: { kind: 'bridge' },
      };
    }
    return {
      message: '走上琥珀桥臂，重新登上回声塔。',
      target: { kind: 'node', nodeId: 'bridge_mid' },
    };
  }

  if (zone === 'bridge') {
    if (bridgeState !== 2) {
      return {
        message: '转动桥臂到石阶一侧。',
        target: { kind: 'bridge' },
      };
    }
    return {
      message: '登上石阶回到塔顶。',
      target: { kind: 'node', nodeId: 'sky_m' },
    };
  }

  if (zone === 'altar') {
    return {
      message: '带着星晶走上祭坛。',
      target: { kind: 'node', nodeId: 'altar_rune' },
    };
  }

  // On landing / stair / tower / sky with crystal
  if (gateState !== 2) {
    return {
      message: '再点一下圆钮（或按空格），让闸臂摆到祭坛那一侧。',
      target: { kind: 'gate' },
    };
  }

  return {
    message: '带着星晶走上祭坛。',
    target: { kind: 'node', nodeId: 'altar_rune' },
  };
}
