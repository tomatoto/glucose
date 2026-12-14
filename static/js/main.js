// Main initialization

/**
 * Initialize the application
 */
function initializeApp() {
    // Initialize modules
    initializeTabs();
    initializeForms();
    initializeDynamicItems();
    initializeDateInputs();
    if (typeof initializeIntakeWorkflow === 'function') {
        initializeIntakeWorkflow();
    }

    // Dashboard update buttons
    document.getElementById('update-glucose-chart-btn').addEventListener('click', loadGlucoseChart);
    document.getElementById('export-excel-btn').addEventListener('click', () => {
        const startDate = document.getElementById('chart-start-date').value;
        const endDate = document.getElementById('chart-end-date').value;
        const tz = encodeURIComponent(getClientTz());
        window.location.href = `${API_BASE}/export?start_date=${startDate}&end_date=${endDate}&tz=${tz}`;
    });
    document.getElementById('export-csv-btn').addEventListener('click', () => {
        const startDate = document.getElementById('chart-start-date').value;
        const endDate = document.getElementById('chart-end-date').value;
        const tz = encodeURIComponent(getClientTz());
        window.location.href = `${API_BASE}/export?start_date=${startDate}&end_date=${endDate}&tz=${tz}&format=csv`;
    });
    const export24hBtn = document.getElementById('export-24h-csv-btn');
    if (export24hBtn) {
        export24hBtn.addEventListener('click', () => {
            const startDate = document.getElementById('chart-start-date').value;
            const endDate = document.getElementById('chart-end-date').value;
            const tz = encodeURIComponent(getClientTz());
            window.location.href = `${API_BASE}/export?start_date=${startDate}&end_date=${endDate}&tz=${tz}&format=csv24`;
        });
    }
    const exportJsonBtn = document.getElementById('export-json-btn');
    if (exportJsonBtn) {
        exportJsonBtn.addEventListener('click', () => {
            const startDate = document.getElementById('chart-start-date').value;
            const endDate = document.getElementById('chart-end-date').value;
            const tz = encodeURIComponent(getClientTz());
            window.location.href = `${API_BASE}/export/json?start_date=${startDate}&end_date=${endDate}&tz=${tz}`;
        });
    }
    document.getElementById('update-cv-btn').addEventListener('click', loadCVCharts);
    document.getElementById('update-risk-btn').addEventListener('click', loadRiskMetrics);
    document.getElementById('update-summary-btn').addEventListener('click', loadSummary);

    // Reset-to-now buttons
    document.getElementById('reset-glucose-ts-btn').addEventListener('click', () => resetToNow('glucose-timestamp'));
    document.getElementById('reset-insulin-ts-btn').addEventListener('click', () => resetToNow('insulin-timestamp'));
    document.getElementById('reset-intake-ts-btn').addEventListener('click', () => resetToNow('intake-timestamp'));
    document.getElementById('reset-event-ts-btn').addEventListener('click', () => resetToNow('event-timestamp'));

    // Audit filter buttons
    document.getElementById('filter-glucose-btn').addEventListener('click', loadGlucoseAudit);
    document.getElementById('filter-insulin-btn').addEventListener('click', loadInsulinAudit);
    document.getElementById('filter-intake-btn').addEventListener('click', loadIntakeAudit);
    document.getElementById('filter-supplement-intake-btn').addEventListener('click', loadSupplementIntakeAudit);
    document.getElementById('filter-event-btn').addEventListener('click', loadEventAudit);

    // Load initial data
    loadDashboard();
    setCurrentTimestamp();
}

// Run when DOM is loaded
document.addEventListener('DOMContentLoaded', initializeApp);
