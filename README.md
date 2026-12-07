# Noir Studio

Aplicação web em HTML, CSS e JavaScript para criar roteiros de YouTube Shorts para canais sem apresentador ("dark") com Gemini 3.8 Flash.

## Executar

Sirva a pasta localmente para permitir chamadas do navegador à API do Gemini:

```bash
python -m http.server 8000
```

Abra `http://localhost:8000`, escolha **Conectar Gemini** e informe uma chave criada no [Google AI Studio](https://aistudio.google.com/apikey). Não é necessário instalar dependências.

## Funcionalidades

- Roteiro narrado, gancho, cinco cenas e prompts visuais gerados com a API Interactions do Gemini.
- Planejamento de Shorts 9:16 em 1080 × 1920, com opções de 45 a 120 segundos.
- Legendas PT-BR em SRT, com timestamps estimados e download separado.
- Exportação dos projetos em JSON e histórico salvo no navegador.
- Preferências de voz, trilha e estética visual no projeto.

## Limites e privacidade

O Gemini gera texto, prompts e legendas, não arquivos de voz, música ou vídeo; finalize o Short em um editor. Ajuste os tempos das legendas após produzir a voz. A chave fica apenas na memória da página e é enviada diretamente ao Google, com `store: false`, sem passar por um servidor do projeto. Use uma chave exclusiva e restrinja-a à Gemini API.

A cota gratuita depende da região, conta e limites vigentes. No nível gratuito, o Google pode usar entradas e respostas para melhorar os serviços e permitir revisão humana; não envie dados pessoais, confidenciais ou sensíveis. Consulte os [preços e limites](https://aistudio.google.com/docs/pricing) e os [termos da API](https://aistudio.google.com/docs/terms). Revise fatos e direitos de uso antes de publicar.
