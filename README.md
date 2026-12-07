# Noir Studio

Gerador web de vídeos verticais completos para YouTube Shorts, criado para canais sem apresentador ("dark"). A partir de um tema, o Noir Studio usa o Gemini para criar o roteiro e a narração, busca imagens licenciadas relacionadas a cada cena, adiciona música instrumental e legendas e exporta um arquivo de vídeo pronto para revisão e upload.

> **Importante:** o estúdio prioriza imagens reais do Wikimedia Commons com licenças abertas. Se não encontrar uma imagem adequada para uma cena, tenta gerá-la com o Gemini; o vídeo identifica essas imagens e mantém créditos das imagens do Commons. A geração de imagens pelo Gemini pode exigir faturamento e gerar custos na conta Google.

## Objetivo

Facilitar a produção de um Short narrado do início ao fim em um único fluxo, sem exigir um editor separado para montagem básica. O estúdio transforma um tema e algumas preferências criativas em um vídeo vertical com:

- roteiro em português brasileiro, dividido em cinco cenas;
- narração gerada pelo Gemini;
- imagens visuais relacionadas a cada cena, compostas em 1080 × 1920;
- trilha instrumental sintetizada localmente e mixada abaixo da voz;
- legendas em português queimadas no vídeo e arquivo `.srt` separado;
- créditos de autoria, licença e página de origem das imagens ao final do vídeo;
- arquivo de vídeo para baixar e enviar manualmente ao YouTube.

## Como funciona

1. **Roteiro:** o Gemini 3.8 Flash recebe o tema e as preferências e cria o gancho, o título, a narração e descrições visuais diferentes para as cinco cenas. Cada descrição deve indicar o cenário, o elemento principal e a ação daquela parte da história.
2. **Fila do Gemini:** a solicitação de roteiro é iniciada como uma interação em segundo plano. A página verifica o estado a cada cinco segundos, mostra o tempo de espera e continua aguardando enquanto o Gemini estiver processando. Falhas temporárias de processamento ou conexão são repetidas de forma limitada; falhas definitivas, como cota esgotada, são mostradas para que você possa agir.
3. **Voz:** depois que o roteiro fica pronto, o Gemini 3.8 Flash TTS sintetiza a narração em português brasileiro de acordo com o perfil de voz escolhido.
4. **Imagens:** para cada cena, o navegador busca uma imagem correspondente no Wikimedia Commons e aceita apenas arquivos com licença aberta (domínio público, CC0, CC BY ou CC BY-SA). Se não encontrar uma opção adequada ou o Commons estiver indisponível, o Gemini Nano Banana 2.1 gera uma imagem vertical para aquela cena. Os créditos finais distinguem imagens licenciadas de imagens geradas por IA.
5. **Montagem:** o navegador anima as imagens em 1080 × 1920, sincroniza as legendas com a narração e mistura a voz com uma trilha instrumental criada localmente. Uma tela final apresenta os créditos das imagens.
6. **Exportação:** o navegador grava o resultado em 1080 × 1920, formato vertical 9:16 e 30 quadros por segundo. O formato é WebM ou, se houver suporte adequado, MP4. Um arquivo SRT também pode ser baixado separadamente.

A renderização é feita no próprio navegador e ocorre em tempo real. Mantenha a página aberta até o vídeo terminar de ser criado.

## Requisitos

- Um navegador atualizado com suporte a `MediaRecorder`, captura de canvas e Web Audio. Chrome ou Edge para computador são recomendados.
- Acesso à internet para usar a API Gemini.
- Acesso à internet para consultar e baixar imagens do Wikimedia Commons e, se necessário, gerar imagens no Gemini.
- Uma chave da Gemini API criada no [Google AI Studio](https://aistudio.google.com/apikey). A disponibilidade de cada modelo depende da conta, da região e da cota atual.
- Para o fallback de imagens, uma conta Google com faturamento habilitado e acesso ao modelo de geração de imagens. A geração de imagem não está disponível na cota gratuita da API; consulte os [preços e limites atuais](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1#pricing). Nenhuma imagem é gerada quando o Commons encontra uma opção adequada.
- Um servidor HTTP local para abrir os arquivos. O Python é usado somente para servir a aplicação; o programa em si é feito em HTML, CSS e JavaScript.

O projeto não requer `npm`, compilação nem instalação de pacotes.

## Como executar

1. Abra um terminal na pasta do projeto.
2. Inicie o servidor local:

   ```bash
   python -m http.server 8000
   ```

3. No navegador, acesse [http://localhost:8000](http://localhost:8000).
4. Selecione **Conectar Gemini** e informe sua chave da API.

Para encerrar o servidor, volte ao terminal e pressione `Ctrl+C`.

> Não abra `index.html` diretamente como arquivo (`file://`). Use o endereço `http://localhost:8000` para que o navegador possa carregar a aplicação e fazer as chamadas à API.

## Como criar um vídeo

1. Conecte o Gemini com uma chave válida.
2. Escreva o tema do Short no campo **Sobre o que vamos falar?**.
3. Escolha o nicho, a duração desejada, o tom, o perfil de voz, o tipo de trilha e a estética visual.
4. Clique em **Gerar vídeo final**.
5. Aguarde enquanto o Gemini processa o roteiro. O indicador na página mostra que a solicitação está na fila e continua atualizando o estado.
6. Quando o roteiro chegar, aguarde a geração da narração e a busca por imagens. Se o Commons não tiver uma imagem adequada para uma cena, o estúdio aguarda a geração dessa imagem pelo Gemini.
7. Mantenha a página aberta enquanto o navegador monta e renderiza o vídeo.
8. Pré-visualize o resultado e selecione **Baixar vídeo final**. Se quiser, exporte também as legendas SRT ou o projeto JSON.
9. Revise o conteúdo, a correspondência das imagens e os créditos; faça o upload manualmente pelo YouTube Studio.

As opções de duração são 45, 60, 90 e 120 segundos. O roteiro é dimensionado para a opção escolhida, mas a duração final pode ficar maior para acomodar a narração e a tela de créditos. O limite mínimo de projeto é 45 segundos.

## Preferências disponíveis

| Configuração | Opções |
|---|---|
| Nicho | Mistérios, história, curiosidades, ciência, finanças, terror ou personalizado |
| Duração | 45, 60, 90 ou 120 segundos |
| Tom da narração | Enigmático, documental, dramático ou leve |
| Voz | Feminina grave, masculina grave ou neutra |
| Trilha | Suspense, cinematográfica ou documental |
| Estética | Cinema sombrio, arquivo documental ou ilustração noir |

O perfil de voz é associado a uma voz pré-configurada do Gemini TTS. As preferências de trilha e estética orientam a composição sintetizada e as animações do estúdio.

## Projetos e arquivos

- **Projetos:** o histórico, os roteiros e as legendas ficam salvos no `localStorage` do navegador. Esses dados pertencem ao perfil e ao dispositivo usados; limpar os dados do navegador pode removê-los.
- **Vídeo:** o arquivo final é criado e disponibilizado para download. A prévia usa memória temporária do navegador; o arquivo de vídeo em si não é mantido como projeto após recarregar ou fechar a página. Baixe o vídeo antes de sair.
- **SRT:** arquivo de legendas que pode ser usado separadamente em editores ou no fluxo de upload do YouTube.
- **JSON:** exportação dos dados do projeto, incluindo roteiro, configurações e legendas; não inclui os bytes do vídeo nem o áudio sintetizado.

## Limitações e revisão

- **Fallback de imagens com IA:** se não houver imagem relevante, licenciada e com qualidade adequada no Commons — ou se a busca falhar — o estúdio solicita ao Gemini Nano Banana 2.1 uma imagem vertical específica para a cena. O resultado é identificado como gerado por IA nos créditos finais; não recebe uma licença aberta do Commons. As imagens do Gemini incluem a marca d'água SynthID.
- **Custo do fallback:** a geração de imagens não está disponível na cota gratuita da Gemini API e pode exigir faturamento habilitado. Como o fallback é executado por cena sem resultado, um Short pode gerar mais de uma imagem cobrada. Consulte os [preços atuais](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1#pricing) antes de usar; o estúdio só solicita imagem ao Gemini quando necessário.
- **Créditos e revisão:** imagens do Commons incluem autor, licença e link da fonte no vídeo e no projeto JSON. Imagens geradas são claramente identificadas como conteúdo sintético do Google Gemini. Revise correspondência, qualidade e créditos antes de publicar; nenhuma cena é substituída silenciosamente por um fundo genérico.
- **A sincronização das legendas é estimada:** o tempo das falas é distribuído proporcionalmente às palavras do roteiro ao longo da duração da voz, não é uma transcrição com alinhamento fonético. Confira as legendas antes de publicar.
- **A composição depende do navegador:** suporte a codificação, formato e desempenho variam. Se o navegador não oferecer os recursos necessários, use uma versão atualizada do Chrome ou Edge para computador.
- **A renderização consome recursos locais:** o navegador precisa permanecer aberto durante a gravação, que ocorre em tempo real. Evite suspender o computador ou fechar a aba.
- **A fila não contorna limites de uso:** se o Gemini retornar uma falha terminal por cota ou disponibilidade, o programa informa o erro. Aguarde a renovação da cota ou confira os limites da sua conta antes de tentar outra vez.
- **A publicação é manual:** o programa não envia o arquivo ao YouTube nem garante monetização, alcance ou adequação às regras da plataforma.
- **O roteiro precisa de revisão humana:** confira fatos, nomes, pronúncia, legendas, direitos de uso e adequação do conteúdo antes de publicar.

## Privacidade e uso da chave

A chave Gemini é mantida apenas na memória da página e apagada ao recarregar, fechar ou desconectar. As requisições de roteiro, narração e geração opcional de imagens vão diretamente do navegador para o Google; os termos de busca em inglês vão ao Wikimedia Commons. O projeto não possui um servidor de aplicação que receba a chave ou intermedeie essas chamadas.

Para manter o acompanhamento da fila, as solicitações de **roteiro** e de **imagens de fallback** usam execução em segundo plano (`background: true`) e armazenamento temporário (`store: true`). O estúdio solicita a exclusão de cada interação após receber seu resultado. Se a exclusão falhar, uma mensagem informa que a interação pode continuar armazenada conforme a política de retenção do Gemini. A chamada de narração TTS usa `store: false`.

No nível gratuito, o Google pode usar entradas e respostas para melhorar os serviços e permitir revisão humana. A disponibilidade de modelos, cotas e condições pode mudar. Use uma chave exclusiva, restrinja-a à Gemini API e não envie informações pessoais, confidenciais ou sensíveis. Consulte:

- [Criar uma chave no Google AI Studio](https://aistudio.google.com/apikey)
- [Preços e limites da Gemini API](https://aistudio.google.com/docs/pricing)
- [Execução em segundo plano](https://aistudio.google.com/docs/background-execution)
- [Geração de fala](https://aistudio.google.com/docs/speech-generation)
- [Geração de imagens e preços do Nano Banana 2.1](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1)
- [Termos da API](https://aistudio.google.com/docs/terms)

## Solução de problemas

| Problema | O que verificar |
|---|---|
| A página não consegue conectar ao Gemini | Abra pelo `http://localhost:8000`, confira sua conexão e verifique se a chave está correta e restrita à Gemini API. |
| A geração falha por cota ou limite | Consulte os limites da conta no Google AI Studio. Uma fila não consegue contornar cota diária esgotada ou indisponibilidade do modelo. |
| A página continua aguardando | Mantenha a aba aberta e a conexão ativa enquanto o status estiver em andamento. Erros temporários de consulta são repetidos; estados terminais são exibidos na tela. |
| Não foi encontrada uma imagem para uma cena | O estúdio tenta gerar uma imagem com Gemini. Se isso falhar, confira a conexão, a chave e o acesso com faturamento ao modelo de imagem; o erro é exibido na página. |
| O navegador não consegue renderizar ou baixar | Atualize o Chrome ou Edge para computador e confira as permissões e recursos de mídia do navegador. |
| A voz termina depois do tempo escolhido | O vídeo se estende para incluir toda a narração, evitando cortar o final do áudio. |
| O vídeo não aparece depois de fechar a página | O arquivo é temporário no navegador. Gere novamente ou use um arquivo baixado previamente; baixe cada vídeo assim que estiver pronto. |

## Estrutura do projeto

| Arquivo | Responsabilidade |
|---|---|
| `index.html` | Interface, formulário, diálogos e painel de pré-visualização |
| `styles.css` | Layout, estilos e responsividade |
| `app.js` | Integração Gemini, acompanhamento da fila, projetos e exportações |
| `video-renderer.js` | Síntese da trilha, composição das cenas, legendas e gravação do vídeo |
| `README.md` | Documentação do programa e instruções de uso |
