/**
 * Display Whitelist & Auditor Brand Safe - Popup Logic
 */

document.addEventListener('DOMContentLoaded', async () => {
  const statusBanner = document.getElementById('statusBanner');
  const bannerText = document.getElementById('bannerText');
  const btnOptions = document.getElementById('btnOptions');
  const openSiteLink = document.getElementById('openSiteLink');
  const siteStatusText = document.getElementById('siteStatusText');

  const gadsSection = document.getElementById('gadsSection');
  const gadsInfoText = document.getElementById('gadsInfoText');
  const btnGadsScan = document.getElementById('btnGadsScan');
  const gadsScanLabel = document.getElementById('gadsScanLabel');
  const btnGadsCopy = document.getElementById('btnGadsCopy');
  const gadsSummaryBox = document.getElementById('gadsSummaryBox');

  const websiteSection = document.getElementById('websiteSection');
  const detectedSiteName = document.getElementById('detectedSiteName');
  const detectedDomain = document.getElementById('detectedDomain');
  const siteBadge = document.getElementById('siteBadge');

  const suggestForm = document.getElementById('suggestForm');
  const siteNameInput = document.getElementById('siteNameInput');
  const siteDomainInput = document.getElementById('siteDomainInput');
  const countrySelect = document.getElementById('countrySelect');
  const customCountryInput = document.getElementById('customCountryInput');
  const categorySelect = document.getElementById('categorySelect');
  const customCategoryInput = document.getElementById('customCategoryInput');
  const notesInput = document.getElementById('notesInput');
  const btnSubmit = document.getElementById('btnSubmit');
  const submitLabel = document.getElementById('submitLabel');

  let currentConfig = {
    siteUrl: 'https://pub.ong',
    apiKey: ''
  };
  let activeTab = null;

  btnOptions.addEventListener('click', () => {
    if (chrome.runtime.openOptionsPage) {
      chrome.runtime.openOptionsPage();
    } else {
      window.open(chrome.runtime.getURL('options/options.html'));
    }
  });

  function showBanner(msg, type = 'info') {
    statusBanner.className = `status-banner ${type}`;
    bannerText.textContent = msg;
    statusBanner.classList.remove('hidden');
  }

  function normalizeDomain(urlStr) {
    try {
      const u = new URL(urlStr.includes('://') ? urlStr : 'https://' + urlStr);
      let host = u.hostname.toLowerCase();
      if (host.startsWith('www.')) host = host.slice(4);
      return host;
    } catch {
      return '';
    }
  }

  function cleanTitle(rawTitle, domain) {
    if (!rawTitle) return domain;
    const parts = rawTitle.split(/\s+[\|\-\–\—]\s+/);
    const candidate = parts[parts.length - 1].trim();
    if (candidate && candidate.length <= 40) return candidate;
    return parts[0].trim() || domain;
  }

  async function loadConfig() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['siteUrl', 'apiKey', 'customThresholds', 'minSemrushScore', 'minDomainAgeYears', 'minAppReviews', 'maxAdsToContentRatio'], (res) => {
        if (res.siteUrl) currentConfig.siteUrl = res.siteUrl.replace(/\/+$/, '');
        if (res.apiKey) currentConfig.apiKey = res.apiKey;
        currentConfig.customThresholds = Boolean(res.customThresholds);
        currentConfig.minSemrushScore = res.minSemrushScore;
        currentConfig.minDomainAgeYears = res.minDomainAgeYears;
        currentConfig.minAppReviews = res.minAppReviews;
        currentConfig.maxAdsToContentRatio = res.maxAdsToContentRatio;

        siteStatusText.textContent = `Site: ${currentConfig.siteUrl}`;
        openSiteLink.href = currentConfig.siteUrl;

        const criteriaEl = document.getElementById('gadsCriteriaInfo');
        if (criteriaEl) {
          if (currentConfig.customThresholds) {
            const srTxt = currentConfig.minSemrushScore ? `SEMrush ≥ ${currentConfig.minSemrushScore}` : 'SEMrush padrão';
            const ageTxt = currentConfig.minDomainAgeYears ? `Idade ≥ ${currentConfig.minDomainAgeYears} anos` : 'Idade padrão';
            const appTxt = currentConfig.minAppReviews ? `Apps ≥ ${currentConfig.minAppReviews} rev.` : 'Apps ≥ 1000 rev.';
            const mfaTxt = currentConfig.maxAdsToContentRatio ? `MFA ≤ ${currentConfig.maxAdsToContentRatio}%` : 'MFA ≤ 30%';
            criteriaEl.textContent = `🎯 Personalizado: ${srTxt} | ${ageTxt} | ${appTxt} | ${mfaTxt}`;
          } else {
            criteriaEl.textContent = '🎯 Padrão pub.ong: SEMrush ≥ 25 | Idade ≥ 10 anos | Apps ≥ 1000 reviews | MFA ≤ 30%';
          }
        }
        resolve(currentConfig);
      });
    });
  }

  async function fetchCountriesAndCategories() {
    try {
      const headers = currentConfig.apiKey ? { 'X-Extension-Key': currentConfig.apiKey } : {};
      const res = await fetch(`${currentConfig.siteUrl}/wp-json/display-whitelist/v1/countries`, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const countries = data.countries || [];
      const categories = data.categories || [];

      countrySelect.innerHTML = '';
      if (!countries.includes('Portugal')) countries.unshift('Portugal');
      countries.forEach((ct) => {
        const opt = document.createElement('option');
        opt.value = ct;
        opt.textContent = ct;
        if (ct === 'Portugal') opt.selected = true;
        countrySelect.appendChild(opt);
      });
      const customCtOpt = document.createElement('option');
      customCtOpt.value = '__custom__';
      customCtOpt.textContent = '➕ Outro País / Região...';
      countrySelect.appendChild(customCtOpt);

      categorySelect.innerHTML = '<option value="" disabled selected>Seleciona uma categoria...</option>';
      categories.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        categorySelect.appendChild(opt);
      });
      const customCatOpt = document.createElement('option');
      customCatOpt.value = '__custom__';
      customCatOpt.textContent = '➕ Outra / Nova Categoria...';
      categorySelect.appendChild(customCatOpt);
    } catch (err) {
      console.error(err);
      showBanner('Não foi possível ligar a pub.ong. Verifica as Definições.', 'warning');
    }
  }

  countrySelect.addEventListener('change', () => {
    if (countrySelect.value === '__custom__') {
      customCountryInput.classList.remove('hidden');
      customCountryInput.required = true;
      customCountryInput.focus();
    } else {
      customCountryInput.classList.add('hidden');
      customCountryInput.required = false;
    }
  });

  categorySelect.addEventListener('change', () => {
    if (categorySelect.value === '__custom__') {
      customCategoryInput.classList.remove('hidden');
      customCategoryInput.required = true;
      customCategoryInput.focus();
    } else {
      customCategoryInput.classList.add('hidden');
      customCategoryInput.required = false;
    }
  });

  let isDomainBlocked = false;

  function setSubmitBlocked(blocked, labelText = 'Sugerir Website para Whitelist') {
    isDomainBlocked = blocked;
    btnSubmit.disabled = blocked;
    submitLabel.textContent = labelText;
  }

  siteDomainInput.addEventListener('input', () => {
    if (isDomainBlocked) {
      setSubmitBlocked(false);
      siteBadge.classList.add('hidden');
      statusBanner.classList.add('hidden');
    }
  });

  async function checkCurrentDomainStatus(domain) {
    if (!domain) return;
    try {
      const res = await fetch(`${currentConfig.siteUrl}/wp-json/display-whitelist/v1/check?domain=${encodeURIComponent(domain)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.is_whitelisted) {
        siteBadge.textContent = '✅ Na Whitelist';
        siteBadge.className = 'dw-badge safe';
        siteBadge.classList.remove('hidden');
        setSubmitBlocked(true, 'Já está na Whitelist');
        showBanner(`Este domínio (${domain}) já faz parte da Display Whitelist.`, 'success');
      } else if (data.is_pending) {
        siteBadge.textContent = '⏳ Pendente';
        siteBadge.className = 'dw-badge pending';
        siteBadge.classList.remove('hidden');
        setSubmitBlocked(true, 'Já está Pendente');
        showBanner(`Este domínio (${domain}) já aguarda aprovação na lista.`, 'info');
      } else {
        setSubmitBlocked(false);
      }
    } catch (e) {
      console.error(e);
    }
  }

  function renderGadsSummary(results) {
    if (!Array.isArray(results) || results.length === 0) return;
    let safeCount = 0;
    let warnCount = 0;
    let exclCount = 0;
    let unkCount = 0;
    results.forEach((r) => {
      if (r.status === 'ignored') return;
      if (r.exclude_advised || r.status === 'exclude_advised') exclCount++;
      else if (r.status === 'warning' || r.is_warning || r.label?.includes('MFA') || r.label?.includes('sem av. MFA')) warnCount++;
      else if (r.status === 'safe') safeCount++;
      else unkCount++;
    });

    gadsSummaryBox.innerHTML = `
      <div><strong>Resumo da Auditoria (${results.length} analisados):</strong></div>
      <div style="color:#15803d;">✅ Seguros / Whitelist: <strong>${safeCount}</strong></div>
      ${warnCount > 0 ? `<div style="color:#b45309;">⚠️ Avisos / Possível MFA: <strong>${warnCount}</strong></div>` : ''}
      <div style="color:#dc2626;">⛔ Exclusão Aconselhada: <strong>${exclCount}</strong></div>
      ${unkCount > 0 ? `<div style="color:#854d0e;">⚠️ Não verificados: <strong>${unkCount}</strong></div>` : ''}
    `;
    gadsSummaryBox.classList.remove('hidden');

    if (exclCount > 0) {
      btnGadsCopy.textContent = `Copiar Exclusões (${exclCount})`;
      btnGadsCopy.classList.remove('hidden');
    } else {
      btnGadsCopy.classList.add('hidden');
    }
  }

  // Inicialização
  await loadConfig();
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tabs[0] || null;

  if (activeTab && activeTab.url && activeTab.url.includes('ads.google.com')) {
    gadsSection.classList.remove('hidden');
    websiteSection.classList.add('hidden');

    chrome.tabs.sendMessage(activeTab.id, { action: 'dw_get_google_ads_status' }, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        gadsInfoText.textContent = 'Abre o relatório de Posicionamentos ("Onde os anúncios foram apresentados") no Google Ads e recarrega a página se necessário.';
        return;
      }
      if (resp.isPlacementPage) {
        gadsInfoText.textContent = `Detetados ${resp.detectedCount} posicionamentos visíveis nesta tabela do Google Ads.`;
        if (resp.results && resp.results.length > 0) {
          renderGadsSummary(resp.results);
        }
      } else {
        gadsInfoText.textContent = 'Navega até "Informações e relatórios > Onde os anúncios foram apresentados" para auditar os URLs/Apps/Canais.';
      }
    });

    btnGadsScan.addEventListener('click', () => {
      btnGadsScan.disabled = true;
      gadsScanLabel.textContent = 'A auditar com pub.ong...';
      chrome.tabs.sendMessage(activeTab.id, { action: 'dw_scan_google_ads' }, (resp) => {
        btnGadsScan.disabled = false;
        gadsScanLabel.textContent = 'Reverificar Posicionamentos';
        if (chrome.runtime.lastError || !resp || !resp.success) {
          showBanner(resp?.error || 'Não foi possível ler a tabela do Google Ads. Confirma que estás no relatório de Posicionamentos.', 'error');
          return;
        }
        renderGadsSummary(resp.results || []);
        showBanner('Auditoria Brand Safety concluída e etiquetas aplicadas na página!', 'success');
      });
    });

    btnGadsCopy.addEventListener('click', () => {
      chrome.tabs.sendMessage(activeTab.id, { action: 'dw_copy_exclusions' }, () => {
        showBanner('Lista de exclusões copiada para a área de transferência!', 'success');
      });
    });

    return;
  }

  // Modo Website Normal -> Sugerir Website para pub.ong
  await fetchCountriesAndCategories();

  if (activeTab && activeTab.url && activeTab.url.startsWith('http')) {
    const dom = normalizeDomain(activeTab.url);
    const title = cleanTitle(activeTab.title, dom);
    detectedSiteName.textContent = title || dom;
    detectedDomain.textContent = dom;
    siteNameInput.value = title || dom;
    siteDomainInput.value = dom;
    await checkCurrentDomainStatus(dom);
  } else {
    detectedSiteName.textContent = 'Página interna do navegador';
    detectedDomain.textContent = 'Abre um website para o sugerir';
  }

  suggestForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = siteNameInput.value.trim();
    const domain = normalizeDomain(siteDomainInput.value.trim());
    const country = countrySelect.value === '__custom__' ? customCountryInput.value.trim() : countrySelect.value;
    const category = categorySelect.value === '__custom__' ? customCategoryInput.value.trim() : categorySelect.value;
    const notes = notesInput.value.trim();

    if (!name || !domain || !country || !category) {
      showBanner('Preenche todos os campos obrigatórios.', 'error');
      return;
    }

    btnSubmit.disabled = true;
    submitLabel.textContent = 'A enviar...';

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (currentConfig.apiKey) headers['X-Extension-Key'] = currentConfig.apiKey;

      const res = await fetch(`${currentConfig.siteUrl}/wp-json/display-whitelist/v1/suggest`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name, domain, country, category, notes })
      });
      const data = await res.json();

      if (data.success) {
        showBanner('✅ Website enviado para aprovação em pub.ong!', 'success');
        setSubmitBlocked(true, 'Enviado para Aprovação');
      } else if (data.already_exists) {
        showBanner(data.message || 'Este website já consta na Display Whitelist.', 'info');
        setSubmitBlocked(true, 'Já está na Whitelist');
      } else {
        showBanner(data.message || 'Não foi possível submeter o website.', 'error');
      }
    } catch (err) {
      console.error(err);
      showBanner('Erro de ligação ao servidor pub.ong.', 'error');
    } finally {
      if (!isDomainBlocked) {
        btnSubmit.disabled = false;
        submitLabel.textContent = 'Sugerir Website para Whitelist';
      }
    }
  });
});
