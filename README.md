# Painel de TVs de Porto Franco

Site estático em GitHub Pages. O painel administrativo e os reprodutores usam o projeto Supabase já configurado. Não há etapa de build, dependência de Vercel nem carregamento de scripts de CDN em tempo de execução.

## Mapa e links

Em **Mapa e links** selecione o setor e use **Criar link** apenas quando a TV estiver pronta. Esse botão vincula a posição e a torna disponível para os perfis autorizados. Cada janela abre seu próprio link. As posições são numeradas dentro do setor. Para um setor adicional, use **Configurar TVs → + Novo bloco**.

Use **Ativar parede de 4 TVs** apenas após a montagem das duas TVs superiores do Industrial. Os links das TVs inferiores permanecem e suas posições passam a 3 e 4. Crie os links 1 e 2 na fileira superior. Revalide vídeos panorâmicos do OneDrive pelo botão **Editar** após a mudança da grade. Relatórios protegidos usam **Liberar TVs** separadamente.

## Vídeo pelo OneDrive

1. No PC do responsável, crie a pasta exclusiva **TV-PFO** no OneDrive da ADM. Dê permissão de leitura apenas à conta de exibição e sincronize essa pasta no PC das TVs. Reserve espaço em disco para as cópias e no OneDrive para o original.
2. No PC das TVs, marque a pasta como **Sempre manter neste dispositivo** e abra [Autorizar vídeos](videos.html) no mesmo perfil do Chrome ou Edge das janelas de exibição. Selecione a pasta e conceda a leitura. Repita se o navegador perder a permissão.
3. No painel do responsável, selecione o bloco e **Vídeo pelo OneDrive**. Escolha o vídeo, confira a prévia e indique as TVs vinculadas ou um panorama. Defina o período, salve e escolha a pasta TV-PFO sincronizada para gravar a cópia. O navegador não verifica o provedor da pasta. A conclusão da cópia local não confirma o envio pelo OneDrive.
4. Após a sincronização, use **Verificar arquivos** e **Testar** no PC das TVs. O player usa o arquivo local completo sem conversão, com som desativado e tamanho proporcional. O navegador precisa aceitar o codec. Os comunicados têm prioridade. A parede usa o mesmo relógio no perfil do navegador e tem prioridade sobre vídeos individuais. A prévia administrativa não reproduz arquivos privados do PC das TVs.
5. Use um título sem dados sensíveis. O título, identificador aleatório e metadados técnicos fazem parte da programação pública. O conteúdo fica na pasta selecionada. Pausar ou remover a programação preserva o arquivo no OneDrive. Limpe cópias antigas manualmente quando não forem mais necessárias.

O administrador autenticado pode usar **Minha senha** para atualizar a senha pessoal. A alteração se aplica também a outros aplicativos que usem a mesma conta de autenticação.

## Instalação em duas TVs

1. No PC das TVs escolha **Win + P → Estender**. Alinhe os monitores nas configurações de vídeo, com a TV 1 à esquerda. Use a mesma resolução, escala e zoom em ambas.
2. No perfil do administrador abra [o painel](https://isacclopes16.github.io/painelpfo.github.io/admin.html?v=10). Selecione o bloco e a disposição **2 lado a lado** em **Configurar TVs**.
3. Se houver códigos vinculados, copie o link de cada posição. No PC das TVs, abra duas janelas independentes com **Ctrl + N**, mova uma para cada tela e pressione **F11** nas duas. O painel de controle pode ficar em outro perfil ou em outro PC.
4. Para uma TV nova, abra [Conectar TV](https://isacclopes16.github.io/painelpfo.github.io/), gere o código e selecione-o na posição correta em **Configurar TVs**. Salve um favorito por janela.
5. Clique em **Testar alinhamento**. O círculo deve se completar na emenda. Se os lados estiverem trocados, use **Inverter TVs**. O teste termina sozinho após cerca de 30 segundos.

A prévia do bloco não registra uma TV. O estado online indica comunicação recente, sem garantir que um site externo concluiu o carregamento.

## Liberar TVs pelo painel

1. Abra o painel no perfil administrativo que cadastrou os relatórios e selecione o bloco. Também é possível liberar as TVs antes de cadastrar o primeiro relatório.
2. Com as telas abertas pelos códigos individuais no mesmo site do painel, clique em **Liberar TVs**, abaixo de **Prévia do bloco** ou ao lado de **Publicar** no cadastro de Power BI, PI Vision ou Site. O cadastro continua aberto e só será enviado ao salvar. O pedido vale por três minutos. Uma tela que já tem acesso confirma automaticamente.
3. Digite no painel o PIN de seis números exibido em cada TV, respeitando a posição indicada. Confira os números na tela física ou peça a alguém de confiança que os leia lá. Os códigos de quatro caracteres identificam as TVs e não servem como PIN.
4. Clique em **Liberar 2 TVs** e aguarde **Acesso salvo**. Se apenas uma TV estiver disponível, preencha só o PIN dela. Clique em **Novo PIN** se o tempo se esgotar.
5. A autorização dos endereços fica no perfil de exibição, por bloco. Janelas do mesmo perfil compartilham a chave. Repita a autorização ao trocar de perfil ou apagar os dados do site. A conta corporativa precisa ter acesso aos relatórios no PC das TVs. O painel não transfere o login do Power BI nem do PI Vision.

Se o PIN não aparecer, verifique os códigos, a versão do site, os relógios dos PCs e a conexão em tempo real. A liberação por PIN requer WebSocket. A prévia e a página de bloco inteiro não exibem PINs. O botão **Fechar** interrompe a solicitação e mantém acessos que já foram salvos.

## Atualização das janelas abertas

Atualize o painel administrativo com **Ctrl + F5** se o botão não aparecer. Em TVs abertas antes da versão 3 ou em outro domínio, abra o endereço individual da conta pessoal uma vez. Os parâmetros `?t=`, `?b=`, `?bloco=` e `?tela=` continuam válidos para reprodução.

Da versão 3 em diante, cada TV em reprodução consulta a versão do site a cada minuto. Quando encontra uma versão superior e consegue baixar os arquivos referenciados, recarrega a janela preservando os parâmetros da TV. A propagação do GitHub Pages, o cache e a conectividade podem aumentar o tempo. Em cada nova versão, incremente `pfo-build` no HTML de entrada e altere os parâmetros de versão de todos os arquivos afetados. Para reverter, publique o código anterior com um número de versão maior.

## Programação

| Modo | Comportamento |
| --- | --- |
| Automático | Alterna as filas e os panoramas. Sem conteúdo individual, o panorama é contínuo. Com as duas filas e intervalo zero, o ciclo reserva o tempo da fila mais longa antes dos panoramas. |
| Separadas | Cada TV usa a própria fila. |
| Espelhar TV 1 | Todas reproduzem a fila da primeira TV. |
| Panorâmica | Um único quadro cobre o bloco inteiro. Para duas telas Full HD, use 3840 × 1080 px. |

Em **Novo conteúdo**, selecione o tipo e o destino. **Nas duas TVs** adiciona o item inteiro às duas filas. **Panorâmica** divide o quadro. Use o editor para manter textos longe da emenda. O fim do agendamento inclui o dia selecionado no horário de Brasília.

Novos itens ativos e a ação **Exibir agora** têm preferência no destino selecionado pela duração do item. A recarga da página de um relatório é independente da troca de conteúdo e da atualização da fonte dos indicadores.

## Nitidez das imagens

Em **Imagem** e **Montar tela**, o painel envia JPG, PNG, WebP e GIF de até 50 MB por arquivo, sem redimensionar ou recomprimir. Os arquivos são públicos e conservam os metadados originais. Remova dados privados, como a localização da foto, antes de publicar.

Para textos e tabelas, exporte a arte em PNG diretamente da fonte. Em duas TVs Full HD, use **1920 × 1080 px** em cada tela ou **3840 × 1080 px** em **Panorâmica**. O aviso de ampliação considera a resolução configurada por TV e o destino selecionado. Use **Ver em 100%** para conferir o arquivo original. Uma resolução alta não recupera detalhes que já foram perdidos.

Para substituir uma imagem comprimida pela versão anterior, abra **Programação → Editar**, selecione o arquivo original e clique em **Salvar alterações**. O item mantém a posição, o destino e a programação.

## Relatórios e segurança

- Para Power BI, use **Arquivo → Inserir relatório → Site ou portal**. O painel reconhece o endereço seguro de incorporação e endereços diretos compatíveis de relatórios. Não use a opção pública da Microsoft para dados internos.
- Para PI Vision, use o endereço HTTPS da tela, com o fim do intervalo em `*` quando quiser acompanhar o instante atual. O modo quiosque pode ser desligado.
- Use **Testar na prévia** e **Abrir no navegador**. Se apenas o acesso direto funcionar, consulte a TI sobre incorporação, autenticação e rede. O login corporativo no perfil das TVs continua obrigatório quando o serviço o exige.
- O aplicativo cifra os novos endereços com AES-GCM no navegador. A chave do bloco fica no perfil administrativo e nos perfis autorizados das TVs. Guarde uma cópia de um **Link privado** em local restrito para recuperar a chave. Se a rede impedir a liberação por PIN, abra o link privado correspondente uma vez no perfil de exibição. O site remove o fragmento com a chave da barra de endereços. Outro administrador pode importar o link do bloco em **Editar → Recuperar acesso com link privado**. Se todas as cópias forem perdidas, será necessário recadastrar os endereços.
- Revise os links cadastrados pela versão antiga. Edite e salve novamente para cifrar o endereço. O código curto serve para identificar a tela. Ele sozinho não dá acesso a relatórios cifrados.
- O site, os títulos, as imagens, os vídeos e os textos em exibição são públicos. Não envie material interno, credenciais ou tokens. Cadastros antigos podem guardar o e-mail de autoria. A nova interface não inclui o e-mail em novos cadastros. O projeto continua sujeito às políticas existentes de acesso do Supabase.

## Trizy em dois computadores sem pasta compartilhada

O robô existente continua responsável por consultar a Trizy. Este recurso lê os CSVs no computador que os produz. Não instale código na página da Trizy nem informe usuário ou senha da Trizy ao painel de TVs.

1. Abra [a conexão da fila](./trizy.html) no Chrome ou Edge em ambos os computadores. No computador que gera os CSVs, escolha **PC do robô → Iniciar conexão**.
2. No navegador de exibição, escolha **PC das TVs**, informe a chave privada do robô e clique em **Conectar este perfil**. Aguarde **Conexão direta ativa**. Teste a rede antes de selecionar dados. Se houver dois perfis diferentes de exibição, repita em ambos.
3. Na aba do robô, clique em **Selecionar CSVs**. Em `DADOS`, use Ctrl para selecionar `TRIZY_AGENDAMENTOS.csv` e `TRIZY_STATUS_REAL.csv`. O segundo é opcional e permite desconsiderar encerramentos registrados no arquivo de status. Não selecione `TRIZY_AGENDA.csv`, que contém janelas de agendamento.
4. No perfil administrativo, use **Novo conteúdo → Trizy**, escolha o destino e a duração. A programação guarda somente o tipo de tela e as configurações de exibição. Os exemplos na edição são fictícios. Verifique os valores nas TVs e compare com a tela Fila por Setor no horário da coleta.
5. A aba do robô precisa ficar aberta, com o PC ligado. Após fechar ou recarregar essa aba, inicie a conexão e selecione novamente os arquivos. A chave é lembrada por perfil e endereço de origem. Ao migrar de um arquivo de teste local para o GitHub Pages, repita o pareamento. Use **Trocar chave** na origem para retirar o acesso das TVs anteriores.

O total de caminhões conta placas brasileiras distintas reconhecidas. Os cartões contam agendamentos por etapa, uma vez por identificador. Um veículo pode ter mais de um agendamento. A leitura usa as janelas dos três dias anteriores à coleta até o dia seguinte. Agendamentos sem chegada, cancelamentos, recusas, saídas confirmadas, encerramentos e falhas de integração não compõem a fila. Eventos desconhecidos e casos ativos com registros mais de 40 minutos anteriores à última coleta ficam sem confirmação. O robô atual volta a consultar dois dias passados. O terceiro pode conter dados antigos. Confira divergências antes do uso operacional.

A página verifica os arquivos a cada 10 segundos enquanto está ativa. O robô está configurado para intervalos de 20 minutos. O horário mostrado é o último horário de coleta do arquivo de agendamentos, em Brasília. O aviso de atraso aparece depois de 35 minutos. Em caso de falha, confira o horário e o aviso antes de usar a última leitura.

### Rede e privacidade da fila

- A chave privada de 128 bits fica no perfil do navegador. Não a coloque em um título, URL ou repositório. As ofertas e respostas de conexão são cifradas no navegador e negociadas pelo Supabase Realtime do projeto. Os totais usam um canal de dados WebRTC direto entre os computadores, sem retransmissão pela nuvem e sem gravação dos indicadores no banco.
- Os CSVs são lidos na memória do PC do robô. Não se transmitem nomes, placas, clientes, identificadores de agendamentos ou credenciais. O receptor aceita somente os campos de contagem, o instante da coleta e o aviso de leitura.
- Se a conexão falhar, confira a chave, a hora nos dois PCs e as permissões de leitura. Peça à TI que verifique se a rede permite o Realtime por WebSocket e a comunicação direta WebRTC entre os PCs. Redes separadas, bloqueio de descoberta local ou políticas de suspensão de abas podem impedir a atualização. Não há troca automática para envio dos indicadores por um serviço externo.

## Manutenção

A atualização usa Supabase Realtime e BroadcastChannel. O sinal de atualização contém apenas um pedido para verificar a programação. A TV consulta a API como visitante e mantém a última fila carregada em memória durante falhas. Sem WebSocket, há uma nova consulta cerca de 1,2 s depois de cada resposta bem-sucedida. Tamanho da mídia, autenticação e rede afetam o tempo de exibição. Janelas independentes não oferecem sincronismo de quadro garantido.

A configuração de modo usa uma composição sem telas de destino na tabela de informativos. Não são necessárias tabelas novas. As mudanças de posição usam as permissões atuais e tentam restaurar o estado se houver falha parcial. Confira o mapa depois de uma interrupção.

- `index.html`, `tv.js` e `tv.css` implementam o reprodutor.
- `admin.html`, `admin.js` e `admin.css` implementam o controle.
- `acesso.js`, `acesso-admin.js` e `acesso-tv.js` implementam a liberação. O painel solicita a exibição de um PIN por meio de um registro temporário sem destinos. O painel e cada janela calculam o PIN localmente e trocam uma chave cifrada pelo Realtime. O pedido expira mesmo quando o navegador não consegue remover o registro.
- `painel.js` reúne as regras de programação, a geometria, os avisos e a proteção de endereços.
- `render.js` monta os elementos visuais do editor. `config.js` contém somente a configuração pública.
- `vendor/supabase-2.120.1.js` é a distribuição UMD do pacote `@supabase/supabase-js@2.120.1`. A licença acompanha o arquivo.
- `trizy.html`, `trizy.css` e `trizy.js` compõem a tela da fila. A leitura dos arquivos fica em `fila.js` e a conexão direta em `ligacao.js`.
- Rode `node --test tests/*.test.js` para conferir as regras locais.

Para liberar um administrador, use uma conta confirmada do Supabase Auth e a lista de administradores mantida no banco. Nunca coloque senhas, links privados ou chaves de serviço neste repositório.

### Trizy · modo OneDrive local
No PC das TVs, fixe DADOS no OneDrive e abra `trizy-onedrive.html` no perfil de exibição. Selecione somente os dois CSVs autorizados. A página usa CSP sem conexões de rede e salva apenas referências de leitura no IndexedDB, nunca CSVs ou credenciais. O conteúdo Trizy existente passa a abrir a leitura local neste perfil; sem configuração, continua usando o pareamento anterior. A cada 10 s consulta alterações, sem confundir a frequência de leitura com a coleta do robô a cada 20 min. Se a permissão expirar ou o OneDrive substituir um arquivo, restaure a autorização ou selecione de novo. Valide a política de TI para conceder leitura ao endereço do painel e teste em hardware real.

### Trizy · indicadores de tempo
A visualização usa a regra de início da contagem do Gestão Trizy V17 (chegada ou janela; chamada antecipada confirmada). Tempos concluídos usam somente saída explícita do terminal no dia da coleta, não data de finalização genérica. Espera atual considera coleta e horários válidos. A meta de 10h usa somente saídas com dados suficientes. Agendamentos sem horários não entram na média; a cobertura aparece na tela. Os CSVs já autorizados continuam funcionando; movimentos é opcional e só pode preencher horários associados por ID. O formato real dos arquivos de produção deve ser conferido localmente. Nenhuma placa, credencial ou dados são enviados ao banco pelo visor.

### Trizy: fonte local padrão (build 5)
O reprodutor abre a leitura OneDrive diretamente para todo conteúdo Trizy existente, mesmo sem pareamento. A conexão entre computadores continua disponível apenas ao escolher explicitamente esse modo na página de configuração e conectar o receptor. Para OneDrive, autorize os CSVs uma vez no perfil de exibição. A permissão é controlada pelo navegador; se for revogada, restaure localmente. Os dados não são publicados no GitHub nem enviados ao banco.

### Trizy: comparação de setores e alinhamento V17
A fila atual usa agendamentos abertos recentes, inclusive falhas, separados em seis fases (aguardando janela, pátio, chamado, unidade, balança, nota liberada). Abertos com janela de três dias ou mais são destacados separadamente. O ranking usa médias de saídas válidas do dia, com tamanho de amostra e meta de 10h; a matriz mostra médias dos cinco intervalos confirmados por produto. Atribuição por produto/setor não implica causalidade. Os CSVs são instantâneos do robô e podem diferir da consulta ao vivo do V17; a janela de coleta e cobertura continuam identificadas.

### Build 7 — visor executivo logístico
O visor local usa o módulo fila-gestao.js, que reconhece ENVAZADO/ENVASADO, farelo granel/ensacado, casca, degomado/refinado, bruto, borra/lisogoma, ácido graxo e demais categorias explícitas. O semáforo considera média das saídas válidas do dia e ativos acima de 10h; amarelo indica proximidade ou cobertura parcial. A fila inclui falhas de integração e separa chegada antecipada. Os intervalos medidos são início ajustado → saída do pátio e saída do pátio → saída do terminal; não se inventa tempo de chamada, portaria, balança, operação ou faturamento. Data_Inicializacao é fallback de chegada; horário confirmado de movimentos tem prioridade. Sem chamada em chegada antecipada avançada, a espera conhecida é um limite inferior. A autorização dos mesmos três CSVs é preservada. Nenhum arquivo, dado real, placa ou credencial é enviado à nuvem. Sem novo coletor.

### Build 8 — correção visual Trizy
A folha de estilos acumulada foi substituída por uma única folha limpa. O visor usa uma área de desenho fixa e aplica escala uniforme calculada sobre o espaço real do iframe; formatos horizontais, verticais e panorâmicos são tratados separadamente. Teste local em Chromium com 9 e 12 cartões, em sete resoluções (14 combinações), incluindo valores longos: nenhum transbordamento dos componentes críticos. Os cálculos e as permissões de arquivo permanecem inalterados. Validação física nas TVs ainda necessária.

## Gestores, RH e apresentações • versão 9

1. Entre em [Administração](https://isacclopes16.github.io/painelpfo.github.io/admin.html?v=10) e abra **Gestores**. Preencha nome, e-mail, área, perfil e senha inicial de pelo menos 12 caracteres. Anote a senha antes de salvar.
2. **Gestor de área** recebe as TVs marcadas. A área é descritiva. **RH** recebe todas as TVs vinculadas, incluindo as próximas. Em cada envio a pessoa marca uma, várias ou todas. Uma TV offline continua disponível se tiver posição válida. Trocar a TV ou movê-la de setor exige revisar as permissões.
3. Use **Copiar link de acesso** para enviar o [endereço de gestores e RH](https://isacclopes16.github.io/painelpfo.github.io/admin.html?v=10&gestor=1). Envie a senha inicial separadamente. O primeiro acesso exige uma senha pessoal. O administrador pode **Editar**, **Redefinir senha** e **Bloquear**. Um bloqueio também suspende a exibição dos comunicados da pessoa.
4. Em **Comunicados**, escolha texto, PPTX, PDF ou imagens. Confira as páginas com **Anterior** e **Próxima**. O arquivo original fica no computador do autor. A prévia é convertida em páginas estáticas, até 60 páginas e 50 MB. O PowerPoint pode apresentar diferenças de fonte, gráfico e layout. Para conservar o desenho, exporte como PDF. Não há som nem animações.
5. Selecione as TVs, o período e o tempo por página de 3 a 120 segundos. Confirme os destinos. Uma publicação guarda as TVs escolhidas naquele envio. Em TVs livres os slides se repetem sem intervalo. Se houver programação de fundo, ela reaparece por 60 segundos a cada rodada. O aviso ocupa a tela física selecionada, inclusive em espelho e panorama. Use as duas TVs para evitar cobrir somente parte de um painel panorâmico.
6. A exibição de comunicados usa os links de dispositivos já pareados com `?t=`. A prévia interna do administrador usa a sessão dele. As janelas genéricas de bloco continuam mostrando os indicadores. Os códigos de pareamento são curtos. Mantenha-os restritos e publique somente material próprio para circulação na unidade, sem dados sensíveis.

A migração aditiva em backend/portal.sql é exclusiva das tabelas novas. A função tv-painel usa a verificação JWT do gateway e valida a sessão de gestão no servidor. Os dados de autorização dependem da conta ativa e das TVs cadastradas. O serviço usa um identificador de login separado dos outros aplicativos. O armazenamento de imagens é privado e criado no primeiro envio. O acesso de leitura das TVs exige o código válido de um aparelho configurado. Uma falha na consulta de comunicados mantém a programação de fundo.

Para conferir a instalação, execute os testes em tests/*.test.js com Node 24 e a consulta de leitura em tests/portal.sql. Para reverter a interface, restaure os arquivos do build 8 e aumente o número de build para as TVs detectarem a atualização. Preserve o banco e o armazenamento para não perder cadastros.
