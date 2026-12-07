# Noir Studio

Aplicação web em HTML, CSS e JavaScript que cria Shorts completos para canais sem apresentador ("dark"): roteiro e voz Gemini, cenas animadas, trilha original, legendas queimadas e arquivo de vídeo vertical para upload.

## Executar

O programa é web e não precisa instalar dependências. Sirva os arquivos em um endereço local para permitir chamadas à API Gemini:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000`, escolha **Conectar Gemini** e informe uma chave criada no [Google AI Studio](https://aistudio.google.com/apikey). O Python serve apenas os arquivos estáticos; o gerador é implementado em JavaScript.

## Gerar e baixar

- Informe o tema e as preferências, conecte o Gemini e escolha **Gerar vídeo final**.
- O roteiro entra em processamento assíncrono no Gemini. A página consulta o estado periodicamente, informa o tempo de espera e continua aguardando enquanto a interação estiver em andamento; se a conexão falhar, tenta consultar a fila novamente. Limites de cota ou falhas terminais do modelo são apresentados como erro em vez de aguardar indefinidamente.
- O Gemini gera o roteiro e a narração em português. O estúdio monta cinco cenas com animações gráficas próprias, cria uma trilha instrumental sintetizada localmente, sincroniza legendas no vídeo e prepara um SRT separado.
- O resultado é renderizado em 1080 × 1920, 30 fps, com duração mínima de 45 segundos. A duração final se ajusta se a narração exceder a escolhida.
- Baixe o arquivo WebM (ou MP4 quando o navegador oferecer esse formato) e envie-o manualmente ao YouTube. A renderização ocorre em tempo real: mantenha a página aberta até terminar. Chrome ou Edge atualizados são recomendados.
- Os projetos e roteiros ficam no armazenamento local do navegador. O arquivo de vídeo baixado fica sob seu controle.

## Recursos e limites

O Gemini 3.8 Flash cria o roteiro e o Gemini 3.8 Flash TTS gera a voz. A trilha instrumental é sintetizada pela própria aplicação, sem uma faixa de terceiros. Para manter o fluxo nos modelos com cota gratuita, as cenas são motion graphics originais renderizados no navegador, não filmagens realistas nem imagens geradas por um modelo de imagem.

As legendas são incluídas no vídeo e exportadas em SRT; os tempos são estimados proporcionalmente à duração da voz, então revise a sincronização. O navegador precisa oferecer `MediaRecorder`, captura de canvas e Web Audio para exportar o arquivo.

A chave permanece apenas na memória da página e é enviada diretamente ao Google; não passa por um servidor do projeto. Para permitir o processamento assíncrono, o roteiro é temporariamente armazenado no Gemini (`background: true`, `store: true`) enquanto a página acompanha a fila; o estúdio solicita a exclusão da interação após receber uma resposta válida. Se essa exclusão falhar, a interface avisa e o Gemini aplica a retenção padrão (1 dia no nível gratuito; até 55 dias no nível pago). A narração TTS é solicitada sem armazenamento persistente (`store: false`). No nível gratuito, o Google pode usar entradas e respostas para melhorar os serviços e permitir revisão humana. Use uma chave exclusiva, restrinja-a à Gemini API e não envie conteúdo pessoal, confidencial ou sensível. A cota, disponibilidade dos modelos e condições do nível gratuito variam e podem mudar. Consulte os [preços e limites](https://aistudio.google.com/docs/pricing), a documentação de [execução em segundo plano](https://aistudio.google.com/docs/background-execution), [geração de fala](https://aistudio.google.com/docs/speech-generation) e os [termos da API](https://aistudio.google.com/docs/terms).

Revise fatos, legendas e direitos de uso antes de publicar. A aplicação gera e baixa o vídeo, mas não faz upload nem publica automaticamente no YouTube.
