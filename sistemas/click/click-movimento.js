import { THREE } from "./vendor/click-deps.js";
import { centerClickMount, makeCable, makeDriverMark } from "./click-geometria.js";

const mix = THREE.MathUtils.lerp;
const clamp = (value) => THREE.MathUtils.clamp(value, 0, 1);
const down = new THREE.Vector3(0, -1, 0);
const exploded = -.086;
const demo = "MD1912PT";

export function ease(value) {
  const x = clamp(value);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export const segment = (value, start, end) => ease((value - start) / (end - start));

function lane(origin, space, direction, progress, lift = 0) {
  const incoming = direction === 1;
  const amount = incoming ? 1-progress : progress;
  const curve = Math.sin(Math.PI*progress) ** 2;
  return origin.copy(space.right).multiplyScalar(amount * (incoming ? space.rightExit : -space.leftExit))
    .addScaledVector(space.up, curve*lift)
    .addScaledVector(space.view, -.052*amount + .015*curve);
}

function plugPose(mesh, face, direction) {
  mesh.position.set(...face);
  mesh.quaternion.setFromUnitVectors(down, direction);
  return mesh.position.clone().addScaledVector(direction, -.014).toArray();
}

function sockets(join, extension) {
  // The two contacts share an axis and the same point at the seated position.
  const direction = new THREE.Vector3(-.18,-.82,.25).normalize();
  const split = .024*(1-join);
  const seat = new THREE.Vector3(.059,.110,.015)
    .lerp(new THREE.Vector3(.006,.095,-.004),1-extension);
  return {
    upper: seat.clone().addScaledVector(direction,-split*.36).toArray(),
    lower: seat.clone().addScaledVector(direction,split*.64).toArray(),
    direction,
  };
}

function frameAssembly(stage, copyPart, material, sku) {
  const root = new THREE.Group();
  const frame = copyPart(sku);
  const springs = [];
  frame.traverse((node) => {
    if (node.userData.componente_skp === "3DED1DA3") springs.push(node);
  });
  const driver = copyPart("Driver");
  const socket = copyPart("ConectorDriver");
  const power = new THREE.Group();
  driver.add(makeDriverMark());
  power.add(driver, socket);
  root.add(frame, power);
  stage.add(root);
  const feed = makeCable(power, material, .00163);
  const cable = makeCable(power, material, .00172);

  return {
    root,
    update(anchor, detail, join, showSprings) {
      root.visible = true;
      root.position.copy(anchor);
      for (const spring of springs) spring.visible = showSprings;
      power.visible = detail > .04;
      if (!power.visible) return;

      const { upper, direction } = sockets(join,detail);
      const back = plugPose(socket,upper,direction);
      driver.position.set(.032*detail, mix(.114,.142,detail), -.015*detail);
      driver.rotation.set(-.16*detail, .25*detail, -.30*detail);
      const [x,y,z] = driver.position.toArray();
      feed.update([[x-.015,y+.002,z-.004],[x-.023,y+.012,z-.007],[x-.024,y+.026,z-.014],
        [x-.018,y+.035,z-.026]]);
      cable.update([[x+.015,y-.002,z+.002],[x+.021,y-.005,z+.002],
        [upper[0]+.017*detail,back[1]+.014*detail,back[2]-.008*detail],back]);
    },
  };
}

function routeModuleCable(rear,tail) {
  // Stay on the axis until the whole conductor is beyond the 53 mm cage.
  const exitY = Math.max(.064,rear.y+.008);
  return [
    rear.toArray(),
    [.001,mix(rear.y,exitY,.52),-.004],
    [.001,exitY,-.004],
    [mix(.001,tail[0],.46),Math.max(exitY+.006,tail[1]-.006),mix(-.004,tail[2],.36)],
    tail,
  ];
}

function moduleAssembly(stage, copyPart, material, code) {
  const root = new THREE.Group();
  const part = centerClickMount(copyPart(code));
  const connector = copyPart("ConectorModulo");
  const cable = makeCable(root, material, .00148);
  root.add(part, connector);
  stage.add(root);
  const rear = new THREE.Vector3();

  return {
    root,
    update(anchor, depth, detail, join, swing) {
      root.visible = true;
      root.position.copy(anchor);
      part.position.y = depth;
      part.rotation.set(.24*swing, -.12*swing, -.14*swing);
      connector.visible = cable.mesh.visible = detail > .15;
      if (!connector.visible) return;

      const { lower, direction } = sockets(join,detail);
      const plugTail = plugPose(connector,lower,direction.negate());
      rear.set(.001,.0594,-.004).applyEuler(part.rotation).add(part.position);
      cable.update(routeModuleCable(rear,plugTail));
    },
  };
}

export function prepareMovement(stage, copyPart, roteiro) {
  const sizes = new Set([1, ...roteiro.flatMap(({ frame }) => frame ? [frame] : [])]);
  const conductor = new THREE.MeshStandardMaterial({
    color: "#1c1b1a", roughness: .58, metalness: .035, dithering: true,
  });
  const frames = new Map(Array.from(sizes, (size) =>
    [size, frameAssembly(stage, copyPart, conductor, "MM" + (1918 + size) + "PT")]));
  const products = new Map(roteiro.flatMap(({ model }) => model
    ? [[model,moduleAssembly(stage, copyPart, conductor, model)]] : []));
  const stacks = new Map();
  for (const [series, first] of [["micro",1919],["trimless",2265]]) {
    const objects = Array.from({ length: 4 }, (_, index) => copyPart("MM" + (first + index) + "PT"));
    stacks.set(series, objects);
    stage.add(...objects);
  }
  const roots = [...Array.from(frames.values(),({ root })=>root),
    ...Array.from(products.values(),({ root })=>root), ...Array.from(stacks.values()).flat()];
  const still = new THREE.Vector3();
  const moving = new THREE.Vector3();

  function showStack(series, space, value, direction = 0) {
    stacks.get(series).forEach((object,index) => {
      const delay = index * .045;
      const progress = segment(value, .035+delay, .79+delay);
      if (direction < 0 && progress >= 1 || direction > 0 && progress <= 0) return;
      object.visible = true;
      object.position.set(0,.119-index*.077,index*.001);
      if (direction) object.position.add(lane(moving,space,direction,progress,.013));
      const turn = direction === 0 ? 0 : Math.sin(Math.PI*progress)**2;
      object.rotation.set(.085*direction*turn, -.19*direction*turn, .05*direction*turn);
    });
  }

  function module(step, anchor, depth, detail, join=0, swing=0) {
    products.get(step.model ?? demo).update(anchor, depth, detail, join, swing);
  }

  function holder(step, anchor, detail, join=0, showSprings=detail>.24) {
    frames.get(step.frame ?? 1).update(anchor,detail,join,showSprings);
  }

  return (a,b,raw,space) => {
    for (const object of roots) object.visible = false;
    if (a.kind === "mosaic") return;
    if (a.kind === "installed") {
      const release = segment(raw,.11,.57);
      const depart = segment(raw,.28,.93);
      const arrival = Math.max(space.entry, segment(raw,0,.25));
      if (depart < 1) {
        lane(moving,space,-1,depart,.025).addScaledVector(space.view,-.053*(1-arrival));
        holder(a,moving,0);
        module(a,moving,-.059*release,0,0,release*(1-depart));
      }
      if (raw > .035) showStack("micro",space,raw-.01,1);
      return;
    }
    if (a.kind === "frames") {
      showStack(a.series,space,raw,-1);
      if (b.kind === "frames") {
        if (raw > .035) showStack(b.series,space,raw,1);
      } else {
        const arrival = segment(raw,.15,.94);
        if (arrival > 0) {
          lane(moving,space,1,arrival,.011);
          holder(b,moving,1);
          module(b,moving,exploded,1,0,Math.sin(Math.PI*arrival)*.48);
        }
      }
      return;
    }
    if (a.kind === "fit") {
      const connection = segment(raw,.13,.48);
      const insertion = segment(raw,.36,.91);
      const detail = 1-segment(raw,.37,.98);
      holder(a,still,detail,connection);
      module(a,still,mix(exploded,b.depth,insertion),detail,connection,.11*insertion*(1-insertion));
      return;
    }
    if (a.kind === "position" && b.kind !== "module") {
      const release = b.depth < a.depth;
      const depth = release
        ? mix(a.depth,b.depth,segment(raw,.27,.92)) + .0037*segment(raw,.03,.21)*(1-segment(raw,.22,.48))
        : mix(a.depth,b.depth,segment(raw,.12,.78));
      holder(a,still,0);
      module(a,still,depth,0,0,release*segment(raw,.37,.83)*.25);
      return;
    }
    if (a.kind === "position") {
      const open = segment(raw,.04,.62);
      const out = segment(raw,.33,.95);
      const incoming = segment(raw,.26,.98);
      holder(a,still,0,0,open>.4);
      if (out < 1) {
        module(a,lane(moving,space,-1,out,-.010),mix(a.depth,exploded,open),0,0,.25*(1-open));
      }
      if (incoming > 0) module(b,lane(moving,space,1,incoming,.017),exploded,0);
      return;
    }

    if (b.kind === "mosaic") {
      const departure = segment(raw,.01,.22);
      if (departure < 1) {
        lane(moving,space,-1,departure,-.016);
        holder(a,moving,0,0,true);
        module(a,moving,exploded,0);
      }
      return;
    }

    const paired = a.frame !== b.frame;
    const depart = segment(raw,.14,.94);
    const arrival = b.model === "MP1917PT" ? segment(raw,.21,.97) : segment(raw,.055,.93);
    if (!paired) holder(a,still,0,0,true);
    if (depart < 1) {
      lane(moving,space,-1,depart,-.014);
      if (paired) holder(a,moving,0,0,true);
      module(a,moving,exploded,0,0,.24*Math.sin(Math.PI*depart));
    }
    if (b !== a && arrival > 0) {
      lane(moving,space,1,arrival,.017);
      if (paired) holder(b,moving,0,0,true);
      module(b,moving,exploded,0,0,.24*Math.sin(Math.PI*arrival));
    }
  };
}
