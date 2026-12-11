# Tour 3D do imóvel: visita interativa no navegador

Um tour em 3D em que a pessoa anda pela casa como num jogo, pelo navegador do computador, para conhecer o imóvel antes de agendar a visita.

**[Abrir o tour](https://guigaldinopgb928-wq.github.io/tour-3d-imovel/)**

![Fachada da casa no tour 3D](docs/screenshot.jpg)

## O problema

Fotos de anúncio não dão noção de como os ambientes se ligam, e uma visita presencial custa tempo para o corretor e para o cliente. Tours 3D prontos dependem de câmeras e serviços pagos.

## O que ele faz

- **Casa modelada em código** com Three.js: fachada, sala integrada, cozinha gourmet, corredor, quarto principal, segundo quarto, banheiro, deck com piscina e terreno.
- **Navegação de jogo:** WASD ou setas para andar, mouse para olhar, Espaço para pular e E para abrir e fechar portas.
- Iluminação com luz direcional e spot, materiais físicos na piscina e nos vidros e texturas geradas em canvas.

## Stack

Three.js · JavaScript · Vite

O projeto não usa um modelo 3D pronto: toda a geometria (paredes, móveis, piscina) é criada em `src/main.js` com formas básicas do Three.js. Assim o carregamento fica leve e cada ambiente pode ser ajustado direto no código.

## Como rodar

```bash
npm install
npm run dev
npm run build
```

## Próximos passos

- Carregar a planta a partir de um arquivo de configuração, para gerar o tour de outros imóveis sem mudar o código.
- Minimapa com a posição do visitante.
- Controles de toque para celular.
