# Websites Brand Safe e Auditor de placements em Google Ads (`pub.ong`)

Extensão Chrome oficial (Manifest V3) desenvolvida pela **[pub.ong](https://pub.ong)** para auditar a **Brand Safety** de posicionamentos em campanhas do **Google Ads** (Websites, Aplicações Móveis e Canais/Vídeos do YouTube) e permitir a qualquer utilizador contribuir com novos websites seguros para a **Display Whitelist** colaborativa.

---

## 🌐 O que é a `pub.ong` (#Pub — Associação HashPub)?

A **pub.ong** (projeto da **Associação #Pub — HashPub**, sem fins lucrativos) tem como missão ajudar empresas, agências, marcas e organizações a comunicar de forma **mais transparente, ética e sustentável**, em especial em Portugal e no ecossistema lusófono.

Entre as suas iniciativas gratuitas e abertas incluem-se:
- **Display Whitelist Brand Safe**: diretório colaborativo e curado de portais de notícias, meios de comunicação social e websites editoriais legítimos ([pub.ong/websites-brand-safe-em-portugal-whitelist](https://pub.ong/websites-brand-safe-em-portugal-whitelist)).
- **YouTube Whitelist Brand Safe**: lista de canais do YouTube verificados manualmente pela comunidade ([pub.ong/canais-de-youtube-brand-safe-em-portugal-whitelist](https://pub.ong/canais-de-youtube-brand-safe-em-portugal-whitelist)).
- **Ferramentas open-source de transparência e sustentabilidade publicitária**: auditorias de conformidade `#pub`, calculadoras de pegada carbónica digital (`CO₂e`), códigos QR de transparência e voluntariado digital para ONGs e microempresas.

Ao utilizar listas curadas de Brand Safety nas campanhas programáticas e de Display do Google Ads, os anunciantes evitam financiar sites fraudulentos, clickbait, desinformação ou páginas *Made for Advertising* (MFA), direcionando o investimento publicitário para jornalismo profissional e criadores credíveis.

---

## 🛡️ O que faz esta extensão?

A extensão atua em **dois modos**:

1. **Auditoria Automática no Google Ads (`ads.google.com`)**:
   Quando abres o relatório **«Onde os anúncios foram apresentados»** (*Where ads were shown*), a extensão injeta uma barra flutuante discreta no fundo do ecrã e coloca etiquetas visuais ao lado de cada website, aplicação móvel ou canal/vídeo do YouTube, com pop-up explicativo e botão de cópia rápida de exclusões.
2. **Sugestão Rápida em Qualquer Website**:
   Ao abrir o pop-up da extensão em qualquer site da web, deteta automaticamente o domínio e o título da página, verifica em tempo real se já faz parte da Display Whitelist da `pub.ong` (ou se está pendente) e permite submetê-lo para aprovação com escolha de país e categoria.

---

## ⚙️ Como funciona a Auditoria Brand Safety

A extensão funciona numa arquitetura de **duas fases** (consulta instantânea à base de dados e whitelists da `pub.ong`, seguida de verificação externa em lote para posicionamentos novos), suportando *virtual scrolling* à medida que percorres a tabela no Google Ads.

### 1. Websites (Rede de Display)
Cada domínio segue esta ordem de avaliação:
1. **Display Whitelist `pub.ong` (Prioridade Máxima)**:
   Se o website já constar na [Display Whitelist](https://pub.ong/websites-brand-safe-em-portugal-whitelist), é aprovado de imediato como **`✅ Website Whitelist pub.ong`** (isento de verificações adicionais de MFA).
2. **Listas de Ameaças e TLDs de Risco**:
   Domínios presentes em repositórios de phishing/malware ou com extensões de alto risco são sinalizados como **`⛔ Exclusão Aconselhada`**.
3. **Reputação & Antiguidade**:
   O servidor avalia o **ranking/score SEMrush** (padrão `≥ 25`) e, caso não exista pontuação, a **antiguidade do domínio** em anos (padrão `≥ 10` anos). Se não cumprir os requisitos mínimos, é marcado como **`⛔ Exclusão Aconselhada`**.
4. **Deteção de MFA (*Made for Advertising*) via OpenSincera**:
   Os domínios aprovados nos critérios base têm o seu rácio **Ads-to-Content Ratio (A2CR)** consultado no diretório OpenSincera (limite padrão: `30%`):
   - **Verde (`✅ Website com ranking X` ou `Domínio com >X anos`)**: cumpre requisitos de segurança e possui A2CR dentro do limite saudável.
   - **Amarelo (`⚠️ Segura mas possível MFA`)**: cumpre ranking/antiguidade, mas apresenta densidade publicitária elevada no OpenSincera (`A2CR > limite`), exibindo no pop-up uma explicação detalhada sobre o que é MFA.
   - **Amarelo (`⚠️ Website seguro sem av. MFA`)**: cumpre ranking/antiguidade, mas ainda não existe pontuação A2CR registada no OpenSincera.
   - **Amarelo (`⚠️ Sem dados`)**: não foi possível obter dados externos de ranking/antiguidade.

### 2. Aplicações Móveis (Google Play & Apple App Store)
- A extensão distingue automaticamente IDs de pacotes Android (`com.*`) e aplicações iOS (`id123456789`).
- A segurança é avaliada pelo **número total de classificações/avaliações** na loja oficial (limite padrão: **`1000` avaliações**):
  - **Verde (`✅ App com X reviews`)**: igual ou superior ao limite mínimo configurado.
  - **Vermelho (`⛔ Exclusão Aconselhada`)**: abaixo do limite mínimo de avaliações.

### 3. YouTube (Canais e Vídeos)
- Reconhece IDs de canal (`/channel/UC...`), handles (`@nome`) e **URLs individuais de vídeos** (`watch?v=...`, `youtu.be/...`, `/shorts/...`).
- Quando o Google Ads apresenta um vídeo individual, o servidor `pub.ong` identifica automaticamente o **canal proprietário** e guarda o mapeamento em base de dados para futuras consultas instantâneas, cruzando-o em tempo real com a [YouTube Whitelist pub.ong](https://pub.ong/canais-de-youtube-brand-safe-em-portugal-whitelist):
  - **Verde (`✅ Whitelist YT`)**: o canal ou dono do vídeo está aprovado na YouTube Whitelist.
  - **Vermelho (`⛔ Exclusão Aconselhada | X views`)**: canais de música e infantis não são recomendados ou o canal não existe na [YouTube Whitelist pub.ong](https://pub.ong/canais-de-youtube-brand-safe-em-portugal-whitelist). Para vídeos fora da whitelist, a extensão recolhe e apresenta também o número de visualizações (`views`) diretamente na etiqueta e no pop-up.

### 4. Copiar Exclusões em 1 Clique
O botão **`Copiar Exclusões (N)`** copia todos os domínios, IDs de apps e URLs completos de vídeos/canais sinalizados com `⛔ Exclusão Aconselhada`, prontos a colar diretamente na lista de exclusões do Google Ads.

---

## 🎯 Critérios Personalizáveis (Definições)

Podes abrir as **Definições** (`⚙️`) da extensão para ativar limiares próprios sem alterar as regras globais do servidor:
- **Ranking / Score SEMrush mínimo** (`0–100`)
- **Antiguidade mínima do domínio** (em anos)
- **Número mínimo de avaliações em Apps** (Google Play & App Store)
- **Rácio máximo de Ads-to-Content / MFA** (`%`)\n- **URL do servidor e API Key opcional** (pré-configurado por defeito para `https://pub.ong`)

---

## 💻 Como Instalar no Google Chrome / Brave / Edge

1. Faz o download deste repositório:
   - Via Git:
     ```bash
     git clone https://github.com/www-diogo-in/pub-ong-brand-safety-extension.git
     ```
   - Ou clica em **Code → Download ZIP** no GitHub e extrai a pasta para o teu computador.
2. Abre `chrome://extensions` no teu navegador Chromium.
3. Ativa o **Modo de programador** (*Developer mode*) no canto superior direito.
4. Clica em **Carregar sem compactação** (*Load unpacked*) e seleciona a pasta extraída onde se encontra o ficheiro `manifest.json`.
5. Abre uma página web ou o relatório de posicionamentos do **Google Ads** e clica no ícone da extensão ou no botão **Verificar Posicionamentos**.

---

## 🔒 Privacidade e Permissões

- A extensão solicita apenas as permissões mínimas necessárias ao seu funcionamento:
  - `activeTab`: lê o URL e título do separador ativo apenas quando abres o pop-up ou menu de contexto, para pré-preencher a sugestão de website ou comunicar com o separador do Google Ads.
  - `storage`: guarda as preferências locais e critérios personalizados do utilizador em `chrome.storage.sync`.
  - `contextMenus`: adiciona a opção no menu de contexto para sugerir rapidamente um website para a Display Whitelist.
  - Acesso de host restrito a `*://ads.google.com/*` (para ler os posicionamentos da tabela de relatórios e apresentar as etiquetas Brand Safety) e `https://pub.ong/*` (para consultar a API oficial da `pub.ong` sem bloqueios CORS/CSP).
- A extensão não recolhe dados pessoais, métricas de custos/conversões nem cookies da conta Google Ads, enviando apenas os identificadores públicos dos posicionamentos visíveis na tabela.

---

## 🌍 Overview (English)

**Websites Brand Safe e Auditor de placements em Google Ads** (`pub.ong`) is an open-source Chrome extension (Manifest V3) created by **[pub.ong](https://pub.ong)** (#Pub — HashPub Association, a Portuguese non-profit promoting transparency and sustainability in digital advertising).

- **Google Ads Placement Auditor**: Scans the *"Where ads were shown"* report directly in `ads.google.com`, checking Websites against the curated `pub.ong` Display Whitelist, threat lists, SEMrush score, domain age, and OpenSincera *Made for Advertising (MFA)* Ads-to-Content Ratio; Mobile Apps by rating/review count; and YouTube channels & videos by resolving the video owner against the `pub.ong` YouTube Whitelist (including video view counts on non-whitelisted placements).
- **One-Click Exclusions**: Copies all non-compliant placements in Google Ads-ready format.
- **Community Submissions**: Suggest any website directly from your browser tab to the `pub.ong` collaborative Display Whitelist.

---

Licenciado sob licença [MIT](LICENSE).
