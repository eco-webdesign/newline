export const tamanhosMolduras = ["Individual", "Dupla", "Tripla", "Quádrupla"];

const pose = (view,height,aim,width,{
  shift=.155,roll=0,fov=31,portrait=1.19,lift=.15,desktopLift=0,
}={}) => ({ view,height,aim,width,shift,roll,fov,portrait,lift,desktopLift });

const installed = pose([.51,-2.75,.51],1.55,[0,.015,0],1.04,
  {shift:0,portrait:1.07,lift:.103,desktopLift:.095,fov:28});
const stack = pose([.72,-.62,1.92],3.64,[0,.145,0],2.34,{portrait:1.12,fov:23,roll:.019});
const fit = pose([.77,-2.18,1.45],3.01,[.15,.18,0],1.26,{roll:.227,portrait:1.31});
const explode = pose([.60,-2.56,1.31],2.14,[0,-.17,0],1.13,{roll:.163,portrait:1.27});
const click = pose([.88,-2.31,.95],1.28,[0,.105,0],1.00,{fov:34,roll:.055,portrait:1.10,lift:.13});
const removal = pose([1.02,-1.78,1.11],1.76,[0,-.075,0],1.13,{fov:36,roll:.089,portrait:1.10,lift:.13});
const vertical = pose([.18,-.88,1.50],2.83,[0,-.56,0],1.08,{fov:12,portrait:1.31,lift:.16});
const pendant = pose([.025,-.205,1],8.81,[0,-3.55,0],1.38,{fov:10,portrait:1.49,lift:.17});

const mosaic = pose([0,-3.4,.115],3.46,[0,-.05,0],3.11,
  { shift:.28,portrait:1.04,lift:0,desktopLift:0,fov:15 });

function presentation(model, title, category, frame, info, camera = explode) {
  return {
    kind: "module", model, title, category, frame, pose: camera,
    specs: { Referência: model, ...info },
  };
}

const downlight = "Módulos Downlights";
const spots = "Módulos Spots";
const lamps = "Módulos Luminárias";
const optical = (power, flux, angle, dimensions, ip = "IP20") => ({
  Potência: power + " W",
  "Fluxo luminoso": flux + " lm",
  "Temperatura de cor": "2700 K",
  Facho: angle + "°",
  Dimensões: dimensions + " mm",
  Proteção: ip,
});

export const roteiroClick = [
  { kind: "installed", title: "Click", pose: installed },
  { kind: "frames", series: "micro", title: "Microborda", category: "Módulos Molduras", pose: stack },
  { kind: "frames", series: "trimless", title: "No Frame", category: "Módulos Molduras", pose: stack },
  { kind: "fit", title: "Encaixe do módulo", text: "Conecte o driver e alinhe o módulo com a abertura da moldura.", pose: fit },
  { kind: "position", title: "Primeira posição", category: "1º Click", text: "Módulo faceado", depth: .0006, pose: click },
  { kind: "position", title: "Segunda posição", category: "2º Click", text: "Módulo recuado", depth: .0085, pose: click },
  { kind: "position", title: "Terceira posição", category: "3º Click", text: "Posição para liberação do módulo", depth: .018, pose: click },
  { kind: "position", title: "Puxar para remover", text: "Desconecte o módulo do driver. A moldura fica livre para receber um novo módulo.", depth: -.039, pose: removal },
  presentation("MD1910PT", "Downlight simples", downlight, 1, optical(6, 450, 24, "37,5 × 37,5 × 60")),
  presentation("MD1911PT", "Downlight duplo", downlight, 2, optical(10, 680, 24, "75 × 37,5 × 60")),
  presentation("MD1912PT", "Downlight simples face plana", downlight, 1, optical(6, 550, 24, "37,5 × 37,5 × 60")),
  presentation("MD1913PT", "Downlight duplo face plana", downlight, 2, optical(10, 1000, 24, "75 × 37,5 × 60")),
  presentation("MS1914PT", "Spot foco direcional", spots, 1, optical(6, 500, 24, "37,5 × 37,5 × 70"), vertical),
  presentation("MS1915PT", "Spot tubular foco orbital", spots, 1, optical(6, 450, 24, "Ø30 × 70"), vertical),
  presentation("MD1916PT", "Downlight duplo difuso", lamps, 2, optical(10, 900, 100, "75 × 37,5 × 60")),
  presentation("MP1917PT", "Pendente tubular", lamps, 1, optical(6, 500, 24, "Ø26 × 500"), pendant),
  { kind: "mosaic", title: "Composições Click", pose: mosaic },
];
