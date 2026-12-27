# Preparação do ano letivo de 2027

Roteiro para a direção, a equipe técnica e os docentes. Use contas de teste antes de incluir a turma inteira.

## 1. Preparar o ambiente

- [ ] Confira a versão do banco, faça um backup e ensaie a atualização em homologação. O [guia técnico](../README.md) explica a ordem de publicação.
- [ ] Desative a antiga conta compartilhada de demonstração no Supabase Auth ou troque sua senha e encerre as sessões anteriores. A demonstração atual usa exemplos locais e dispensa uma conta.
- [ ] Confirme quais pessoas têm acesso administrativo. Revise os vínculos das turmas, os representantes e as salas autorizadas de cada docente.
- [ ] Teste a entrada com nick e senha, a criação de conta e a saída em um aparelho compartilhado. Valide separadamente Google, passkeys e Tutor IA se forem oferecidos pela escola.

## 2. Conferir as turmas

Em **Painel administrativo → Turmas**, confira nomes, anos e turnos. A série da turma e o ano de entrega são informações diferentes. Uma turma do 7º ano pode ter atividades com prazo em 2026 e em 2027.

A virada de dezembro para janeiro não promove nem remove alunos automaticamente. A escola escolhe como organizar as turmas.

| Situação | Ação indicada |
| --- | --- |
| A sala continuará com a mesma composição | Mantenha os vínculos e ajuste as atividades e a grade. |
| A nova turma deve ter um histórico separado | Crie outra sala com nome único, como **7º ano B · 2027**, e transfira os alunos para ela. |
| O aluno somente quer acompanhar outra sala da qual já faz parte | Em **Turmas**, escolha o ano e use **Definir como principal**. Os outros vínculos continuam válidos. |
| O aluno deve sair da sala anterior | Em **Matrículas**, selecione a origem, localize o aluno e use **Transferir**. Confira o destino antes da confirmação. |
| Uma sala foi encerrada | Confira as transferências e depois desative a sala em **Turmas**. Os registros continuam no banco. |

A transferência encerra o acesso à sala de origem e a designação de representante naquela sala. A nova sala se torna a principal. O histórico de atividades não é copiado. Reative uma matrícula somente após conferir o motivo do encerramento.

## 3. Definir quem pode entrar

Em **Matrículas**, selecione cada sala e decida se ela deve **Exigir aprovação**. A atualização preserva os vínculos existentes. O comportamento inicial permite entrada direta nas turmas ativas.

Para salas com informações restritas aos alunos matriculados, ative a aprovação antes de abrir as inscrições. A direção deve verificar o aluno na lista oficial e escolher **Aprovar** ou **Recusar**. O aluno pode acompanhar o pedido em **Turmas**. Enquanto estiver pendente, ele não recebe acesso ao conteúdo específico da sala. Os comunicados gerais continuam destinados a toda a escola.

## 4. Organizar as aulas

- [ ] Em **Disciplinas**, cadastre ou edite as matérias e confira a **Turma de destino**. Para reaproveitar uma lista, escolha **Copiar disciplinas de outra turma** e revise os nomes antes de adicionar. Só entram as disciplinas ativas que faltam. Use **Editar professor** para corrigir o nome exibido em uma turma.
- [ ] Em **Horários**, preencha a grade ou escolha **Usar a grade de outra turma**. O modelo copia os horários e os intervalos. As disciplinas são opcionais na cópia. Confira as aulas e os professores antes de salvar. Revise a grade inicial do 6º D e abra **Meu Horário** com uma conta da turma.
- [ ] Em **Professores**, confirme a identidade, a disciplina e as salas de cada solicitante antes de aceitar. Revise os vínculos após qualquer troca de turma. Quem está aguardando pode usar **Verificar aprovação** na área docente.
- [ ] Em **Representantes**, designe apenas os alunos autorizados para cada turma.
- [ ] Em **Eventos**, registre as datas oficiais. Confira o público, o local e os horários antes de publicar. Se precisar cancelar, o registro ficará disponível para consulta e reativação antes do início.

O cadastro de uma disciplina é compartilhado entre as turmas. Alterar seu nome afeta todas elas. Os nomes dos professores nos horários e nas disciplinas são independentes e não concedem acesso ao painel docente. As cópias mantêm a turma de origem intacta e deixam os novos nomes dos professores em branco.

## 5. Fazer o ensaio final

Use uma turma de homologação e dois alunos de salas diferentes. Avisos e eventos geram notificações internas.

1. Publique uma lição, um trabalho e uma prova. Confira o dia e o horário de Brasília no calendário e no painel.
2. Conclua uma atividade na conta do primeiro aluno. Confirme que o progresso do outro aluno não mudou.
3. Envie um aviso para uma turma e outro para toda a escola. Abra os dois pelo sino e verifique o contador de não lidas.
4. Altere o prazo de uma atividade e o local de um evento. Confira os detalhes e teste o cancelamento do evento.
5. No celular, teste o menu **Mais** e o tema escuro. Busque um evento sem usar acentos e confira se **Voltar à busca** leva ao mesmo resultado. Confira o filtro **Ano da entrega** e o resumo de desempenho de 2027.
6. Saia da conta, recarregue uma página interna e confirme que os dados pessoais anteriores não aparecem.

Se algo falhar, anote a tela, a operação, a data e o navegador. Ao compartilhar capturas de tela, oculte nomes, fotos e outros dados pessoais. Nunca envie senhas para diagnóstico.
