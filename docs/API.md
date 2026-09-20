API - AvaliaCEEP

Base
- Base URL padrão: `http://localhost:3000`
- Autenticação: sessão via cookie
- Resposta padrão: `{ ok: true|false, ... }`
- Perfis:
  - `admin`: gestão completa
  - `professor`: gestão acadêmica e relatórios
  - `aluno`: execução e consulta pessoal

Auth e sessão
- `POST /api/login`
  body: `{ matricula, senha }`
- `GET /api/me`
- `POST /api/logout`
- `POST /api/alterar-senha`
  body: `{ nova }`
- `POST /api/password-requests`
  body: `{ nome, matricula, email, perfil?, motivo? }`
- `POST /api/ping`
  atualiza `last_activity` do usuário logado
- `POST /api/print-token`
  gera token temporário para impressão externa

Ano letivo
- `GET /api/anos`
- `GET /api/ano`
- `PUT /api/ano`
  body: `{ ano }`

Perfil
- `GET /api/perfil`
- `PUT /api/perfil`
  body: dados pessoais do usuário

Chat interno
- `GET /api/staff-chat/channels`
- `GET /api/staff-chat/staff-presence`
  query: `minutes=1..30`
- `GET /api/staff-chat/messages`
  query: `channel, limit`
- `GET /api/staff-chat/unread`
- `POST /api/staff-chat/seen`
  body: `{ seen_at? }`
- `POST /api/staff-chat/messages`
  body: `{ channel, body }`
- `DELETE /api/staff-chat/messages/:id`

Usuários admin/professor
- `GET /api/admin/users-admin-prof`
- `POST /api/admin/users-admin-prof`
  body: `{ matricula, nome, perfil }`
- `PUT /api/admin/users-admin-prof/:matricula`
  body: `{ matricula, nome, perfil }`
- `DELETE /api/admin/users-admin-prof/:matricula`
- `POST /api/admin/reset-senha`
  body: `{ matricula }`

Solicitações de senha
- `GET /api/admin/password-requests`
  query: `status=pendente|resolvido|recusado`
- `POST /api/admin/password-requests/:id/resolve`
  body: `{ action: "reset|resolver|recusar", nota? }`

Alunos
- `POST /api/admin/importar-alunos`
  body: `{ alunos: [{ matricula, nome, serie }] }`
- `GET /api/admin/alunos-ano-atual`
- `GET /api/admin/alunos-online`
  query: `minutes=1..60`
- `GET /api/admin/alunos/:matricula/perfil`
- `PUT /api/admin/alunos/:matricula`
  body: `{ nome, serie }`
- `DELETE /api/admin/alunos/:matricula`
- `GET /api/admin/turmas-ano-atual`

Questões
- `GET /api/questoes`
  query: `ano, page, limit, search, curso, serie, unidade, disciplina_id, materia`
- `GET /api/questoes/:id`
- `POST /api/questoes`
  body: dados da questão
- `PUT /api/questoes/:id`
  body: dados da questão
- `DELETE /api/questoes/:id`
- `POST /api/upload/questao-imagem`
  multipart: `imagem`

Disciplinas
- `GET /api/disciplinas`
  query: `curso, serie, unidade, ano`
- `POST /api/disciplinas`
  body: `{ nome, curso, serie, unidade, ano }`
- `POST /api/admin/disciplinas/migrar-global`

Avaliações e simulados
- `GET /api/admin/simulados`
- `GET /api/admin/simulados/:id/print-pack`
- `POST /api/admin/simulados`
  body: dados do simulado
- `PUT /api/admin/simulados/:id`
  body: dados do simulado
- `DELETE /api/admin/simulados/:id`
- `POST /api/admin/simulados/:id/replicar`
- `POST /api/admin/simulados/:id/reaplicar`
  body: `{ inicio_em, fim_em }`
- `GET /api/simulados/:id`
- `POST /api/simulados/:id/questoes`
  body: `{ questao_id }`
- `DELETE /api/simulados/:id/questoes/:questaoId`
- `POST /api/simulados/:id/questoes/criar`
  body: dados da questão

Aluno - execução
- `GET /api/aluno/simulados`
- `POST /api/aluno/simulados/:id/iniciar`
- `GET /api/aluno/tentativas/:id`
- `GET /api/aluno/tentativas/:id/questoes/:n`
- `POST /api/aluno/tentativas/:id/responder`
  body: `{ questao_id, marcada }`
- `POST /api/aluno/tentativas/:id/aviso`
- `POST /api/aluno/tentativas/:id/enviar`
- `GET /api/aluno/tentativas/:id/disciplinas`
- `GET /api/aluno/tentativas/:id/revisao`
- `GET /api/aluno/resultados`

Relatórios
- `GET /api/admin/relatorios/unidades`
- `GET /api/admin/relatorios/turmas`
  query: `ano, unidade`
- `GET /api/admin/relatorios/simulados`
  query: `ano, unidade, turma`
- `GET /api/admin/relatorios/simulado/:id`
- `GET /api/admin/relatorios/comparativo-series`
  query: `ano, serie`
- `GET /api/admin/relatorios/desempenho-disciplina-alunos`
- `GET /api/admin/relatorios/ranking`

Liberações
- `GET /api/admin/liberacoes`
- `POST /api/admin/liberacoes/:id/liberar`

Prova impressa
- `POST /api/admin/printed-tests/resolve`
  body: `{ token }`
- `POST /api/admin/printed-tests/corrigir`
  body: `{ token, answers }`

Observações
- `last_activity` alimenta presença no chat e listagem de alunos online.
- O chat interno é exclusivo de `admin` e `professor`.
- O sistema trabalha com ano ativo na sessão para consultas e filtros.
- A correção impressa usa token assinado por aluno/prova e pode ser acessada por QR, câmera, imagem ou código colado.
