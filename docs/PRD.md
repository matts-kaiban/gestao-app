# PRD: Gestão App (nome provisório)

| | |
|---|---|
| **Autor** | Matheus Simões (produto) · redigido com Claude a partir do brainstorm de 06/11/2026 |
| **Status** | Rascunho para aprovação |
| **Usuário** | Uso pessoal, um único usuário, em vários dispositivos (computadores e celular) |
| **Documento técnico** | O TRD vem depois deste PRD aprovado, com stack, dados, IA e infraestrutura |
| **Mockups** | [`docs/mockups/`](mockups/): rascunhos de estrutura, não de visual final |

> **Legenda.** Itens marcados com **(decisão do Claude)** são escolhas que eu fiz para preencher lacunas. Não foram combinadas no brainstorm, e o Matheus pode mudar qualquer uma delas. O resto foi dito ou confirmado por ele.

---

## 1. Contexto e problema

Matheus toca várias frentes ao mesmo tempo: um app pessoal, freelas, estudos e outras iniciativas. Elas andam em paralelo, em ritmos diferentes, e muitas vezes ele alterna entre duas no mesmo dia ou deixa uma parada por alguns dias.

Ele já passou por papel e caneta, bloco de notas do celular, Microsoft Planner, Notion, Evernote, ClickUp e Trello, que é o sistema atual. Os problemas que se repetem são:

1. **A informação fica espalhada.** Cada ferramenta resolve um pedaço, e as coisas acabam divididas entre duas ou três delas.
2. **Cada ferramenta tem uma visualização só.** O Trello, por exemplo, só tem kanban. Falta ver o mesmo conteúdo como lista, linha do tempo (roadmap) e histórico de dedicação.
3. **A ideia vira um card só.** Quando surge uma ideia enquanto ele estuda, ela entra no Trello como um único card, grande demais para andar. Não dá a sensação de progresso.
4. **Retomar custa caro.** Voltar a um projeto depois de dias exige reler tudo para lembrar onde parou.

**A metáfora que guia o produto:** jogar duas campanhas de videogame ao mesmo tempo. De manhã joga uma, à tarde joga a outra, no dia seguinte só uma delas. No terceiro dia, a que ficou parada precisa voltar exatamente do ponto em que foi salva.

## 2. Visão

Um lugar só para todas as frentes, onde:

- uma ideia escrita vira, com ajuda de IA, um projeto quebrado em etapas e tarefas pequenas;
- cada projeto guarda seu **ponto de retomada**, o "continuar" do jogo;
- o mesmo conteúdo pode ser visto como lista, kanban, roadmap e habit tracker;
- o ritmo semanal é protegido contra sobrecarga.

## 3. Objetivos

1. **Substituir o Trello** como sistema principal já na v1.
2. **Transformar ideias em passos acionáveis** em menos de um minuto: escrever a ideia, revisar a sugestão da IA e criar o projeto.
3. **Retomar qualquer projeto sem reler nada**: abrir o projeto e saber na hora onde parou e qual é o próximo passo.
4. **Ver progresso real**: porcentagem concluída por projeto e por etapa.
5. **(v2)** Ver o que acontece em paralelo (roadmap) e a constância de dedicação (habit tracker), e planejar a semana sem se sobrecarregar.

## 4. Não objetivos

- **Colaboração multiusuário.** O app é para uma pessoa. Não tem compartilhamento, permissões nem comentários de terceiros.
- **Ferramenta de equipe ou de cliente.** Os freelas entram como projetos dele, mas o cliente não acessa nada.
- **Controle de horas e faturamento.** O peso das tarefas serve para dosar a semana, não para gerar timesheet. **(decisão do Claude)**
- **Importar dados do Trello ou de outras ferramentas.** Ele começa do zero, cadastrando só os projetos ativos.
- **Avisos e notificações de prazo.** Ele não usa no Trello e não vai usar aqui.
- **Qualquer custo.** O app usa só planos gratuitos. Nenhum serviço pago e nenhuma cobrança nas contas dele.

## 5. Anti-objetivos (o que seria um fracasso mesmo funcionando)

- **Virar mais uma ferramenta que pede manutenção.** Se alimentar o app der mais trabalho do que o Trello, ele falhou.
- **A IA impor um método.** As sugestões precisam ser um ponto de partida que se edita em segundos. Nunca uma estrutura rígida.
- **Encher a lista do dia com centenas de etapas.** Um projeto complexo aparece no dia a dia como uma linha só, "Avançar em X".
- **Projetos em segundo plano sumirem.** O que não é prioridade na semana continua visível, com o ponto de retomada guardado.

## 6. Usuário e cenários

**Usuário:** Matheus. Passa a maior parte do tempo no escritório, no computador. Tem ideias principalmente enquanto estuda. Gosta de manter várias frentes em paralelo. Já conhece o vocabulário de PRD, roadmap e kanban.

**Cenário A: a ideia surge no meio do estudo (v1)**
Enquanto assiste uma aula, ele pensa "criar um novo site para a Alfamarine". Abre o app, escreve a frase na captura rápida e volta para a aula. Mais tarde, processa o item: a IA identifica que é um projeto complexo, faz três perguntas de um clique e sugere 5 etapas com 17 tarefas. Ele desmarca duas tarefas, renomeia uma e cria o projeto.

**Cenário B: retomar depois de três dias (v1)**
Na quinta-feira ele abre o freela que não tocava desde segunda. A central do projeto mostra "Onde você parou: wireframe da home pronto, falta a seção de preços", a próxima tarefa e o progresso em 40%. Ele clica em **Continuar** e começa a trabalhar.

**Cenário C: fim de sessão (v1)**
Ao parar de trabalhar no app pessoal, ele clica em **Encerrar sessão** e escreve uma linha sobre onde parou. A IA pode sugerir essa linha a partir das tarefas concluídas na sessão.

**Cenário D: planejar a semana (v2)**
No domingo ele escolhe as entregas da semana: "Finalizar o MVP do app", "Layout da home do freela" e "3 aulas de design system". Ao tentar adicionar "Refazer portfólio", o app avisa que a semana está cheia e oferece três saídas: trocar uma entrega, mover para a próxima semana ou adicionar mesmo assim.

**Cenário E: estudo como hábito (v1 a recorrência, v2 o tracker)**
"Ver videoaula sobre design system do Itaú" é uma tarefa recorrente, 3 vezes por semana. Cada vez que ele conclui, o dia conta no habit tracker daquela frente.

## 7. Conceitos do produto

| Conceito | Definição |
|---|---|
| **Item da caixa de entrada** | Ideia ou demanda capturada e ainda não processada. Texto livre. |
| **Tarefa simples** | Demanda pontual, com começo, meio e fim claros, que se resolve em poucas horas (ata, relatório, apresentação rápida). Pode ser avulsa ou pertencer a um projeto. |
| **Tarefa recorrente** | Tarefa simples que se repete: diária, em dias da semana específicos ou X vezes por semana. |
| **Projeto complexo** | Demanda de semanas ou meses, com etapas interdependentes e materiais diversos. Tem etapas, tarefas, progresso e ponto de retomada. |
| **Etapa** | Agrupamento macro de tarefas dentro de um projeto (ex.: Descoberta, Design). Tem ordem e, opcionalmente, um período estimado de início e fim. |
| **Peso** | Tamanho de uma tarefa: **leve**, **média** ou **pesada**. Serve para o cálculo de progresso e para o alerta de sobrecarga (v2). |
| **Categoria** | Tipo de projeto (ex.: Site, Estudo, Freela, Pessoal). A lista é mantida pelo próprio Matheus e serve de base para o aprendizado da IA. |
| **Ponto de retomada** | A nota "onde parei" mais recente do projeto, junto com a próxima tarefa. |
| **Sessão de trabalho** | Período em que ele trabalhou num projeto. Começa em **Continuar** e termina em **Encerrar sessão**. |
| **Modelo** | Estrutura de etapas e tarefas salva a partir de um projeto, para reaproveitar em projetos novos. |
| **Entrega da semana** (v2) | Marco escolhido para a semana, ligado a um projeto ou hábito. |

## 8. Requisitos funcionais

Cada requisito traz a versão em que entra.

### 8.1 Captura (v1: texto · v3: áudio e WhatsApp)

- **C1 (v1).** Um campo de captura rápida recebe texto livre e salva na caixa de entrada com um enter, sem perguntas. Ele é acessível:
  - de qualquer tela do app;
  - no computador, **por um atalho de teclado mesmo com o app fechado**, abrindo uma janela mínima de captura por cima do que estiver na tela (ex.: uma aula no navegador);
  - no celular, por um atalho na tela inicial.

  Depois de salvar, a janela de captura fecha. A abertura pelo atalho pode levar 1 a 2 segundos, porque o app é web. Os detalhes estão no TRD, seção 6.
- **C2 (v1).** Na caixa de entrada, cada item pode ser **processado agora** (vai para o fluxo da IA, seção 8.2), **processado depois** ou **descartado**.
- **C3 (v1).** Na hora da captura, dá para pedir o processamento imediato (ex.: um botão "Capturar e quebrar"). **(decisão do Claude)**
- **C4 (v3).** Captura por áudio dentro do app, com transcrição automática. O áudio original fica guardado no item.
- **C5 (v3).** Bot no WhatsApp: o que ele envia (texto ou áudio) cai na caixa de entrada, com a origem indicada.

### 8.2 IA: classificar e quebrar (v1)

- **IA1.** Ao processar um item, a IA sugere se ele é uma **tarefa simples** ou um **projeto complexo**. Ele pode inverter com um clique.
- **IA2.** Se for tarefa simples, a IA sugere título limpo, peso e, quando fizer sentido, **a qual projeto existente ela pertence**. **(decisão do Claude)**
- **IA3.** Se for projeto complexo, a IA faz **no máximo 3 perguntas de um clique**, e só quando a resposta muda a quebra (ex.: categoria, ponto de partida, prazo). Cada pergunta traz opções sugeridas e aceita texto livre. Dá para pular as perguntas.
- **IA4.** A IA sugere **etapas em ordem**, cada uma com **tarefas com peso** e uma **duração estimada em semanas**, além de categoria e prazo, se houver.
- **IA5.** A sugestão funciona para **qualquer tipo de projeto** (site, estudo, transição de carreira, evento etc.). Sem histórico, ela é genérica e baseada em boas práticas daquele tipo de trabalho.
- **IA6.** Na tela de sugestão é possível: desmarcar tarefas, editar textos e pesos, adicionar, remover e reordenar etapas e tarefas, mover tarefas entre etapas, **pedir outra versão** e **converter em tarefa simples**.
- **IA7. Aprendizado.** Para gerar sugestões, a IA usa como referência os projetos anteriores da **mesma categoria** ou de **conteúdo parecido**, incluindo o que ele aceitou, removeu ou adicionou. Isso orienta, mas não impõe: cada projeto pode seguir um método diferente.
- **IA8. Modelos.** Qualquer projeto pode ser salvo como modelo. Ao criar um projeto, dá para escolher um modelo em vez da sugestão da IA, ou pedir que a IA adapte o modelo à ideia.
- **IA9. IA no meio do projeto.** Dentro de um projeto já criado: **quebrar uma tarefa** que ficou grande em tarefas menores e **sugerir tarefas para uma etapa** vazia ou para a próxima etapa. **(decisão do Claude)**
- **IA10.** A IA nunca cria nem altera nada sem confirmação. Toda saída é uma sugestão que ele revisa.

### 8.3 Projetos e central do projeto (v1)

- **P1.** Um projeto tem: nome, categoria, descrição curta, prazo (opcional), etapas, tarefas, links de apoio (Figma, Drive, repositório etc.), status (ativo, pausado, concluído ou arquivado) e cor.
- **P2.** Etapas e tarefas são totalmente editáveis a qualquer momento: criar, renomear, apagar, reordenar e mover tarefas entre etapas.
- **P3. Progresso.** A porcentagem do projeto e de cada etapa é calculada pelas tarefas concluídas, **ponderadas pelo peso**: leve = 1, média = 2, pesada = 3. **(decisão do Claude** sobre os valores)
- **P4. Central do projeto** (ver mockup 02). No topo, nome, categoria, prazo e a porcentagem em destaque. Em seguida o bloco **"Onde você parou"**, com a nota mais recente, a data e a próxima tarefa, e o botão **Continuar**. Depois as etapas macro com a porcentagem de cada uma e os links de apoio. A partir da v2, também o habit tracker do projeto.
- **P5. Próxima tarefa** = a primeira tarefa não concluída da etapa atual, na ordem definida. Pode ser trocada manualmente. **(decisão do Claude)**
- **P6. Encerrar sessão.** Ao encerrar, o app pede uma linha sobre onde ele parou. A IA pode sugerir o texto com base no que foi concluído na sessão. Dá para pular, e nesse caso o ponto de retomada continua sendo a última nota. **(decisão do Claude:** sessão explícita com Continuar e Encerrar)
- **P7.** O histórico de notas de retomada fica guardado, como um diário do projeto. **(decisão do Claude)**
- **P8.** Tarefas podem ter data (opcional) e uma marca **"aguardando alguém"**, para dependências externas como o cliente. **(decisão do Claude)**
- **P10. Detalhe da tarefa.** Além de título, peso, data, status e "aguardando alguém", cada tarefa tem os campos que ele usa hoje nos cards do Trello:
  - **descrição** em texto formatado;
  - **anexos**, ou seja, arquivos e links;
  - **etiquetas** livres, criadas por ele, com cor e filtro nas listas e no kanban.

  Quando a IA quebra uma tarefa (IA9), o resultado vira tarefas novas na mesma etapa, não um checklist. **(decisão do Claude)**
- **P9. Recorrência e progresso.** **(decisão do Claude)**
  - Uma tarefa recorrente pode ser avulsa ou pertencer a um projeto. Ela aparece no Hoje mesmo quando pertence a um projeto, porque é um hábito e não uma etapa.
  - **Recorrências não entram na porcentagem de progresso**, já que nunca terminam. O progresso conta só tarefas finitas. Um estudo como "Trilha DS Itaú" é um projeto com tarefas finitas ("Aula 1"... "Aula 12"), que medem o progresso, e uma recorrência ("estudar 3x/semana"), que mede a constância.
  - No caso "X vezes por semana" sem dias fixos, a tarefa aparece no Hoje todos os dias até a cota da semana ser cumprida.

### 8.4 Visualizações (v1: lista e kanban · v2: roadmap e habit tracker)

- **V1 (v1). Lista "Hoje".** Segue o método "Gerenciador de tarefas diárias + Central do projeto". **(decisão do Claude** sobre as regras abaixo)
  - Entram as tarefas (avulsas ou de projeto) com data de hoje ou atrasadas, e as recorrentes que vencem hoje.
  - Também entra **uma linha "Avançar em [Projeto]"** para cada projeto ativo. Ela abre a central do projeto e pode ser ocultada no dia ("hoje não").
  - Tarefas de projeto **sem data** ficam só dentro do projeto e não poluem o Hoje.
- **V1b (v1). Lista "Todas as tarefas".** Reúne as tarefas avulsas sem data (o backlog) e as próximas tarefas com data, com filtro por projeto e categoria. **(decisão do Claude)**
- **V2 (v1). Lista do projeto.** Dentro do projeto, as tarefas agrupadas por etapa.
- **V3 (v1). Kanban.** Dentro do projeto, as tarefas em colunas **A fazer / Fazendo / Feito**, com filtro por etapa. Também existe um kanban geral, com as tarefas de todos os projetos ativos e filtro por projeto. **(decisão do Claude** sobre as colunas fixas na v1)
- **V4 (v2). Roadmap** (ver mockup 02). Uma linha por projeto ativo e as etapas como barras no tempo. Mostra a linha de **hoje**, os **marcos** (ex.: MVP em 13/11) e um selo de **prioridade da semana**. Os projetos em segundo plano continuam visíveis. Arrastar uma barra muda as datas da etapa. Ponto de retomada e habit tracker **não** aparecem aqui, só na central do projeto (pedido explícito).
- **V5 (v2). Habit tracker.** Na central do projeto, uma grade de dias dos últimos meses, com sequência atual, recorde e total. Um dia conta como "dedicado" quando ele conclui ao menos uma tarefa do projeto ou registra uma sessão nele. **(decisão do Claude)** Tarefas recorrentes (estudos) também alimentam o tracker da frente a que pertencem.

### 8.5 Ritmo: foco da semana e metas (v2)

- **F1.** No início da semana, ele escolhe **uma ou mais entregas**. Cada entrega se liga a um projeto (um marco ou um conjunto de tarefas) ou a um hábito recorrente.
- **F2.** O painel de foco mostra cada entrega com sua barra de progresso (ver mockup 01).
- **F3. Prioridade da semana.** Um projeto pode ser marcado como prioridade, e isso aparece no roadmap. A prioridade muda de semana para semana: às vezes é o freela, às vezes o app.
- **F4. Alerta de sobrecarga.** O limite é calculado pelo **peso somado** das entregas, não por um número fixo de itens. Ao passar do limite, o app avisa e oferece: trocar por uma entrega, mover para a próxima semana ou adicionar mesmo assim. O limite semanal é configurável. **(decisão do Claude:** limite por peso e não fixo em 3. Veja a questão aberta Q2)
- **F5. Metas mensais e semestrais.** São marcos maiores no mesmo formato da meta semanal (ex.: "lançar a v1.0 do app em dezembro"), com progresso calculado pelas tarefas ligadas a elas.

### 8.6 Organização geral (v1)

- **G1.** Categorias são criadas e editadas por ele. A IA sugere uma ao criar o projeto.
- **G2.** Busca simples por texto em projetos, tarefas e caixa de entrada. **(decisão do Claude)**
- **G3.** Projetos concluídos e arquivados saem das visões principais, mas continuam disponíveis para consulta e para o aprendizado da IA.
- **G4.** A interface é em **português do Brasil**.

## 9. Fatias de entrega

| Versão | Objetivo | Conteúdo |
|---|---|---|
| **v1: trocar o Trello** | Usar no dia a dia no lugar do Trello | Captura por texto e caixa de entrada; IA para classificar e quebrar (IA1–IA10), com aprendizado e modelos; central do projeto com progresso e ponto de retomada; lista do dia, lista do projeto e kanban; tarefas recorrentes; categorias |
| **v2: ritmo e visão geral** | Planejar a semana e ver as frentes em paralelo | Foco da semana com alerta de sobrecarga; prioridade da semana; roadmap; habit tracker; metas mensais e semestrais |
| **v3: captura de qualquer lugar** | Capturar sem abrir o computador | Áudio no app com transcrição; bot no WhatsApp |

O aprendizado e os modelos entram na v1 de propósito, porque só ficam bons com o tempo de uso.

## 10. Métricas de sucesso **(decisão do Claude** — para ajustar)

Como é um app pessoal, as métricas servem para o próprio Matheus avaliar se o app está funcionando:

1. **Adoção:** depois de 4 semanas de uso, o Trello não é mais aberto para gerenciar projetos.
2. **Qualidade da quebra:** na maioria dos projetos criados, a sugestão da IA é aceita com poucas edições, e isso melhora com o tempo.
3. **Retomada:** todo projeto ativo tem uma nota de retomada com menos de 7 dias, ou está marcado como pausado.
4. **Sensação de progresso:** os projetos ativos mostram a porcentagem subindo toda semana em que recebem dedicação.
5. **(v2)** As semanas planejadas terminam com a maior parte das entregas concluídas, sem precisar "adicionar mesmo assim" com frequência.

## 11. Fora do escopo deste documento (vai para o TRD)

Plataforma (web, desktop ou mobile), stack, banco de dados, hospedagem, autenticação, provedor e modelo de IA, como o aprendizado é implementado, backup e exportação, integração com o WhatsApp, custos.

**Restrições de produto para o TRD** (revisadas em 06/11/2026):
- **Vários dispositivos:** o app é usado em mais de um computador (inclusive o notebook corporativo da Ímpar) e **no navegador do celular**. Os dados precisam ser os mesmos em todos.
- **Banco de dados na nuvem (Supabase).** Nada fica guardado só no computador.
- **Custo zero**, inclusive a IA, que deve ser um serviço gratuito.
- **O backup não pode ir para o OneDrive corporativo.**
- O uso principal continua sendo no computador. No celular, o foco é capturar, consultar o Hoje e retomar projetos.
- As tarefas guardam anexos, então o TRD precisa definir onde os arquivos ficam.

## 12. Questões abertas

- **Q2 (v2). Limite da semana.** Limite por peso somado (premissa atual) ou limite fixo de 3 entregas, como no método original? Não bloqueia a v1.

## 13. Referências

- **Mockups:** `docs/mockups/01-roadmap-e-foco-da-semana.html` (o painel de foco vale; o roadmap foi substituído pelo 02), `02-roadmap-e-central-do-projeto.html` e `03-captura-e-quebra-pela-ia.html`.
- **Inspirações visuais** (prints na pasta do projeto): roadmap por squads com linha de hoje e marco de MVP; roadmap no Miro; habit tracker estilo grade de contribuições; tabela de épicos com progresso circular; cronograma por funcionalidade; lista de tarefas com projeto e data.
- **Método:** separar projetos simples de complexos; gerenciador de tarefas diárias com uma linha "Avançar no Projeto X" + central do projeto com progresso, etapas, links e retorno à lista. Benchmarks: Todoist, TickTick, Notion, Trello, Evernote, ClickUp e Monday.
