export const profileKey = 'Embutido/Perfis/E_Corte_BarraFrente';
export const cutKeys = ['Dir', 'Esq'].map((side) => `Embutido/Perfis/E_Corte_Barra${side}`);
export const overheadKeys = ['Sobrepor/Perfis/S_BarraReta', 'Aereo/Perfis/PerfilUplight'];
export const connectionKeys = ['S_Conexao90', 'S_Cima_ConexaoT', 'S_ConexaoCruz', 'S_Conexao120',
  'S_ConexaoT120', 'S_ConexaoReta', 'S_ConexaoFinal'].map((part) => `Aereo/Conexoes/${part}`);
export const accessoryKeys = ['Cabo-de-aco', 'Haste-100', 'Haste-250', 'Canopla-Gesso', 'Canopla-Laje']
  .map((part) => `Aereo/Acessorios/${part}`);
export const moduleKeys = [
  'Difusor-260', 'Difusor-510', 'Difusor-1010', 'Difusor-Uplight',
  'Difusor-45-D', 'Difusor-45-E', 'Spot-Snello', 'Spot-Colibri', 'Spot-Lisse-I',
  'Spot-Snello-Indireto', 'Honeycomb-Snello', 'Honeycomb-Colibri', 'Honeycomb-Lisse',
  'Pendente-Snello', 'Pendente-Lisse-I', 'Pendente-Esfera', 'Plafon-Esfera', 'Pendente-Tubular',
].map((part) => `Fit15/Modulos/${part}`);

export const assemblyGroups = {
  forma: [
    ['perfil-04', /^Perfil 04 /], ['l-esquerda', /^Conexão L.*esquerda/u, 'perfil-04'],
    ['perfil-01', /^Perfil 01 /], ['uniao', /^Conexão I\./u, 'perfil-01'],
    ['perfil-02', /^Perfil 02 /], ['l-direita', /^Conexão L 90°\./u, 'perfil-02'],
    ['perfil-03', /^Perfil 03 /], ['terminal-esquerdo', /^Terminal do retorno esquerdo/u, 'perfil-04'],
    ['terminal-direito', /^Terminal do retorno\./u, 'perfil-03'],
  ],
  hastes: Array.from({ length: 5 }, (_, i) => [`haste-0${i + 1}`, new RegExp(`^Haste 0${i + 1} `)]),
  canoplas: [1, 2, 4].map((i) => [`canopla-0${i}`, new RegExp(`^Canopla para haste 0${i} `)]),
  modulos: [
    ['difusor-superior', /^Difusor superior/u], ['snello-01', /^Spot Snello 01/u],
    ['snello-02', /^Spot Snello 02/u], ['difusor-central', /^Difusor inferior.*mm\./u],
    ['pendente', /^Pendente tubular/u], ['colibri', /^Spot Colibri/u],
    ['difusor-esquerdo', /^Difusor inferior.*retorno esquerdo/u], ['snello-03', /^Spot Snello 03/u],
  ],
};
