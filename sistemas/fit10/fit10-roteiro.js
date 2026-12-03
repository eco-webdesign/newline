export const pieces = {
  'microborda': { name: 'Base Uno Microborda', style: 'rail' },
  'microborda-plano': { name: 'Direita / esquerda', style: 'corner' },
  'microborda-vertical': { name: 'Teto / parede', style: 'vertical' },
  'sobrepor': { name: 'Base Uno Sobrepor', style: 'rail' },
  'sobrepor-plano': { name: 'Direita / esquerda', style: 'corner' },
  'sobrepor-vertical': { name: 'Teto / parede', style: 'vertical' },
  'travessa': { name: 'Travessa de instalação No Frame', style: 'bracket' },
  'driver-meio': { name: 'Caixa de driver meio', style: 'driver' },
  'driver-final': { name: 'Caixa de driver final', style: 'driver' },
  'cabo-aco': { name: 'Cabo de aço', style: 'coil' },
  'canopla': { name: 'Canopla + cabo', style: 'suspension' },
  'canopla-sobrepor': { name: 'Canopla Sobrepor + cabo', style: 'suspension' },
  'indireto': { name: 'Base Uno Indireto', style: 'rail-up' },
  'haste-10': { name: 'Haste 10 cm', style: 'suspension' },
  'haste-25': { name: 'Haste 25 cm', style: 'suspension' },
  'canopla-haste': { name: 'Canopla + cabo para haste', style: 'suspension' },
  'duo': { name: 'Base Duo', style: 'rail' },
  'duo-plano': { name: 'Direita / esquerda', style: 'corner' },
  'difuso': { name: 'Módulo difuso', style: 'rail' },
  'grid': { name: 'Grid', style: 'grid' },
  'grid-articulavel': { name: 'Grid articulável', style: 'grid' },
  'spot': { name: 'Spot Fit10', style: 'spot' },
  'spot-couro': { name: 'Spot Fit10 com Couro', style: 'leather' },
  'iluminado-plano': { name: 'Canto iluminado · direita / esquerda', style: 'corner' },
  'iluminado-vertical': { name: 'Canto iluminado · teto / parede', style: 'vertical' },
};

const sobrepor90 = ['sobrepor-plano', 'sobrepor-vertical'];
const aereo = ['cabo-aco', 'canopla', 'canopla-sobrepor'];
const aereoCompleto = [...aereo, 'haste-10', 'haste-25', 'canopla-haste'];

export const chapters = [
  { title: 'Base Uno Microborda', keys: ['microborda'] },
  { title: 'Cantos 90° Uno Microborda', keys: ['microborda-plano', 'microborda-vertical'] },
  { title: 'Base Uno Sobrepor', keys: ['sobrepor'] },
  { title: 'Cantos 90° Uno Sobrepor', keys: sobrepor90 },
  { title: 'Acessórios No Frame', keys: ['travessa'] },
  { title: 'Acessórios Sobrepor', keys: ['driver-meio', 'driver-final'] },
  { title: 'Acessórios para Aéreo', keys: aereo },
  { title: 'Base Uno Indireto', keys: ['indireto'] },
  { title: 'Canto 90° Uno Sobrepor', keys: sobrepor90 },
  { title: 'Acessórios Aéreo Indireto', keys: aereoCompleto },
  { title: 'Base Duo', keys: ['duo'] },
  { title: 'Canto 90° Duo', keys: ['duo-plano'] },
  { title: 'Acessórios Aéreo', keys: aereoCompleto },
  { title: 'Módulos Fit10', keys: ['difuso', 'grid', 'grid-articulavel', 'spot', 'spot-couro', 'iluminado-plano', 'iluminado-vertical'] },
];
