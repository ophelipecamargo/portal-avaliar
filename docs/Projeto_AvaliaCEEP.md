# Projeto AvaliaCEEP

## 1. Visão geral
O AvaliaCEEP é um portal de avaliações digitais com três perfis:
- `admin`
- `professor`
- `aluno`

O sistema cobre:
- banco de questões
- criação e aplicação de avaliações
- execução pelo aluno com controle de tempo
- revisão, resultados e gráficos
- liberações de tentativas bloqueadas
- solicitações de redefinição de senha
- chat interno entre professores e administradores

## 2. Arquitetura
- Backend: Node.js + Express
- Banco: PostgreSQL
- Sessão: `express-session` com armazenamento em Postgres
- Front-end: HTML/CSS/JS estático em `public/`
- Mobile: Capacitor Android reutilizando a aplicação web

Arquivos centrais:
- `server.js`: rotas e regras de negócio
- `db.js`: schema, índices e migrações incrementais
- `public/script.js`: lógica principal de front-end
- `public/style.css`: estilos globais e mobile/app

## 3. Perfis e permissões
Admin:
- gerencia usuários
- cria e mantém avaliações
- gerencia banco de questões
- consulta relatórios e gráficos
- libera bloqueios
- acompanha solicitações de senha
- participa do chat interno

Professor:
- gerencia banco de questões
- monta avaliações
- consulta resultados, relatórios e gráficos
- gerencia liberações
- participa do chat interno

Aluno:
- realiza avaliações liberadas
- recebe avisos e pode ser bloqueado quando aplicável
- consulta seus próprios resultados e revisão liberada

## 4. Ano letivo
O sistema trabalha com ano ativo por sessão:
- o ano é selecionado no cabeçalho
- várias consultas e filtros dependem desse ano
- o histórico permanece disponível ao trocar o ano
- alunos são vinculados à turma em `aluno_ano`

## 5. Principais módulos
Banco de questões:
- cadastro com enunciado, alternativas, correta, matéria, tags e imagem
- contexto por `ano`, `curso`, `serie`, `unidade` e `disciplina`
- inclusão direta em simulados existentes

Avaliações:
- cadastro de título, turma, unidade, período e duração
- associação manual de questões
- replicação e reaplicação de avaliações

Execução do aluno:
- ordem embaralhada persistida em tentativa
- controle de duração
- registro de respostas
- envio manual e expiração automática
- bloqueio e liberação administrativa

Resultados e relatórios:
- resultado individual do aluno
- relatório por simulado/turma
- comparativo entre séries
- ranking
- desempenho por disciplina/aluno

Chat interno:
- canais fixos
- badge de mensagens não lidas
- presença online/offline com base em `last_activity`
- lista lateral de professores e admins

## 6. Banco de dados
Tabelas principais:
- `users`
- `aluno_ano`
- `password_reset_requests`
- `questoes`
- `disciplinas`
- `simulados`
- `simulado_questoes`
- `aplicacoes`
- `tentativas`
- `tentativa_respostas`
- `staff_chat_messages`
- `staff_chat_reads`

Observações:
- `db.init()` também adiciona colunas faltantes via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
- índices foram adicionados para chat, presença, tentativas e filtros de questões

## 7. Fluxos operacionais relevantes
Gestão de usuários:
- admin cria professor/admin
- admin importa alunos por ano/turma
- reset de senha pode ser manual ou via solicitação

Montagem de avaliação:
1. cadastrar disciplinas
2. cadastrar ou selecionar questões
3. criar simulado
4. associar questões
5. publicar no período desejado

Aplicação:
1. aluno inicia avaliação
2. sistema cria tentativa com tempo limite
3. aluno responde e envia
4. sistema corrige automaticamente

Bloqueio e liberação:
1. aluno pode gerar aviso durante execução
2. tentativa pode ser marcada como bloqueada
3. admin/professor libera no painel de liberações

## 8. Páginas principais
- `public/login.html`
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
- `public/perfil.html`
- `public/usuarios.html`
- `public/alunos.html`

## 9. Operação e infraestrutura
Requisitos:
- Node.js 18+
- PostgreSQL

Execução local:
1. `npm install`
2. configurar `.env`
3. `npm start`
4. `npm test` para validação sintática mínima

Backups:
- script manual: `npm run backup:db`
- suporte a backup automático com `pg_dump`
- diretório de saída: `backups/`

App Android:
- usa a mesma aplicação servida pelo Node
- a URL pode ser atualizada pelo script `npm run cap:update-url`

## 10. Situação atual da qualidade
Pontos positivos:
- schema com migração incremental simples
- separação de perfis bem definida
- cobertura funcional ampla no front
- presença e chat já integrados ao cabeçalho e ao menu mobile

Pontos de atenção:
- não existe suíte de testes funcionais automatizados
- `public/script.js` concentra muita responsabilidade
- `server.js` está grande e mistura muitos domínios
- a validação ainda depende bastante de fluxo manual no navegador

## 11. Recomendações de evolução
Prioridade alta:
- criar smoke tests básicos de API para login, questões, simulados e chat
- expandir o `npm test` para cobrir verificações além de sintaxe
- quebrar `public/script.js` em módulos por tela
- quebrar `server.js` por domínio

Prioridade média:
- documentar payloads mais detalhados por rota
- adicionar logs estruturados além de `audit.log`
- criar checklist de homologação por fluxo

## 12. Referências
- `README.md`
- `docs/API.md`
- `docs/APK.md`
