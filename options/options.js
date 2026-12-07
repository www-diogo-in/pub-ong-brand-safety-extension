/**
 * Display Whitelist & Auditor Brand Safe - Options Controller
 */

document.addEventListener('DOMContentLoaded', () => {
  const optionsForm = document.getElementById('optionsForm');
  const siteUrlInput = document.getElementById('siteUrl');
  const apiKeyInput = document.getElementById('apiKey');
  const customThresholdsInput = document.getElementById('customThresholds');
  const thresholdsWrapper = document.getElementById('thresholdsWrapper');
  const minSemrushScoreInput = document.getElementById('minSemrushScore');
  const minDomainAgeYearsInput = document.getElementById('minDomainAgeYears');
  const minAppReviewsInput = document.getElementById('minAppReviews');
  const maxAdsToContentRatioInput = document.getElementById('maxAdsToContentRatio');
  const btnTest = document.getElementById('btnTest');
  const testResult = document.getElementById('testResult');
  const btnSave = document.getElementById('btnSave');

  const DEFAULT_SITE_URL = 'https://pub.ong';

  chrome.storage.sync.get(
    ['siteUrl', 'apiKey', 'customThresholds', 'minSemrushScore', 'minDomainAgeYears', 'minAppReviews', 'maxAdsToContentRatio'],
    (result) => {
      siteUrlInput.value = result.siteUrl || DEFAULT_SITE_URL;
      apiKeyInput.value = result.apiKey || '';
      customThresholdsInput.checked = Boolean(result.customThresholds);
      minSemrushScoreInput.value = result.minSemrushScore !== undefined && result.minSemrushScore !== null ? result.minSemrushScore : '';
      minDomainAgeYearsInput.value = result.minDomainAgeYears !== undefined && result.minDomainAgeYears !== null ? result.minDomainAgeYears : '';
      minAppReviewsInput.value = result.minAppReviews !== undefined && result.minAppReviews !== null ? result.minAppReviews : '';
      maxAdsToContentRatioInput.value = result.maxAdsToContentRatio !== undefined && result.maxAdsToContentRatio !== null ? result.maxAdsToContentRatio : '';

      updateThresholdsVisibility();
    }
  );

  function updateThresholdsVisibility() {
    if (customThresholdsInput.checked) {
      thresholdsWrapper.classList.remove('hidden');
    } else {
      thresholdsWrapper.classList.add('hidden');
    }
  }

  customThresholdsInput.addEventListener('change', updateThresholdsVisibility);

  function showResult(message, type = 'info') {
    testResult.className = `test-result ${type}`;
    testResult.textContent = message;
    testResult.classList.remove('hidden');
  }

  btnTest.addEventListener('click', async () => {
    const cleanUrl = siteUrlInput.value.trim().replace(/\/+$/, '');
    const apiKey = apiKeyInput.value.trim();

    if (!cleanUrl) {
      showResult('Por favor introduz o URL do teu site WordPress.', 'error');
      return;
    }

    btnTest.disabled = true;
    showResult('A testar ligação ao servidor...', 'info');

    try {
      const headers = apiKey ? { 'X-Extension-Key': apiKey } : {};
      const res = await fetch(`${cleanUrl}/wp-json/display-whitelist/v1/countries`, {
        headers,
        signal: AbortSignal.timeout(8000)
      });

      if (!res.ok) {
        showResult(`❌ Erro HTTP ${res.status}: Verifica se o plugin Display Whitelist Directory está ativo.`, 'error');
        return;
      }

      const data = await res.json();
      if (data && data.success) {
        const count = Array.isArray(data.countries) ? data.countries.length : 0;
        showResult(`✅ Ligação bem-sucedida! ${count} países/regiões disponíveis em ${cleanUrl}.`, 'success');
      } else {
        showResult('⚠️ Resposta inesperada da API.', 'error');
      }
    } catch (err) {
      showResult(`❌ Falha na ligação: ${err.message}`, 'error');
    } finally {
      btnTest.disabled = false;
    }
  });

  optionsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const cleanUrl = siteUrlInput.value.trim().replace(/\/+$/, '');
    const apiKey = apiKeyInput.value.trim();
    const customThresholds = customThresholdsInput.checked;
    const minSemrushScore = minSemrushScoreInput.value.trim() !== '' ? parseInt(minSemrushScoreInput.value, 10) : null;
    const minDomainAgeYears = minDomainAgeYearsInput.value.trim() !== '' ? parseFloat(minDomainAgeYearsInput.value) : null;
    const minAppReviews = minAppReviewsInput.value.trim() !== '' ? parseInt(minAppReviewsInput.value, 10) : null;
    const maxAdsToContentRatio = maxAdsToContentRatioInput.value.trim() !== '' ? parseFloat(maxAdsToContentRatioInput.value) : null;

    chrome.storage.sync.set({
      siteUrl: cleanUrl,
      apiKey,
      customThresholds,
      minSemrushScore,
      minDomainAgeYears,
      minAppReviews,
      maxAdsToContentRatio
    }, () => {
      showResult('💾 Definições guardadas com sucesso!', 'success');
      btnSave.textContent = 'Guardado!';
      setTimeout(() => {
        btnSave.textContent = 'Guardar Definições';
      }, 2000);
    });
  });
});