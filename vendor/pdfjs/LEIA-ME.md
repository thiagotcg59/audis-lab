# pdf.js

Leitor de PDF da Mozilla (pacote `pdfjs-dist` 4.10.38, versão `legacy`, que roda em navegadores de celular mais antigos), usado pelo módulo `src/modulos/39-pdf-do-assunto.js` para desenhar as páginas e tirar o texto dos PDFs.

Não edite estes arquivos. Para atualizar: `npm pack pdfjs-dist@<versão>`, e copie `legacy/build/pdf.min.mjs` e `legacy/build/pdf.worker.min.mjs` para esta pasta **com a extensão `.js`** (`pdf.min.js`, `pdf.worker.min.js`), e o `LICENSE`. A extensão `.js` garante que todo servidor (Vercel, GitHub Pages) mande o arquivo com o tipo JavaScript, que o navegador exige para módulos e para o worker.

Licença Apache 2.0 (arquivo `LICENSE`).
