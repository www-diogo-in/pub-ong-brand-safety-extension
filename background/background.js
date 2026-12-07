/**
 * Display Whitelist & Auditor Brand Safe - Background Service Worker (MV3)
 */

const DEFAULT_CONFIG = {
  siteUrl: 'https://pub.ong',
  apiKey: ''
};

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(['siteUrl', 'apiKey', 'customThresholds'], (result) => {
    const toSave = {};
    if (!result.siteUrl) {
      toSave.siteUrl = DEFAULT_CONFIG.siteUrl;
    }
    if (result.apiKey === undefined) {
      toSave.apiKey = DEFAULT_CONFIG.apiKey;
    }
    if (result.customThresholds === undefined) {
      toSave.customThresholds = false;
    }
    if (Object.keys(toSave).length > 0) {
      chrome.storage.sync.set(toSave);
    }
  });

  chrome.contextMenus.create({
    id: 'dw-whitelist-submit',
    title: 'Sugerir este website para a Display Whitelist (pub.ong)',
    contexts: ['page', 'link'],
    documentUrlPatterns: ['http://*/*', 'https://*/*']
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'dw-whitelist-submit' && tab?.id) {
    if (chrome.action.openPopup) {
      chrome.action.openPopup().catch(() => { });
    }
  }
});

// Proxy de pedidos à API do servidor pub.ong (evita bloqueios CORS/CSP no Google Ads UI)
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'dw_check_placements') {
    chrome.storage.sync.get(['siteUrl', 'apiKey', 'customThresholds', 'minSemrushScore', 'minDomainAgeYears', 'minAppReviews', 'maxAdsToContentRatio'], async (cfg) => {
      const baseUrl = (cfg.siteUrl || DEFAULT_CONFIG.siteUrl).replace(/\/+$/, '');
      const headers = {
        'Content-Type': 'application/json'
      };
      if (cfg.apiKey) {
        headers['X-Extension-Key'] = cfg.apiKey;
      }

      const bodyData = {
        placements: request.placements || [],
        mode: request.mode || 'full'
      };

      if (cfg.customThresholds) {
        if (cfg.minSemrushScore !== undefined && cfg.minSemrushScore !== null && cfg.minSemrushScore !== '') {
          bodyData.min_semrush_score = parseInt(cfg.minSemrushScore, 10);
        }
        if (cfg.minDomainAgeYears !== undefined && cfg.minDomainAgeYears !== null && cfg.minDomainAgeYears !== '') {
          bodyData.min_domain_age_years = parseFloat(cfg.minDomainAgeYears);
        }
        if (cfg.minAppReviews !== undefined && cfg.minAppReviews !== null && cfg.minAppReviews !== '') {
          bodyData.min_app_reviews = parseInt(cfg.minAppReviews, 10);
        }
        if (cfg.maxAdsToContentRatio !== undefined && cfg.maxAdsToContentRatio !== null && cfg.maxAdsToContentRatio !== '') {
          bodyData.max_ads_to_content_ratio = parseFloat(cfg.maxAdsToContentRatio);
        }
      }

      try {
        const res = await fetch(`${baseUrl}/wp-json/display-whitelist/v1/check-placements`, {
          method: 'POST',
          headers,
          body: JSON.stringify(bodyData)
        });
        const data = await res.json();
        if (!res.ok) {
          sendResponse({ success: false, error: data?.message || `HTTP ${res.status}` });
          return;
        }
        sendResponse({ success: true, results: data.results || [] });
      } catch (err) {
        sendResponse({ success: false, error: err.message || 'Erro de ligação ao servidor pub.ong' });
      }
    });
    return true;
  }
});