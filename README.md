# Portal Avaliar

Sistema web de avaliações educacionais desenvolvido para criação, aplicação, correção e acompanhamento de avaliações e simulados.

O Portal Avaliar possui diferentes perfis de acesso e integra recursos para professores, administradores e alunos, incluindo banco de questões, avaliações digitais, resultados, relatórios e recursos de correção impressa.

---

## Visão geral

O Portal Avaliar é composto por:

- aplicação web;
- API/backend em Node.js e Express;
- banco de dados PostgreSQL;
- interface em HTML, CSS e JavaScript;
- aplicativo Android baseado na mesma aplicação web utilizando Capacitor.

### Perfis de acesso

- **Administrador:** gerenciamento geral do sistema, usuários, alunos, professores, questões, avaliações e resultados.
- **Professor:** gerenciamento de questões, avaliações e acompanhamento dos resultados.
- **Aluno:** acesso às avaliações liberadas, realização dos simulados e consulta aos resultados disponíveis.

---

## Funcionalidades

### Autenticação e usuários

- Autenticação por perfil.
- Controle de sessão.
- Perfis de administrador, professor e aluno.
- Alteração e recuperação de senha.
- Reset administrativo de senha.
- Controle de presença online/offline.

### Banco de questões

- Cadastro de questões.
- Edição de questões.
- Organização por:
  - curso;
  - série;
  - unidade;
  - disciplina.
- Inclusão de imagens nas questões.
- Utilização das questões na criação de avaliações.

### Avaliações e simulados

- Criação de avaliações.
- Edição de avaliações.
- Replicação de avaliações.
- Reaplicação de avaliações.
- Controle de tempo.
- Avisos durante a realização.
- Bloqueio de tentativas.
- Liberação manual de tentativas bloqueadas.
- Controle das respostas dos alunos.

### Avaliação impressa

- Impressão personalizada por aluno.
- Cabeçalho personalizado.
- Identificação por token.
- QR Code para identificação/correção.
- Correção de avaliações impressas.

### Resultados e relatórios

- Resultados por aluno.
- Resultados por turma.
- Resultados por série.
- Gráficos de desempenho.
- Relatórios.
- Ranking de resultados.

### Comunicação

- Chat interno entre professores e administradores.
- Indicador de presença online/offline.
- Controle de mensagens lidas.

---

## Tecnologias

### Backend

- Node.js
- Express
- PostgreSQL

### Frontend

- HTML5
- CSS3
- JavaScript

### Aplicativo

- Capacitor
- Android

---

## Requisitos

Para executar o projeto localmente:

- Node.js 18 ou superior
- PostgreSQL 13 ou superior, ou versão compatível
- npm
- Java e Android Studio, caso seja necessário gerar o aplicativo Android

---

## Instalação

Clone o repositório:

```bash
git clone https://github.com/ophelipecamargo/portal-avaliar.git
cd portal-avaliar
```

Instale as dependências:

```bash
npm install
```

Configure as variáveis de ambiente utilizando o arquivo:

```text
.env.example
```

Crie o arquivo `.env` e informe os valores correspondentes ao ambiente local.

Depois inicie o sistema:

```bash
npm start
```

A aplicação estará disponível, por padrão, em:

```text
http://localhost:3000
```

---

## Variáveis de ambiente

O sistema utiliza variáveis de ambiente para configuração do banco de dados, sessão, envio de e-mails e backups.

### PostgreSQL

```env
PGHOST=
PGPORT=
PGUSER=
PGPASSWORD=
PGDATABASE=
```

Também existe suporte à configuração por meio de:

```env
DATABASE_URL=
```

### Sessão

```env
SESSION_SECRET=
```

### Aplicação

```env
PORT=
NODE_ENV=
APP_SERVER_URL=
```

### SMTP

Configurações utilizadas para envio de e-mails:

```env
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
```

### Backup

Configurações relacionadas aos backups automáticos:

```env
BACKUP_ENABLED=
BACKUP_HOUR=
BACKUP_MINUTE=
BACKUP_ON_START=
BACKUP_KEEP=
```

### Segurança

O arquivo `.env` contém informações sensíveis e **não deve ser enviado ao GitHub**.

Utilize o arquivo `.env.example` como modelo.

---

## Estrutura do projeto

```text
portal-avaliar/
│
├── public/
│   ├── páginas HTML
│   ├── CSS
│   ├── JavaScript
│   └── assets
│
├── scripts/
│   └── utilitários operacionais
│
├── docs/
│   ├── API.md
│   ├── Projeto_AvaliaCEEP.md
│   └── APK.md
│
├── android/
│   └── projeto Android/Capacitor
│
├── backups/
│   └── backups locais do banco
│
├── db.js
├── server.js
├── package.json
├── package-lock.json
├── capacitor.config.json
├── .env.example
└── README.md
```

> O diretório `backups/` é utilizado localmente e não é versionado no Git.

---

## Arquivos principais

### `server.js`

Responsável pelo servidor Express, rotas, autenticação, sessões e regras de negócio da aplicação.

### `db.js`

Responsável pela conexão e inicialização do banco de dados, incluindo tabelas, índices e migrações incrementais.

### `public/`

Contém as interfaces da aplicação.

### `scripts/`

Contém scripts e utilitários utilizados na manutenção e operação do sistema.

### `docs/`

Documentação técnica e funcional do projeto.

---

## Principais páginas

Entre as principais interfaces do sistema estão:

- `dashboard.html`
- `questoes.html`
- `simulados-criar.html`
- `simulado-detalhe.html`
- `simulados-aluno.html`
- `simulado-realizar.html`
- `simulado-revisao.html`
- `resultados.html`
- `graficos.html`
- `liberacoes.html`
- `chat-professores.html`
- `correcao-impressa.html`
- `perfil.html`

---

## Banco de dados

A inicialização do banco é realizada por:

```javascript
db.init()
```

Durante a inicialização, o sistema pode criar ou atualizar estruturas necessárias, incluindo:

- tabelas;
- índices;
- colunas;
- estruturas utilizadas pelas funcionalidades do sistema.

O sistema também mantém informações relacionadas ao ano letivo.

O controle de atividade dos usuários utiliza o campo:

```text
last_activity
```

O chat interno utiliza estruturas específicas para mensagens e leitura, incluindo:

```text
staff_chat_messages
staff_chat_reads
```

---

## Scripts disponíveis

### Iniciar a aplicação

```bash
npm start
```

### Iniciar em produção

```bash
npm run start:prod
```

### Executar backup manual do banco

```bash
npm run backup:db
```

### Atualizar URL utilizada pelo aplicativo Android

```bash
npm run cap:update-url
```

### Validação sintática

```bash
npm test
```

---

## Validação e testes

Atualmente o projeto não possui uma suíte completa de testes automatizados.

A validação é composta principalmente por:

- testes manuais dos fluxos;
- validação sintática;
- testes funcionais da aplicação.

Também podem ser utilizados:

```bash
node --check server.js
```

```bash
node --check db.js
```

```bash
node --check public/script.js
```

---

## Checklist de testes

Antes de uma nova versão ser considerada estável, recomenda-se verificar:

### Autenticação

- [ ] Login de administrador
- [ ] Login de professor
- [ ] Login de aluno
- [ ] Alteração de senha
- [ ] Recuperação/reset de senha

### Questões

- [ ] Cadastro de questão
- [ ] Edição de questão
- [ ] Imagem da questão
- [ ] Organização por curso, série e disciplina

### Avaliações

- [ ] Criação de avaliação
- [ ] Inclusão de questões
- [ ] Aplicação da avaliação
- [ ] Controle de tempo
- [ ] Envio das respostas
- [ ] Bloqueio de tentativa
- [ ] Liberação de tentativa

### Resultados

- [ ] Resultado individual
- [ ] Resultado por turma
- [ ] Gráficos
- [ ] Relatórios
- [ ] Ranking

### Correção impressa

- [ ] Impressão individual
- [ ] Token
- [ ] QR Code
- [ ] Correção

### Comunicação

- [ ] Chat interno
- [ ] Indicador online/offline
- [ ] Badge de mensagens

### Interface

- [ ] Desktop
- [ ] Tablet
- [ ] Smartphone
- [ ] Menu lateral
- [ ] Navegação entre páginas

---

## Desenvolvimento

O projeto utiliza a branch `main` como versão principal.

Para alterações maiores, recomenda-se trabalhar em uma branch separada:

```bash
git checkout -b nome-da-alteracao
```

Após concluir e testar a alteração:

```bash
git add .
git commit -m "Descrição da alteração"
git push -u origin nome-da-alteracao
```

Alterações estáveis podem posteriormente ser incorporadas à `main`.

---

## Segurança

Alguns arquivos e diretórios são propositalmente ignorados pelo Git:

```text
.env
node_modules/
backups/
*.log
```

Esses arquivos podem conter informações sensíveis, dependências locais ou dados que não devem ser versionados.

Nunca publique no repositório:

- senhas;
- tokens;
- chaves privadas;
- credenciais de banco de dados;
- dados reais de alunos;
- backups contendo dados pessoais.

---

## Estado atual do projeto

O Portal Avaliar encontra-se em desenvolvimento contínuo.

A aplicação possui funcionalidades operacionais para:

- gerenciamento de usuários;
- banco de questões;
- criação e aplicação de avaliações;
- realização de simulados;
- resultados;
- relatórios;
- correção impressa;
- comunicação interna;
- aplicativo Android.

Novas funcionalidades e melhorias podem ser incorporadas conforme a evolução do projeto.

---

## Próximas etapas

Possíveis etapas futuras:

- aprimoramento dos testes automatizados;
- melhorias de segurança;
- otimização do banco de dados;
- melhorias de desempenho;
- publicação em ambiente de produção;
- configuração de domínio próprio;
- melhorias no aplicativo Android;
- expansão dos relatórios e indicadores.

---

## Projeto

**Portal Avaliar**

Sistema de avaliações educacionais desenvolvido com foco em organização, aplicação e acompanhamento do processo avaliativo.