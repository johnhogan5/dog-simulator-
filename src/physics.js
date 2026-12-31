// Rapier world: what the dog bumps into, what the ball bounces off, what the camera must not enter.
import RAPIER from '../vendor/rapier/rapier.js';
import { STEP_UP } from './terrain.js';

const G = { DOG_WALL: 1, SCENE: 2, BALL: 4, DOG: 8, EDGE: 16 };
const groups = (is, hits) => ((is << 16) | hits) >>> 0;
const NONE = { x: 0, y: 0, z: 0, w: 1 };

export const DOG_RADIUS = 0.25;
export const BALL_RADIUS = 0.085;
export const STEP = 1 / 60;

export const initPhysics = () => RAPIER.init();

export class Physics {
  constructor(terrain) {
    this.terrain = terrain;
    const w = this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    w.timestep = STEP;
    this.fixed = w.createRigidBody(RAPIER.RigidBodyDesc.fixed());

    const box = (hx, hy, hz, x, y, z, g) => w.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setCollisionGroups(g), this.fixed);
    const wall = groups(G.DOG_WALL, G.DOG);
    for (const b of terrain.solid) box(b.hx, 6, b.hz, b.x, 0, b.z, wall);
    for (const b of terrain.ledges) box(b.hx, 1.5, b.hz, b.x, b.key - 1.5, b.z, wall);
    const { minX, maxX, minZ, maxZ } = terrain.bounds, mx = (minX + maxX) / 2, mz = (minZ + maxZ) / 2;
    const edge = groups(G.EDGE, G.DOG | G.BALL);
    box(1, 20, 40, minX - 1, 0, mz, edge); box(1, 20, 40, maxX + 1, 0, mz, edge);
    box(30, 20, 1, mx, 0, minZ - 1, edge); box(30, 20, 1, mx, 0, maxZ + 1, edge);

    // The dog floats one step-height above its paws, so steps slide underneath and walls stop it.
    this.dogHalf = 0.2;
    this.dogLift = STEP_UP + 0.01 + this.dogHalf;
    this.dogBody = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.dogCollider = w.createCollider(RAPIER.ColliderDesc.cylinder(this.dogHalf, DOG_RADIUS)
      .setCollisionGroups(groups(G.DOG, G.DOG_WALL | G.EDGE)), this.dogBody);
    // low bumper that nudges the ball
    w.createCollider(RAPIER.ColliderDesc.ball(0.17).setTranslation(0, 0.17 - this.dogLift, 0)
      .setCollisionGroups(groups(G.DOG, G.BALL)), this.dogBody);
    this.walker = w.createCharacterController(0.02);
    this.walker.setSlideEnabled(true);
    this.move = { x: 0, y: 0, z: 0 };

    this.camShape = new RAPIER.Ball(0.16);
    this.camGroups = groups(G.DOG, G.SCENE);
    w.step();
  }

  // Exact shapes of the house, walls, furniture and ground, for the ball and the camera.
  addMesh(positions, indices) {
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(positions, indices)
      .setFriction(0.8).setRestitution(0.45)
      .setCollisionGroups(groups(G.SCENE, G.BALL | G.DOG)), this.fixed);
  }

  addHedge(b, top, bottom) {
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(b.hx, (top - bottom) / 2, b.hz)
      .setTranslation(b.x, (top + bottom) / 2, b.z).setRestitution(0.1).setFriction(1)
      .setCollisionGroups(groups(G.SCENE, G.BALL | G.DOG)), this.fixed);
  }

  placeDog(x, y, z) { this.dogBody.setTranslation({ x, y: y + this.dogLift, z }, true); }

  // Slide the dog by (dx, dz) with its paws at height y. Returns how far it really got.
  slideDog(dx, dz) {
    const m = this.move; m.x = dx; m.y = 0; m.z = dz;
    this.walker.computeColliderMovement(this.dogCollider, m, RAPIER.QueryFilterFlags.EXCLUDE_DYNAMIC,
      groups(G.DOG, G.DOG_WALL | G.EDGE));
    return this.walker.computedMovement();
  }

  dogStuck(x, y, z) {
    let hit = false;
    this.world.intersectionsWithShape({ x, y: y + this.dogLift, z }, NONE, new RAPIER.Cylinder(this.dogHalf, DOG_RADIUS - 0.02),
      () => { hit = true; return false; }, undefined, groups(G.DOG, G.DOG_WALL | G.EDGE));
    return hit;
  }

  // How far a small camera can travel from a point along a unit direction.
  castCamera(from, dir, max) {
    const hit = this.world.castShape(from, NONE, dir, this.camShape, 0, max, true, undefined, this.camGroups);
    return hit ? hit.time_of_impact : max;
  }

  clearLine(from, to) {
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    return !this.world.castRay(new RAPIER.Ray(from, d), 1, true, undefined, this.camGroups);
  }

  makeBall(x, y, z) {
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z)
      .setCcdEnabled(true).setLinearDamping(0.15).setAngularDamping(0.9));
    this.ballCollider = this.world.createCollider(RAPIER.ColliderDesc.ball(BALL_RADIUS).setDensity(65).setFriction(0.9)
      .setRestitution(0.74).setCollisionGroups(groups(G.BALL, G.SCENE | G.EDGE | G.DOG)), b);
    return b;
  }

  // Off while the ball hops out of a hedge.
  ballTouches(yes) { this.ballCollider.setCollisionGroups(groups(G.BALL, yes ? G.SCENE | G.EDGE | G.DOG : 0)); }

  step() { this.world.step(); }
}
