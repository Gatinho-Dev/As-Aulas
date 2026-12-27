# As Aulas

Agenda escolar em português para alunos, professores, representantes e direção. O aplicativo usa React, TypeScript e Vite. O Supabase fornece autenticação, PostgreSQL, armazenamento de avatares e a função opcional do Tutor IA.

**Vai iniciar o ano letivo?** Siga o [roteiro da escola](docs/inicio-do-ano.md). Ele inclui matrículas, horários, publicação e conferência dos acessos.

## Primeira execução

Use Node.js 24 e npm. A partir da raiz do projeto, execute os comandos abaixo.

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Abra [a demonstração local](http://localhost:3000/demonstracao) para experimentar três atividades fictícias sem uma conta ou banco. Recarregar a página restaura o exemplo. A atividade de demonstração nunca é gravada no Supabase.

Para usar as demais telas, configure o projeto de testes do Supabase, preencha `.env.local` e reinicie o Vite.

| Variável pública | Valor |
| --- | --- |
| `VITE_SUPABASE_URL` | URL HTTPS do projeto |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do projeto |

Todo valor com prefixo `VITE_` pode ser lido pelo navegador. Mantenha a chave `service_role`, as chaves secretas e a chave do Gemini fora do frontend.

## Banco de dados

### Instalação nova

Em um projeto Supabase vazio, aplique os arquivos de [supabase/migrations](supabase/migrations) em ordem crescente de versão. A instalação pressupõe os esquemas Auth e Storage do Supabase. Uma instalação nova cria as turmas do 6º ao 9º ano, de A até D. Confira a grade inicial do 6º D antes de usá-la. A escola cadastra as disciplinas, seus vínculos e as demais grades.

O cadastro comum cria um perfil de aluno. Para a primeira conta da direção, crie uma conta, confirme a identidade e o UUID em **Authentication → Users** e, no SQL Editor do projeto correto, substitua o marcador pelo UUID verificado. O comando deve retornar exatamente um perfil.

```sql
update public.profiles
   set role = 'admin'
 where id = '<uuid-verificado>'::uuid
   and active
   and role = 'student'
returning id, display_name, role;
```

Entre novamente para atualizar o perfil. Uma conta criada com nick continua entrando por **Entrar**. Uma conta administrativa criada com e-mail e senha também pode entrar por **Área dos professores**. A escola pode aprovar docentes pelo próprio painel.

### Instalação existente

1. Salve um backup recuperável. Faça a primeira atualização em uma cópia de homologação.
2. Confira as versões aplicadas com `supabase migration list` no projeto vinculado e verifique o esquema. Duas migrações antigas tinham o prefixo `20261026140000`. A de ocultar a turma de demonstração agora usa `20261026140001`. Confira se a coluna `classes.is_demo` e as políticas correspondentes já existem. Reconcilie divergências com o histórico real antes de aplicar novas versões.
3. Se o banco já contém os efeitos de todas as migrações até `20261118000000_area_professores.sql`, aplique somente [20261227000000_fluxos_escolares.sql](supabase/migrations/20261227000000_fluxos_escolares.sql). O arquivo inclui a criação do 6º D se faltar, os fluxos de matrícula e aprovação docente, a publicação de avisos, eventos e o ajuste do fuso horário.
4. Caso faltem versões anteriores, avalie cada script pendente antes de executá-lo. Não use `db reset` em um banco com dados. Não reaplique o histórico inteiro. O arquivo histórico `20261026140000_remover_faceid.sql` exclui uma tabela.
5. Valide as matrículas, o painel docente e os avisos em homologação. Depois, aplique a migração no banco da escola **antes** de publicar o novo frontend. O código usa as novas funções e a coluna `events.cancelled_at`.

Não altere diretamente as solicitações docentes em produção. O painel sincroniza a aprovação, o papel do perfil e as salas autorizadas em uma transação.

## Autenticação e serviços opcionais

- **Alunos** entram com nick e senha. O cadastro usa um endereço interno sem caixa postal em `@alunos.as-aulas.local`. Esse fluxo depende de sessão imediata. O Supabase Auth precisa permitir cadastro por e-mail e senha sem confirmação de e-mail. Se a escola exigir verificação por e-mail, defina outro fluxo de provisionamento para alunos antes de abrir o cadastro. A opção de confirmação do Supabase também afeta os professores.
- **Professores** usam `/professores` com e-mail real. A solicitação fica pendente mesmo quando o Auth pede confirmação. Verifique a identidade por um canal da escola antes de aprovar. Autorize o retorno em `/professores` no ambiente correspondente.
- **Google** requer o provedor configurado no Supabase, a URL de callback do provedor e o retorno em `/entrar` nas URLs permitidas. O primeiro acesso permite completar perfil e turma.
- **Passkeys** dependem do suporte do navegador, de HTTPS e da configuração do domínio no Supabase. Mantenha o acesso por senha disponível.
- **Tutor IA** usa a função [tutor-ia](supabase/functions/tutor-ia/index.ts). Configure `GEMINI_API_KEY` nos segredos da função. Se necessário, ajuste `GEMINI_MODEL`, `GEMINI_MODELOS_FALLBACK` e `TUTOR_DAILY_LIMIT`. Publique com `supabase functions deploy tutor-ia` no projeto correspondente. Confirme a disponibilidade dos modelos antes da abertura. Oriente a turma a evitar dados pessoais nos pedidos enviados à IA.

## Verificação local

```sh
npm run typecheck
npm test
npm run test:db
npx playwright install chromium
npm run test:e2e
npm run build
```

- Os testes Vitest cobrem prazos, viradas de ano, filtros, horários, notificações e componentes do tutor.
- O teste de banco usa PostgreSQL descartável via PGlite. Ele monta um contrato mínimo de Auth e Storage, executa todas as migrações e exercita permissões com diferentes contas. Não usa credenciais nem dados reais.
- Os testes Playwright iniciam o Vite em `127.0.0.1:4176` e simulam as respostas do Supabase. O relógio escolar de janeiro de 2027 é verificado com o navegador no fuso de Lisboa. A análise automática com axe cobre telas claras e escuras. Verifique também teclado, leitores de tela e aparelhos reais.
- Para um Chromium local, use `CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e`. Para os outros motores, instale-os pelo Playwright e use `npm run test:e2e -- --browser=firefox` ou `--browser=webkit` sem a variável do Chromium.

### Teste opcional com os serviços locais do Supabase

Use uma instância **local e descartável** na porta 54321 com as migrações aplicadas, confirmação de e-mail desativada, Auth, Storage e PostgREST ativos. Com o Supabase CLI no projeto local, execute na raiz do repositório.

```sh
supabase status -o json | node tests/integracao-local.mjs
```

A saída do CLI contém chaves locais. O comando acima as passa diretamente ao teste. Não publique essa saída nem copie chaves administrativas para o Vite. O teste recusa endereços fora de localhost e 127.0.0.1, cria dados temporários e tenta remover somente os registros que criou. Ele cobre autorização de matrícula, aprovação e remoção de docente, publicação, progresso, leitura, acesso pelo nick, cancelamento de evento, avatar e transferência. Se a execução for interrompida, descarte a instância de teste.

## Publicação

Defina as duas variáveis públicas no ambiente de compilação. Execute `npm run build` e publique a pasta `dist/` em HTTPS. Redirecione caminhos de navegação sem arquivo correspondente para `/index.html` com status 200. Verifique o recarregamento de uma página interna e de `/demonstracao`. Preserve os arquivos de uma versão anterior até os clientes com abas abertas recarregarem.

Antes de liberar, teste com contas separadas de aluno, docente e direção em homologação. Se uma publicação precisar ser revertida, preserve o banco e o histórico, restaure o frontend anterior compatível e avalie os dados gravados desde o backup antes de qualquer restauração.
