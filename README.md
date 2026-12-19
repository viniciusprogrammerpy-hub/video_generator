# Noir Studio

Gerador web de vídeos verticais completos para YouTube Shorts, criado para canais sem apresentador ("dark"). A partir de um tema, o Noir Studio usa o Gemini para criar o roteiro e a narração, busca imagens licenciadas relacionadas a cada cena, adiciona música instrumental e legendas e exporta um arquivo de vídeo pronto para revisão e upload.

> **Importante:** visitantes não precisam informar uma chave Gemini. O site usa uma chave configurada pelo administrador no servidor; o administrador é responsável pelos limites e custos da API.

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
2. **Fila do Gemini:** a solicitação de roteiro é iniciada como uma interação em segundo plano. A página verifica o estado a cada 30 segundos, mostra o tempo de espera e continua aguardando enquanto o Gemini estiver processando. Falhas temporárias de processamento ou conexão são repetidas de forma limitada; falhas definitivas, como cota esgotada, são mostradas para que você possa agir.
3. **Voz:** depois que o roteiro fica pronto, o Gemini 3.8 Flash TTS sintetiza a narração em português brasileiro de acordo com o perfil de voz escolhido.
4. **Imagens:** para cada cena, o navegador busca uma imagem correspondente no Wikimedia Commons e aceita apenas arquivos com licença aberta (domínio público, CC0, CC BY ou CC BY-SA). Se não encontrar uma opção adequada ou o Commons estiver indisponível, o Gemini Nano Banana 2.1 gera uma imagem vertical para aquela cena. Os créditos finais distinguem imagens licenciadas de imagens geradas por IA.
5. **Montagem:** o navegador anima as imagens em 1080 × 1920, sincroniza as legendas com a narração e mistura a voz com uma trilha instrumental criada localmente. Uma tela final apresenta os créditos das imagens.
6. **Exportação:** o navegador grava o resultado em 1080 × 1920, formato vertical 9:16 e 30 quadros por segundo. O formato é WebM ou, se houver suporte adequado, MP4. Um arquivo SRT também pode ser baixado separadamente.

A renderização é feita no próprio navegador e ocorre em tempo real. Mantenha a página aberta até o vídeo terminar de ser criado.

## Requisitos

- Um navegador atualizado com suporte a `MediaRecorder`, captura de canvas e Web Audio. Chrome ou Edge para computador são recomendados.
- Acesso à internet para usar a API Gemini.
- Acesso à internet para consultar e baixar imagens do Wikimedia Commons e, se necessário, gerar imagens no Gemini.
- Python 3.9 ou superior no servidor que hospeda o site.
- O administrador do site configura uma chave Gemini no ambiente do servidor. Os visitantes não precisam criar conta no Google AI Studio nem copiar uma chave.
- Se o Commons não tiver uma imagem adequada, o estúdio tenta gerar uma imagem específica pelo Gemini. Se essa tentativa falhar, usa uma ilustração genérica local; a alternativa local não requer faturamento nem chamada adicional à API.

O servidor e os testes usam apenas a biblioteca padrão do Python. Não é necessário `npm`, compilação nem instalação de pacotes.

## App executável para Windows

O app desktop inicia um servidor somente no computador local e abre o Noir Studio em uma janela de aplicativo do Microsoft Edge ou Google Chrome. Deixe a janela de controle aberta enquanto usa o estúdio; ao encerrar o app, o servidor local também é desligado. O botão **Procurar atualizações** consulta a versão estável publicada na página oficial de releases do GitHub e, quando há uma versão mais recente, oferece abrir a página para baixá-la. A atualização não é instalada automaticamente.

1. Instale o Python 3.9 ou superior e as dependências de empacotamento: `python -m pip install -r requirements-build.txt`.
2. No PowerShell, dentro da pasta do projeto, execute `.\build_windows.cmd`.
3. O executável será criado em `dist\NoirStudio.exe`. Copie esse arquivo para o computador Windows em que deseja usar o app.
4. Na primeira abertura, o administrador do serviço informa sua chave Gemini uma vez. O Windows a criptografa com DPAPI no perfil do administrador; o valor não fica embutido no executável nem é enviado ao navegador. A geração usa a cota e pode gerar cobrança para a conta do administrador. Não distribua uma chave compartilhada sem controlar quem pode usar o app.

O executável é específico para Windows. Para publicar um site compartilhado, use a configuração de servidor descrita acima em vez de embutir a chave em um arquivo público.

## Como executar localmente

1. Crie uma chave no [Google AI Studio](https://aistudio.google.com/apikey) para uso do administrador do site.
2. Abra um terminal na pasta do projeto e defina a chave somente no ambiente do processo do servidor:

   **PowerShell:**
   ```powershell
   $env:GEMINI_API_KEY = "sua-chave-do-administrador"
   python server.py
   ```

   **Linux/macOS:**
   ```bash
   GEMINI_API_KEY="sua-chave-do-administrador" python3 server.py
   ```

3. Abra [http://localhost:8000](http://localhost:8000). O estúdio confirma a disponibilidade do serviço automaticamente; não há campo de chave para visitantes.
4. Para encerrar o servidor, volte ao terminal e pressione `Ctrl+C`.

Não abra `index.html` diretamente como arquivo (`file://`). O backend serve a interface e intermedeia com segurança as chamadas ao Gemini.

## Publicar como site

Hospede o projeto em uma plataforma que execute um processo Python e permita configurar variáveis de ambiente secretas. Use `python server.py` como comando de inicialização e defina `GEMINI_API_KEY` no painel privado de variáveis/segredos da plataforma. Se a plataforma fornecer uma porta em `PORT`, o servidor usa esse valor; caso contrário, usa `8000`. Configure HTTPS no provedor de hospedagem. Se estiver atrás de um proxy reverso e quiser limites individuais por visitante, configure `TRUSTED_PROXIES` com os IPs/CIDRs confiáveis do proxy, separados por vírgula; sem essa configuração, o servidor usa o endereço remoto da conexão e ignora `X-Forwarded-For`. Nunca coloque a chave em `app.js`, no HTML, em arquivos públicos ou no repositório.

O administrador paga pelo uso da própria chave Gemini, inclusive pelas solicitações dos visitantes. O backend aceita somente os modelos usados pelo estúdio, limita as requisições e imagens geradas, verifica a origem dos pedidos e não expõe o segredo no navegador. Os limites padrão são compartilhados por processo: 100 chamadas Gemini por hora, no máximo 30 imagens geradas por dia; por IP, até 20 solicitações de roteiro, 20 de narração e 10 de imagens por hora. Para um site público com muitos visitantes, configure autenticação de usuários e controles de abuso/custos apropriados na camada de hospedagem; os limites em memória deste servidor não são compartilhados entre múltiplas instâncias.

## Como criar um vídeo

1. Abra o endereço do site. O estúdio verifica automaticamente se o administrador configurou o serviço Gemini.
2. Escreva o tema do Short no campo **Sobre o que vamos falar?**.
3. Escolha o nicho, a duração desejada, o tom, o perfil de voz, o tipo de trilha e a estética visual.
4. Clique em **Gerar vídeo final**.
5. Aguarde enquanto o Gemini processa o roteiro. O indicador na página mostra que a solicitação está na fila e continua atualizando o estado.
6. Quando o roteiro chegar, aguarde a geração da narração e a busca por imagens. Se o Commons não tiver imagem adequada, o Gemini tenta gerar uma; se não conseguir, o estúdio usa uma ilustração genérica local para não interromper o vídeo.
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

- **Fallback de imagens:** se não houver imagem relevante, licenciada e com qualidade adequada no Commons — ou se a busca falhar — o estúdio tenta solicitar ao Gemini Nano Banana 2.1 uma imagem vertical específica para a cena. Essa geração pode ter custo; consulte os [preços atuais](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1#pricing). Se o Gemini não conseguir gerar a imagem, o vídeo continua com uma ilustração genérica abstrata criada localmente, identificada como tal nos créditos finais.
- **Custo do fallback:** a geração de imagens não está disponível na cota gratuita da Gemini API e pode exigir faturamento habilitado. Como o fallback é executado por cena sem resultado, um Short pode gerar mais de uma imagem cobrada. Consulte os [preços atuais](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1#pricing) antes de usar; o estúdio só solicita imagem ao Gemini quando necessário.
- **Créditos e revisão:** imagens do Commons incluem autor, licença e link da fonte no vídeo e no projeto JSON. Imagens do Gemini e ilustrações genéricas locais são identificadas separadamente nos créditos finais. A ilustração genérica não representa a cena específica; revise a correspondência visual antes de publicar.
- **A sincronização das legendas é estimada:** o tempo das falas é distribuído proporcionalmente às palavras do roteiro ao longo da duração da voz, não é uma transcrição com alinhamento fonético. Confira as legendas antes de publicar.
- **A composição depende do navegador:** suporte a codificação, formato e desempenho variam. Se o navegador não oferecer os recursos necessários, use uma versão atualizada do Chrome ou Edge para computador.
- **A renderização consome recursos locais:** o navegador precisa permanecer aberto durante a gravação, que ocorre em tempo real. Evite suspender o computador ou fechar a aba.
- **A fila não contorna limites de uso:** se o Gemini retornar uma falha terminal por cota ou disponibilidade, o programa informa o erro. Aguarde a renovação da cota ou confira os limites da sua conta antes de tentar outra vez.
- **A publicação é manual:** o programa não envia o arquivo ao YouTube nem garante monetização, alcance ou adequação às regras da plataforma.
- **O roteiro precisa de revisão humana:** confira fatos, nomes, pronúncia, legendas, direitos de uso e adequação do conteúdo antes de publicar.

## Privacidade e uso da chave

A chave Gemini é mantida como segredo no ambiente do servidor, nunca é enviada ao navegador e não deve ser salva no repositório. As solicitações de roteiro, narração e geração opcional de imagens passam pelo backend Python e seguem do servidor ao Google; os termos de busca em inglês e as imagens do Commons são consultados diretamente pelo navegador. O servidor só encaminha os modelos utilizados pelo estúdio e aplica limites de requisições.

Para manter o acompanhamento da fila, as solicitações de **roteiro** e de **imagens de fallback** usam execução em segundo plano (`background: true`) e armazenamento temporário (`store: true`). O estúdio solicita a exclusão de cada interação após receber seu resultado. Se a exclusão falhar, uma mensagem informa que a interação pode continuar armazenada conforme a política de retenção do Gemini. A chamada de narração TTS usa `store: false`.

No nível gratuito, o Google pode usar entradas e respostas para melhorar os serviços e permitir revisão humana. A disponibilidade de modelos, cotas e condições pode mudar. Use uma chave exclusiva, restrinja-a à Gemini API e não envie informações pessoais, confidenciais ou sensíveis. Consulte:

- [Criar uma chave no Google AI Studio](https://aistudio.google.com/apikey)
- [Preços e limites da Gemini API](https://aistudio.google.com/docs/pricing)
- [Execução em segundo plano](https://aistudio.google.com/docs/background-execution)
- [Geração de fala](https://aistudio.google.com/docs/speech-generation)
- [Geração de imagens e preços do Nano Banana 2.1](https://aistudio.google.com/docs/models/gemini-nano-banana-2.1)
- [Termos da API](https://aistudio.google.com/docs/terms)

## Testes

Execute `python -m unittest discover -v` para validar o backend localmente. Os testes usam uma resposta Gemini simulada, não precisam de uma chave real e não consomem a cota da API.

## Solução de problemas

| Problema | O que verificar |
|---|---|
| O serviço aparece indisponível | Confirme que o servidor está ativo e que o administrador configurou `GEMINI_API_KEY` no ambiente do servidor; reinicie o processo após alterar a variável. |
| A geração falha por cota ou limite | O administrador deve consultar a cota e o faturamento da chave no Google AI Studio. Uma fila não contorna a cota do serviço Gemini; os limites do próprio site também podem pausar solicitações temporariamente. |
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
| `app.js` | Integração com o backend Gemini, acompanhamento da fila, projetos e exportações |
| `video-renderer.js` | Síntese da trilha, composição das cenas, legendas e gravação do vídeo |
| `server.py` | Servidor web, proxy Gemini e limites de uso com chave protegida |
| `README.md` | Documentação do programa e instruções de uso |
