# Gustavo Simas — atlas pessoal

Site pessoal e portfólio interativo de Gustavo Simas da Silva, reunindo pesquisa, tecnologia, literatura, música e experimentação visual.

## Recursos

- página inicial responsiva com os eixos Investigar, Construir e Criar;
- portfólio filtrável por pesquisa, tecnologia, literatura, música e visual;
- rota `/curriculo` com currículo detalhado e impressão em PDF;
- temas claro e escuro, alto contraste, ampliação de fonte e redução de movimento;
- animações com Motion e ícones Lucide;
- SEO, sitemap, robots, manifesto de web app e metadados sociais;
- TypeScript, React 19 e Vite;
- configuração pronta para deploy no Cloudflare Workers.

## Instalação

```bash
npm install
npm run dev
```

## Build de produção

```bash
npm run build
```

Os arquivos finais serão gerados em `dist/`.

## Deploy no Cloudflare Workers

`wrangler.jsonc` tem a configuração: `dist/` vai como arquivos estáticos (rotas como
`/curriculo` caem no `index.html`) e `worker/index.ts` atende só `/api/*`. Os cabeçalhos
das páginas ficam em `public/_headers`.

```bash
npm run preview   # build e site no ambiente do Cloudflare, em localhost:8787
npm run deploy    # build e publicação
```

Para publicar a cada push, ligue o repositório em *Workers & Pages → gustavosimas →
Settings → Builds*, com build `npm run tavo:links; npm run build` e deploy
`npx wrangler deploy`.

## Conteúdo

- `src/App.tsx`: conteúdo, componentes e interações;
- `src/styles.css`: identidade visual, responsividade, acessibilidade e impressão;
- `public/assets`: fotografias e imagens do portfólio;
- `public/assets/rasgo`: a página rasgada e os recortes da colagem (da guma.digital, em domínio público/CC0; do Wikimedia Commons vêm o gráfico de William Playfair, 1786, domínio público, e o microscópio, foto CC0 de Acagastya);
- `public`: favicon, manifesto, robots, sitemap e redirecionamentos.

## Poema interativo: legibilidade

A composição, as duas escalas de leitura e os testes de “Uma Palavra Dentro da Outra”
estão documentados em [MOSAIC.md](MOSAIC.md).

```bash
npm run check:mosaic
npm run check:mosaic:browser
```

## Tavo — assistente de IA

Botão flutuante presente em todas as páginas (`src/Tavo.tsx`). Responde sobre o Gustavo
com base no conteúdo do site (`src/content.ts`), na voz do guia de estilo, via DeepSeek.

- **Chave:** copie `.env.example` para `.env` e preencha `DEEPSEEK_API_KEY`. No
  Cloudflare ela é um segredo do Worker: `npx wrangler secret bulk .env`.
- **Servidor:** `worker/tavo.ts` (rota `/api/tavo`). Em `npm run dev` a mesma
  função roda como middleware do Vite; a chave nunca chega ao navegador.
- **Guardrails:** só aceita a própria origem, rate limit (Cloudflare + memória), validação e
  limites de entrada, papel `system` bloqueado no cliente, raciocínio do modelo não é
  enviado ao navegador, marcador secreto contra vazamento do prompt, markdown renderizado
  sem HTML, tempo máximo de resposta e escopo/privacidade definidos no prompt.
- **Transparência (ISO/IEC 42001):** aviso fixo de que é uma IA, que pode errar, qual
  provedor processa as mensagens e o contato para confirmar informações; cada resposta é
  rotulada como gerada por IA.

- **Skills visuais:** tabelas, gráficos (barras, barras empilhadas, linhas, área, pizza e
  rosca; bloco `chart`, JSON validado em
  `src/tavo-markdown.ts`), diagramas Mermaid (baixado só quando aparece um diagrama e
  exibido como imagem) e blocos com botão de copiar. O prompt ensina os formatos; o que
  não passa na validação aparece como texto. Desenho em `src/TavoMarkdown.tsx`.

- **Base extra:** `tavo/faq.md` (perguntas e respostas escritas à mão, com prioridade) e
  `tavo/links.md` (coleta automática de todos os links externos do site: GitHub via API,
  ORCID, Spotify, projetos e artigos; LinkedIn, Instagram e Lattes exigem login e ficam de
  fora). Para atualizar: `npm run tavo:links`.

```bash
npm run check:tavo
npm run check:markdown
```

## Auditoria de desempenho e acessibilidade

Mede o build de produção (bundle, FCP/LCP/CLS/TBT com CPU 4x mais lenta, latência de
interação, FPS, heap entre trocas de rota e violações WCAG 2.1 AA via axe-core):

```bash
npm run build && npm run audit
```

Medidas de carregamento variam entre execuções (as fontes vêm da rede); compare
tendências, não uma execução isolada.
