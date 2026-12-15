# Magno Motos: landing page

Site de uma página para reparo e personalização de painéis digitais de moto.
Um painel 3D (Three.js) acompanha a rolagem: liga com o autoteste, se desmonta em camadas,
simula defeitos e vira um personalizador. Todo botão leva ao WhatsApp com a mensagem já escrita.

No celular (tela em pé), cada seção é uma tela e a rolagem para em cada uma. O painel fica atrás
do texto e vai sozinho até a posição de cada seção; o autoteste roda sozinho e as camadas do
"Por dentro" viram botões numerados.

## Rodar e publicar

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # gera a pasta dist/
```

### No ar

https://magnomotos.com/

Cada `git push` na branch `main` publica de novo no GitHub Pages
(`.github/workflows/deploy.yml`). O domínio está registrado na Umbler, com o DNS apontando para o GitHub:

| Tipo | Nome | Valor |
| --- | --- | --- |
| A | @ | 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 |
| CNAME | www | angelpolicarpo.github.io |

Para levar a outra hospedagem estática (Netlify, Vercel, Cloudflare Pages, Hostinger etc.),
rode `npm run build` e publique a pasta `dist/`.

## Onde editar

| O quê | Arquivo |
| --- | --- |
| Número do WhatsApp, modelos de moto, defeitos, cores do personalizador | `src/config.js` |
| Textos da página | `index.html` |
| Cores e tipografia | `src/style.css` (variáveis em `:root`) |
| Modelo 3D do painel (camadas, placa, moldura com luzes-espia) | `src/panel3d.js` |
| Desenho do display (LCD) e dos ícones das luzes-espia | `src/lcd.js` |
| Iluminação de estúdio, câmera e brilho (bloom) | `src/stage.js` |
| Coreografia da rolagem, simulações e mensagens do WhatsApp | `src/main.js` |
| Logo, ícones, imagem de compartilhamento (`og.jpg`) | `public/` |

## Medir conversão

Cada clique num link de WhatsApp dispara:

- `dataLayer.push({ event: 'whatsapp_click', origem })` para Google Tag Manager / GA4;
- `fbq('track', 'Contact', { origem })` se o Meta Pixel estiver instalado.

`origem` diz de onde veio o clique: `topo`, `hero`, `defeito`, `personalizar`, `final`, `rodape` ou `flutuante`.

## Pendências com o Magno

- Conferir com o Magno a lista de modelos atendidos e os serviços citados (troca de película, LEDs, vedação etc.).
- Se mudar de endereço (domínio próprio), trocar as URLs absolutas em `index.html`: `og:url`, `og:image`, `canonical` e o JSON-LD.
- Se tiver: horário, fotos reais da bancada e depoimentos de clientes. Isso aumenta a confiança.
- Os dados legais (Magnomotos Eletrônica, CNPJ, bairro e CEP) e as redes sociais estão no rodapé de `index.html` e no JSON-LD (`sameAs`). Se mudarem, trocar nos dois lugares.

## Créditos

Fontes: Archivo (OFL) e DSEG (OFL, licença em `public/fonts/DSEG-LICENSE.txt`).
