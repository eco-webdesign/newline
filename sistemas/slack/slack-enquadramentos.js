import { percursoSlack } from "./slack-percurso.js";

export const capitulos = [
  "inicio", "cintas", "luminarias-1", "luminarias-2", "lineares", "fixacao", "fontes", "encerramento",
];

// Coordenadas do Blender em metros. O deslocamento vertical é uma fração do palco.
export const posesRetrato = [
  { eye: [-6.9, -4.7, 2.15], aim: [-.25, .24, 1.46], fov: 35 },
  { eye: [-5.952, -1.07, 1.207], aim: [-5.928, -.61, 1.065], fov: 37, shift: .095 },
  { ...percursoSlack.poses[2], shift: .055 },
  { eye: [-1.65, -1.96, 1.13], aim: [-1.73, -.01, 1.33], fov: 33.6, shift: .055 },
  { eye: [.39, -2.97, 1.16], aim: [.39, .04, 1.72], fov: 36.7, shift: .055 },
  { eye: [4.06, -5.38, 1.48], aim: [4.02, .29, 1.58], fov: 32.6 },
  { eye: [6.86, -.26, 2.78], aim: [6.86, .015, .98], fov: 34.1 },
  { eye: [-6.9, -4.7, 2.15], aim: [-.25, .24, 1.46], fov: 35 },
];
