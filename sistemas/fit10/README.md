# Fit10 (página de sistema)

Estáticos para a página `/sistemas/fit10` (Newline / Interago 733, pageId 10918).

## Nova navegação 3D (WN-9)

- `fit10-pagina.js` — controlador da página (scroll cue do `.pdtHero`, lazy-load via `IntersectionObserver`/scroll, ligação dos 14 painéis e `goToStep`)
- `fit10-cena.js`, `fit10-orbita.js`, `fit10-roteiro.js`, `fit10-tempo.js`, `fit10-cena.css`
- `modelos/fit10.glb` (3,3 MB Meshopt)
- `vendor/fit10-deps.js` (1,0 MB, nome neutro sem "three" para evitar bloqueio de adblock; licenças em `vendor/LICENCA-*.txt`)

Servidos via jsDelivr com pin por commit:
`https://cdn.jsdelivr.net/gh/eco-webdesign/newline@<COMMIT>/sistemas/fit10/...`

## Piloto anterior (mantido para rollback)

- `perfil-duo.glb`, `fit10-piloto.js`, `fit10-piloto.css`, `catalog-data.js`, `vendor/fit10-assets.js`
