AvaliaCEEP

Visão geral
- Portal de avaliações com perfis `admin`, `professor` e `aluno`.
- Backend em Node.js + Express com PostgreSQL.
- Front-end estático em HTML/CSS/JS puro.
- Aplicativo Android via Capacitor usando a mesma base web.

Funcionalidades principais
- Autenticação por perfil com sessão.
- Banco de questões com curso, série, unidade, disciplina e imagem.
- Criação, edição, replicação e reaplicação de avaliações.
- Aplicação digital para alunos com controle de tempo, avisos e bloqueio.
- Impressão personalizada por aluno com cabeçalho, token e QR para correção impressa.
- Resultados, gráficos, ranking e relatórios por turma/série.
- Liberação manual de tentativas bloqueadas.
- Chat interno para professores e administradores com presença online/offline.
- Recuperação de senha por solicitação e reset administrativo.

Stack
- Node.js
- Express
- PostgreSQL
- HTML, CSS e JavaScript
- Capacitor Android

Requisitos
- Node.js 18+
- PostgreSQL 13+ ou compatível
- Java/Android Studio apenas para build Android

Instalação
1. `npm install`
2. Configure o arquivo `.env`
3. `npm start`
4. Acesse `http://localhost:3000`

Scripts
- `npm start`: inicia o servidor
- `npm run start:prod`: inicia com `NODE_ENV=production`
- `npm run backup:db`: executa backup manual do banco
- `npm run cap:update-url`: atualiza a URL usada pelo app Android
- `npm test`: valida a sintaxe de `server.js`, `db.js` e `public/script.js`

Variáveis de ambiente
- `PORT`: porta HTTP, padrão `3000`
- `SESSION_SECRET`: segredo da sessão
- `NODE_ENV`: use `production` em ambiente real
- `DATABASE_URL`: conexão completa com Postgres, opcional
- `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`: conexão Postgres
- `PG_DUMP_PATH`: caminho do `pg_dump`, opcional
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: envio de e-mail
- `BACKUP_ENABLED=1`: ativa backup automático
- `BACKUP_HOUR`, `BACKUP_MINUTE`: agenda do backup
- `BACKUP_ON_START=1`: executa backup ao iniciar
- `BACKUP_KEEP`: quantidade de arquivos mantidos

Estrutura do projeto
- `server.js`: rotas, autenticação e regras de negócio
- `db.js`: schema, índices e migrações incrementais
- `public/`: telas e assets da aplicação
- `scripts/`: utilitários operacionais
- `docs/API.md`: rotas da API
- `docs/Projeto_AvaliaCEEP.md`: visão funcional e operacional
- `docs/APK.md`: fluxo do app Android

Páginas principais
- `public/dashboard.html`
- `public/questoes.html`
- `public/simulados-criar.html`
- `public/simulado-detalhe.html`
- `public/simulados-aluno.html`
- `public/simulado-realizar.html`
- `public/simulado-revisao.html`
- `public/resultados.html`
- `public/graficos.html`
- `public/liberacoes.html`
- `public/chat-professores.html`
- `public/correcao-impressa.html`
- `public/perfil.html`

Banco e inicialização
- `db.init()` cria tabelas, índices e colunas faltantes na subida do servidor.
- O sistema mantém histórico por ano letivo.
- `last_activity` é usado para presença de alunos, professores e admins.
- O chat interno usa `staff_chat_messages` e `staff_chat_reads`.

Validação atual
- O projeto não possui suíte de testes automatizados.
- A validação hoje é majoritariamente manual, com checagem sintática mínima via `npm test`.
- Comandos úteis:
  - `node --check server.js`
  - `node --check db.js`
  - `node --check public/script.js`

Checklist manual recomendado
1. Login com `admin`, `professor` e `aluno`
2. Cadastro e edição de questão com disciplina/imagem/curso
3. Inclusão de questão do banco em um simulado
4. Aplicação de avaliação e envio pelo aluno
5. Impressão por aluno, QR/token e correção impressa
6. Revisão, resultados, gráficos e liberações
7. Chat interno, badge do menu e presença online/offline
8. Layout mobile do menu lateral e badges

Observações importantes
- `npm test` valida sintaxe, mas não substitui teste funcional.
- Há bastante lógica concentrada em `public/script.js` e `server.js`; qualquer mudança grande deve ser testada por fluxo.
- O diretório `backups/` é preenchido apenas quando o backup é executado.

Licença
- Definir conforme a política do projeto.
